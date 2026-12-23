/* =========================================================================
   BMEPAP — Google Sheets near-real-time sync (client)
   -------------------------------------------------------------------------
   * Every phone/browser keeps its own offline copy (IndexedDB) AND talks to
     the same Google Sheet through the Apps Script web app (apps-script/Code.gs).
   * Saves/edits/deletes go into a small "outbox" and are pushed immediately;
     if the phone is offline they wait and are pushed when the net returns.
   * Every few seconds (only while the tab is visible) the phone asks the
     sheet "what changed since version N?" and merges the answer, so all
     6 members see each other's forms within seconds.
   * Loaded BEFORE app.js; uses app.js globals (studentData, db, settings ...)
     only when functions run, never at load time.
   ========================================================================= */
const Sync = (() => {
  const LS_KEY = 'bmepap_sync_v1';
  const TAB_KEY = 'bmepap_tab_id_v1';
  const POLL_MS = 6000;          // foreground poll interval (+ random jitter)
  const PRESENCE_MS = 15000;     // lightweight heartbeat fallback when idle
  const IDLE_AFTER_MS = 120000;  // 2 min without interaction -> idle status
  const BATCH = 25;              // max records pushed per request
  const VIEWS_LIVE = ['dashboard', 'team-tracker', 'records', 'crosstab', 'thematic'];

  const getTabId = () => {
    try {
      let id = sessionStorage.getItem(TAB_KEY);
      if (!id) { id = 'T-' + Math.random().toString(36).slice(2, 8).toUpperCase(); sessionStorage.setItem(TAB_KEY, id); }
      return id;
    } catch (_) { return 'T-' + Math.random().toString(36).slice(2, 8).toUpperCase(); }
  };
  const tabId = getTabId();
  let bc = null;
  try { if (typeof BroadcastChannel !== 'undefined') bc = new BroadcastChannel('bmepap_presence_v2'); } catch (_) {}

  let st = { url: '', cursor: 0, outbox: {}, local: {}, seq: 0, lastOkAt: 0, lastChange: 0, pulled: 0, pushed: 0 };
  let running = false, again = false, timer = null, kickTimer = null, refreshTimer = null, presenceTimer = null;
  let errCount = 0, lastErr = '', mode = 'off', labelsSent = false, seenFirstPull = false;
  let onlineList = [], onlineReady = false, onlineSet = new Set(), lastStats = null, presenceOpen = false;
  let remoteVersion = '';
  let activityLog = [], seenEventIds = new Set(), absentStreak = {}, lastKnownUser = '', prevUserPending = '';
  let recentSelfNames = {}, lastInputAt = Date.now(), leftSent = false, localTabs = {};
  const activityState = () => (document.hidden || (Date.now() - lastInputAt) > IDLE_AFTER_MS) ? 'idle' : 'active';

  const currentUser = () => {
    try { if (typeof getActiveUserName === 'function') return getActiveUserName() || ''; } catch (_) {}
    return (typeof batchState !== 'undefined' && batchState.activeMember) || '';
  };

  const storeOf = (kind) => (kind === 'student' ? 'students' : 'teachers');
  const listOf = (kind) => (kind === 'student' ? studentData : teacherData);
  const okey = (kind, id) => kind + '|' + id;
  const enabled = () => !!(typeof settings !== 'undefined' && settings.gsheetUrl);

  function load() {
    try { const p = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (p && typeof p === 'object') st = Object.assign(st, p); } catch (_) {}
    if (!st.outbox || typeof st.outbox !== 'object') st.outbox = {};
    if (!st.local || typeof st.local !== 'object') st.local = {};
  }
  function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(st)); } catch (_) {} }
  const pendingCount = () => Object.keys(st.outbox).length;
  const localCount = () => Object.keys(st.local).length;
  const isLocal = (kind, id) => !!st.local[okey(kind, id)];
  // একটি ফরমের অবস্থা: local (নতুন, শুধু ফোনে) | localedit (সাবমিট করা ফরমের লোকাল এডিট) | pending (সাবমিট, পাঠানো বাকি) | synced | off (সিঙ্ক সংযুক্ত নয়)
  function status(kind, id) {
    const k = okey(kind, id), lf = st.local[k];
    if (lf) return lf.n === 1 ? 'local' : 'localedit';
    if (st.outbox[k]) return 'pending';
    return enabled() ? 'synced' : 'off';
  }
  function counts() {
    const c = { synced: 0, pending: 0, local: 0, off: 0 };
    ['student', 'teacher'].forEach(kind => listOf(kind).forEach(r => {
      if (r.isDemo) return; const x = status(kind, r.id);
      if (x === 'synced') c.synced++; else if (x === 'pending') c.pending++; else if (x === 'off') c.off++; else c.local++;
    }));
    return c;
  }

  // ---------- IndexedDB bulk helpers (one transaction, fast) ----------
  function idbBulk(store, puts, dels) {
    return new Promise((res) => {
      if (typeof db === 'undefined' || !db || (!puts.length && !dels.length)) return res(true);
      try {
        const tx = db.transaction(store, 'readwrite'), os = tx.objectStore(store);
        puts.forEach(r => os.put(r)); dels.forEach(id => os.delete(id));
        tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false);
      } catch (_) { res(false); }
    });
  }

  // ---------- outbox ----------
  // "সংরক্ষণ করুন": শুধু এই ফোনে থাকে — শিটে যায় না, আর শিট থেকে আসা পরিবর্তনও একে ওভাররাইট করে না।
  // n=1 মানে ফরমটি আগে কখনো শিটে যায়নি (একেবারে নতুন)।
  function stage(kind, rec, isNew) {
    if (!rec || !rec.id || rec.isDemo) return;
    const k = okey(kind, rec.id), prev = st.local[k];
    st.local[k] = { t: Date.now(), n: isNew ? 1 : (prev ? prev.n : 0) };
    if (st.outbox[k] && st.outbox[k].op === 'put') delete st.outbox[k];   // সাবমিট করলে সর্বশেষ সংস্করণই যাবে
    save(); setMode(); renderStatus();
  }
  // put() সরাসরি "সাবমিটেড" ধরে শিটে পাঠায় (ইমপোর্ট, আন্ডু ইত্যাদির জন্য)
  function put(kind, rec) {
    if (rec && rec.id && st.local[okey(kind, rec.id)]) { delete st.local[okey(kind, rec.id)]; save(); }
    if (!enabled() || !rec || rec.isDemo) return;
    st.outbox[okey(kind, rec.id)] = { kind, id: rec.id, op: 'put', seq: ++st.seq };
    save(); setMode(); kick();
  }
  function del(kind, id) {
    const k = okey(kind, id), lf = st.local[k];
    if (lf) { delete st.local[k]; save(); }
    if (lf && lf.n === 1) { delete st.outbox[k]; save(); setMode(); renderStatus(); return; }   // শিটে কখনো যায়নি — মোছার কিছু নেই
    if (!enabled() || !id) return;
    st.outbox[k] = { kind, id, op: 'del', seq: ++st.seq };
    save(); setMode(); kick();
  }
  function enqueueAll() {
    ['student', 'teacher'].forEach(kind => listOf(kind).forEach(r => { if (!r.isDemo && !st.local[okey(kind, r.id)]) st.outbox[okey(kind, r.id)] = { kind, id: r.id, op: 'put', seq: ++st.seq }; }));
    save();
  }
  // "সাবমিট করুন": ফরমটি সঙ্গে সঙ্গে শিটে পাঠায় (শুধু এই একটি সারি), ফল জানায়।
  async function flushNow() {
    clearTimeout(kickTimer);
    for (let i = 0; i < 130 && running; i++) await new Promise(r => setTimeout(r, 250));   // চলমান সাইকেল শেষ হোক
    errCount = 0; await cycle();
  }
  async function submit(kind, rec, opts) {
    if (!rec || !rec.id) return { status: 'error' };
    if (rec.isDemo) return { status: 'demo' };
    const k = okey(kind, rec.id);
    const wasLocalNew = !!(st.local[k] && st.local[k].n === 1);
    const isNew = !!(opts && opts.isNew) || wasLocalNew;
    delete st.local[k];
    if (!enabled()) { save(); setMode(); renderStatus(); return { status: 'nosheet', formNo: rec.formNo }; }
    st.outbox[k] = { kind, id: rec.id, op: 'put', seq: ++st.seq, ...(isNew ? { autoSerial: true } : {}) };
    save(); setMode();
    if (!navigator.onLine) { renderStatus(); return { status: 'offline', formNo: rec.formNo }; }
    await flushNow(); schedule();
    const updated = listOf(kind).find(r => r.id === rec.id);
    const finalNo = (updated && updated.formNo) || rec.formNo;
    if (!st.outbox[k]) return { status: 'ok', formNo: finalNo };
    return { status: !navigator.onLine ? 'offline' : 'error', error: lastErr };
  }
  async function submitAllLocal() {
    const keys = Object.keys(st.local); let n = 0;
    keys.forEach(k => {
      const [kind, ...rest] = k.split('|'), id = rest.join('|');
      const rec = listOf(kind).find(r => r.id === id);
      delete st.local[k];
      if (rec && !rec.isDemo && enabled()) { st.outbox[k] = { kind, id, op: 'put', seq: ++st.seq }; n++; }
    });
    save(); setMode(); renderStatus();
    if (!enabled()) return showToast('প্রথমে Google Sheet সংযোগ দিন — সংযোগ দিলে ফরমগুলো নিজেই যাবে', 'warn');
    if (!n) return;
    if (!navigator.onLine) return showToast(`${n}টি ফরম সাবমিট করা আছে — নেট এলে নিজেই যাবে`, 'warn');
    await flushNow(); schedule();
    showToast(pendingCount() ? 'কিছু ফরম এখনো শিটে যায়নি: ' + (lastErr || 'আবার চেষ্টা হবে') : `${n}টি ফরম সাবমিট হয়েছে — Google Sheet-এ সিঙ্ক ✓`, pendingCount() ? 'error' : 'info');
  }
  function dropLocal() { st.local = {}; save(); setMode(); renderStatus(); }

  // ---------- network ----------
  async function api(body) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch(settings.gsheetUrl, {
        method: 'POST', redirect: 'follow', signal: ctl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // "simple" request: no CORS preflight
        body: JSON.stringify(Object.assign({ token: settings.gsheetToken || '' }, body))
      });
      const j = await r.json();
      if (!j || !j.ok) throw new Error((j && j.error) || 'সার্ভারের উত্তর ঠিক নেই');
      return j;
    } finally { clearTimeout(to); }
  }

  function labelMaps() {
    const meta = { formNo: 'ফরম নম্বর', instCode: 'প্রতিষ্ঠান কোড', division: 'বিভাগ', district: 'জেলা', date: 'তারিখ', collectorMember: 'ডাটা এন্ট্রি মেম্বার', collectorName: 'সংগ্রহকারীর নাম', _ts: 'এন্ট্রির সময়' };
    const out = {};
    ['student', 'teacher'].forEach(kind => {
      const m = Object.assign({}, meta);
      flatFields(kind).forEach(f => { m[f.k] = f.l; if (f.other) m[f.k + '_other'] = f.l + OTHER_SUFFIX; });
      out[kind] = m;
    });
    return out;
  }

  function buildOps() {
    const ops = [], sent = [];
    for (const k of Object.keys(st.outbox)) {
      if (ops.length >= BATCH) break;
      const o = st.outbox[k];
      if (o.op === 'del') { ops.push({ kind: o.kind, op: 'del', id: o.id }); sent.push(o); continue; }
      if (st.local[k]) { delete st.outbox[k]; continue; }          // সাবমিট না করা ফরম কখনো শিটে যায় না
      const rec = listOf(o.kind).find(r => r.id === o.id);
      if (!rec || rec.isDemo) { delete st.outbox[k]; continue; }   // gone locally -> nothing to push
      ops.push({ kind: o.kind, op: 'put', id: o.id, rec, ...(o.autoSerial ? { autoSerial: true } : {}) }); sent.push(o);
    }
    return { ops, sent };
  }

  // ---------- merge remote changes into local state ----------
  async function applyChanges(changes) {
    const dirty = { student: { puts: [], dels: [] }, teacher: { puts: [], dels: [] } };
    let foreign = 0, changed = 0;
    const me = (typeof batchState !== 'undefined' && batchState.activeMember) || '';
    for (const c of changes) {
      const kind = c.kind === 'teacher' ? 'teacher' : 'student';
      if (st.outbox[okey(kind, c.id)] || st.local[okey(kind, c.id)]) continue;   // my newer unsent / unsubmitted edit wins until it is submitted
      let list = listOf(kind);
      const idx = list.findIndex(r => r.id === c.id);
      if (c.del) {
        if (idx >= 0 && !list[idx].isDemo) { list.splice(idx, 1); dirty[kind].dels.push(c.id); changed++; }
        continue;
      }
      if (!c.rec) continue;
      const rec = normalizeRecord(c.rec, kind); rec.id = c.id; rec.isDemo = false;
      if (rec.formNo && rec.collectorMember && typeof bumpSerialHwm === 'function') bumpSerialHwm(kind, rec.collectorMember, rec.formNo);
      if (idx >= 0) {
        if (JSON.stringify(list[idx]) === JSON.stringify(rec)) continue;
        list[idx] = rec;
      } else list.push(rec);
      dirty[kind].puts.push(rec); changed++;
      if (rec.collectorMember && rec.collectorMember !== me) foreign++;
    }
    for (const kind of ['student', 'teacher']) await idbBulk(storeOf(kind), dirty[kind].puts, dirty[kind].dels);
    if (changed) {
      st.pulled += changed; st.lastChange = Date.now();
      try { mirrorLS(); updateBadges(); if (typeof refreshAutoSerialUI === 'function') refreshAutoSerialUI(); } catch (_) {}
      scheduleRefresh();
      if (seenFirstPull && foreign) showToast(`অন্য সদস্যদের থেকে ${foreign}টি নতুন/আপডেট ফরম এসেছে`, 'info');
    }
    return changed;
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      if (!VIEWS_LIVE.includes(currentView)) return;                // never re-render a form while someone is typing
      const a = document.activeElement;
      if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.closest('#main, main')) return;
      if (!document.getElementById('modal-root').classList.contains('hidden')) return;
      refreshActiveView();
    }, 1200);
  }

  // ---------- online user presence (multi-device, multi-tab deduped) ----------
  function formatPresenceSummary(list) {
    const names = (list || []).map(x => x && x.user).filter(Boolean);
    if (!names.length) return 'কেউ অনলাইনে নেই';
    if (names.length === 1) return `${names[0]} Online`;
    if (names.length === 2) return `${names[0]} + ${names[1]} Online`;
    return `${names[0]} + ${names[1]} + ${names.length - 2} others Online`;
  }
  function processPresence(list, activity, presenceOk = true) {
    if (!Array.isArray(list)) return;
    if (presenceOk === false && onlineReady) return; // ট্রানজিয়েন্ট লক কনটেনশনে ভুয়া অফলাইন এলার্ট আটকাই
    const now = Date.now();
    const me = currentUser();
    const next = list.filter(x => x && x.user);
    const nextSet = new Set(next.map(x => x.user));
    const isSelfLike = (u) => !u || u === me || (recentSelfNames[u] && (now - recentSelfNames[u]) < 15000);

    // ১) সার্ভারের deduped activity ইভেন্ট প্রসেস ও নোটিফিকেশন
    if (Array.isArray(activity) && activity.length) {
      if (!onlineReady) {
        // প্রথম লোডে পুরনো ইভেন্টের টোস্ট স্প্যাম না করে শুধু হিস্ট্রি সংরক্ষণ করি
        activity.forEach(ev => { if (ev && ev.id) seenEventIds.add(ev.id); });
      } else {
        activity.forEach(ev => {
          if (!ev || !ev.id || seenEventIds.has(ev.id)) return;
          seenEventIds.add(ev.id);
          if (isSelfLike(ev.user)) return;
          if (ev.type === 'join') {
            try { showToast(`${ev.user} is Online...`, 'info'); } catch (_) {}
          } else if (ev.type === 'leave') {
            try { showToast(`${ev.user} Left...`, 'warn'); } catch (_) {}
          }
        });
      }
      if (seenEventIds.size > 200) {
        const keep = Array.from(seenEventIds).slice(-120);
        seenEventIds = new Set(keep);
      }
      activityLog = activity.slice(-15).reverse();
    } else if (onlineReady) {
      // ২) পুরনো v5.7/v5.8 Code.gs fallback: diff-ভিত্তিক নোটিফিকেশন (absentStreak smoothing সহ)
      next.forEach(x => {
        delete absentStreak[x.user];
        if (!onlineSet.has(x.user) && !isSelfLike(x.user)) {
          activityLog.unshift({ id: `loc_j_${now}_${x.user}`, type: 'join', user: x.user, at: now });
          activityLog = activityLog.slice(0, 15);
          try { showToast(`${x.user} is Online...`, 'info'); } catch (_) {}
        }
      });
      onlineSet.forEach(u => {
        if (!nextSet.has(u) && !isSelfLike(u)) {
          absentStreak[u] = (absentStreak[u] || 0) + 1;
          if (absentStreak[u] >= 2) {
            delete absentStreak[u];
            activityLog.unshift({ id: `loc_l_${now}_${u}`, type: 'leave', user: u, at: now });
            activityLog = activityLog.slice(0, 15);
            try { showToast(`${u} Left...`, 'warn'); } catch (_) {}
          }
        }
      });
    }

    // absentStreak-এ থাকা পুরনো ব্যবহারকারীকে ২য় মিস পর্যন্ত ধরে রাখি যাতে ফ্ল্যাকি নেটওয়ার্কে ফ্লিকার না করে
    const smoothed = next.slice();
    Object.keys(absentStreak).forEach(u => {
      if (!nextSet.has(u) && absentStreak[u] < 2) {
        const prev = onlineList.find(x => x.user === u);
        if (prev) smoothed.push(prev);
      }
    });

    onlineList = smoothed.sort((a, b) => a.user.localeCompare(b.user));
    onlineSet = new Set(onlineList.map(x => x.user));
    onlineReady = true;
    renderPresenceUI();
    try { if (bc) bc.postMessage({ type: 'presence', online: onlineList, activity: activityLog }); } catch (_) {}
  }
  function localPresenceSummary() {
    const now = Date.now();
    const me = currentUser();
    if (me) localTabs[tabId] = { user: me, state: activityState(), lastSeen: now };
    Object.keys(localTabs).forEach(k => { if ((now - localTabs[k].lastSeen) > 35000) delete localTabs[k]; });
    const byUser = {};
    Object.values(localTabs).forEach(s => {
      if (!s || !s.user) return;
      if (!byUser[s.user]) byUser[s.user] = { user: s.user, tabs: 0, deviceCount: 1, state: 'idle', lastSeen: 0 };
      byUser[s.user].tabs++;
      if (s.state === 'active') byUser[s.user].state = 'active';
      if (s.lastSeen > byUser[s.user].lastSeen) byUser[s.user].lastSeen = s.lastSeen;
    });
    return Object.values(byUser).sort((a, b) => a.user.localeCompare(b.user));
  }
  function broadcastLocalTab(leaving) {
    if (!bc) return;
    try {
      bc.postMessage({ type: 'tab-ping', tab: tabId, user: currentUser(), state: activityState(), leaving: !!leaving, at: Date.now() });
    } catch (_) {}
  }
  function renderPresenceUI() {
    const pill = document.getElementById('presence-pill');
    const txt = document.getElementById('presence-pill-text');
    const shortTxt = document.getElementById('presence-pill-short');
    const dot = document.getElementById('presence-pill-dot');
    const pop = document.getElementById('presence-popover');
    const live = enabled();
    const activeList = live ? onlineList : localPresenceSummary();
    const summary = formatPresenceSummary(activeList);
    if (pill) {
      pill.title = live ? summary : `লোকাল ব্রাউজার মোড: ${summary} (অন্য ডিভাইসের জন্য Google Sheet সিঙ্ক চালু করুন)`;
    }
    if (txt) {
      txt.textContent = live ? `অনলাইন: ${activeList.length}` : `লোকাল: ${activeList.length}`;
    }
    if (shortTxt) {
      shortTxt.textContent = String(activeList.length);
    }
    if (dot) {
      const anyActive = activeList.some(x => x.state !== 'idle');
      dot.className = 'presence-dot ' + (live && navigator.onLine && activeList.length > 0 ? (anyActive ? 'on' : 'idle') : (activeList.length > 0 ? 'local' : 'off'));
    }
    if (pop && presenceOpen) {
      const team = (typeof TEAM !== 'undefined' && Array.isArray(TEAM)) ? TEAM : [];
      const me = currentUser();
      const onlineByName = new Map(activeList.map(x => [x.user, x]));
      const extras = activeList.filter(x => !team.includes(x.user)).map(x => x.user);
      const allUsers = [...team, ...extras];
      const tip = !live
        ? `<div class="presence-tip">লোকাল মোড চালু — একই ব্রাউজারের অন্য ট্যাবে সিঙ্ক কাজ করছে। ভিন্ন ফোন/ব্রাউজারে রিয়েল-টাইম প্রেজেন্স দেখতে <b>সিঙ্ক ও ব্যাকআপ</b> থেকে Google Sheet সংযুক্ত করুন।</div>`
        : (!remoteVersion && activeList.length === 0
          ? `<div class="presence-tip">টিপ: Apps Script-এ নতুন <b>Code.gs v6.0</b> "New version" দিয়ে Deploy করলে রিয়েল-টাইম প্রেজেন্স ও কার্যকলাপ লগ চালু হবে।</div>`
          : '');
      const actHtml = activityLog.length
        ? `<div class="presence-act-wrap">
            <div class="presence-act-title">সদ্য কার্যকলাপ</div>
            <ul class="presence-act-list">
              ${activityLog.slice(0, 6).map(ev => `<li><span class="presence-dot ${ev.type === 'join' ? 'on' : 'off'}"></span><span class="flex-1 truncate"><b>${esc(ev.user)}</b> ${ev.type === 'join' ? 'যুক্ত হয়েছেন' : 'চলে গেছেন'}</span><span class="text-[10px] text-[var(--text-muted)] shrink-0">${ago(ev.at)}</span></li>`).join('')}
            </ul>
          </div>`
        : '';
      pop.innerHTML = `
        <div class="presence-pop-head">
          <div class="min-w-0">
            <div class="font-bold text-xs flex items-center gap-1.5">সক্রিয় ব্যবহারকারী (${activeList.length}) <span class="presence-mode-tag ${live ? 'live' : ''}">${live ? 'লাইভ' : 'লোকাল'}</span></div>
            <div class="text-[11px] text-[var(--text-muted)] truncate">${esc(summary)}</div>
          </div>
          <button type="button" class="btn-ghost !py-0.5 !px-2 text-[11px] shrink-0" onclick="Sync.togglePresenceMenu(false)" aria-label="বন্ধ করুন">×</button>
        </div>
        ${tip}
        <ul class="presence-list">
          ${allUsers.map(u => {
            const info = onlineByName.get(u);
            const isOn = !!info;
            const isIdle = isOn && info.state === 'idle';
            const isMe = u === me;
            const dotCls = isOn ? (isIdle ? 'idle' : 'on') : 'off';
            const label = isOn
              ? `${isMe ? 'আপনি • ' : ''}${isIdle ? 'নিষ্ক্রিয়' : 'সক্রিয়'}${info.tabs > 1 ? ` (${info.tabs} ট্যাব)` : ''}${info.deviceCount > 1 ? ` • ${info.deviceCount} ডিভাইস` : ''}`
              : 'অফলাইন';
            return `<li class="presence-item ${isOn ? (isIdle ? 'is-idle' : 'is-on') : 'is-off'}">
              <span class="presence-dot ${dotCls}"></span>
              <span class="flex-1 truncate font-semibold text-xs">${esc(u)}</span>
              <span class="text-[10px] text-[var(--text-muted)] shrink-0">${esc(label)}</span>
            </li>`;
          }).join('')}
        </ul>
        ${actHtml}
      `;
    }
  }
  function togglePresenceMenu(force) {
    const pop = document.getElementById('presence-popover');
    if (!pop) return;
    presenceOpen = typeof force === 'boolean' ? force : !presenceOpen;
    pop.classList.toggle('hidden', !presenceOpen);
    const btn = document.getElementById('presence-pill');
    if (btn) btn.setAttribute('aria-expanded', String(presenceOpen));
    if (presenceOpen) renderPresenceUI();
  }
  function sendLeave() {
    if (leftSent) return;
    leftSent = true;
    broadcastLocalTab(true);
    if (!enabled() || !navigator.onLine) return;
    try {
      const payload = JSON.stringify({
        token: settings.gsheetToken || '',
        action: 'presence',
        event: 'leave',
        device: (typeof batchState !== 'undefined' && batchState.deviceId) || '',
        tab: tabId,
        user: currentUser()
      });
      if (navigator.sendBeacon) {
        const blob = new Blob([payload], { type: 'text/plain;charset=utf-8' });
        navigator.sendBeacon(settings.gsheetUrl, blob);
      }
    } catch (_) {}
  }
  function notifyUserSwitch(prevName, nextName) {
    if (prevName && prevName !== nextName) {
      recentSelfNames[prevName] = Date.now();
      prevUserPending = prevName;
    }
    if (nextName) recentSelfNames[nextName] = Date.now();
    lastKnownUser = nextName || '';
    broadcastLocalTab(false);
    renderPresenceUI();
  }
  async function pingPresence(prevUserOverride) {
    broadcastLocalTab(false);
    if (!enabled() || !navigator.onLine || running) return;
    try {
      const prev = prevUserOverride || prevUserPending || '';
      const r = await api({
        action: 'presence',
        event: 'heartbeat',
        device: (typeof batchState !== 'undefined' && batchState.deviceId) || '',
        tab: tabId,
        user: currentUser(),
        prevUser: prev,
        state: activityState()
      });
      if (prev) prevUserPending = '';
      if (r.version) remoteVersion = String(r.version);
      if (r.online) processPresence(r.online, r.activity, r.presenceOk !== false);
    } catch (_) {}
  }
  function schedulePresence() {
    clearTimeout(presenceTimer);
    if (document.hidden) return;
    presenceTimer = setTimeout(async () => {
      broadcastLocalTab(false);
      if (enabled() && Date.now() - st.lastOkAt >= PRESENCE_MS - 2000) await pingPresence();
      else renderPresenceUI();
      schedulePresence();
    }, PRESENCE_MS);
  }
  if (bc) {
    bc.onmessage = (ev) => {
      const d = ev && ev.data;
      if (!d) return;
      if (d.type === 'presence' && Array.isArray(d.online)) {
        onlineList = d.online;
        onlineSet = new Set(onlineList.map(x => x.user));
        if (Array.isArray(d.activity)) activityLog = d.activity;
        renderPresenceUI();
      } else if (d.type === 'tab-ping' && d.tab) {
        if (d.leaving) delete localTabs[d.tab];
        else if (d.user) localTabs[d.tab] = { user: d.user, state: d.state || 'active', lastSeen: d.at || Date.now() };
        if (!enabled()) renderPresenceUI();
      }
    };
  }

  // ---------- one sync cycle: push everything pending, then pull everything new ----------
  async function cycle() {
    if (!enabled()) { setMode(); renderPresenceUI(); return; }
    if (running) { again = true; return; }
    if (!navigator.onLine) { setMode(); renderPresenceUI(); return; }
    running = true; setMode('syncing');
    try {
      if (st.url !== settings.gsheetUrl) { st.url = settings.gsheetUrl; st.cursor = 0; labelsSent = false; seenFirstPull = false; enqueueAll(); save(); }
      let guard = 0, more = true, pushedAny = false;
      while (more && guard++ < 60) {
        const { ops, sent } = buildOps();
        const curUser = currentUser();
        const prev = prevUserPending || (lastKnownUser && lastKnownUser !== curUser ? lastKnownUser : '');
        const body = {
          action: 'sync',
          since: st.cursor,
          device: (typeof batchState !== 'undefined' && batchState.deviceId) || '',
          tab: tabId,
          member: (typeof batchState !== 'undefined' && batchState.activeMember) || '',
          user: curUser,
          prevUser: prev,
          state: activityState(),
          ops
        };
        if (ops.length && !labelsSent) body.labels = labelMaps();
        const r = await api(body);
        lastKnownUser = curUser;
        if (prev) prevUserPending = '';
        if (r.version) remoteVersion = String(r.version);
        if (r.online) processPresence(r.online, r.activity, r.presenceOk !== false);
        if (r.serialHwms && typeof mergeRemoteSerialHwms === 'function') mergeRemoteSerialHwms(r.serialHwms);
        if (r.assignedSerials && typeof r.assignedSerials === 'object') {
          const reassigned = [];
          for (const key of Object.keys(r.assignedSerials)) {
            const sep = key.indexOf('|');
            if (sep < 0) continue;
            const kind = key.slice(0, sep), id = key.slice(sep + 1);
            const serverNo = normCode(r.assignedSerials[key]);
            if (!serverNo) continue;
            const list = listOf(kind);
            const rec = list.find(x => x.id === id);
            if (!rec) continue;
            if (rec.collectorMember && typeof bumpSerialHwm === 'function') bumpSerialHwm(kind, rec.collectorMember, serverNo);
            if (rec.formNo !== serverNo) {
              const oldNo = rec.formNo;
              rec.formNo = serverNo;
              await idbBulk(storeOf(kind), [rec], []);
              reassigned.push(`${oldNo} → ${serverNo}`);
            }
          }
          if (reassigned.length) {
            try { mirrorLS(); if (typeof refreshAutoSerialUI === 'function') refreshAutoSerialUI(); } catch (_) {}
            showToast(`ডুপ্লিকেট এড়াতে সার্ভার থেকে সিরিয়াল আপডেট: ${reassigned.slice(0, 3).join(', ')}`, 'warn');
          }
        }
        if (r.stats) {
          lastStats = r.stats;
          if (r.stats.errors && r.stats.errors.length) {
            console.warn('BMEPAP sheet write warnings:', r.stats.errors);
            try { showToast('শিট লেখায় সতর্কতা: ' + r.stats.errors[0], 'error'); } catch (_) {}
          }
        }
        if (ops.length) labelsSent = true;
        if (r.conflicts) { try { showToast(`${r.conflicts}টি ফরমে শিটে আরও নতুন পরিবর্তন (এডিট বা ডিলিট) ছিল — শিটের সংস্করণই রাখা হয়েছে`, 'warn'); } catch (_) {} }
        sent.forEach(o => { const cur = st.outbox[okey(o.kind, o.id)]; if (cur && cur.seq === o.seq) delete st.outbox[okey(o.kind, o.id)]; });
        st.pushed += sent.length; if (sent.length) pushedAny = true;
        if (r.reset) { st.cursor = 0; enqueueAll(); labelsSent = false; }      // sheet was emptied/replaced: send my copy again
        await applyChanges(r.changes || []);
        if (!r.reset) st.cursor = r.cursor;
        more = !!r.more || pendingCount() > 0 && sent.length > 0;
        st.lastOkAt = Date.now(); save();
      }
      seenFirstPull = true; errCount = 0; lastErr = '';
      if (pushedAny) scheduleRefresh();                     // তালিকার স্ট্যাটাস ব্যাজ (অপেক্ষমাণ → সিঙ্কড) হালনাগাদ
    } catch (e) {
      errCount++; lastErr = (e && e.name === 'AbortError') ? 'সার্ভার সাড়া দিচ্ছে না (টাইম-আউট)' : String((e && e.message) || e);
    } finally {
      running = false; setMode(); renderStatus(); renderPresenceUI();
      if (again) { again = false; kick(); }
    }
  }

  function kick() { clearTimeout(kickTimer); kickTimer = setTimeout(cycle, 250); }

  function schedule() {
    clearTimeout(timer);
    if (!enabled() || document.hidden) return;
    const base = errCount ? Math.min(90000, POLL_MS * Math.pow(2, Math.min(errCount, 4))) : POLL_MS;
    timer = setTimeout(async () => { await cycle(); schedule(); }, base + Math.random() * 1200);
  }

  // ---------- UI ----------
  function ago(t) {
    if (!t) return '—';
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 5) return 'এইমাত্র'; if (s < 60) return s + ' সেকেন্ড আগে';
    if (s < 3600) return Math.round(s / 60) + ' মিনিট আগে'; return Math.round(s / 3600) + ' ঘণ্টা আগে';
  }
  function setMode(force) {
    if (!enabled()) mode = 'off';
    else if (force) mode = force;
    else if (!navigator.onLine) mode = 'offline';
    else if (errCount) mode = 'error';
    else mode = 'ok';
    const el = document.getElementById('sync-pill'); if (!el) return;
    const n = pendingCount(), lc = localCount();
    const map = {
      off: ['সিঙ্ক বন্ধ', 'off'], syncing: ['সিঙ্ক হচ্ছে…', 'on'],
      ok: [n ? `অপেক্ষমাণ ${n}` : lc ? `লোকাল ${lc} • সাবমিট বাকি` : 'সিঙ্কড ✓', n || lc ? 'off' : 'on'],
      offline: [`অফলাইন${n ? ' • অপেক্ষমাণ ' + n : ''}`, 'off'], error: ['সিঙ্ক সমস্যা — চাপুন', 'off']
    };
    el.textContent = map[mode][0]; el.className = 'net-pill ' + map[mode][1];
    el.title = lastErr || 'চাপলে এখনই সিঙ্ক হবে';
  }
  let openList = '';
  function showList(k) { openList = openList === k ? '' : k; renderStatus(); }
  function listHtml(key, title) {
    const items = [];
    ['student', 'teacher'].forEach(kind => listOf(kind).forEach(r => {
      if (r.isDemo) return;
      const x = status(kind, r.id);
      if ((x === 'localedit' ? 'local' : x) === key) items.push([kind, r]);
    }));
    const body = items.length ? items.map(([kind, r]) => `<li class="card-subtle p-2.5 flex items-center justify-between gap-2">
        <div class="text-xs"><b class="num">${esc(r.formNo)}</b> • ${kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'}<div class="text-[var(--text-muted)]">${esc(r.instCode)} • ${esc(r.collectorMember || '—')}</div></div>
        <div class="flex gap-1.5"><button class="btn-ghost !py-1 !px-2 text-xs" onclick="viewDetail('${kind}','${r.id}')">দেখুন</button>${isLocal(kind, r.id) ? `<button class="btn-amber !py-1 !px-2 text-xs" onclick="submitLocal('${kind}','${r.id}').then(Sync.renderStatus)">সাবমিট</button>` : ''}</div></li>`).join('')
      : '<li class="text-xs text-[var(--text-muted)] py-2">এই তালিকায় কোনো ফরম নেই। ডেমো ডাটা এখানে গোনা হয় না।</li>';
    return `<div class="space-y-1.5"><div class="font-bold text-xs">${title} ফরম (${items.length}টি)</div><ul class="st-list space-y-1.5 max-h-72 overflow-y-auto">${body}</ul></div>`;
  }

  function renderStatus() {
    const host = document.getElementById('sync-status-host'); if (!host) return;
    const row = (ok, t) => `<li class="flex items-start gap-2"><span class="mt-1.5 w-2 h-2 rounded-full shrink-0 sdot ${ok ? 'ok' : 'bad'}"></span><span>${t}</span></li>`;
    const cn = counts();
    const oldTop = host.querySelector('.st-list')?.scrollTop || 0;
    const first = enabled() ? 'synced' : 'off';
    const defs = [[first, first, enabled() ? 'সিঙ্কড' : 'ফোনে (সিঙ্ক বন্ধ)', cn[first]], ['pending', 'pending', 'অপেক্ষমাণ', cn.pending], ['local', 'local', 'লোকাল', cn.local]];
    if (openList && !defs.some(d => d[0] === openList)) openList = first;
    const tiles = `<div class="st-tiles">${defs.map(([k, cls, label, n]) => `<button type="button" class="st-tile ${openList === k ? 'on' : ''}" aria-expanded="${openList === k}" onclick="Sync.showList('${k}')"><span class="st-badge st-${cls}">${label}</span><b>${n}</b></button>`).join('')}</div>`;
    const statsLine = lastStats ? `সর্বশেষ পুশ: নতুন ${lastStats.written || 0}, আপডেট ${lastStats.updated || 0}, মোছা ${lastStats.deleted || 0}${lastStats.skipped ? `, স্কিপড ${lastStats.skipped}` : ''}` : '';
    const verLine = remoteVersion ? ` (Apps Script v${esc(remoteVersion)})` : '';
    host.innerHTML = `<h3 class="font-bold text-base">সিঙ্ক অবস্থা</h3>
      <p class="text-xs text-[var(--text-muted)]">তালিকা দেখতে নিচের যেকোনো বাক্সে চাপুন।</p>${tiles}${openList ? listHtml(openList, defs.find(d => d[0] === openList)[2]) : ''}<ul class="text-sm space-y-1.5">
      ${row(enabled(), enabled() ? 'Google Sheet সংযুক্ত আছে' + verLine : 'Google Sheet সংযুক্ত নয়। উপরে URL ও টোকেন দিন।')}
      ${lastErr ? row(false, 'সমস্যা: ' + esc(lastErr)) : ''}
      ${statsLine ? row(true, statsLine) : ''}
      ${enabled() ? row(true, `অনলাইন: ${esc(formatPresenceSummary(onlineList))}`) : ''}
      ${enabled() ? row(true, `সর্বশেষ সিঙ্ক: ${ago(st.lastOkAt)}`) : ''}</ul>
      <div class="flex flex-wrap gap-2 pt-2"><button class="btn-primary" onclick="Sync.syncNow(true)">এখনই সিঙ্ক করুন</button><button class="btn-ghost" onclick="Sync.test()">সংযোগ টেস্ট</button><button class="btn-ghost" onclick="Sync.fullResync()">সব নতুন করে নামান</button><button class="btn-ghost" onclick="Sync.repairHeaders()">কলাম সিরিয়াল আপডেট</button>${localCount() ? `<button class="btn-amber" onclick="Sync.submitAllLocal()">সব লোকাল ফরম সাবমিট করুন (${localCount()})</button>` : ''}</div>`;
    const list = host.querySelector('.st-list'); if (list) list.scrollTop = oldTop;
  }

  // ---------- public API ----------
  async function syncNow(manual) {
    if (!enabled()) { if (manual) showToast('প্রথমে Web App URL ও টোকেন সেভ করুন', 'warn'); return; }
    if (!navigator.onLine) { if (manual) showToast('ইন্টারনেট নেই — নেট এলে নিজে থেকেই সিঙ্ক হবে', 'warn'); return; }
    errCount = 0; await cycle();
    if (manual) showToast(lastErr ? 'সিঙ্ক ব্যর্থ: ' + lastErr : 'সিঙ্ক সম্পন্ন', lastErr ? 'error' : 'info');
    schedule();
  }
  async function test() {
    if (!enabled()) return showToast('প্রথমে URL ও টোকেন সেভ করুন', 'warn');
    try {
      const r = await api({
        action: 'ping',
        device: (typeof batchState !== 'undefined' && batchState.deviceId) || '',
        tab: tabId,
        user: currentUser(),
        state: activityState()
      });
      if (r.version) remoteVersion = String(r.version);
      if (r.online) processPresence(r.online, r.activity, r.presenceOk !== false);
      if (r.serialHwms && typeof mergeRemoteSerialHwms === 'function') mergeRemoteSerialHwms(r.serialHwms);
      showToast(`সংযোগ ঠিক আছে ✓ (শিটে শিক্ষার্থী ${r.students}, শিক্ষক ${r.teachers}${r.version ? ', v' + r.version : ''})`);
      renderStatus();
    } catch (e) { showToast('সংযোগ ব্যর্থ: ' + ((e && e.message) || e), 'error'); }
  }
  function configure() {          // called after URL/token are saved
    errCount = 0; lastErr = ''; onlineReady = false; absentStreak = {}; seenEventIds = new Set(); activityLog = [];
    if (st.url !== settings.gsheetUrl) { st.cursor = 0; st.url = settings.gsheetUrl; labelsSent = false; seenFirstPull = false; }
    if (enabled()) { enqueueAll(); save(); setMode(); renderStatus(); renderPresenceUI(); syncNow(false).then(() => { schedule(); schedulePresence(); }); }
    else { onlineList = []; onlineSet = new Set(); setMode(); renderStatus(); renderPresenceUI(); clearTimeout(timer); schedulePresence(); }
  }
  async function pushAll() { enqueueAll(); setMode(); await syncNow(true); }
  async function fullResync() {   // forget the cursor and download everything again (local-only changes are kept in the outbox)
    st.cursor = 0; seenFirstPull = false; save(); await syncNow(true);
  }
  async function repairHeaders() {
    if (!enabled()) return showToast('প্রথমে Web App URL ও টোকেন সেভ করুন', 'warn');
    if (!navigator.onLine) return showToast('ইন্টারনেট সংযোগ নেই', 'warn');
    try {
      showToast('Google Sheet-এর কলাম সিরিয়াল সাজানো হচ্ছে…');
      const r = await api({ action: 'repairHeaders', labels: labelMaps() });
      const s = r.report && r.report.student, t = r.report && r.report.teacher;
      const msg = `কলাম সিরিয়াল আপডেট সম্পন্ন ✓ (শিক্ষার্থী: ${s && s.rows || 0} সারি / ${s && s.columns || 0} কলাম, শিক্ষক: ${t && t.rows || 0} সারি / ${t && t.columns || 0} কলাম)`;
      showToast(msg);
      if (r.version) remoteVersion = String(r.version);
      if (r.serialHwms && typeof mergeRemoteSerialHwms === 'function') mergeRemoteSerialHwms(r.serialHwms);
      renderStatus();
    } catch (e) {
      showToast('কলাম আপডেট ব্যর্থ (Apps Script v6.2.0 ডিপ্লয় করুন): ' + ((e && e.message) || e), 'error');
    }
  }
  function resetCursor() { st.cursor = 0; save(); }
  function init() {
    load();
    lastKnownUser = currentUser();
    Object.keys(st.local).forEach(k => { const [kind, ...rest] = k.split('|'), id = rest.join('|'); if (!listOf(kind).some(r => r.id === id)) delete st.local[k]; });
    save(); setMode(); renderStatus(); renderPresenceUI();
    let actThrottle = 0;
    const markActive = () => {
      const now = Date.now();
      if (now - actThrottle < 8000) return;
      const wasIdle = (now - lastInputAt) > IDLE_AFTER_MS;
      actThrottle = now; lastInputAt = now;
      if (wasIdle) { broadcastLocalTab(false); if (enabled()) pingPresence(); }
    };
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => {
      try { document.addEventListener(ev, markActive, { passive: true }); } catch (_) {}
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { leftSent = false; lastInputAt = Date.now(); broadcastLocalTab(false); if (enabled()) cycle().then(() => { schedule(); schedulePresence(); }); else { renderPresenceUI(); schedulePresence(); } }
      else { clearTimeout(timer); clearTimeout(presenceTimer); broadcastLocalTab(false); }
    });
    window.addEventListener('pageshow', () => { leftSent = false; broadcastLocalTab(false); if (enabled()) pingPresence(); });
    window.addEventListener('pagehide', sendLeave);
    window.addEventListener('online', () => { errCount = 0; leftSent = false; cycle().then(() => { schedule(); schedulePresence(); }); });
    window.addEventListener('offline', () => { setMode(); renderPresenceUI(); });
    window.addEventListener('focus', () => { leftSent = false; lastInputAt = Date.now(); if (enabled()) cycle(); else renderPresenceUI(); });
    broadcastLocalTab(false);
    if (enabled()) cycle().then(() => { schedule(); schedulePresence(); });
    else schedulePresence();
    setInterval(() => { setMode(); if (document.getElementById('sync-status-host') && currentView === 'sync') renderStatus(); }, 5000);
  }
  return {
    init, put, del, stage, submit, submitAllLocal, dropLocal, isLocal, localCount,
    status, counts, kick, syncNow, test, configure, pushAll, fullResync, repairHeaders, resetCursor,
    enabled, pendingCount, renderStatus, showList,
    getPresence: () => { const list = (enabled() ? onlineList : localPresenceSummary()).slice(); return { list, count: list.length, summary: formatPresenceSummary(list), activity: activityLog.slice() }; },
    formatPresenceSummary, togglePresenceMenu, renderPresenceUI, pingPresence, sendLeave, notifyUserSwitch,
    _t: { formatPresenceSummary, processPresence }
  };
})();
