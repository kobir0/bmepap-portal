// ছবি বা PDF স্ক্যান করে ফরম পূরণ: ছবি/PDF → Apps Script → Gemini → রিভিউ → খসড়া। নিজে থেকে সংরক্ষণ/সাবমিট হয় না।
// v5.7 অপটিমাইজেশন: দ্রুত সিঙ্গেল-পাস PDF পড়া, কমপ্রেসড JPEG (1600px / 0.74), কমপ্যাক্ট ফিল্ড স্কিমা,
// ফাস্ট/নির্ভুল মোড, রেসপন্স ক্যাশ, ধাপে ধাপে প্রগ্রেস ও টাইমার, উন্নত বাংলা নর্মালাইজেশন, এবং নিরাপদ _other/max ম্যাপিং।
(function () {
  const MAX_PAGES = 14;                       // শিক্ষক ফরম ১১ পাতার; ছবি ও PDF দুটিতেই এই সীমা
  const MAX_PDF_FILES = 3;
  const MAX_PDF_BYTES = 12 * 1024 * 1024;     // সব PDF মিলিয়ে (Gemini-র ২০MB অনুরোধ-সীমার নিচে থাকতে)
  const MAX_B64 = 17000000;                   // ছবি/PDF মিলিয়ে base64 অক্ষর সীমা (Code.gs-এ ১৮.৫M)
  const IMG_MAX_DIM = 1600;                   // 2000→1600px: হাতের লেখা স্পষ্ট রেখে ~40–55% ছোট আপলোড
  const IMG_QUALITY = 0.74;
  const RUN_TIMEOUT = 180000;
  const CACHE_MAX = 8;
  const ID_FIELDS = [
    { k: 'instCode', l: 'প্রতিষ্ঠান কোড', t: 'text' }, { k: 'date', l: 'তারিখ (YYYY-MM-DD)', t: 'text' }
  ];
  let S = null;   // চলতি স্ক্যান
  let scanCache = new Map();                  // session fingerprint -> { answers, pageCount, model, elapsedMs }
  let preferredMode = 'fast';                 // 'fast' (gemini-3.5-flash-lite) | 'accurate' (gemini-3.8-flash, low thinking)

  const bn = (n) => String(n).replace(/\d/g, d => BN_DIG[d]);
  const mb = (n) => bn((n / 1048576).toFixed(1));

  // ক্যামেরা খুলতে গিয়ে ব্রাউজার রিলোড হলেও পাতা/PDF যেন না হারায় (২৪ ঘণ্টা পর্যন্ত)
  function store(mode, work) {
    return new Promise(res => {
      try {
        const q = indexedDB.open('bmepap-scan', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('p');
        q.onerror = () => res(null);
        q.onsuccess = () => {
          try {
            const d = q.result, tx = d.transaction('p', mode), r = work(tx.objectStore('p'));
            tx.oncomplete = () => { d.close(); res(r.result); };
            tx.onerror = tx.onabort = () => { d.close(); res(null); };
          } catch (e) { res(null); }
        };
      } catch (e) { res(null); }
    });
  }
  const has = (me) => me.pages.length > 0 || me.pdfs.length > 0;
  const keep = (me) => store('readwrite', o => has(me) ? o.put({ pages: me.pages, pdfs: me.pdfs, editId: me.editId, at: Date.now() }, me.kind) : o.delete(me.kind));
  const forget = (kind) => store('readwrite', o => o.delete(kind));
  const b64chars = (me) => me.pages.reduce((a, p) => a + p.length, 0) + me.pdfs.reduce((a, p) => a + p.data.length, 0);

  // Compact spec sent to server (omits redundant defaults like t:'text' to reduce prompt tokens)
  function spec(kind, compact) {
    const list = ID_FIELDS.slice();
    flatFields(kind).forEach(f => {
      const item = { k: f.k, l: f.l, t: f.t, o: f.o, max: f.max, min: f.min, other: f.other };
      list.push(compact ? { k: f.k, l: f.l, ...(f.t && f.t !== 'text' ? { t: f.t } : {}), ...(f.o ? { o: f.o } : {}) } : item);
      if (f.other) {
        const ol = f.l + ' (অন্যান্য, লেখা অংশ)';
        list.push(compact ? { k: f.k + '_other', l: ol } : { k: f.k + '_other', l: ol, t: 'text' });
      }
    });
    return compact ? list.map(x => {
      const o = { k: x.k, l: x.l };
      if (x.t && x.t !== 'text') o.t = x.t;
      if (x.o && x.o.length) o.o = x.o;
      return o;
    }) : list;
  }

  // Lightweight deterministic fingerprint for caching retries on the same scan payload
  function fingerprint(me) {
    const parts = [me.kind, me.mode || preferredMode];
    me.pages.forEach(p => parts.push(p.length + ':' + p.slice(0, 24) + ':' + p.slice(-24)));
    me.pdfs.forEach(p => parts.push(p.size + ':' + p.data.slice(0, 24) + ':' + p.data.slice(-24)));
    let h = 2166136261;
    const str = parts.join('|');
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36) + '_' + str.length;
  }

  // ---------- AI-এর উত্তর যাচাই: অপশনের বাইরে কিছু ফরমে ঢুকবে না ----------
  // স্পেস, শূন্য-প্রস্থ চিহ্ন, ইংরেজি/বাংলা অঙ্ক, যুক্তাক্ষর/নুক্তা ভেদ, ও হাইফেন উপেক্ষা করে অপশন মেলায়
  const canon = (s) => nfc(s)
    .replace(/\u09df/g, '\u09af\u09bc')                   // য় normalization
    .replace(/\u09dc/g, '\u09a1\u09bc')                   // ড় normalization
    .replace(/\u09dd/g, '\u09a2\u09bc')                   // ঢ় normalization
    .replace(/[0-9]/g, d => BN_DIG[d])
    .replace(/[\s\u200c\u200d।,:;'"`()[\]{}]+/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .toLowerCase();

  const pick = (f, v) => {
    const c = canon(v);
    if (!c) return null;
    const exact = f.o.find(o => canon(o) === c);
    if (exact) return exact;
    // Gentle partial fallback only for unambiguous unique match (e.g. "৯০%-এর বেশি" vs "৯০% বা তার বেশি")
    const stripped = c.replace(/(বা|তার|-এর|এর)/g, '');
    if (stripped.length >= 2) {
      const hits = f.o.filter(o => canon(o).replace(/(বা|তার|-এর|এর)/g, '') === stripped);
      if (hits.length === 1) return hits[0];
    }
    return null;
  };

  function cleanDate(v) {
    const s = nfc(v).replace(/[০-৯]/g, d => BN_DIG.indexOf(d)).trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else {
      m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);       // বাংলাদেশে সাধারণত দিন/মাস/বছর
      if (!m) return null;
      d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000;
    }
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (y < 2000 || y > 2100 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    const out = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { v: out, warn: out !== s };
  }

  // { v, warn, otherText? } বা null। warn = মান বদলাতে হয়েছে/সীমার বাইরে, তাই আগে দেখা দরকার
  function cleanEx(f, v) {
    if (v === null || v === undefined || v === '') return null;
    if (f.t === 'checkbox') {
      let out = [];
      (Array.isArray(v) ? v : [v]).forEach(x => {
        if (x === null || x === undefined || typeof x === 'object') return;
        const one = pick(f, x);
        if (one) out.push(one); else splitMulti(String(x), f.o).values.forEach(y => out.push(y));
      });
      out = [...new Set(out)];
      if (!out.length) return null;
      // Clamp to f.max with warning instead of silently failing form validation later
      const overMax = !!(f.max && out.length > f.max);
      if (overMax) out = out.slice(0, f.max);
      return { v: out, warn: overMax };
    }
    if (typeof v === 'object') return null;
    if (f.o && f.o.length) {
      const one = pick(f, v);
      if (one) return { v: one, warn: false };
      // If field supports "অন্যান্য" free-text, map unmatched text safely instead of dropping it
      const s = nfc(v).trim().slice(0, 500);
      if (f.other && f.o.includes('অন্যান্য') && s) {
        return { v: 'অন্যান্য', otherText: s, warn: true };
      }
      return null;
    }
    if (f.t === 'number') {
      const n = num(String(v).replace(/[,\u066c]/g, '').replace(/\s*(%|জন|বছর|টি|ঘণ্টা)\s*$/, ''));
      if (isNaN(n)) return null;
      return { v: String(n), warn: (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max) || (f.min === undefined && n < 0) };
    }
    if (f.k === 'date') return cleanDate(v);
    if (f.k === 'instCode') { const c = normCode(v); return c ? { v: c, warn: false } : null; }
    const s = nfc(v).trim().slice(0, 4000);
    return s ? { v: s, warn: false } : null;
  }
  const clean = (f, v) => { const r = cleanEx(f, v); return r ? r.v : null; };

  // ---------- ছবি ছোট করা (fast resize + compression) ----------
  async function shrink(file) {
    // Skip expensive canvas re-encode if already a small JPEG under ~320 KB
    if (file.type === 'image/jpeg' && file.size > 0 && file.size <= 320 * 1024) {
      const b64 = await bytesToB64(new Uint8Array(await file.arrayBuffer()));
      return 'data:image/jpeg;base64,' + b64;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const k = Math.min(1, IMG_MAX_DIM / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', IMG_QUALITY);
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- Chunked Base64 helper (single-pass, memory-friendly) ----------
  function bytesToB64(bytes) {
    const CHUNK = 0x8000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += CHUNK) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK)));
    }
    return btoa(parts.join(''));
  }

  // ---------- PDF পড়া (single-pass arrayBuffer: page count + header check + base64) ----------
  async function readPdf(file) {
    const name = file.name || 'file.pdf';
    if (!file.size) throw new Error('ফাইল খালি');
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(1024, bytes.length)));
    if (!head.includes('%PDF-')) throw new Error('এটি PDF ফাইল নয়');
    // Count /Type /Page tokens without allocating a duplicate FileReader buffer
    let pages = 0;
    const txt = new TextDecoder('latin1').decode(bytes);
    const matches = txt.match(/\/Type\s*\/Page(?![A-Za-z])/g);
    if (matches) pages = matches.length;
    const data = bytesToB64(bytes);
    return { name, size: file.size, pages, data };
  }

  const box = () => document.getElementById('scan-body');
  function clearTimer() { if (S && S.tick) { clearInterval(S.tick); S.tick = null; } }
  function hide() { clearTimer(); if (S && S.ctl) S.ctl.abort(); S = null; document.getElementById('scan-modal')?.remove(); }
  function close() {
    if (S && S.running) {
      if (!confirm('স্ক্যান এখনো চলছে। বাতিল করে বন্ধ করবেন?')) return;
      hide(); return;
    }
    if (S && has(S)) {
      if (!confirm('তোলা ছবি/PDF ও স্ক্যানের ফল বাদ যাবে। বন্ধ করবেন?')) return;
      forget(S.kind);
    }
    hide();
  }

  async function open(kind) {
    hide();
    S = { kind, pages: [], pdfs: [], editId: editTarget[kind]?.id || '', mode: preferredMode };
    const m = document.createElement('div');
    m.id = 'scan-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="card scan-card"><div class="flex items-center justify-between gap-2">
      <h3 class="font-bold">${kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'} ফরম স্ক্যান</h3>
      <button type="button" class="btn-ghost" onclick="Scan.close()">বন্ধ</button></div><div id="scan-body" class="space-y-3 mt-3"></div></div>`;
    document.body.appendChild(m);
    const me = S, saved = await store('readonly', o => o.get(kind));
    if (S !== me) return;
    if (saved && saved.editId === me.editId && Date.now() - saved.at < 864e5 && ((saved.pages || []).length || (saved.pdfs || []).length)) {
      me.pages = saved.pages || []; me.pdfs = saved.pdfs || [];
      const what = me.pdfs.length ? `${bn(me.pdfs.length)}টি PDF` : `${bn(me.pages.length)}টি পাতা`;
      return pickView('', `আগে তোলা ${what} রয়ে গেছে। অন্য ফরমের হলে "সব বাদ দিন" চাপুন।`);
    }
    pickView();
  }

  function setMode(m) {
    preferredMode = m === 'accurate' ? 'accurate' : 'fast';
    if (S) { S.mode = preferredMode; pickView(); }
  }

  function pickView(msg, note, canRetry) {
    if (!S) return;
    clearTimer();
    const n = S.pages.length, p = S.pdfs.length, full = n >= MAX_PAGES;
    const canCam = !p && !full, canPdf = !n && p < MAX_PDF_FILES;
    const mode = S.mode || preferredMode;
    const sizeMb = (S.pages.reduce((a, pg) => a + pg.length * 0.75, 0) + S.pdfs.reduce((a, f) => a + f.size, 0));
    box().innerHTML = `${msg ? `<div class="text-sm scan-low p-2.5 space-y-2" role="alert"><p>${esc(msg)}</p>${canRetry && has(S) ? `<button type="button" class="btn-amber !py-1 !px-3 text-xs" onclick="Scan.run()">আবার চেষ্টা করুন</button>` : ''}</div>` : ''}
      ${note ? `<p class="text-sm scan-low p-2" role="status">${esc(note)}</p>` : ''}
      <p class="text-sm"><b>একটি ফরমের সব পাতা</b> ক্যামেরায় এক এক করে তুলুন, অথবা পুরো ফরমের <b>PDF</b> বেছে নিন। সব জমা হলে তবেই "পড়ুন" চাপুন।</p>
      <div class="flex flex-wrap items-center justify-between gap-2 card-subtle p-2.5">
        <span class="text-xs font-bold">স্ক্যান গতি মোড:</span>
        <div class="seg-wrap">
          <button type="button" class="seg-btn !py-1 !px-2.5 !text-xs ${mode === 'fast' ? 'active' : ''}" onclick="Scan.setMode('fast')">⚡ দ্রুত (প্রস্তাবিত)</button>
          <button type="button" class="seg-btn !py-1 !px-2.5 !text-xs ${mode === 'accurate' ? 'active' : ''}" onclick="Scan.setMode('accurate')">🎯 নির্ভুল (গভীর)</button>
        </div>
      </div>
      <p class="text-xs text-[var(--text-muted)]">ভালো আলোতে পুরো পাতা সোজা রাখুন। ছবি সর্বোচ্চ ${bn(MAX_PAGES)} পাতা (স্বয়ংক্রিয়ভাবে কম্প্রেসড); PDF সর্বোচ্চ ${bn(MAX_PDF_FILES)}টি ফাইল, মোট ${bn(MAX_PDF_BYTES / 1048576)} MB।</p>
      ${S.busy ? '<p class="text-sm" role="status">ফাইল প্রস্তুত হচ্ছে…</p>' : `<div class="flex flex-wrap gap-2">
        ${canCam ? `<label class="btn-primary cursor-pointer">📷 পাতা ${bn(n + 1)} তুলুন<input type="file" accept="image/*" capture="environment" hidden onchange="Scan.add(this)"></label>
        <label class="btn-ghost cursor-pointer">🖼 গ্যালারি থেকে<input type="file" accept="image/*" multiple hidden onchange="Scan.add(this)"></label>` : ''}
        ${canPdf ? `<label class="btn-primary cursor-pointer">📄 PDF বেছে নিন<input type="file" accept="application/pdf,.pdf" multiple hidden onchange="Scan.addPdf(this)"></label>` : ''}</div>`}
      ${n ? `<div class="scan-thumbs">${S.pages.map((pg, i) => `<figure><img src="${pg}" alt="পাতা ${i + 1}"><figcaption class="text-xs">পাতা ${bn(i + 1)}</figcaption>
        ${i ? `<button type="button" class="btn-ghost text-xs" onclick="Scan.up(${i})">আগে নিন</button>` : ''}
        <button type="button" class="btn-ghost text-xs" onclick="Scan.drop(${i})">বাদ</button></figure>`).join('')}</div>` : ''}
      ${p ? `<ul class="space-y-1.5">${S.pdfs.map((f, i) => `<li class="card-subtle p-2.5 flex items-center justify-between gap-2"><div class="text-xs min-w-0"><b class="break-all">📄 ${esc(f.name)}</b>
        <div class="text-[var(--text-muted)]">${mb(f.size)} MB${f.pages ? ` • আনুমানিক ${bn(f.pages)} পাতা` : ''}</div></div>
        <div class="flex gap-1.5 shrink-0">${i ? `<button type="button" class="btn-ghost text-xs" onclick="Scan.upPdf(${i})">আগে নিন</button>` : ''}<button type="button" class="btn-ghost text-xs" onclick="Scan.dropPdf(${i})">বাদ</button></div></li>`).join('')}</ul>` : ''}
      ${has(S) && !S.busy ? `<div class="text-[11px] text-[var(--text-muted)] text-center num">মোট আনুমানিক আকার: ${mb(sizeMb)} MB</div>
        <button type="button" class="btn-amber w-full" data-run onclick="Scan.run()">${p ? `${bn(p)}টি PDF পড়ুন` : `মোট ${bn(n)}টি পাতা পড়ুন`} (${mode === 'fast' ? 'দ্রুত' : 'নির্ভুল'})</button>
        <button type="button" class="btn-ghost w-full" onclick="Scan.reset()">সব বাদ দিন</button>` : ''}`;
  }

  async function add(input) {
    const me = S, files = [...input.files]; input.value = '';
    if (!me || me.busy || me.running || !files.length) return;
    me.busy = true; pickView();
    let failed = 0, skipped = 0, big = 0;
    const room = MAX_PAGES - me.pages.length;
    if (files.length > room) skipped = files.length - room;
    const take = files.slice(0, Math.max(0, room));
    // Process images in parallel pairs for faster mobile UX without spiking memory
    for (let i = 0; i < take.length; i += 2) {
      if (S !== me) return;
      const chunk = take.slice(i, i + 2);
      const results = await Promise.all(chunk.map(f => shrink(f).catch(() => null)));
      if (S !== me) return;
      results.forEach(d => {
        if (!d) { failed++; return; }
        if (b64chars(me) + d.length > MAX_B64) { big++; return; }
        me.pages.push(d);
      });
      await keep(me);
    }
    me.busy = false;
    if (S === me) pickView([failed ? `${bn(failed)}টি ছবি খোলা যায়নি।` : '', skipped ? `${bn(skipped)}টি ছবি সীমার বেশি হওয়ায় যোগ হয়নি।` : '', big ? `${bn(big)}টি ছবি মোট আকারের সীমা ছাড়ানোয় যোগ হয়নি।` : ''].join(' ').trim());
  }

  async function addPdf(input) {
    const me = S, files = [...input.files]; input.value = '';
    if (!me || me.busy || me.running || !files.length) return;
    me.busy = true; pickView();
    const errs = [];
    for (const f of files) {
      const nm = f.name || 'file.pdf';
      if (S !== me) return;
      if (me.pdfs.length >= MAX_PDF_FILES) { errs.push(`${nm}: সর্বোচ্চ ${bn(MAX_PDF_FILES)}টি PDF নেওয়া যায়।`); continue; }
      if (me.pdfs.some(p => p.name === nm && p.size === f.size)) { errs.push(`${nm}: আগেই যোগ করা হয়েছে।`); continue; }
      const used = me.pdfs.reduce((a, p) => a + p.size, 0);
      if (f.size > MAX_PDF_BYTES || used + f.size > MAX_PDF_BYTES) { errs.push(`${nm}: ${mb(f.size)} MB — মোট ${bn(MAX_PDF_BYTES / 1048576)} MB-এর বেশি হবে। ফোনের স্ক্যান অ্যাপে "ছোট/Compress" বেছে নিন, অথবা কম পাতার PDF দিন।`); continue; }
      try {
        const r = await readPdf(f);
        if (S !== me) return;
        const total = me.pdfs.reduce((a, p) => a + p.pages, 0) + r.pages;
        if (total > MAX_PAGES) { errs.push(`${nm}: প্রায় ${bn(total)} পাতা — সর্বোচ্চ ${bn(MAX_PAGES)} পাতা। ভুল ফাইল নয় তো?`); continue; }
        me.pdfs.push(r); await keep(me);
      } catch (e) { errs.push(`${nm}: ${e.message || 'খোলা যায়নি'}`); }
    }
    me.busy = false;
    if (S === me) pickView(errs.join(' '));
  }

  function drop(i) { S.pages.splice(i, 1); keep(S); pickView(); }
  function up(i) { [S.pages[i - 1], S.pages[i]] = [S.pages[i], S.pages[i - 1]]; keep(S); pickView(); }
  function dropPdf(i) { S.pdfs.splice(i, 1); keep(S); pickView(); }
  function upPdf(i) { [S.pdfs[i - 1], S.pdfs[i]] = [S.pdfs[i], S.pdfs[i - 1]]; keep(S); pickView(); }
  function reset() { if (!confirm('সব ছবি/PDF বাদ দেবেন?')) return; S.pages = []; S.pdfs = []; keep(S); pickView(); }

  function showProgress(stage, pctVal, elapsedSec, isPdf, mode) {
    if (!box()) return;
    box().innerHTML = `
      <div class="card-subtle p-4 space-y-3" role="status" aria-live="polite">
        <div class="flex items-center justify-between gap-2 text-sm font-bold">
          <span>${esc(stage)}</span>
          <span class="num text-xs text-[var(--accent-teal)]">${bn(elapsedSec)} সেকেন্ড</span>
        </div>
        <div class="h-2 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
          <div class="h-full bg-gradient-to-r from-teal-500 to-amber-400 transition-all" style="width:${pctVal}%"></div>
        </div>
        <p class="text-xs text-[var(--text-muted)]">${isPdf ? 'PDF' : 'ছবি'} • ${mode === 'fast' ? '⚡ দ্রুত মোড' : '🎯 নির্ভুল মোড'} — এই পর্দা খোলা রাখুন।</p>
        <button type="button" class="btn-ghost !py-1 !px-3 text-xs" onclick="Scan.cancelRun()">বাতিল করুন</button>
      </div>`;
  }
  function cancelRun() {
    if (S && S.ctl) S.ctl.abort();
  }

  async function run() {
    const me = S;
    if (!me || me.running || me.busy) return;
    if (!settings.gsheetUrl) return pickView('আগে "সিঙ্ক ও ব্যাকআপ" পেজে Web App URL ও টোকেন দিন।');
    if (!navigator.onLine) return pickView('স্ক্যান করতে ইন্টারনেট লাগবে।', '', true);
    const mode = me.mode || preferredMode;
    const isPdf = me.pdfs.length > 0;
    const fp = fingerprint(me);

    // Return cached extraction immediately if user retries the exact same file(s)
    if (scanCache.has(fp)) {
      const c = scanCache.get(fp);
      review(c.answers, c.pageCount, { model: c.model, elapsedMs: 0, cached: true });
      return;
    }

    me.running = true;
    const t0 = Date.now();
    showProgress('ফাইল ও ফরম স্কিমা প্রস্তুত হচ্ছে…', 15, 0, isPdf, mode);
    me.ctl = new AbortController();
    const to = setTimeout(() => me.ctl.abort(), RUN_TIMEOUT);
    me.tick = setInterval(() => {
      if (S !== me || !me.running) return clearTimer();
      const el = Math.round((Date.now() - t0) / 1000);
      const stage = el < 3 ? 'সার্ভারে পাঠানো হচ্ছে…' : (el < 12 ? 'AI পাতাগুলো পড়ছে ও উত্তর বের করছে…' : 'জটিল লেখা ও টিক-চিহ্ন যাচাই হচ্ছে…');
      const pctVal = Math.min(92, 22 + Math.round(el * 3.5));
      showProgress(stage, pctVal, el, isPdf, mode);
    }, 1000);

    try {
      const payload = JSON.stringify({
        token: settings.gsheetToken || '',
        action: 'scan',
        kind: me.kind,
        scanMode: mode,
        fields: spec(me.kind, true),
        images: me.pages.map(p => p.split(',')[1]),
        pdfs: me.pdfs.map(p => p.data)
      });
      const r = await fetch(settings.gsheetUrl, {
        method: 'POST', redirect: 'follow', signal: me.ctl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: payload
      });
      const raw = await r.text();
      let j;
      try { j = JSON.parse(raw); }
      catch (_) { throw new Error('সার্ভার ঠিক উত্তর দেয়নি। Apps Script-এ নতুন Code.gs "New version" দিয়ে ডিপ্লয় করেছেন কি? ফাইল বেশি বড় হলেও এমন হয়।'); }
      if (!j || !j.ok) throw new Error(j && j.error === 'অজানা action' ? 'Apps Script-এ নতুন Code.gs ডিপ্লয় করা হয়নি।' : (j && j.error) || 'সার্ভারের উত্তর ঠিক নেই');
      const answers = Array.isArray(j.answers) ? j.answers : [];
      const pageCount = Number(j.pageCount) || 0;
      const elapsedMs = Number(j.elapsedMs) || (Date.now() - t0);
      if (scanCache.size >= CACHE_MAX) scanCache.delete(scanCache.keys().next().value);
      scanCache.set(fp, { answers, pageCount, model: j.model || '', elapsedMs });
      if (S === me) review(answers, pageCount, { model: j.model || '', elapsedMs, cached: false });
    } catch (e) {
      if (S === me) {
        const msg = e.name === 'AbortError'
          ? 'স্ক্যান বাতিল বা সময় শেষ হয়েছে। "⚡ দ্রুত মোড" বা কম পাতা দিয়ে আবার চেষ্টা করুন।'
          : (e.message || 'অজানা ত্রুটি');
        pickView('পড়া যায়নি: ' + msg, '', true);
      }
    } finally {
      clearTimeout(to);
      clearTimer();
      me.running = false;
      me.ctl = null;
    }
  }

  function editor(f, v, i) {
    if (f.t === 'checkbox') return `<div class="flex flex-wrap gap-2">${f.o.map(o => `<label class="text-xs"><input type="checkbox" data-i="${i}" value="${esc(o)}" ${v.includes(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`;
    if (f.o && f.o.length) return `<select class="field-input w-full" data-i="${i}">${f.o.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (f.t === 'textarea') return `<textarea class="field-input w-full" rows="3" data-i="${i}">${esc(v)}</textarea>`;
    return `<input class="field-input w-full" data-i="${i}" value="${esc(v)}">`;
  }

  function toggleAllUse(checked) {
    if (!box()) return;
    box().querySelectorAll('[data-use]').forEach(el => { el.checked = !!checked; });
  }

  function review(answers, pageCount, meta) {
    clearTimer();
    const fields = spec(S.kind, false), cur = getDraftObj(S.kind), byKey = new Map(answers.map(a => [a.key, a]));
    S.rows = [];
    const missing = [];
    fields.forEach(f => {
      const a = byKey.get(f.k), c = a ? cleanEx(f, a.value) : null;
      if (c === null) { if (!f.k.endsWith('_other')) missing.push(f.l); return; }
      const v = c.v, old = cur[f.k], has0 = Array.isArray(old) ? old.length > 0 : !!old;
      const differs = has0 && JSON.stringify(old) !== JSON.stringify(v);
      S.rows.push({ f, v, otherText: c.otherText || '', low: a.confidence !== 'high' || c.warn, old: differs ? old : null, page: a.page });
    });
    S.rows.sort((a, b) => b.low - a.low);
    const low = S.rows.filter(r => r.low).length;
    const total = S.pdfs.length ? (pageCount > 0 && pageCount <= 40 ? pageCount : 0) : S.pages.length;
    const silent = total ? Array.from({ length: total }, (_, i) => i + 1).filter(n => !S.rows.some(r => Number(r.page) === n)) : [];
    const metaInfo = meta ? (meta.cached ? 'ক্যাশ থেকে তাৎক্ষণিক লোড ✓' : `সময়: ${bn((meta.elapsedMs / 1000).toFixed(1))} সেকেন্ড${meta.model ? ` • ${esc(meta.model)}` : ''}`) : '';
    box().innerHTML = `${silent.length ? `<p class="text-sm scan-low p-2" role="alert">পাতা ${silent.map(bn).join(', ')} থেকে কিছু পড়া যায়নি। পাতাটি খালি বা অস্পষ্ট হতে পারে, ফাইলটি দেখে নিন।</p>` : ''}
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-ghost flex-1" onclick="Scan.back()">ফাইলে ফিরে যান</button>
        <button type="button" class="btn-ghost text-xs" onclick="Scan.toggleAllUse(true)">সব টিক</button>
        <button type="button" class="btn-ghost text-xs" onclick="Scan.toggleAllUse(false)">সব বাদ</button>
      </div>
      <div class="card-subtle p-2.5 text-sm space-y-0.5">
        <p><b>${bn(S.rows.length)}</b>টি ঘর পড়া গেছে, <b>${bn(low)}</b>টি সন্দেহজনক, <b>${bn(missing.length)}</b>টি পড়া যায়নি বা ফাঁকা।</p>
        ${metaInfo ? `<p class="text-[11px] text-[var(--accent-teal)] font-semibold">${metaInfo}</p>` : ''}
      </div>
      <p class="text-xs text-[var(--text-muted)]">মূল ফরমের সাথে সব মিলিয়ে নিন। হলুদ ঘরগুলো আগে দেখুন।</p>
      ${S.rows.map((r, i) => `<div class="card-subtle p-2.5 space-y-1 ${r.low ? 'scan-low' : ''}">
        <label class="text-xs font-bold flex gap-2"><input type="checkbox" data-use="${i}" ${r.old === null ? 'checked' : ''}> <span>${esc(r.f.l)}${r.page ? ` (পাতা ${esc(bn(r.page))})` : ''}</span></label>
        ${r.old !== null ? `<div class="text-xs">আগে আছে: <b>${esc([].concat(r.old).join(', '))}</b>। বদলাতে চাইলে টিক দিন।</div>` : ''}
        ${r.otherText ? `<div class="text-[11px] text-[var(--accent-amber)]">মূল অপশনে না মেলায় "অন্যান্য"-তে বসবে: <b>${esc(r.otherText)}</b></div>` : ''}
        ${editor(r.f, r.v, i)}</div>`).join('')}
      ${missing.length ? `<details class="text-xs"><summary>যেগুলো হাতে পূরণ করতে হবে (${bn(missing.length)})</summary><ul class="list-disc pl-4">${missing.map(l => `<li>${esc(l)}</li>`).join('')}</ul></details>` : ''}
      <button type="button" class="btn-primary w-full" onclick="Scan.apply()">বাছাই করা ঘর ফরমে বসান (${bn(S.rows.length)}টি)</button>`;
  }

  function apply() {
    if (!S || !Array.isArray(S.rows)) return;
    const { kind, rows, editId } = S;
    if ((editTarget[kind]?.id || '') !== editId) { hide(); return showToast('ফরম বদলে গেছে, তাই স্ক্যানের ফল বসানো হয়নি।', 'warn'); }
    let n = 0;
    const draft = getDraftObj(kind);
    rows.forEach((r, i) => {
      const useEl = box()?.querySelector(`[data-use="${i}"]`);
      if (!useEl || !useEl.checked) return;
      const els = [...(box()?.querySelectorAll(`[data-i="${i}"]`) || [])];
      if (!els.length) return;
      const rawVal = r.f.t === 'checkbox' ? els.filter(e => e.checked).map(e => e.value) : els[0].value;
      const c = cleanEx(r.f, rawVal);
      if (!c) return;
      if (r.f.k === 'formNo' || r.f.k === 'respCode') return; // সিরিয়াল নম্বর অটো-জেনারেটেড এবং উত্তরদাতার কোড বাদ দেওয়া হয়েছে
      draft[r.f.k] = c.v;
      if (r.otherText && r.f.other) draft[r.f.k + '_other'] = r.otherText;
      n++;
    });
    if (typeof clearHiddenDraftKeys === 'function') clearHiddenDraftKeys(draft);
    setDraftObj(kind, draft);
    // Sync batch metadata if form header fields were populated from scan
    if (!editTarget[kind] && batchState.batchMode) {
      if (draft.instCode) batchState.batchInst = draft.instCode;
      if (draft.collectorName) batchState.batchCollector = draft.collectorName;
      if (draft.date) { batchState.batchDate = draft.date; batchState.batchDateDay = today(); }
      saveBatchSettings(); syncBatchUI();
    }
    if (typeof formErrors !== 'undefined') formErrors[kind] = [];
    forget(kind);
    hide();
    activeStep[kind] = kind === 'student' ? 'k' : 'tk';       // প্রথম ধাপ থেকে মিলিয়ে দেখা শুরু
    renderDynamicForm(kind);
    showToast(`${bn(n)}টি ঘর সফলভাবে ফরমে বসানো হলো। মিলিয়ে দেখে "সাবমিট ও সিঙ্ক করুন" চাপুন।`);
  }

  window.Scan = {
    open, close, add, addPdf, drop, up, dropPdf, upPdf, reset,
    back: () => pickView(), run, cancelRun, apply, setMode, toggleAllUse,
    _t: { cleanEx, canon, cleanDate, spec, fingerprint, bytesToB64 }
  };
})();
