    // =========================================================================
    // CONSTANTS & COMPLETE SCHEMAS
    // =========================================================================
    const DB_NAME = 'DakhilResearchDB';
    const DB_VERSION = 2;
    const LS_S = 'bmepap_students_v2';
    const LS_T = 'bmepap_teachers_v2';
    const LS_CFG = 'bmepap_settings_v2';
    const LS_BATCH = 'bmepap_device_batch_v3';
    const LS_USER = 'bmepap_active_user_v1';
    const LS_UI_STATE = 'bmepap_ui_state_v1';
    const LS_DRAFT_S = 'bmepap_draft_student_v3';
    const LS_DRAFT_T = 'bmepap_draft_teacher_v3';
    const LS_SERIAL_HWM = 'bmepap_serial_hwm_v1';
    const DEFAULT_TEAM_TARGET = 800;
    const DEFAULT_USER_LABEL = 'তথ্য সংগ্রহকারী';
    const SUPERVISOR_LABEL = 'Supervisor';
    const SS_WELCOME = 'bmepap_welcomed_v1';
    const stepperScroll = { student: 0, teacher: 0 };
    const VALID_VIEWS = ['dashboard', 'explorer', 'student-form', 'teacher-form', 'team-tracker', 'crosstab', 'thematic', 'records', 'sync'];

    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    // =========================================================================
    // CORE HELPERS (v4): safe text, code normalisation, numbers, dates
    // =========================================================================
    const BN_DIG = '০১২৩৪৫৬৭৮৯';
    const nfc = (s) => String(s ?? '').normalize('NFC');
    function normCode(v) {
      return nfc(v).replace(/[০-৯]/g, d => BN_DIG.indexOf(d)).replace(/[\u2010-\u2015\u2212\u058A]/g, '-')
        .replace(/[<>&"'`]/g, '').replace(/\s+/g, '').toUpperCase();
    }
    function num(v) {
      if (v === '' || v === null || v === undefined) return NaN;
      return Number(String(v).replace(/[০-৯]/g, d => BN_DIG.indexOf(d)).trim() || NaN);
    }
    function deepNFC(v) {
      if (typeof v === 'string') return v.normalize('NFC');
      if (Array.isArray(v)) return v.map(deepNFC);
      if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = deepNFC(v[k]); return o; }
      return v;
    }
    const newId = (kind) => `${kind === 'student' ? 'st' : 'tc'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const safeId = (x) => (typeof x === 'string' && /^[\w-]{3,64}$/.test(x)) ? x : '';
    const flatCache = {};
    const flatFields = (kind) => flatCache[kind] || (flatCache[kind] = (kind === 'student' ? STUDENT_SCHEMA : TEACHER_SCHEMA).flatMap(s => s.fields));
    const consentOf = (kind) => kind === 'student' ? 's_consent' : 't_consent';
    const dupKey = (r) => `${normCode(r.formNo)}|${normCode(r.instCode)}`;
    function normalizeRecord(r, kind) {
      const o = deepNFC(r || {});
      if (o.collectorMember) o.collectorMember = fixMember(o.collectorMember);
      if (o.division) o.division = nfc(o.division).trim();
      if (o.district) o.district = nfc(o.district).trim();
      if (o.district && !o.division && typeof BDGeo !== 'undefined') o.division = BDGeo.divisionOf(o.district);
      o.type = kind; o.formNo = normCode(o.formNo); o.instCode = normCode(o.instCode);
      if (!safeId(o.id)) o.id = newId(kind);
      // Backward-compat: coerce legacy single-choice strings into arrays for multi-select fields
      const multiKeys = kind === 'student' ? ['s_q69', 's_q86'] : ['t_prof_deg', 't_gh5'];
      multiKeys.forEach(mk => {
        if (typeof o[mk] === 'string' && o[mk].trim()) o[mk] = [o[mk].trim()];
      });
      return o;
    }

    // Skip logic: a trigger answer hides dependent questions (and clears their saved answers)
    const SKIP_RULES = [
      { trigger: 's_q6_status', when: v => v === 'পাস', hide: ['s_q6_fail_sub'] },
      { trigger: 's_q16', when: v => v === 'না', hide: ['s_q17'] },
      { trigger: 's_q74', when: v => v === 'কখনো না', hide: ['s_q75', 's_q76', 's_q77', 's_q78', 's_q79', 's_q80', 's_q81'] },
      { trigger: 's_q87', when: v => v === 'না', hide: ['s_q88'] },
      { trigger: 't_g12', when: v => v === 'না', hide: ['t_g12_sub'] },
      { trigger: 't_g13', when: v => v === 'না', hide: ['t_g14', 't_g15', 't_g16'] },
      { trigger: 't_t1', when: v => v === 'কখনো না', hide: ['t_t2', 't_t3', 't_t4'] }
    ];
    function hiddenKeys(vals) {
      const s = new Set();
      SKIP_RULES.forEach(r => { if (r.when(vals[r.trigger])) r.hide.forEach(k => s.add(k)); });
      return s;
    }
    function completeness(kind, r) {
      const hid = hiddenKeys(r);
      const fs = flatFields(kind).filter(f => !hid.has(f.k) && f.k !== consentOf(kind));
      const a = fs.filter(f => { const v = r[f.k]; return Array.isArray(v) ? v.length > 0 : (v !== undefined && v !== null && v !== ''); }).length;
      return fs.length ? Math.round(a / fs.length * 100) : 0;
    }

    // Full validation used on save, import and restore
    const MIN_ANSWERS = 10;
    function validateRecord(kind, obj) {
      const errors = [], cleaned = { ...obj };
      const schema = kind === 'student' ? STUDENT_SCHEMA : TEACHER_SCHEMA;
      const stepOf = (k) => (schema.find(s => s.fields.some(f => f.k === k)) || {}).id || null;
      const add = (key, msg) => errors.push({ key, msg, step: stepOf(key) });
      const ck = consentOf(kind);
      if (obj[ck] !== 'হ্যাঁ') add(ck, 'অংশগ্রহণে সম্মতি "হ্যাঁ" না হলে ফরম সংরক্ষণ করা যাবে না');
      const hid = hiddenKeys(obj);
      hid.forEach(k => { delete cleaned[k]; delete cleaned[k + '_other']; });
      let answered = 0;
      flatFields(kind).forEach(f => {
        if (hid.has(f.k)) return;
        let v = cleaned[f.k];
        if (typeof v === 'string') { v = v.trim(); cleaned[f.k] = v; }
        const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
        if (empty) { delete cleaned[f.k]; return; }
        if (f.k !== ck) answered++;
        const label = f.l.replace(/\s*\*$/, '');
        if (f.t === 'number') {
          const n = num(v);
          if (isNaN(n)) return add(f.k, `${label}: সংখ্যা লিখুন`);
          if (f.min !== undefined && n < f.min || f.max !== undefined && n > f.max || (f.min === undefined && n < 0))
            add(f.k, `${label}: মান ${f.min ?? 0}${f.max !== undefined ? '–' + f.max : ' বা তার বেশি'} এর মধ্যে হতে হবে`);
        } else if ((f.t === 'radio' || f.t === 'select') && !f.o.includes(v)) add(f.k, `${label}: অবৈধ নির্বাচন`);
        else if (f.t === 'checkbox') {
          if (!Array.isArray(v) || v.some(x => !f.o.includes(x))) add(f.k, `${label}: অবৈধ নির্বাচন`);
          else if (f.max && v.length > f.max) add(f.k, `${label}: সর্বোচ্চ ${f.max}টি`);
        } else if ((f.t === 'text' || f.t === 'textarea') && String(v).length > 4000) add(f.k, `${label}: লেখা খুব বড় (সর্বোচ্চ ৪০০০ অক্ষর)`);
      });
      if (kind === 'student') {
        const g = num(cleaned.s_q6_gpa), st = cleaned.s_q6_status;
        if (!isNaN(g) && st === 'পাস' && g <= 0) add('s_q6_gpa', 'পাস হলে GPA ০ হতে পারে না');
        if (!isNaN(g) && st === 'ফেল' && g > 0) add('s_q6_gpa', 'ফেল হলে GPA ০ হওয়া উচিত — GPA বা ফলাফল মিলিয়ে দেখুন');
      }
      if (answered < MIN_ANSWERS) add(null, `ফরমটি প্রায় ফাঁকা: অন্তত ${MIN_ANSWERS}টি প্রশ্নের উত্তর দিন (এখন ${answered}টি)`);
      return { errors, cleaned };
    }

    function splitMulti(str, opts) {
      let rest = nfc(str); const hit = [];
      [...opts].sort((a, b) => b.length - a.length).forEach(o => { if (rest.includes(o)) { hit.push(o); rest = rest.split(o).join('|'); } });
      const left = rest.replace(/[|,;\s]+/g, '');
      return { values: opts.filter(o => hit.includes(o)), leftover: left.length > 0 };
    }
    // Builds a clean record from untrusted data (Excel row or JSON): only schema-valid values survive
    function sanitizeRecord(kind, raw) {
      const rec = { type: kind }; let dropped = 0;
      rec.id = safeId(raw.id) || newId(kind);
      rec.formNo = normCode(raw.formNo); rec.instCode = normCode(raw.instCode);
      rec.date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? raw.date : '';
      { const cm = fixMember(raw.collectorMember); rec.collectorMember = TEAM.includes(cm) ? cm : ''; }
      rec.collectorName = nfc(raw.collectorName).slice(0, 80);
      rec.division = nfc(raw.division || '').trim().slice(0, 40);
      rec.district = nfc(raw.district || '').trim().slice(0, 40);
      if (rec.district && !rec.division && typeof BDGeo !== 'undefined') rec.division = BDGeo.divisionOf(rec.district);
      flatFields(kind).forEach(f => {
        let v = raw[f.k];
        if (v === undefined || v === null || v === '') return;
        if (f.t === 'text' || f.t === 'textarea') rec[f.k] = nfc(v).slice(0, 4000);
        else if (f.t === 'number') { const n = num(v); if (isNaN(n)) dropped++; else rec[f.k] = String(n); }
        else if (f.t === 'checkbox') {
          const arr = Array.isArray(v) ? v.map(nfc) : null;
          const r = arr ? { values: arr.filter(x => f.o.includes(x)), leftover: arr.some(x => !f.o.includes(x)) } : splitMulti(v, f.o);
          if (r.leftover) dropped++;
          if (r.values.length) rec[f.k] = r.values;
        } else { const s = nfc(v).trim(); if (f.o.includes(s)) rec[f.k] = s; else dropped++; }
        if (f.other && raw[f.k + '_other']) rec[f.k + '_other'] = nfc(raw[f.k + '_other']).slice(0, 500);
      });
      rec.isDemo = raw.isDemo === true || raw.isDemo === 'হ্যাঁ';
      rec._ts = (raw._ts && !isNaN(Date.parse(raw._ts))) ? new Date(raw._ts).toISOString() : new Date().toISOString();
      return { rec, dropped };
    }

    const TEAM = ['Kobir', 'Alamin', 'Jahid', 'Mithun', 'Nur Jahan', 'Maiesha'];
    const fixMember = (v) => (v === 'Nuri' ? 'Nur Jahan' : v);   // পুরনো ডাটার নাম নতুন নামে বদলায়

    // Per-operator serial number ranges (1000-number block per operator for both S and T series)
    const SERIAL_RANGES = {
      'Alamin':    { start: 1000, end: 1999 },
      'Kobir':     { start: 2000, end: 2999 },
      'Jahid':     { start: 3000, end: 3999 },
      'Mithun':    { start: 4000, end: 4999 },
      'Nur Jahan': { start: 5000, end: 5999 },
      'Maiesha':   { start: 6000, end: 6999 }
    };
    const serialPrefixOf = (kind) => kind === 'student' ? 'S' : 'T';
    const serialRangeOf = (member) => SERIAL_RANGES[fixMember(member)] || null;
    const formatSerialRange = (kind, member) => {
      const r = serialRangeOf(member);
      if (!r) return '';
      const p = serialPrefixOf(kind);
      return `${p}-${r.start}–${p}-${r.end}`;
    };
    function parseSerialNum(kind, formNo) {
      const p = serialPrefixOf(kind);
      const m = normCode(formNo).match(new RegExp(`^${p}-(\\d+)$`));
      return m ? Number(m[1]) : NaN;
    }
    let serialHwms = null;
    function loadSerialHwms() {
      if (serialHwms) return serialHwms;
      serialHwms = {};
      try {
        const raw = localStorage.getItem(LS_SERIAL_HWM);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            Object.keys(parsed).forEach(k => {
              const n = Number(parsed[k]);
              if (isFinite(n) && n >= 0) serialHwms[k] = n;
            });
          }
        }
      } catch (e) {}
      return serialHwms;
    }
    function saveSerialHwms() {
      try { localStorage.setItem(LS_SERIAL_HWM, JSON.stringify(loadSerialHwms())); } catch (e) {}
    }
    function bumpSerialHwm(kind, member, formNoOrNum) {
      const m = fixMember(member);
      const range = serialRangeOf(m);
      if (!range) return;
      const n = typeof formNoOrNum === 'number' ? formNoOrNum : parseSerialNum(kind, formNoOrNum);
      if (!isFinite(n) || n < range.start || n > range.end) return;
      const hwms = loadSerialHwms();
      const key = `${kind}|${m}`;
      if (!hwms[key] || n > hwms[key]) { hwms[key] = n; saveSerialHwms(); }
    }
    function mergeRemoteSerialHwms(remoteMap) {
      if (!remoteMap || typeof remoteMap !== 'object') return false;
      const hwms = loadSerialHwms();
      let changed = false;
      Object.keys(remoteMap).forEach(k => {
        const n = Number(remoteMap[k]);
        if (isFinite(n) && n > (hwms[k] || 0)) { hwms[k] = n; changed = true; }
      });
      if (changed) {
        saveSerialHwms();
        refreshAutoSerialUI();
      }
      return changed;
    }
    function maxUsedSerial(kind, member) {
      const m = fixMember(member);
      const range = serialRangeOf(m);
      if (!range) return 0;
      const hwms = loadSerialHwms();
      let maxN = hwms[`${kind}|${m}`] || 0;
      const list = kind === 'student' ? (typeof studentData !== 'undefined' ? studentData : []) : (typeof teacherData !== 'undefined' ? teacherData : []);
      for (const r of list) {
        if (!r || r.isDemo) continue;
        const n = parseSerialNum(kind, r.formNo);
        if (isFinite(n) && n >= range.start && n <= range.end && n > maxN) maxN = n;
      }
      return maxN;
    }
    function nextSerialFor(kind, member) {
      const m = fixMember(member);
      const range = serialRangeOf(m);
      if (!range) return '';
      const maxN = maxUsedSerial(kind, m);
      const next = maxN >= range.start ? maxN + 1 : range.start;
      if (next > range.end) return '';
      return `${serialPrefixOf(kind)}-${next}`;
    }
    function allocateLocalSerial(kind, member) {
      const m = fixMember(member);
      const range = serialRangeOf(m);
      if (!range) return '';
      const list = kind === 'student' ? studentData : teacherData;
      const used = new Set();
      for (const r of list) {
        if (!r || r.isDemo) continue;
        used.add(normCode(r.formNo));
      }
      const p = serialPrefixOf(kind);
      let n = Math.max(range.start, maxUsedSerial(kind, m) + 1);
      while (n <= range.end && used.has(`${p}-${n}`)) n++;
      if (n > range.end) return '';
      bumpSerialHwm(kind, m, n);
      return `${p}-${n}`;
    }
    function refreshAutoSerialUI() {
      ['student', 'teacher'].forEach(kind => {
        if (typeof editTarget !== 'undefined' && editTarget[kind]) return;
        const inp = document.getElementById(`track-${kind}-formNo`);
        const hintEl = document.getElementById(`track-${kind}-serial-hint`);
        if (!inp) return;
        const obj = getDraftObj(kind);
        const mem = fixMember(obj.collectorMember || '');
        const serial = mem ? nextSerialFor(kind, mem) : '';
        inp.value = serial;
        if (hintEl) {
          hintEl.textContent = mem
            ? (serial ? `অটো রেঞ্জ: ${formatSerialRange(kind, mem)}` : `⚠️ রেঞ্জ শেষ (${formatSerialRange(kind, mem)})`)
            : 'মেম্বার সিলেক্ট করলে সিরিয়াল বসবে';
        }
      });
    }
    const SUBJECTS = ['বাংলা', 'ইংরেজি', 'গণিত', 'উচ্চতর গণিত', 'পদার্থবিজ্ঞান', 'রসায়ন', 'জীববিজ্ঞান', 'আইসিটি', 'আরবি', 'কুরআন মাজিদ ও তাজভিদ', 'হাদিস', 'আকাইদ ও ফিকহ'];
    const LIKERT = ['সম্পূর্ণ একমত', 'একমত', 'নিরপেক্ষ', 'দ্বিমত', 'সম্পূর্ণ দ্বিমত'];
    const EDU_PARENT = ['প্রাতিষ্ঠানিক শিক্ষা নেই', 'প্রাথমিক (৫ম শ্রেণি)', '৮ম শ্রেণি (JSC বা JDC)', 'মাধ্যমিক (SSC বা দাখিল)', 'উচ্চমাধ্যমিক (HSC বা আলিম)', 'স্নাতক (ডিগ্রি, অনার্স বা ফাজিল)', 'স্নাতকোত্তর (মাস্টার্স বা কামিল)', 'কওমি মাদ্রাসা শিক্ষা', 'জানি না'];
    const AREAS = ['শহর', 'উপজেলা', 'গ্রাম', 'চর অঞ্চল', 'হাওর বা পাহাড়ি অঞ্চল'];
    const INCOMES = ['১০,০০০ টাকার কম', '১০,০০০ থেকে ২০,০০০ টাকা', '২০,০০১ থেকে ৩০,০০০ টাকা', '৩০,০০১ থেকে ৪০,০০০ টাকা', '৪০,০০১ থেকে ৫০,০০০ টাকা', '৫০,০০০ টাকার বেশি', 'জানি না'];

    const STUDENT_SCHEMA = [
      { id: 'k', title: 'ক. সম্মতি ও ট্র্যাকিং', fields: [
        { k: 's_consent', l: 'অংশগ্রহণে সম্মতি *', t: 'radio', o: ['হ্যাঁ', 'না'], req: true }
      ]},
      { id: 'kh', title: 'খ. সাধারণ তথ্য (১–১০)', fields: [
        { k: 's_q1', l: '১. লিঙ্গ', t: 'radio', o: ['ছেলে', 'মেয়ে', 'অন্যান্য'] },
        { k: 's_q2', l: '২. বয়স (বছর)', t: 'number', min: 10, max: 25 },
        { k: 's_q3', l: '৩. শ্রেণি', t: 'radio', o: ['৯ম', '১০ম', 'একাদশ', 'দ্বাদশ'] },
        { k: 's_q4', l: '৪. বিভাগ বা গ্রুপ', t: 'radio', o: ['বিজ্ঞান', 'মানবিক', 'ব্যবসায় শিক্ষা', 'অন্যান্য'], other: true },
        { k: 's_q5', l: '৫. প্রতিষ্ঠানটি কোথায়', t: 'radio', o: AREAS },
        { k: 's_q6_gpa', l: '৬. সর্বশেষ পরীক্ষার GPA (0–5)', t: 'number', step: '0.01', min: 0, max: 5 },
        { k: 's_q6_status', l: '৬(ক). ফলাফলের অবস্থা', t: 'radio', o: ['পাস', 'ফেল'], hint: 'উত্তর "পাস" হলে ৬(খ) নিজে থেকেই লুকিয়ে যাবে' },
        { k: 's_q6_fail_sub', l: '৬(খ). ফেল করা বিষয় (যদি থাকে)', t: 'text' },
        { k: 's_q7', l: '৭. আপনি কোথায় থাকেন?', t: 'radio', o: ['পরিবারের সঙ্গে', 'মাদ্রাসার হোস্টেল বা লিল্লাহ বোর্ডিং', 'আত্মীয়ের বাসায়', 'মেসে', 'অন্যান্য'], other: true },
        { k: 's_q8', l: '৮. বাসা থেকে মাদ্রাসায় যেতে সময়', t: 'radio', o: ['১৫ মিনিটের কম', '১৫ থেকে ৩০ মিনিট', '৩০ মিনিট থেকে ১ ঘণ্টা', '১ ঘণ্টার বেশি'] },
        { k: 's_q9', l: '৯. মাদ্রাসায় ভর্তির কারণ', t: 'checkbox', o: ['ধর্মীয় শিক্ষার প্রতি আগ্রহ', 'পরিবারের সিদ্ধান্ত', 'কম খরচ বা উপবৃত্তি', 'কাছাকাছি অন্য প্রতিষ্ঠান না থাকা', 'স্কুলে ভর্তির সুযোগ না পাওয়া', 'অন্যান্য'], other: true },
        { k: 's_q10', l: '১০. আপনি কি উপবৃত্তি পান?', t: 'radio', o: ['হ্যাঁ', 'না', 'জানি না'] }
      ]},
      { id: 'g', title: 'গ. পড়াশোনা ও খাদ্যাভ্যাস (১১–২২)', fields: [
        { k: 's_q11', l: '১১. নির্দিষ্ট সময়সূচি আছে কি?', t: 'radio', o: ['হ্যাঁ', 'না'] },
        { k: 's_q12', l: '১২. মাদ্রাসার বাইরে দৈনিক পড়াশোনা', t: 'radio', o: ['১ ঘণ্টার কম', '১ থেকে ২ ঘণ্টার কম', '২ থেকে ৩ ঘণ্টার কম', '৩ থেকে ৪ ঘণ্টার কম', '৪ থেকে ৫ ঘণ্টার কম', '৫ ঘণ্টা বা তার বেশি'] },
        { k: 's_q13', l: '১৩. কখন বেশি পড়াশোনা করেন?', t: 'radio', o: ['পরীক্ষার আগে বেশি পড়াশোনা করি', 'সারা বছর নিয়মিত পড়াশোনা করি', 'অনিয়মিতভাবে পড়াশোনা করি'] },
        { k: 's_q14', l: '১৪. দৈনিক মোবাইল/ডিভাইস ব্যবহার', t: 'radio', o: ['১ ঘণ্টার কম', '১ থেকে ৩ ঘণ্টার কম', '৩ থেকে ৫ ঘণ্টার কম', '৫ ঘণ্টা বা তার বেশি', 'মোবাইল ফোন ব্যবহার করি না'] },
        { k: 's_q15', l: '১৫. মোবাইল ব্যবহারের প্রধান খাত', t: 'checkbox', o: ['অনলাইন পড়াশোনা ও শিক্ষামূলক ভিডিও দেখা', 'TikTok', 'YouTube-এ বিনোদনমূলক ভিডিও দেখা', 'Facebook ব্যবহার', 'অনলাইন গেমস খেলা', 'অন্যান্য'], other: true },
        { k: 's_q16', l: '১৬. প্রাইভেট টিউশন বা কোচিংয়ে পড়েন?', t: 'radio', o: ['না', '১ থেকে ২টি বিষয়ে', '৩টি বা তার বেশি বিষয়ে'], hint: 'উত্তর "না" হলে ১৭ নং প্রশ্ন নিজে থেকেই লুকিয়ে যাবে' },
        { k: 's_q17', l: '১৭. কার কাছে পড়েন?', t: 'checkbox', o: ['নিজ মাদ্রাসার শিক্ষকের কাছে', 'বাইরের শিক্ষকের কাছে', 'কোচিং সেন্টারে'] },
        { k: 's_q18', l: '১৮. গাইড/নোট বই নির্ভরতা', t: 'radio', o: ['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করি না'] },
        { k: 's_q19', l: '১৯. গত ৩ মাসে ক্লাসে উপস্থিতি', t: 'radio', o: ['৯০% বা তার বেশি', '৭৫ থেকে ৮৯%', '৫০ থেকে ৭৪%', '৫০%-এর কম'] },
        { k: 's_q20', l: '২০. ক্লাস মিস করার প্রধান কারণ', t: 'checkbox', o: ['অসুস্থতা', 'পারিবারিক কাজ', 'আর্থিক সমস্যা', 'যাতায়াত সমস্যা', 'বন্যা বা খারাপ আবহাওয়া', 'পড়ায় আগ্রহ কম', 'ক্লাস মিস করি না', 'অন্যান্য'], other: true },
        { k: 's_q21', l: '২১. প্রতিদিন তিন বেলা পুষ্টিকর খাবার', t: 'radio', o: ['প্রতিদিন', 'অধিকাংশ দিন', 'মাঝে মাঝে', 'নিয়মিত নয়'] },
        { k: 's_q22', l: '২২. প্রতিদিনের খাদ্যতালিকা', t: 'checkbox', o: ['ভাত ও রুটি', 'সবজি', 'মাছ', 'মাংস', 'ডিম', 'দুধ', 'ফলমূল', 'ডাল', 'অন্যান্য'], other: true }
      ]},
      { id: 'gh', title: 'ঘ. বিষয়ভিত্তিক সমস্যা (২৩–২৯)', fields: [
        { k: 's_q23', l: '২৩. সবচেয়ে কঠিন বিষয়সমূহ (সর্বোচ্চ ৪টি)', t: 'checkbox', o: [...SUBJECTS, 'অন্যান্য'], max: 4, other: true },
        { k: 's_q24', l: '২৪. কঠিন বিষয়ে সমস্যার ধরন', t: 'checkbox', o: ['মৌলিক ধারণা বুঝি না', 'শিক্ষককে প্রশ্ন করতে সংকোচ', 'অনুশীলন কম', 'ভাষা বুঝতে সমস্যা', 'সময় কম', 'পরীক্ষার ভয়', 'অন্যান্য'], other: true },
        { k: 's_q25', l: '২৫. শিক্ষকরা সহজভাবে বুঝিয়ে দেন?', t: 'radio', o: ['প্রায় সবসময়', 'মাঝে মাঝে', 'খুব কম', 'না'] },
        { k: 's_q26', l: '২৬. ক্লাসে প্রশ্ন ও আলোচনার সুযোগ', t: 'radio', o: ['প্রায় সবসময়', 'মাঝে মাঝে', 'খুব কম', 'না'] },
        { k: 's_q27', l: '২৭. দুর্বলদের অতিরিক্ত ক্লাস ব্যবস্থা', t: 'radio', o: ['নিয়মিত রয়েছে', 'মাঝে মাঝে হয়', 'নেই', 'এ বিষয়ে আমার জানা নেই'] },
        { k: 's_q28', l: '২৮. কোন ধরনের প্রশ্নে বেশি সমস্যা', t: 'checkbox', o: ['বহুনির্বাচনি (MCQ)', 'সংক্ষিপ্ত প্রশ্ন', 'সৃজনশীল বা বর্ণনামূলক প্রশ্ন', 'অনুবাদ বা ব্যাকরণ', 'ব্যবহারিক বা প্রায়োগিক প্রশ্ন', 'গাণিতিক সমস্যা সমাধান', 'সব ধরনের প্রশ্নেই সমস্যা হয়', 'নির্দিষ্ট কোনো সমস্যা নেই'] },
        { k: 's_q29', l: '২৯. নির্ধারিত সময়ে সব উত্তর শেষ', t: 'radio', o: ['সবসময় পারি', 'মাঝে মাঝে পারি', 'সাধারণত পারি না'] }
      ]},
      { id: 'ng', title: 'ঙ. পরিবার ও আয় (৩০–৩৯)', fields: [
        { k: 's_q30', l: '৩০. বাবার সর্বোচ্চ শিক্ষাগত যোগ্যতা', t: 'select', o: EDU_PARENT },
        { k: 's_q31', l: '৩১. মায়ের সর্বোচ্চ শিক্ষাগত যোগ্যতা', t: 'select', o: EDU_PARENT },
        { k: 's_q32', l: '৩২. বাবার পেশা', t: 'select', o: ['কৃষিকাজ', 'ব্যবসা', 'শিক্ষক', 'সরকারি চাকরি', 'বেসরকারি চাকরি', 'দিনমজুরি', 'প্রবাসী', 'ইমাম, মুয়াজ্জিন বা ধর্মীয় পেশা', 'রিকশা, ভ্যান বা যানবাহন চালক', 'বেকার', 'বাবা জীবিত নেই', 'অন্যান্য'], other: true },
        { k: 's_q33', l: '৩৩. মায়ের পেশা', t: 'select', o: ['গৃহিণী', 'শিক্ষিকা', 'সরকারি চাকরি', 'বেসরকারি চাকরি', 'কৃষিকাজ বা দিনমজুরি', 'পোশাক কারখানার শ্রমিক', 'প্রবাসী', 'মা জীবিত নেই', 'অন্যান্য'], other: true },
        { k: 's_q34', l: '৩৪. পরিবারের মাসিক মোট আয়', t: 'radio', o: INCOMES },
        { k: 's_q35_total', l: '৩৫(ক). পরিবারের মোট সদস্য', t: 'number', min: 1 },
        { k: 's_q35_sib', l: '৩৫(খ). ভাইবোনের সংখ্যা', t: 'number', min: 0 },
        { k: 's_q36', l: '৩৬. পরিবারের উৎসাহ', t: 'radio', o: ['বেশি', 'মাঝারি', 'কম', 'নেই'] },
        { k: 's_q37', l: '৩৭. ফলাফল নিয়ে পরিবারের চাপ', t: 'radio', o: ['অত্যন্ত বেশি', 'বেশি', 'মাঝারি', 'কম', 'কোনো চাপ নেই'] },
        { k: 's_q38', l: '৩৮. শিক্ষাসামগ্রীতে আর্থিক সমস্যা', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'না'] },
        { k: 's_q39', l: '৩৯. পড়াশোনার পাশাপাশি কাজ/দায়িত্ব', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'না'] }
      ]},
      { id: 'ch', title: 'চ. অভিভাবক তদারকি (৪০–৪৪)', fields: [
        { k: 's_q40', l: '৪০. প্রধান অভিভাবক', t: 'radio', o: ['বাবা', 'মা', 'বড় ভাই বা বোন', 'দাদা, দাদি, নানা বা নানি', 'অন্য আত্মীয়', 'অন্যান্য'], other: true },
        { k: 's_q41', l: '৪১. শিক্ষকদের সঙ্গে যোগাযোগ', t: 'radio', o: ['সর্বদা', 'অধিকাংশ সময়', 'মাঝে মাঝে', 'খুব কম', 'কখনোই না'] },
        { k: 's_q42', l: '৪২. অভিভাবক সভায় অংশগ্রহণ', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'কখনোই না', 'মাদ্রাসায় অভিভাবক সভা হয় না', 'জানি না'] },
        { k: 's_q43', l: '৪৩. বাসায় কে সাহায্য করেন?', t: 'checkbox', o: ['বাবা বা মা', 'ভাই বা বোন', 'অন্য আত্মীয়', 'প্রাইভেট শিক্ষক', 'কেউ সাহায্য করেন না'] },
        { k: 's_q44', l: '৪৪. কোন স্তর পর্যন্ত পড়াতে চান?', t: 'radio', o: ['দাখিল পর্যন্ত', 'আলিম বা এইচএসসি পর্যন্ত', 'স্নাতক বা ফাজিল পর্যন্ত', 'স্নাতকোত্তর বা কামিল পর্যন্ত', 'জানি না'] }
      ]},
      { id: 'chh', title: 'ছ. পরিবেশ ও ব্যবস্থা (৪৫–৬২)', fields: [
        { k: 's_q45', l: '৪৫. শ্রেণিকক্ষের পরিবেশ সহায়ক?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 's_q46', l: '৪৬. শিক্ষকরা নিয়মিত ও সময়মতো পড়ান?', t: 'radio', o: ['হ্যাঁ', 'না', 'মাঝে মাঝে'] },
        { k: 's_q47', l: '৪৭. দুর্বল শিক্ষার্থীদের অতিরিক্ত সময়?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 's_q48', l: '৪৮. প্রাইভেট পড়ার জন্য চাপ দেন?', t: 'radio', o: ['হ্যাঁ', 'মাঝে মাঝে', 'না'] },
        { k: 's_q49', l: '৪৯. ভালো ফলে প্রশংসা বা পুরস্কার?', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'কখনোই না'] },
        { k: 's_q50', l: '৫০. পাঠ্যক্রমের পরিবর্তনে প্রভাব?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 's_q51', l: '৫১. উচ্চশিক্ষার দিকনির্দেশনা', t: 'radio', o: ['পর্যাপ্ত তথ্য ও দিকনির্দেশনা পাই এবং সুস্পষ্ট পরিকল্পনা রয়েছে', 'পর্যাপ্ত তথ্য ও দিকনির্দেশনা পাই না, তবে নিজের উদ্যোগে পরিকল্পনা করেছি', 'তথ্য ও দিকনির্দেশনা পাই, তবে পরিকল্পনা এখনও চূড়ান্ত নয়', 'পর্যাপ্ত তথ্য ও দিকনির্দেশনা পাই না এবং ভবিষ্যৎ পরিকল্পনাও নেই'] },
        { k: 's_q52', l: '৫২. ক্যারিয়ার গাইডলাইন আয়োজন', t: 'radio', o: ['হ্যাঁ', 'না', 'মাঝে মাঝে'] },
        { k: 's_q53', l: '৫৩. সহশিক্ষা কার্যক্রমের সুযোগ', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'কখনোই না'] },
        { k: 's_q54', l: '৫৪. মাল্টিমিডিয়া ও ডিজিটাল সামগ্রী', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 's_q55', l: '৫৫. ইন্টারনেটের কোন রিসোর্স ব্যবহার করেন', t: 'checkbox', o: ['YouTube-এর শিক্ষামূলক ভিডিও ও টিউটোরিয়াল', 'Google Search-এর মাধ্যমে বিভিন্ন তথ্য ও শিক্ষাসামগ্রী', 'অনলাইন ক্লাস ও লাইভ লেকচার', 'AI Tools (যেমন ChatGPT, Gemini)', 'শিক্ষামূলক মোবাইল অ্যাপ', 'ইন্টারনেট ব্যবহার করি না', 'অন্যান্য'], other: true },
        { k: 's_q56', l: '৫৬. কমিটি নিয়মিত ফলাফল পর্যালোচনা করে?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে', 'জানি না'] },
        { k: 's_q57', l: '৫৭. কমিটি উন্নয়নে পদক্ষেপ নেয়?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে', 'জানি না'] },
        { k: 's_q58', l: '৫৮. কী ধরনের পদক্ষেপ গ্রহণ করে?', t: 'textarea' },
        { k: 's_q59', l: '৫৯. প্রতিষ্ঠান প্রধানের পর্যবেক্ষণ', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 's_q60_sci', l: '৬০(ক). বিজ্ঞানাগার সুবিধা', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে', 'এই সুবিধা নেই'] },
        { k: 's_q60_comp', l: '৬০(খ). কম্পিউটার ল্যাব সুবিধা', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে', 'এই সুবিধা নেই'] },
        { k: 's_q60_lib', l: '৬০(গ). লাইব্রেরি সুবিধা', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে', 'এই সুবিধা নেই'] },
        { k: 's_q61', l: '৬১. ল্যাব/লাইব্রেরি থাকলে ফল উন্নত হবে?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে', 'জানি না'] },
        { k: 's_q62', l: '৬২. কোন বিষয়ে দক্ষ শিক্ষক নেই', t: 'checkbox', o: [...SUBJECTS, 'সব বিষয়ের পর্যাপ্ত দক্ষ ও প্রশিক্ষণপ্রাপ্ত শিক্ষক রয়েছেন', 'অন্যান্য'], other: true }
      ]},
      { id: 'j_jh', title: 'জ–ঝ. কারিকুলাম ও অনুপাত (৬৩–৭৩)', fields: [
        { k: 's_q63', l: '৬৩. যৌথ পাঠ্যভার অতিরিক্ত চাপ তৈরি করে?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 's_q64', l: '৬৪. সময়ে সিলেবাস শেষ করা কঠিন?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 's_q65', l: '৬৫. শ্রেণিকক্ষের সংখ্যা পর্যাপ্ত?', t: 'radio', o: ['পর্যাপ্ত', 'মোটামুটি পর্যাপ্ত', 'অপর্যাপ্ত'] },
        { k: 's_q66', l: '৬৬. ভবন ও অবকাঠামো নিয়ে সন্তুষ্ট?', t: 'radio', o: ['সন্তুষ্ট', 'আংশিক সন্তুষ্ট', 'অসন্তুষ্ট'] },
        { k: 's_q67', l: '৬৭. ছাত্রীদের আলাদা শৌচাগার আছে?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে', 'জানি না'] },
        { k: 's_q68', l: '৬৮. নিয়মিত বিদ্যুৎ সরবরাহ', t: 'radio', o: ['সবসময়', 'অধিকাংশ সময়', 'মাঝে মাঝে', 'প্রায়ই বিদ্যুৎ থাকে না'] },
        { k: 's_q69', l: '৬৯. বিকল্প বিদ্যুৎ ব্যবস্থা', t: 'checkbox', o: ['জেনারেটর', 'IPS', 'সৌরবিদ্যুৎ (Solar)', 'কোনো বিকল্প ব্যবস্থা নেই'] },
        { k: 's_q70', l: '৭০. বিদ্যুৎ বিভ্রাটে মনোযোগ ব্যাহত হয়?', t: 'radio', o: ['প্রায়ই', 'মাঝে মাঝে', 'খুব কম', 'কখনোই না'] },
        { k: 's_q71', l: '৭১. শ্রেণিতে মোট শিক্ষার্থী', t: 'radio', o: ['২০ জনের কম', '২০ থেকে ৪০ জন', '৪১ থেকে ৬০ জন', '৬০ জনের বেশি', 'জানি না'] },
        { k: 's_q72', l: '৭২. শিক্ষার্থীর তুলনায় শিক্ষকের সংখ্যা', t: 'radio', o: ['পর্যাপ্ত', 'মোটামুটি পর্যাপ্ত', 'অপর্যাপ্ত', 'জানি না'] },
        { k: 's_q73', l: '৭৩. প্রত্যেকের প্রতি আলাদা মনোযোগ সম্ভব?', t: 'radio', o: ['হ্যাঁ', 'মাঝে মাঝে', 'খুব কম', 'না'] }
      ]},
      { id: 'ny', title: 'ঞ. AI ব্যবহার (৭৪–৮৫)', fields: [
        { k: 's_q74', l: '৭৪. পড়াশোনায় AI টুল ব্যবহার', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'এক বা দুবার', 'কখনো না'], hint: 'উত্তর "কখনো না" হলে ৭৫–৮৫ নং প্রশ্ন নিজে থেকেই লুকিয়ে যাবে' },
        { k: 's_q75', l: '৭৫. কোন কাজে AI ব্যবহার করেন', t: 'checkbox', o: ['কঠিন বিষয় বুঝতে', 'বাড়ির কাজ বা অ্যাসাইনমেন্ট লিখতে', 'গণিতের সমাধান পেতে', 'ইংরেজি অনুবাদ বা ব্যাকরণ শিখতে', 'আরবি অনুবাদ বা অর্থ বুঝতে', 'পরীক্ষার প্রস্তুতির জন্য প্রশ্ন ও উত্তর তৈরি করতে', 'রচনা বা অনুচ্ছেদ লিখতে', 'অন্যান্য'], other: true },
        { k: 's_q76', l: '৭৬. AI উত্তর বই/শিক্ষকের সাথে মিলিয়ে দেখেন?', t: 'radio', o: ['সবসময়', 'মাঝে মাঝে', 'কখনো না'] },
        { k: 's_q77', l: '৭৭. না বুঝে সরাসরি খাতায় লিখে দেন?', t: 'radio', o: ['প্রায়ই', 'মাঝে মাঝে', 'কখনো না'] },
        { k: 's_q78', l: '৭৮. পড়া বুঝতে কতটা সুবিধা হয়েছে?', t: 'radio', o: ['অনেক', 'কিছুটা', 'তেমন না', 'বলতে পারছি না'] },
        { k: 's_q79', l: '৭৯. গাইড বইয়ের ওপর নির্ভরতা', t: 'radio', o: ['অনেক কমেছে', 'কিছুটা কমেছে', 'একই আছে', 'বেড়েছে'] },
        { k: 's_q80', l: '৮০. পরীক্ষার ফলাফলে পরিবর্তন', t: 'radio', o: ['উন্নতি হয়েছে', 'কোনো পরিবর্তন হয়নি', 'খারাপ হয়েছে', 'বলতে পারছি না'] },
        { k: 's_q81', l: '৮১. AI ব্যবহারে প্রধান বাধা', t: 'checkbox', o: ['ইন্টারনেট বা ডিভাইস নেই', 'কীভাবে ব্যবহার করতে হয় জানি না', 'ইংরেজিতে প্রশ্ন লিখতে সমস্যা', 'ভুল উত্তর পাই', 'শিক্ষক বা অভিভাবক নিষেধ করেন', 'কোনো সমস্যা নেই'] },
        { k: 's_q82', l: '৮২. শিক্ষকরা ক্লাসে AI ব্যবহার করেন?', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'না', 'জানি না'] },
        { k: 's_q83', l: '৮৩. পরীক্ষায় AI অসদুপায় দেখেছেন?', t: 'radio', o: ['প্রায়ই', 'মাঝে মাঝে', 'কখনো না'] },
        { k: 's_q84', l: '৮৪. নিজে চিন্তা করার অভ্যাস কমে?', t: 'radio', o: ['হ্যাঁ', 'আংশিকভাবে', 'না', 'বলতে পারছি না'] },
        { k: 's_q85', l: '৮৫. AI-এর সঠিক ব্যবহার শেখানো দরকার?', t: 'radio', o: ['হ্যাঁ', 'না', 'বলতে পারছি না'] }
      ]},
      { id: 't_th_d', title: 'ট–ঢ. পরিকল্পনা ও পরামর্শ (৮৬–৯২)', fields: [
        { k: 's_q86', l: '৮৬. দাখিল/আলিমের পর ভবিষ্যৎ পরিকল্পনা', t: 'checkbox', o: ['মাদ্রাসায় উচ্চশিক্ষা (আলিম, ফাজিল বা কামিল)', 'কলেজ বা বিশ্ববিদ্যালয়ে উচ্চশিক্ষা', 'কারিগরি শিক্ষা বা ডিপ্লোমা', 'চাকরি বা আয়মূলক কাজ', 'ধর্মীয় পেশা (ইমাম, খতিব বা শিক্ষকতা)', 'বিদেশে যাওয়া', 'এখনো ঠিক করিনি'] },
        { k: 's_q87', l: '৮৭. সহপাঠীদের কেউ ঝরে পড়েছে?', t: 'radio', o: ['হ্যাঁ, অনেকে', 'হ্যাঁ, কয়েকজন', 'না', 'জানি না'], hint: 'উত্তর "না" হলে ৮৮ নং প্রশ্ন নিজে থেকেই লুকিয়ে যাবে' },
        { k: 's_q88', l: '৮৮. ঝরে পড়ার প্রধান কারণ', t: 'checkbox', o: ['বাল্যবিবাহ', 'আর্থিক অসচ্ছলতা', 'কাজে যোগ দেওয়া', 'পড়াশোনায় অনাগ্রহ', 'পরীক্ষায় ফেলের ভয় বা ফেল করা', 'অন্যান্য'], other: true },
        { k: 's_q89_k', l: '৮৯(ক). ইংরেজি, গণিত, বিজ্ঞান ও আইসিটিতে আলাদা যোগ্য শিক্ষক দরকার', t: 'radio', o: LIKERT },
        { k: 's_q89_kh', l: '৮৯(খ). ধর্মীয় ও সাধারণ বিষয়ের ভারসাম্য ঠিক আছে', t: 'radio', o: LIKERT },
        { k: 's_q89_g', l: '৮৯(গ). দাখিলে বিষয় ও নম্বরের চাপ কমানো দরকার', t: 'radio', o: LIKERT },
        { k: 's_q89_gh', l: '৮৯(ঘ). আরবি বোঝা ও ব্যবহারের পাঠদান পদ্ধতি বদলানো দরকার', t: 'radio', o: LIKERT },
        { k: 's_q89_ng', l: '৮৯(ঙ). কম্পিউটার ও কারিগরি দক্ষতা শেখানোর ব্যবস্থা দরকার', t: 'radio', o: LIKERT },
        { k: 's_q89_ch', l: '৮৯(চ). নিয়মিত ক্যারিয়ার পরামর্শ ও উচ্চশিক্ষার দিকনির্দেশনা দরকার', t: 'radio', o: LIKERT },
        { k: 's_q89_chh', l: '৮৯(ছ). উচ্চশিক্ষা ও চাকরিতে মাদ্রাসা শিক্ষার্থীরা পিছিয়ে থাকে', t: 'radio', o: LIKERT },
        { k: 's_q89_jh', l: '৮৯(জ). সমাজে নেতিবাচক ধারণা পড়ার আগ্রহ কমায়', t: 'radio', o: LIKERT },
        { k: 's_q90', l: '৯০. পড়াশোনায় সবচেয়ে বড় বাধা', t: 'textarea' },
        { k: 's_q91', l: '৯১. একটি বিষয় পরিবর্তন করতে পারলে কী করতেন?', t: 'textarea' },
        { k: 's_q92_1', l: '৯২(১). ফেল কমানোর পরামর্শ ১', t: 'text' },
        { k: 's_q92_2', l: '৯২(২). ফেল কমানোর পরামর্শ ২', t: 'text' },
        { k: 's_q92_3', l: '৯২(৩). ফেল কমানোর পরামর্শ ৩', t: 'text' },
        { k: 's_other_sug', l: 'ঢ. অন্যান্য পরামর্শ', t: 'textarea' }
      ]}
    ];

    const TEACHER_SCHEMA = [
      { id: 'tk', title: 'ক–খ. সম্মতি ও সাধারণ তথ্য', fields: [
        { k: 't_consent', l: 'অংশগ্রহণে সম্মতি *', t: 'radio', o: ['হ্যাঁ', 'না'], req: true },
        { k: 't_edu', l: 'সাধারণ শিক্ষাগত যোগ্যতা (সর্বোচ্চ)', t: 'radio', o: ['এস.এস.সি. বা দাখিল', 'এইচ.এস.সি. বা আলিম', 'স্নাতক (অনার্স, পাস বা ফাজিল)', 'স্নাতকোত্তর বা কামিল', 'অন্যান্য'], other: true },
        { k: 't_age', l: 'বয়স', t: 'radio', o: ['৩০ বছরের কম', '৩০ থেকে ৩৯ বছর', '৪০ থেকে ৪৯ বছর', '৫০ বছর বা তার বেশি'] },
        { k: 't_gender', l: 'লিঙ্গ', t: 'radio', o: ['পুরুষ', 'নারী', 'অন্যান্য'] },
        { k: 't_designation', l: 'পদবি', t: 'text' },
        { k: 't_exp', l: 'চাকরির অভিজ্ঞতা', t: 'radio', o: ['১ বছরের কম', '১ থেকে ৩ বছর', '৪ থেকে ৯ বছর', '৯ বছরের বেশি'] },
        { k: 't_main_subject', l: 'পাঠদানের মূল বিষয় ও বিভাগ', t: 'text' },
        { k: 't_last_train_year', l: 'সর্বশেষ প্রশিক্ষণের বছর', t: 'text' },
        { k: 't_ict_train', l: 'ICT ব্যবহারে প্রশিক্ষণ', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_subject_match', l: 'স্নাতক/স্নাতকোত্তরে ওই বিষয়ে পড়েছেন?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_prof_deg', l: 'পেশাগত শিক্ষক প্রশিক্ষণ ডিগ্রি', t: 'checkbox', o: ['বিএড', 'এমএড', 'নেই', 'অন্যান্য'], other: true },
        { k: 't_recruit', l: 'নিয়োগের মাধ্যম', t: 'radio', o: ['এনটিআরসিএর সুপারিশে', 'ব্যবস্থাপনা কমিটির মাধ্যমে', 'অন্যান্য'], other: true },
        { k: 't_job_type', l: 'চাকরির ধরন', t: 'radio', o: ['স্থায়ী', 'খণ্ডকালীন বা অতিথি শিক্ষক'] }
      ]},
      { id: 'tg', title: 'গ. দক্ষতা ও পাঠদান (১–২১)', fields: [
        { k: 't_g1', l: 'গ-১. প্রতিষ্ঠান কি এমপিওভুক্ত (MPO)?', t: 'radio', o: ['হ্যাঁ', 'না', 'প্রক্রিয়াধীন'] },
        { k: 't_g2', l: 'গ-২. নিয়মিত ও সময়মতো বেতন-ভাতা', t: 'radio', o: ['সবসময় সময়মতো পান', 'অধিকাংশ সময় সময়মতো পান', 'মাঝে মাঝে বিলম্ব হয়', 'প্রায়ই বিলম্ব হয়', 'কখনোই সময়মতো পান না'] },
        { k: 't_g3', l: 'গ-৩. বেতন দিয়ে পরিবারের প্রয়োজন মেটে?', t: 'radio', o: ['হ্যাঁ', 'আংশিকভাবে', 'না'] },
        { k: 't_g4', l: 'গ-৪. প্রতিষ্ঠানে দৈনিক গড় ক্লাস', t: 'radio', o: ['১ থেকে ৩টি', '৪ থেকে ৫টি', '৬ থেকে ৭টি', '৮ থেকে ৯টি', '১০টির বেশি'] },
        { k: 't_g5', l: 'গ-৫. নিজে দৈনিক গড় ক্লাস', t: 'radio', o: ['১ থেকে ২টি', '৩ থেকে ৪টি', '৫ থেকে ৬টি', '৬টির বেশি'] },
        { k: 't_g6', l: 'গ-৬. ক্লাসে গড় শিক্ষার্থী', t: 'radio', o: ['৩০ জনের কম', '৩০ থেকে ৫০ জন', '৫১ থেকে ৭০ জন', '৭০ জনের বেশি'] },
        { k: 't_g7', l: 'গ-৭. নিয়মিত ক্লাস রুটিন অনুসরণ', t: 'radio', o: ['সবসময়', 'অধিকাংশ সময়', 'মাঝে মাঝে', 'কখনোই নয়'] },
        { k: 't_g8', l: 'গ-৮. শিক্ষকদের সময়মতো উপস্থিতি', t: 'radio', o: ['সবসময়', 'অধিকাংশ সময়', 'মাঝে মাঝে', 'খুব কম'] },
        { k: 't_g9', l: 'গ-৯. পর্যাপ্ত বিষয়ভিত্তিক শিক্ষক আছেন?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_g10', l: 'গ-১০. কোন বিষয়ে শিক্ষক সংকট', t: 'checkbox', o: [...SUBJECTS, 'কোনো বিষয়ে শিক্ষক সংকট নেই', 'অন্যান্য'], other: true },
        { k: 't_g11', l: 'গ-১১. অন্য বিষয়ের শিক্ষক দিয়ে ক্লাস', t: 'radio', o: ['প্রায়ই', 'মাঝে মাঝে', 'না'] },
        { k: 't_g12', l: 'গ-১২. অন্য কোনো পেশায় যুক্ত?', t: 'radio', o: ['হ্যাঁ', 'না'], hint: 'উত্তর "না" হলে গ-১২(ক) নিজে থেকেই লুকিয়ে যাবে' },
        { k: 't_g12_sub', l: 'গ-১২(ক). পেশার ধরন', t: 'checkbox', o: ['ব্যবসা', 'কৃষিকাজ', 'প্রাইভেট টিউশনি', 'অন্যান্য'], other: true },
        { k: 't_g13', l: 'গ-১৩. কোনো প্রশিক্ষণ পেয়েছেন?', t: 'radio', o: ['হ্যাঁ', 'না'], hint: 'উত্তর "না" হলে গ-১৪ থেকে গ-১৬ নিজে থেকেই লুকিয়ে যাবে' },
        { k: 't_g14', l: 'গ-১৪. প্রশিক্ষণের ধরন', t: 'checkbox', o: ['বিষয়ভিত্তিক প্রশিক্ষণ', 'আইসিটি প্রশিক্ষণ', 'মূল্যায়ন ও পরীক্ষা পদ্ধতির প্রশিক্ষণ', 'বিষয়ভিত্তিক পাঠদান পদ্ধতির প্রশিক্ষণ', 'অন্যান্য'], other: true },
        { k: 't_g15', l: 'গ-১৫. মোট কতদিনের প্রশিক্ষণ', t: 'radio', o: ['১ থেকে ৭ দিন', '৮ থেকে ১৫ দিন', '১৬ থেকে ৩০ দিন', '১ মাসের বেশি'] },
        { k: 't_g16', l: 'গ-১৬. প্রশিক্ষণ প্রদানকারী প্রতিষ্ঠান', t: 'checkbox', o: ['বাংলাদেশ মাদ্রাসা শিক্ষক প্রশিক্ষণ ইনস্টিটিউট', 'বেসরকারি প্রশিক্ষণ প্রতিষ্ঠান', 'জেলা শিক্ষা অফিস', 'উপজেলা মাধ্যমিক শিক্ষা অফিস', 'শিক্ষক প্রশিক্ষণ কলেজ', 'অন্যান্য'], other: true },
        { k: 't_g17', l: 'গ-১৭. পাঠ্যক্রম ও মূল্যায়নে প্রস্তুতি', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_g18', l: 'গ-১৮. ভুলের ওপর গঠনমূলক মতামত', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_g19', l: 'গ-১৯. লেসন প্ল্যান তৈরি', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'না'] },
        { k: 't_g20', l: 'গ-২০. পাঠ্যবই প্রাপ্তির সময়', t: 'radio', o: ['জানুয়ারি মাসের মধ্যে', '১ থেকে ৩ মাস দেরিতে', '৩ মাসের বেশি দেরিতে', 'এখনো সব বই পাওয়া যায়নি'] },
        { k: 't_g21', l: 'গ-২১. শিক্ষকতা পেশায় সন্তুষ্টি', t: 'radio', o: ['খুব সন্তুষ্ট', 'সন্তুষ্ট', 'মোটামুটি', 'অসন্তুষ্ট', 'খুব অসন্তুষ্ট'] }
      ]},
      { id: 'tgh', title: 'ঘ. মূল্যায়ন ও সহায়তা (১–১৯)', fields: [
        { k: 't_gh1', l: 'ঘ-১. শিক্ষার্থীরা কোন বিষয়ে বেশি দুর্বল', t: 'checkbox', o: [...SUBJECTS, 'অন্যান্য'], other: true },
        { k: 't_gh2', l: 'ঘ-২. নবম শ্রেণির পূর্ববর্তী শেখার ভিত্তি', t: 'radio', o: ['খুব দুর্বল', 'দুর্বল', 'মাঝারি', 'ভালো', 'খুব ভালো', 'পর্যাপ্ত তথ্য নেই'] },
        { k: 't_gh3', l: 'ঘ-৩. ঘাটতি শনাক্তকরণ পদ্ধতি', t: 'checkbox', o: ['নিয়মিত শ্রেণি পরীক্ষা ও কুইজ', 'বাড়ির কাজ ও শ্রেণিকাজ মূল্যায়ন', 'মৌখিক প্রশ্নোত্তর', 'সাময়িক ও নির্বাচনী পরীক্ষা', 'নিয়মিত মূল্যায়নের ব্যবস্থা নেই'] },
        { k: 't_gh4', l: 'ঘ-৪. দুর্বল শিক্ষার্থীর বিশেষ ব্যবস্থা', t: 'checkbox', o: ['অতিরিক্ত ক্লাস ও বিশেষ পাঠদান', 'অতিরিক্ত অনুশীলন', 'নিয়মিত মূল্যায়ন', 'অভিভাবকদের সঙ্গে যোগাযোগ', 'কোনো বিশেষ ব্যবস্থা নেওয়া হয় না'] },
        { k: 't_gh5', l: 'ঘ-৫. কোন ধরনের প্রশ্নে কম নম্বর পায়', t: 'checkbox', o: ['বহুনির্বাচনি প্রশ্ন (MCQ)', 'সংক্ষিপ্ত প্রশ্ন', 'সৃজনশীল ও বর্ণনামূলক প্রশ্ন', 'অনুবাদ বা ব্যাকরণ', 'গাণিতিক সমস্যা সমাধান', 'ব্যবহারিক প্রশ্ন', 'পর্যাপ্ত তথ্য নেই'] },
        { k: 't_gh6', l: 'ঘ-৬. নম্বর কম পাওয়ার কারণ', t: 'textarea' },
        { k: 't_gh7', l: 'ঘ-৭. সক্রিয় অংশগ্রহণ পদ্ধতি', t: 'checkbox', o: ['প্রশ্নোত্তর ও আলোচনা', 'দলগত কাজ', 'শ্রেণিকাজ ও অনুশীলন', 'নিয়মিত কুইজ ও শ্রেণি পরীক্ষা', 'অন্যান্য'], other: true },
        { k: 't_gh8', l: 'ঘ-৮. ফলাফল বিশ্লেষণে পরিকল্পনা পরিবর্তন', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_gh9', l: 'ঘ-৯. টেস্টে ফেলদের দাখিল সুযোগ', t: 'radio', o: ['হ্যাঁ, সবাইকে', 'শর্তসাপেক্ষে কিছু শিক্ষার্থীকে', 'না', 'পর্যাপ্ত তথ্য নেই'] },
        { k: 't_gh9_sub', l: 'ঘ-৯(ক). সুযোগ দেওয়ার কারণ', t: 'checkbox', o: ['শিক্ষার্থীর সংখ্যা ধরে রাখা', 'অভিভাবকের অনুরোধ বা চাপ', 'ব্যবস্থাপনা কমিটির চাপ', 'শিক্ষার্থীর শিক্ষাজীবন নষ্ট না করা', 'অন্যান্য'], other: true },
        { k: 't_gh10', l: 'ঘ-১০. বার্ষিকে ফেলদের প্রমোশন', t: 'radio', o: ['প্রায় সবসময়', 'মাঝে মাঝে', 'পুনঃপরীক্ষা নিয়ে', 'না'] },
        { k: 't_gh11', l: 'ঘ-১১. অভ্যন্তরীণ প্রশ্নপত্র তৈরি', t: 'checkbox', o: ['বিষয় শিক্ষক নিজে তৈরি করেন', 'সমিতি বা বাজার থেকে কেনা প্রশ্ন', 'গাইড বই থেকে সরাসরি নেওয়া প্রশ্ন', 'অন্যান্য'], other: true },
        { k: 't_gh12', l: 'ঘ-১২. দাখিল মানদণ্ডে খাতা মূল্যায়ন', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_gh13', l: 'ঘ-১৩. টেস্টের তুলনায় দাখিল ফল', t: 'radio', o: ['প্রায় একই রকম', 'কিছুটা খারাপ', 'অনেক খারাপ', 'ভালো', 'পর্যাপ্ত তথ্য নেই'] },
        { k: 't_gh14', l: 'ঘ-১৪. মডেল টেস্ট সংখ্যা', t: 'radio', o: ['নেওয়া হয় না', '১টি', '২ থেকে ৩টি', '৩টির বেশি'] },
        { k: 't_gh15', l: 'ঘ-১৫. টেস্টের আগে সিলেবাস শেষ হয়?', t: 'radio', o: ['হ্যাঁ, সব বিষয়ে', 'কয়েকটি বিষয়ে বাকি থাকে', 'অধিকাংশ বিষয়ে বাকি থাকে'] },
        { k: 't_gh16', l: 'ঘ-১৬. দুর্বল শিক্ষার্থী চিহ্নিতকরণ', t: 'radio', o: ['ষষ্ঠ থেকে অষ্টম শ্রেণিতে', 'নবম শ্রেণির শুরুতে', 'দশম শ্রেণিতে', 'নির্বাচনী পরীক্ষার পর', 'আলাদাভাবে চিহ্নিত করা হয় না'] },
        { k: 't_gh17', l: 'ঘ-১৭. অতিরিক্ত ক্লাসের ফি', t: 'radio', o: ['না, বিনামূল্যে', 'হ্যাঁ, ফি দিতে হয়', 'কিছু ক্ষেত্রে', 'এমন ব্যবস্থা নেই'] },
        { k: 't_gh18', l: 'ঘ-১৮. গাইড বা নোট বই নির্ভরতা', t: 'radio', o: ['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করে না'] },
        { k: 't_gh19', l: 'ঘ-১৯. নির্ধারিত সময়ে সব উত্তর শেষ', t: 'radio', o: ['অধিকাংশ পারে', 'প্রায় অর্ধেক পারে', 'অল্প কয়েকজন পারে', 'পর্যাপ্ত তথ্য নেই'] }
      ]},
      { id: 'tng_ch', title: 'ঙ–চ. পরিচালনা ও পরিবার', fields: [
        { k: 't_ng1', l: 'ঙ-১. ব্যবস্থাপনা কমিটির ভূমিকা', t: 'checkbox', o: ['শিক্ষকদের পাঠদান কার্যক্রম ও উপস্থিতি তদারকি করে', 'শিক্ষার্থীদের উপস্থিতি ও পড়াশোনার অগ্রগতি পর্যবেক্ষণ করে', 'দুর্বল শিক্ষার্থীদের জন্য অতিরিক্ত পাঠদান বা বিশেষ সহায়তার ব্যবস্থা করে', 'পরীক্ষার ফলাফল পর্যালোচনা করে উন্নয়নের উদ্যোগ নেয়', 'অন্যান্য'], other: true },
        { k: 't_ng2', l: 'ঙ-২. সুপার/অধ্যক্ষের সক্রিয়তা', t: 'radio', o: ['অত্যন্ত সক্রিয়', 'মোটামুটি সক্রিয়', 'সীমিতভাবে সক্রিয়', 'কার্যকর ভূমিকা পালন করেন না'] },
        { k: 't_ng3', l: 'ঙ-৩. স্থানীয় রাজনীতি/হস্তক্ষেপের বাধা', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_ng4', l: 'ঙ-৪. কমিটির শিক্ষাগত যোগ্যতা যথেষ্ট?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_ng5', l: 'ঙ-৫. অবকাঠামো নিশ্চিতে কমিটির ভূমিকা', t: 'textarea' },
        { k: 't_ng6', l: 'ঙ-৬. প্রতিষ্ঠান প্রধানের পক্ষপাতিত্ব', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_ng7', l: 'ঙ-৭. গত ১ বছরে পরিদর্শন সংখ্যা', t: 'radio', o: ['একবারও না', '১ বার', '২ থেকে ৩ বার', '৩ বারের বেশি', 'জানি না'] },
        { k: 't_ng8', l: 'ঙ-৮. পরিদর্শনে যা দেখা হয়', t: 'checkbox', o: ['ক্লাসে পাঠদান', 'শিক্ষার্থীদের ফলাফল', 'শিক্ষক ও শিক্ষার্থীর উপস্থিতি', 'শুধু কাগজপত্র ও হিসাব', 'পরিদর্শন হয় না'] },
        { k: 't_ng9', l: 'ঙ-৯. কর্তৃপক্ষের প্রয়োজনীয় উদ্যোগ', t: 'checkbox', o: ['শিক্ষকদের প্রশিক্ষণের ব্যবস্থা', 'শিক্ষাসামগ্রী ও অবকাঠামো উন্নয়নে আর্থিক সহায়তা', 'পর্যাপ্ত শিক্ষক নিয়োগ', 'দুর্বল শিক্ষার্থীদের জন্য বিশেষ সহায়তা কর্মসূচি', 'পাঠ্যক্রম ও মূল্যায়ন পদ্ধতির উন্নয়ন', 'নিয়মিত পরিদর্শন ও জবাবদিহি', 'অন্যান্য'], other: true },
        { k: 't_ch1', l: 'চ-১. শিক্ষার্থীদের গড় উপস্থিতি (%)', t: 'number', min: 0, max: 100 },
        { k: 't_ch2', l: 'চ-২. উপস্থিতি বাড়ানোর ব্যবস্থা', t: 'checkbox', o: ['নিয়মিত উপস্থিতি পর্যবেক্ষণ', 'শিক্ষার্থীদের নিয়মিত উপস্থিত থাকতে উৎসাহিত করা', 'অনুপস্থিত শিক্ষার্থীদের অভিভাবকের সঙ্গে যোগাযোগ', 'অনুপস্থিতির কারণ অনুসন্ধান', 'নিয়মিত উপস্থিতির জন্য পুরস্কার বা বিশেষ স্বীকৃতি প্রদান', 'দুর্বল শিক্ষার্থীদের জন্য অতিরিক্ত পাঠদানের ব্যবস্থা', 'অভিভাবকদের সঙ্গে নিয়মিত মতবিনিময় সভা', 'অন্যান্য'], other: true },
        { k: 't_ch3', l: 'চ-৩. দূরত্ব/যাতায়াত/বন্যায় উপস্থিতি কমে?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_ch4', l: 'চ-৪. পরিবারের সহায়তার মাত্রা', t: 'radio', o: ['অত্যন্ত সহায়ক', 'মোটামুটি সহায়ক', 'সীমিত সহায়তা পাওয়া যায়', 'অধিকাংশ ক্ষেত্রে পর্যাপ্ত সহায়তা পাওয়া যায় না', 'পর্যাপ্ত তথ্য নেই'] },
        { k: 't_ch5', l: 'চ-৫. অভিভাবকের শিক্ষার প্রভাব', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_ch6', l: 'চ-৬. অভিভাবক-শিক্ষক কার্যকর যোগাযোগ', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_ch7', l: 'চ-৭. বছরে অভিভাবক সভা', t: 'radio', o: ['হয় না', '১ বার', '২ থেকে ৩ বার', '৩ বারের বেশি'] },
        { k: 't_ch8', l: 'চ-৮. অভিভাবক সভায় উপস্থিতি (%)', t: 'radio', o: ['২৫%-এর কম', '২৫ থেকে ৫০%', '৫১ থেকে ৭৫%', '৭৫%-এর বেশি', 'সভা হয় না'] },
        { k: 't_ch9', l: 'চ-৯. অভিভাবকরা নিজে যোগাযোগ করেন?', t: 'radio', o: ['অধিকাংশ অভিভাবক', 'কিছু অভিভাবক', 'খুব কম অভিভাবক', 'কেউ করেন না'] },
        { k: 't_ch10', l: 'চ-১০. পরিবারের আর্থিক অবস্থা', t: 'radio', o: ['দরিদ্র', 'নিম্নমধ্যবিত্ত', 'মধ্যবিত্ত', 'সচ্ছল'] },
        { k: 't_ch11', l: 'চ-১১. প্রাইভেট টিউশন/কোচিংয়ে পড়ে', t: 'radio', o: ['অধিকাংশ', 'প্রায় অর্ধেক', 'অল্প কয়েকজন', 'কেউ না'] },
        { k: 't_ch12', l: 'চ-১২. ভর্তির মূল কারণ', t: 'checkbox', o: ['ধর্মীয় শিক্ষার আগ্রহ', 'পরিবারের সিদ্ধান্ত', 'কম খরচ বা উপবৃত্তি', 'কাছাকাছি অন্য প্রতিষ্ঠান না থাকা', 'স্কুলে ভর্তির সুযোগ না পাওয়া', 'অন্যান্য'], other: true },
        { k: 't_ch13', l: 'চ-১৩. ৯ম-১০ম শ্রেণিতে ঝরে পড়ার কারণ', t: 'checkbox', o: ['বাল্যবিবাহ', 'আর্থিক অসচ্ছলতা', 'কাজে যোগ দেওয়া', 'পড়াশোনায় অনাগ্রহ', 'পরীক্ষায় ফেলের ভয় বা ফেল করা', 'ঝরে পড়ে না', 'অন্যান্য'], other: true },
        { k: 't_ch14', l: 'চ-১৪. মোবাইল ও সোশ্যাল মিডিয়ার প্রভাব', t: 'radio', o: ['খুব বেশি', 'কিছুটা', 'প্রভাব ফেলে না', 'পর্যাপ্ত তথ্য নেই'] }
      ]},
      { id: 'tchh_ny', title: 'ছ–ঞ. অবকাঠামো ও অনুপাত', fields: [
        { k: 't_chh1', l: 'ছ-১. যৌথ পাঠ্যক্রমে অতিরিক্ত চাপ', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_chh2', l: 'ছ-২. পর্যাপ্ত শ্রেণিকক্ষ ও উপকরণ', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_chh3', l: 'ছ-৩. অবকাঠামোর সীমাবদ্ধতার প্রভাব', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_chh4', l: 'ছ-৪. মাল্টিমিডিয়া ও ডিজিটাল সুযোগ', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_chh5', l: 'ছ-৫. ল্যাব/লাইব্রেরি থাকলে ফল উন্নত হবে?', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_chh6', l: 'ছ-৬. ক্যারিয়ার গাইডলাইন আয়োজন', t: 'radio', o: ['হ্যাঁ', 'না', 'মাঝে মাঝে'] },
        { k: 't_chh7', l: 'ছ-৭. ছাত্রীদের আলাদা শৌচাগার', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_j1', l: 'জ-১. নিজস্ব খেলার মাঠ', t: 'radio', o: ['আছে, পর্যাপ্ত বড়', 'আছে, তবে ছোট', 'নেই, অন্য মাঠ ব্যবহার করা হয়', 'নেই'] },
        { k: 't_j2', l: 'জ-২. নিয়মিত খেলাধুলার সুযোগ', t: 'radio', o: ['প্রতিদিন', 'সপ্তাহে কয়েক দিন', 'মাঝে মাঝে', 'সুযোগ পায় না'] },
        { k: 't_j3', l: 'জ-৩. আলাদা শারীরিক শিক্ষা শিক্ষক', t: 'radio', o: ['হ্যাঁ', 'না'] },
        { k: 't_j4', l: 'জ-৪. সহশিক্ষা কার্যক্রম', t: 'checkbox', o: ['বার্ষিক ক্রীড়া প্রতিযোগিতা', 'বিতর্ক', 'কিরাত, হামদ ও নাত প্রতিযোগিতা', 'সাংস্কৃতিক অনুষ্ঠান', 'বিজ্ঞান মেলা', 'স্কাউট বা গার্ল গাইড', 'কোনোটিই হয় না'] },
        { k: 't_j5', l: 'জ-৫. ছাত্রীদের অংশগ্রহণের সুযোগ', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে', 'প্রযোজ্য নয়'] },
        { k: 't_j6', l: 'জ-৬. অভাবের ফলে আগ্রহ ও ফলে প্রভাব', t: 'radio', o: ['হ্যাঁ', 'না', 'আংশিকভাবে'] },
        { k: 't_jh1', l: 'ঝ-১. আসতে আগ্রহী হওয়ার কারণ', t: 'checkbox', o: ['আনন্দদায়ক পাঠদান', 'খেলাধুলার সুযোগ', 'বন্ধুদের সঙ্গ', 'হাতে-কলমে বা ব্যবহারিক কাজ', 'উপবৃত্তি বা অন্যান্য সুবিধা', 'অভিভাবকের চাপ', 'অন্যান্য'], other: true },
        { k: 't_jh2', l: 'ঝ-২. আসতে অনাগ্রহী হওয়ার কারণ', t: 'checkbox', o: ['একঘেয়ে পাঠদান', 'গাদাগাদি ও অস্বস্তিকর শ্রেণিকক্ষ', 'খেলাধুলার সুযোগ না থাকা', 'শাস্তি বা কঠোর শাসনের ভয়', 'পড়া বুঝতে না পারা', 'দীর্ঘ সময় একটানা ক্লাস', 'অন্যান্য'], other: true },
        { k: 't_jh3', l: 'ঝ-৩. শ্রেণিকক্ষের পরিবেশ', t: 'radio', o: ['খোলামেলা ও আরামদায়ক', 'মোটামুটি', 'গাদাগাদি ও অস্বস্তিকর'] },
        { k: 't_jh4', l: 'ঝ-৪. হাতে-কলমে ব্যবহারিক কাজ', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'খুব কম', 'কখনো না'] },
        { k: 't_jh5', l: 'ঝ-৫. ভালো ফলে পুরস্কার/প্রশংসা', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'কখনো না'] },
        { k: 't_jh6', l: 'ঝ-৬. টিফিন/খাবারের ব্যবস্থা', t: 'radio', o: ['হ্যাঁ, নিয়মিত', 'মাঝে মাঝে', 'না'] },
        { k: 't_jh7', l: 'ঝ-৭. আগ্রহ বাড়াতে কার্যকর উপায়', t: 'checkbox', o: ['আনন্দদায়ক পাঠদান', 'খেলার মাঠ ও নিয়মিত খেলাধুলা', 'হাতে-কলমে বা ব্যবহারিক কাজ', 'খোলামেলা শ্রেণিকক্ষ', 'টিফিন বা খাবারের ব্যবস্থা', 'পুরস্কার ও স্বীকৃতি', 'অন্যান্য'], other: true },
        { k: 't_ny1_students', l: 'ঞ-১(ক). ৯ম ও ১০ম শ্রেণির মোট শিক্ষার্থী', t: 'number', min: 1 },
        { k: 't_ny1_teachers', l: 'ঞ-১(খ). নিয়মিত পাঠদানকারী শিক্ষক', t: 'number', min: 1, ratioBadge: true },
        { k: 't_ny2', l: 'ঞ-২. শিক্ষক-শিক্ষার্থী অনুপাত মূল্যায়ন', t: 'radio', o: ['যথাযথ', 'শিক্ষার্থীর তুলনায় শিক্ষক কিছুটা কম', 'শিক্ষার্থীর তুলনায় শিক্ষক অনেক কম', 'শিক্ষার্থীর তুলনায় শিক্ষক বেশি'] },
        { k: 't_ny3', l: 'ঞ-৩. আলাদা মনোযোগ দেওয়া সম্ভব?', t: 'radio', o: ['সবসময় সম্ভব হয়', 'মাঝে মাঝে', 'খুব কম', 'সম্ভব হয় না'] },
        { k: 't_ny4', l: 'ঞ-৪. একাধিক শ্রেণি/শাখা পড়ানো', t: 'radio', o: ['প্রায়ই', 'মাঝে মাঝে', 'না'] },
        { k: 't_ny5', l: 'ঞ-৫. শ্রেণিতে সর্বোচ্চ শিক্ষার্থী উচিত', t: 'radio', o: ['৩০ জন পর্যন্ত', '৩১ থেকে ৪০ জন', '৪১ থেকে ৫০ জন', '৫০ জনের বেশি'] },
        { k: 't_ny6', l: 'ঞ-৬. ফলাফলে অনুপাতের প্রভাব', t: 'radio', o: ['অনেক বেশি', 'কিছুটা', 'তেমন প্রভাব ফেলে না', 'বলা কঠিন'] }
      ]},
      { id: 'tt_d', title: 'ট–ত. AI, সংস্কার ও পরামর্শ', fields: [
        { k: 't_t1', l: 'ট-১. শিক্ষকতার কাজে AI টুল ব্যবহার', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'এক বা দুবার', 'কখনো না'], hint: 'উত্তর "কখনো না" হলে ট-২ থেকে ট-৪ নিজে থেকেই লুকিয়ে যাবে' },
        { k: 't_t2', l: 'ট-২. কোন কাজে AI ব্যবহার করেন', t: 'checkbox', o: ['পাঠ পরিকল্পনা তৈরি', 'প্রশ্নপত্র ও MCQ তৈরি', 'পাঠের বিষয়বস্তু ও উদাহরণ খোঁজা', 'ইংরেজি বা আরবি অনুবাদ', 'খাতা মূল্যায়ন বা মতামত লেখা', 'দাপ্তরিক কাজ (চিঠি, প্রতিবেদন)', 'নিজের বিষয়জ্ঞান বাড়ানো', 'অন্যান্য'], other: true },
        { k: 't_t3', l: 'ট-৩. ব্যবহারের আগে যাচাই করেন?', t: 'radio', o: ['সবসময়', 'মাঝে মাঝে', 'কখনো না'] },
        { k: 't_t4', l: 'ট-৪. দুর্বলদের আলাদা অনুশীলনী তৈরি', t: 'radio', o: ['নিয়মিত', 'মাঝে মাঝে', 'না'] },
        { k: 't_t5', l: 'ট-৫. AI ব্যবহারে প্রধান বাধা', t: 'checkbox', o: ['ইন্টারনেট বা ডিভাইসের অভাব', 'ব্যবহারের দক্ষতা বা প্রশিক্ষণের অভাব', 'ভুল বা অনির্ভরযোগ্য তথ্য', 'বাংলা বা আরবিতে সঠিক উত্তর না পাওয়া', 'ধর্মীয় বিষয়ে নির্ভরযোগ্যতা নিয়ে সংশয়', 'প্রতিষ্ঠানের অনুমতি বা নির্দেশনা নেই', 'কোনো বাধা নেই'] },
        { k: 't_t6', l: 'ট-৬. AI বিষয়ে প্রশিক্ষণ পেয়েছেন?', t: 'radio', o: ['হ্যাঁ', 'না'] },
        { k: 't_t7', l: 'ট-৭. AI ব্যবহারে নীতিমালা', t: 'radio', o: ['লিখিত নীতিমালা আছে', 'মৌখিক নির্দেশনা আছে', 'নেই', 'জানি না'] },
        { k: 't_t8', l: 'ট-৮. কত শিক্ষার্থী AI ব্যবহার করে', t: 'radio', o: ['অধিকাংশ', 'প্রায় অর্ধেক', 'অল্প কয়েকজন', 'কেউ না', 'পর্যাপ্ত তথ্য নেই'] },
        { k: 't_t9', l: 'ট-৯. শিক্ষার্থীরা কোন কাজে AI ব্যবহার করে', t: 'checkbox', o: ['পড়া বুঝতে', 'বাড়ির কাজ ও অ্যাসাইনমেন্ট করে নিতে', 'গণিতের সমাধান পেতে', 'অনুবাদ করতে', 'পরীক্ষার প্রস্তুতিতে', 'পর্যাপ্ত তথ্য নেই'] },
        { k: 't_t10', l: 'ট-১০. নিজের লেখা হিসেবে জমা দেয়', t: 'radio', o: ['প্রায়ই', 'মাঝে মাঝে', 'খুব কম', 'না', 'পর্যাপ্ত তথ্য নেই'] },
        { k: 't_t11', l: 'ট-১১. পরীক্ষায় AI অসদুপায় ধরা পড়েছে?', t: 'radio', o: ['প্রায়ই', 'মাঝে মাঝে', 'কখনো না'] },
        { k: 't_t12', l: 'ট-১২. শিক্ষার্থীদের AI-এর প্রভাব', t: 'radio', o: ['মূলত ইতিবাচক', 'ইতিবাচক ও নেতিবাচক দুটোই', 'মূলত নেতিবাচক', 'বলা কঠিন'] },
        { k: 't_t13', l: 'ট-১৩. পাঠ্যক্রমে AI কোর্স দরকার?', t: 'radio', o: ['হ্যাঁ', 'না', 'বলা কঠিন'] },
        { k: 't_th1', l: 'ঠ-১. পাসের হার কম হওয়ার প্রধান কারণ (সর্বোচ্চ ৩টি)', t: 'checkbox', max: 3, other: true, o: ['সাধারণ বিষয়ে দক্ষ ও বিষয়ভিত্তিক শিক্ষকের অভাব', 'ধর্মীয় ও সাধারণ মিলিয়ে বিষয় ও নম্বরের চাপ বেশি', 'দরিদ্র ও কম শিক্ষিত পরিবার থেকে বেশি শিক্ষার্থী আসে', 'ভর্তির সময় শিক্ষার্থীদের শেখার ভিত্তি দুর্বল', 'দুর্বল ব্যবস্থাপনা ও তদারকি', 'অবকাঠামো ও শিক্ষা উপকরণের ঘাটতি', 'পরীক্ষায় আগের চেয়ে কড়াকড়ি বেড়েছে', 'পাঠ্যক্রমের ঘন ঘন পরিবর্তন', 'অন্যান্য'] },
        { k: 't_th2', l: 'ঠ-২. শেখার ঘাটতি মূলত কোন স্তর থেকে', t: 'radio', o: ['ইবতেদায়ি বা প্রাথমিক স্তর', 'ষষ্ঠ থেকে অষ্টম শ্রেণি', 'নবম ও দশম শ্রেণি', 'বলা কঠিন'] },
        { k: 't_th3', l: 'ঠ-৩. ভালো মাদ্রাসাগুলো আলাদা কী করে?', t: 'textarea' },
        { k: 't_d1_k', l: 'ড-১(ক). সাধারণ বিষয়ে বিষয়ভিত্তিক শিক্ষক নিয়োগ বাধ্যতামূলক দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_kh', l: 'ড-১(খ). বিষয় ও নম্বর বণ্টন পুনর্বিন্যাসে চাপ কমানো দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_g', l: 'ড-১(গ). ধর্মীয় ও সাধারণ বিষয়ের বর্তমান ভারসাম্য ঠিক আছে', t: 'radio', o: LIKERT },
        { k: 't_d1_gh', l: 'ড-১(ঘ). শিক্ষকদের নিয়মিত বিষয়ভিত্তিক প্রশিক্ষণ দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_ng', l: 'ড-১(ঙ). কমিটিতে শিক্ষিত সদস্য রাখা বাধ্যতামূলক দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_ch', l: 'ড-১(চ). বার্ষিকে ফেলদের শর্ত ছাড়া প্রমোশন বন্ধ দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_chh', l: 'ড-১(ছ). টেস্টে ফেলদের দাখিল অংশগ্রহণ বন্ধ দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_j', l: 'ড-১(জ). দাখিল ফলাফলে প্রতিষ্ঠানের জবাবদিহি দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_jh', l: 'ড-১(ঝ). কারিগরি ও বৃত্তিমূলক শাখা চালু দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_ny', l: 'ড-১(ঞ). আরবি বোঝা ও ব্যবহারে বেশি গুরুত্ব দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_t', l: 'ড-১(ট). কেন্দ্রীয় ও মেধাভিত্তিক শিক্ষক নিয়োগ দরকার', t: 'radio', o: LIKERT },
        { k: 't_d1_th', l: 'ড-১(ঠ). এমপিওভুক্ত মাদ্রাসা জাতীয়করণ দরকার', t: 'radio', o: LIKERT },
        { k: 't_d2_1', l: 'ড-২(১). সংস্কারে জরুরি পদক্ষেপ ১', t: 'text' },
        { k: 't_d2_2', l: 'ড-২(২). সংস্কারে জরুরি পদক্ষেপ ২', t: 'text' },
        { k: 't_d2_3', l: 'ড-২(৩). সংস্কারে জরুরি পদক্ষেপ ৩', t: 'text' },
        { k: 't_dh_complaint', l: 'ঢ. শিক্ষকের ব্যক্তিগত অভিযোগ', t: 'textarea' },
        { k: 't_dh_sug1', l: 'ণ-১. পরামর্শ ১', t: 'text' },
        { k: 't_dh_sug2', l: 'ণ-২. পরামর্শ ২', t: 'text' },
        { k: 't_dh_sug3', l: 'ণ-৩. পরামর্শ ৩', t: 'text' },
        { k: 't_dh_other', l: 'ত. অন্যান্য গুরুত্বপূর্ণ কারণ', t: 'textarea' }
      ]}
    ];

    // =========================================================================
    // STATE (activeMember MUST default to '' — deselected!)
    // =========================================================================
    let db = null;
    let studentData = [];
    let teacherData = [];
    let charts = {};
    let currentView = 'dashboard';
    let currentScope = 'both';
    let currentTableTab = 'student';
    let currentCTDataset = 'student';
    let editTarget = { student: null, teacher: null };
    let activeStep = { student: 'k', teacher: 'tk' };
    let storageAvailable = true;
    let settings = {
      theme: 'dark',
      mono: false,
      teamTarget: DEFAULT_TEAM_TARGET,
      targetMigrated800: true,
      gsheetUrl: '',
      customThemes: [],
      gsheetToken: '',
      lastBackupAt: 0,
      sinceBackup: 0,
      excludeDemo: true
    };
    let activeUser = '';
    let batchState = {
      deviceId: '',
      batchMode: true,
      activeMember: '',
      batchInst: '',
      batchCollector: '',
      batchDivision: '',
      batchDistrict: '',
      batchDate: today(),
      batchDateDay: today()
    };
    const DEFAULT_THEMES = [
      { name: 'শিক্ষক সংকট', keys: ['শিক্ষক সংকট', 'শিক্ষকের অভাব', 'শিক্ষক নিয়োগ', 'শিক্ষক স্বল্পতা', 'শিক্ষক কম', 'শিক্ষক নেই', 'দক্ষ শিক্ষক', 'বিষয়ভিত্তিক শিক্ষক', 'শূন্য পদ'] },
      { name: 'আর্থিক সমস্যা', keys: ['দরিদ্র', 'দারিদ্র', 'আর্থিক', 'অসচ্ছল', 'অভাব-অনটন', 'টাকা', 'উপবৃত্তি', 'বেতন', 'খরচ'] },
      { name: 'গাইড বই নির্ভরতা', keys: ['গাইড', 'নোট', 'মুখস্থ', 'পাঠ্যবই'] },
      { name: 'অবকাঠামো ও ল্যাব ঘাটতি', keys: ['ল্যাব', 'বিজ্ঞানাগার', 'কম্পিউটার', 'লাইব্রেরি', 'শ্রেণিকক্ষ', 'ভবন', 'বেঞ্চ', 'বিদ্যুৎ'] },
      { name: 'AI ও প্রযুক্তি', keys: ['ai', 'এআই', 'চ্যাটজিপিটি', 'chatgpt', 'মোবাইল', 'ইন্টারনেট', 'মাল্টিমিডিয়া', 'ডিজিটাল', 'প্রযুক্তি'] },
      { name: 'সিলেবাস চাপ', keys: ['সিলেবাস', 'পাঠ্যক্রম', 'পড়ার চাপ', 'বইয়ের চাপ', 'পড়ার বোঝা'] },
      { name: 'অভিভাবকের অসচেতনতা', keys: ['অভিভাবক', 'তদারকি', 'উপস্থিতি'] },
      { name: 'পাঠদান ও প্রশিক্ষণ', keys: ['প্রশিক্ষণ', 'পাঠদান', 'পদ্ধতি', 'লেসন', 'পাঠ পরিকল্পনা'] }
    ];

    // =========================================================================
    // STORAGE (IndexedDB v2 + localStorage Fallback)
    // =========================================================================
    function genDeviceId() {
      try {
        const arr = new Uint8Array(3);
        crypto.getRandomValues(arr);
        return 'BR-' + Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      } catch (e) {
        return 'BR-' + Math.random().toString(36).slice(2, 8).toUpperCase();
      }
    }
    function checkStorageHealth() {
      try {
        const t = '__bmepap_test__';
        localStorage.setItem(t, '1');
        localStorage.removeItem(t);
        storageAvailable = true;
      } catch (e) {
        storageAvailable = false;
      }
    }
    function loadBatchSettings() {
      const todayStr = today();
      const fresh = {
        deviceId: '',
        batchMode: true,
        activeMember: '',
        batchInst: '',
        batchCollector: '',
        batchDivision: '',
        batchDistrict: '',
        batchDate: todayStr,
        batchDateDay: todayStr
      };
      try {
        const raw = localStorage.getItem(LS_BATCH);
        if (raw) {
          const p = JSON.parse(raw);
          if (p && typeof p === 'object') {
            fresh.deviceId = typeof p.deviceId === 'string' && p.deviceId ? p.deviceId : '';
            fresh.batchMode = typeof p.batchMode === 'boolean' ? p.batchMode : true;
            fresh.activeMember = TEAM.includes(fixMember(p.activeMember)) ? fixMember(p.activeMember) : '';
            fresh.batchInst = typeof p.batchInst === 'string' ? p.batchInst : '';
            fresh.batchCollector = typeof p.batchCollector === 'string' ? p.batchCollector : '';
            fresh.batchDivision = typeof p.batchDivision === 'string' ? p.batchDivision : '';
            fresh.batchDistrict = typeof p.batchDistrict === 'string' ? p.batchDistrict : '';
            fresh.batchDate = typeof p.batchDate === 'string' && p.batchDate ? p.batchDate : todayStr;
            fresh.batchDateDay = typeof p.batchDateDay === 'string' && p.batchDateDay ? p.batchDateDay : todayStr;
          }
        }
      } catch (e) {}
      // FIX: the batch date used to stay frozen on the day it was first set (yesterday's date on today's forms).
      // Now a date chosen on an earlier day automatically rolls forward to today.
      if (fresh.batchDateDay !== todayStr) { fresh.batchDate = todayStr; fresh.batchDateDay = todayStr; }
      if (!fresh.deviceId) {
        fresh.deviceId = genDeviceId();
        batchState = fresh;
        saveBatchSettings();
      } else {
        batchState = fresh;
      }
    }
    function saveBatchSettings() {
      try {
        localStorage.setItem(LS_BATCH, JSON.stringify({
          deviceId: batchState.deviceId,
          batchMode: !!batchState.batchMode,
          activeMember: TEAM.includes(batchState.activeMember) ? batchState.activeMember : '',
          batchInst: batchState.batchInst || '',
          batchCollector: batchState.batchCollector || '',
          batchDivision: batchState.batchDivision || '',
          batchDistrict: batchState.batchDistrict || '',
          batchDate: batchState.batchDate || today(),
          batchDateDay: batchState.batchDateDay || today()
        }));
      } catch (e) {}
    }
    // Called when the app comes back to the foreground: if midnight passed, move the batch date (and any stale draft date) to today.
    function rollBatchDate() {
      const t = today();
      if (!batchState || batchState.batchDateDay === t) return;
      const old = batchState.batchDate;
      batchState.batchDate = t; batchState.batchDateDay = t; saveBatchSettings();
      ['student', 'teacher'].forEach(kind => { if (editTarget[kind]) return; const d = readRawDraft(kind); if (d.date && d.date === old) { d.date = t; writeRawDraft(kind, d); } });
      syncBatchUI();
      if (currentView === 'student-form' && !editTarget.student) renderDynamicForm('student', true);
      if (currentView === 'teacher-form' && !editTarget.teacher) renderDynamicForm('teacher', true);
    }
    // Suggest the next form number (S-101 -> S-102, T-09 -> T-10) so batch entry needs fewer keystrokes.
    function nextFormNo(no) {
      const m = String(no || '').match(/^(.*?)(\d+)$/); if (!m) return '';
      return m[1] + String(Number(m[2]) + 1).padStart(m[2].length, '0');
    }
    function loadSettings() {
      checkStorageHealth();
      let migrated = false;
      try {
        const raw = localStorage.getItem(LS_CFG);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            if (parsed.theme === 'light' || parsed.theme === 'dark') settings.theme = parsed.theme;
            if (typeof parsed.mono === 'boolean') settings.mono = parsed.mono;
            if (typeof parsed.teamTarget === 'number' && parsed.teamTarget > 0) settings.teamTarget = parsed.teamTarget;
            if (parsed.targetMigrated800) settings.targetMigrated800 = true;
            else if (settings.teamTarget === 650) { settings.teamTarget = DEFAULT_TEAM_TARGET; settings.targetMigrated800 = true; migrated = true; }
            else { settings.targetMigrated800 = true; }
            if (typeof parsed.gsheetUrl === 'string') settings.gsheetUrl = parsed.gsheetUrl;
            if (Array.isArray(parsed.customThemes)) settings.customThemes = parsed.customThemes;
            if (typeof parsed.gsheetToken === 'string') settings.gsheetToken = parsed.gsheetToken;
            if (typeof parsed.lastBackupAt === 'number') settings.lastBackupAt = parsed.lastBackupAt;
            if (typeof parsed.sinceBackup === 'number') settings.sinceBackup = parsed.sinceBackup;
            if (typeof parsed.excludeDemo === 'boolean') settings.excludeDemo = parsed.excludeDemo;
          }
        }
      } catch (e) {}
      if (migrated) saveSettings();
      loadBatchSettings();
      loadActiveUser();
      document.documentElement.setAttribute('data-theme', settings.theme || 'dark');
      document.documentElement.setAttribute('data-mode', settings.mono ? 'mono' : 'color');
      syncThemeIcons(); syncMonoBtn();
      const gu = document.getElementById('gsheet-url'); if (gu) gu.value = settings.gsheetUrl || '';
      const gt = document.getElementById('gsheet-token'); if (gt) gt.value = settings.gsheetToken || '';
      const xd = document.getElementById('opt-exclude-demo'); if (xd) xd.checked = !!settings.excludeDemo;
      syncBatchUI();
      updateUserUI();
    }
    function saveSettings() {
      try {
        localStorage.setItem(LS_CFG, JSON.stringify({
          theme: settings.theme,
          mono: settings.mono,
          teamTarget: settings.teamTarget,
          targetMigrated800: true,
          gsheetUrl: settings.gsheetUrl,
          customThemes: settings.customThemes,
          gsheetToken: settings.gsheetToken,
          lastBackupAt: settings.lastBackupAt,
          sinceBackup: settings.sinceBackup,
          excludeDemo: settings.excludeDemo
        }));
      } catch (e) {}
    }

    // ---------- 6-User System + Supervisor & Persistent Local Storage Selection ----------
    const allowedUsers = () => [DEFAULT_USER_LABEL, SUPERVISOR_LABEL, ...TEAM];
    function getActiveUserName() {
      if (activeUser && allowedUsers().includes(activeUser)) return activeUser;
      if (batchState && TEAM.includes(batchState.activeMember)) return batchState.activeMember;
      return DEFAULT_USER_LABEL;
    }
    function loadActiveUser() {
      activeUser = '';
      try {
        const raw = localStorage.getItem(LS_USER);
        if (raw) {
          const val = fixMember(nfc(raw).trim());
          if (allowedUsers().includes(val)) activeUser = val;
          else localStorage.removeItem(LS_USER);
        }
      } catch (e) {}
      if (activeUser && TEAM.includes(activeUser) && batchState.batchMode && !batchState.activeMember) {
        batchState.activeMember = activeUser;
        saveBatchSettings();
      }
    }
    function applyActiveUser(name, persist) {
      const prevName = getActiveUserName();
      const cleaned = fixMember(nfc(name).trim());
      const valid = allowedUsers().includes(cleaned) ? cleaned : DEFAULT_USER_LABEL;
      activeUser = valid;
      if (persist) {
        try { localStorage.setItem(LS_USER, valid); } catch (e) {}
      }
      if (TEAM.includes(valid)) {
        batchState.activeMember = valid;
        batchState.batchMode = true;
        saveBatchSettings();
        ['student', 'teacher'].forEach(kind => syncDraftField(kind, 'collectorMember', valid, false));
      } else {
        // Explicit switch to "তথ্য সংগ্রহকারী" or "Supervisor" clears member lock so entries are not misattributed
        batchState.activeMember = '';
        saveBatchSettings();
        ['student', 'teacher'].forEach(kind => syncDraftField(kind, 'collectorMember', '', false));
      }
      syncBatchUI();
      updateUserUI();
      if (typeof syncHeaderHeight === 'function') syncHeaderHeight();
      if (currentView === 'student-form' && !editTarget.student) renderDynamicForm('student', true);
      if (currentView === 'teacher-form' && !editTarget.teacher) renderDynamicForm('teacher', true);
      if (typeof Sync !== 'undefined') {
        Sync.notifyUserSwitch?.(prevName, valid);
        if (Sync.enabled?.()) Sync.pingPresence?.(prevName);
      }
    }
    function updateUserUI() {
      const name = getActiveUserName();
      const lbl = document.getElementById('user-pill-label');
      if (lbl) lbl.textContent = name;
      const btn = document.getElementById('user-pill');
      if (btn) btn.title = `সক্রিয় ব্যবহারকারী: ${name} (পরিবর্তন করতে ক্লিক করুন)`;
    }
    function openUserSelectModal(canClose = true) {
      document.getElementById('user-select-modal')?.remove();
      const cur = (activeUser && allowedUsers().includes(activeUser)) ? activeUser : DEFAULT_USER_LABEL;
      const opts = allowedUsers().map(u => {
        const label = u === DEFAULT_USER_LABEL ? `${u} (ডিফল্ট)` : (u === SUPERVISOR_LABEL ? `${u} (তত্ত্বাবধায়ক)` : u);
        return `<option value="${esc(u)}" ${u === cur ? 'selected' : ''}>${esc(label)}</option>`;
      }).join('');
      const el = document.createElement('div');
      el.id = 'user-select-modal';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-labelledby', 'user-select-title');
      el.innerHTML = `
        <div class="card user-select-card space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-teal)]">
                <span class="pulse-dot"></span> BMEPAP • টিম প্রোফাইল
              </div>
              <h2 id="user-select-title" class="text-lg font-extrabold">ব্যবহারকারী নির্বাচন করুন</h2>
              <p class="text-xs text-[var(--text-secondary)]">আপনার ভূমিকা/নাম নির্বাচন করলে সেটি এই ব্রাউজারে মনে রাখা হবে এবং পরের বার আর পপআপ দেখাবে না।</p>
            </div>
            ${canClose ? `<button type="button" class="btn-ghost !p-1.5 shrink-0" onclick="closeUserSelectModal()" aria-label="বন্ধ করুন">×</button>` : ''}
          </div>
          <div class="space-y-1.5">
            <label for="user-select-dropdown" class="text-xs font-bold block">সক্রিয় ব্যবহারকারী</label>
            <select id="user-select-dropdown" class="field-select text-sm">${opts}</select>
            <p class="text-[11px] text-[var(--text-muted)]">দ্রষ্টব্য: <b>Supervisor</b> বা <b>তথ্য সংগ্রহকারী</b> নির্বাচন করলে ব্যাচ সদস্য-লক খালি থাকবে। ফরম সাবমিট করার সময় টিমের ৬ জন সদস্যের একজন নির্বাচন করা বাধ্যতামূলক।</p>
          </div>
          <div class="flex flex-wrap justify-end gap-2 pt-1">
            ${canClose ? `<button type="button" class="btn-ghost" onclick="closeUserSelectModal()">বাতিল</button>` : ''}
            <button type="button" class="btn-primary" onclick="confirmUserSelection()">নিশ্চিত করুন ও এগিয়ে যান</button>
          </div>
        </div>
      `;
      document.body.appendChild(el);
      setTimeout(() => document.getElementById('user-select-dropdown')?.focus(), 50);
    }
    function closeUserSelectModal() {
      document.getElementById('user-select-modal')?.remove();
    }
    function confirmUserSelection() {
      const sel = document.getElementById('user-select-dropdown');
      const val = sel ? sel.value : DEFAULT_USER_LABEL;
      applyActiveUser(val, true);
      closeUserSelectModal();
      showToast(`সক্রিয় ব্যবহারকারী হিসেবে "${getActiveUserName()}" নির্বাচিত হয়েছে`);
    }
    function maybePromptUserSelect() {
      if (!activeUser) openUserSelectModal(false);
    }

    // ---------- Welcome Splash Screen (2.5s intro + Get Started) ----------
    let welcomeTimer = null;
    function maybeShowWelcome() {
      let seen = false;
      try { seen = sessionStorage.getItem(SS_WELCOME) === '1'; } catch (e) {}
      if (seen) { maybePromptUserSelect(); return; }
      document.getElementById('welcome-overlay')?.remove();
      const el = document.createElement('div');
      el.id = 'welcome-overlay';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-labelledby', 'welcome-title');
      el.innerHTML = `
        <div class="welcome-card">
          <div class="welcome-logo">
            <i data-lucide="graduation-cap" class="w-9 h-9"></i>
          </div>
          <div class="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-teal)] px-3 py-1 rounded-full tint-soft border border-[var(--border)]">
            <span class="pulse-dot"></span> স্বাগতম • BMEPAP v6.0
          </div>
          <h2 id="welcome-title" class="text-xl sm:text-2xl font-extrabold leading-snug">দাখিল মাদ্রাসা গবেষণা পোর্টালে স্বাগতম</h2>
          <p class="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">অফলাইন-সক্ষম জরিপ ডাটা সংগ্রহ, রিয়েল-টাইম Google Sheets সিঙ্ক, AI স্ক্যান ও শিক্ষার্থী–শিক্ষক পূর্ণাঙ্গ গবেষণা বিশ্লেষণ।</p>
          <div class="welcome-chips">
            <span class="welcome-chip">৯২+ প্রশ্ন</span>
            <span class="welcome-chip">রিয়েল-টাইম সিঙ্ক</span>
            <span class="welcome-chip">৮ বিভাগ • ৬৪ জেলা</span>
            <span class="welcome-chip">AI AutoFill</span>
          </div>
          <div class="welcome-progress" aria-hidden="true"><span id="welcome-bar"></span></div>
          <div id="welcome-status" class="text-[11px] font-semibold text-[var(--text-muted)]">পোর্টাল প্রস্তুত হচ্ছে…</div>
          <button id="welcome-start-btn" type="button" class="btn-primary" disabled onclick="finishWelcome()">Get Started →</button>
        </div>
      `;
      document.body.appendChild(el);
      if (window.lucide) lucide.createIcons();
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const delay = reduced ? 300 : 2500;
      requestAnimationFrame(() => {
        const bar = document.getElementById('welcome-bar');
        if (bar) {
          if (reduced) bar.style.transitionDuration = '0.2s';
          bar.style.width = '100%';
        }
      });
      clearTimeout(welcomeTimer);
      welcomeTimer = setTimeout(() => {
        const btn = document.getElementById('welcome-start-btn');
        const st = document.getElementById('welcome-status');
        if (st) { st.textContent = 'সবকিছু প্রস্তুত ✓ প্রবেশ করতে নিচের বাটনে ক্লিক করুন'; st.style.color = 'var(--accent-teal)'; }
        if (btn) { btn.disabled = false; btn.focus?.(); }
      }, delay);
    }
    function finishWelcome() {
      clearTimeout(welcomeTimer);
      try { sessionStorage.setItem(SS_WELCOME, '1'); } catch (e) {}
      const el = document.getElementById('welcome-overlay');
      if (el) {
        el.classList.add('leaving');
        setTimeout(() => { el.remove(); maybePromptUserSelect(); }, 320);
      } else {
        maybePromptUserSelect();
      }
    }
    function draftKeyOf(kind) {
      return kind === 'student' ? LS_DRAFT_S : LS_DRAFT_T;
    }
    function readRawDraft(kind) {
      try { const d = JSON.parse(localStorage.getItem(draftKeyOf(kind)) || '{}'); if (d && d.collectorMember) d.collectorMember = fixMember(d.collectorMember); return d; } catch (e) { return {}; }
    }
    function writeRawDraft(kind, obj) {
      try { localStorage.setItem(draftKeyOf(kind), JSON.stringify(obj)); } catch (e) {}
    }
    function syncDraftField(kind, fieldKey, val, onlyWhenEmpty = false) {
      if (editTarget[kind]) return;
      const d = readRawDraft(kind);
      if (onlyWhenEmpty && d[fieldKey]) return;
      if (val) d[fieldKey] = val;
      else delete d[fieldKey];
      writeRawDraft(kind, d);
    }
    // ---------- UI View/Tab Persistence across refresh ----------
    function saveUIState() {
      try {
        localStorage.setItem(LS_UI_STATE, JSON.stringify({
          view: VALID_VIEWS.includes(currentView) ? currentView : 'dashboard',
          scope: ['both', 'student', 'teacher'].includes(currentScope) ? currentScope : 'both',
          tableTab: currentTableTab === 'teacher' ? 'teacher' : 'student',
          ctDataset: currentCTDataset === 'teacher' ? 'teacher' : 'student',
          stepStudent: activeStep.student || 'k',
          stepTeacher: activeStep.teacher || 'tk'
        }));
      } catch (e) {}
      try {
        if (VALID_VIEWS.includes(currentView) && location.hash !== '#' + currentView) {
          history.replaceState(null, '', '#' + currentView);
        }
      } catch (e) {}
    }
    function loadUIState() {
      let st = null;
      try {
        const raw = localStorage.getItem(LS_UI_STATE);
        if (raw) { const p = JSON.parse(raw); if (p && typeof p === 'object') st = p; }
      } catch (e) {}
      const hashView = String(location.hash || '').replace(/^#/, '');
      if (VALID_VIEWS.includes(hashView)) currentView = hashView;
      else if (st && VALID_VIEWS.includes(st.view)) currentView = st.view;
      if (st) {
        if (['both', 'student', 'teacher'].includes(st.scope)) currentScope = st.scope;
        if (st.tableTab === 'student' || st.tableTab === 'teacher') currentTableTab = st.tableTab;
        if (st.ctDataset === 'student' || st.ctDataset === 'teacher') currentCTDataset = st.ctDataset;
        if (typeof st.stepStudent === 'string' && STUDENT_SCHEMA.some(s => s.id === st.stepStudent)) activeStep.student = st.stepStudent;
        if (typeof st.stepTeacher === 'string' && TEACHER_SCHEMA.some(s => s.id === st.stepTeacher)) activeStep.teacher = st.stepTeacher;
      }
    }

    // ---------- Searchable Bangladesh Division/District Combobox ----------
    function closeGeoLists() {
      document.querySelectorAll('.geo-dropdown').forEach(el => el.classList.add('hidden'));
    }
    function openGeoList(target, query) {
      if (typeof BDGeo === 'undefined') return;
      closeGeoLists();
      const dd = document.getElementById('geo-dd-' + target);
      if (!dd) return;
      let division = '';
      if (target === 'batch') division = batchState.batchDivision || '';
      else division = (getDraftObj(target) || {}).division || '';
      const q = query !== undefined ? query : '';
      const items = BDGeo.findDistricts(division, q);
      dd.innerHTML = items.length
        ? items.map(d => `<button type="button" class="geo-item" onmousedown="event.preventDefault();selectGeoDistrict('${target}','${esc(d.name)}','${esc(d.division)}')"><span>${esc(d.name)}</span>${!division ? `<span class="text-[10px] text-[var(--text-muted)]">${esc(d.division)}</span>` : ''}</button>`).join('')
        : `<div class="geo-empty">কোনো জেলা পাওয়া যায়নি${division ? ` (${esc(division)})` : ''}</div>`;
      dd.classList.remove('hidden');
    }
    function selectGeoDistrict(target, district, division) {
      closeGeoLists();
      if (target === 'batch') {
        if (division && !batchState.batchDivision) batchState.batchDivision = division;
        batchState.batchDistrict = district;
        saveBatchSettings();
        syncBatchUI();
        if (batchState.batchMode) {
          ['student', 'teacher'].forEach(kind => {
            if (batchState.batchDivision) syncDraftField(kind, 'division', batchState.batchDivision, false);
            syncDraftField(kind, 'district', district, false);
            if (currentView === `${kind}-form` && !editTarget[kind]) {
              const dv = document.getElementById(`track-${kind}-division`); if (dv) dv.value = batchState.batchDivision || '';
              const dt = document.getElementById(`track-${kind}-district`); if (dt) dt.value = district;
            }
          });
        }
        return;
      }
      const obj = getDraftObj(target);
      if (division) obj.division = division;
      obj.district = district;
      setDraftObj(target, obj);
      if (!editTarget[target] && batchState.batchMode) {
        if (division) batchState.batchDivision = division;
        batchState.batchDistrict = district;
        saveBatchSettings();
        syncBatchUI();
        const other = target === 'student' ? 'teacher' : 'student';
        if (division) syncDraftField(other, 'division', division, false);
        syncDraftField(other, 'district', district, false);
      }
      const dv = document.getElementById(`track-${target}-division`); if (dv && division) dv.value = division;
      const dt = document.getElementById(`track-${target}-district`); if (dt) dt.value = district;
    }
    function toggleTokenVis() {
      const inp = document.getElementById('gsheet-token');
      const btn = document.getElementById('gsheet-token-eye');
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      if (btn) btn.textContent = show ? 'লুকান' : 'দেখান';
    }

    function syncBatchUI() {
      const validMember = TEAM.includes(batchState.activeMember) ? batchState.activeMember : '';
      const bt = document.getElementById('batch-toggle');
      if (bt) bt.checked = !!batchState.batchMode;
      const ml = document.getElementById('batch-mode-label');
      if (ml) {
        ml.textContent = batchState.batchMode ? 'চালু' : 'বন্ধ';
        ml.className = `text-[10px] font-bold ${batchState.batchMode ? 'text-[var(--accent-teal)]' : 'text-[var(--text-muted)]'}`;
      }
      const bm = document.getElementById('batch-member');
      if (bm) {
        bm.innerHTML = `<option value="">সদস্য নির্বাচন করুন</option>` + TEAM.map(m => `<option value="${m}">${m}</option>`).join('');
        bm.value = batchState.batchMode ? validMember : '';
      }
      const bi = document.getElementById('batch-inst');
      if (bi && document.activeElement !== bi) bi.value = batchState.batchInst || '';
      const bdiv = document.getElementById('batch-division');
      if (bdiv && typeof BDGeo !== 'undefined') {
        if (bdiv.options.length <= 1) {
          bdiv.innerHTML = `<option value="">বিভাগ নির্বাচন করুন</option>` + BDGeo.DIVISIONS.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
        }
        bdiv.value = batchState.batchDivision || '';
      }
      const bdist = document.getElementById('batch-district');
      if (bdist && document.activeElement !== bdist) bdist.value = batchState.batchDistrict || '';
      const bd = document.getElementById('batch-date');
      if (bd && document.activeElement !== bd) bd.value = batchState.batchDate || today();

      const stText = document.getElementById('batch-status-text');
      const rBtn = document.getElementById('batch-reset-btn');
      if (stText) {
        if (!storageAvailable) {
          stText.textContent = 'স্টোরেজ ব্লকড (অস্থায়ী মোড)';
          stText.className = 'truncate text-rose-400';
          if (rBtn) rBtn.classList.add('hidden');
        } else if (!batchState.batchMode) {
          stText.textContent = 'বন্ধ — প্রতি ফরমে ম্যানুয়াল সিলেক্ট';
          stText.className = 'truncate text-[var(--text-muted)]';
          if (rBtn) rBtn.classList.add('hidden');
        } else if (validMember) {
          stText.textContent = `লকড: ${validMember}`;
          stText.className = 'truncate font-bold text-[var(--accent-teal)]';
          if (rBtn) rBtn.classList.remove('hidden');
        } else {
          stText.textContent = 'কোনো সদস্য লক করা নেই';
          stText.className = 'truncate text-[var(--accent-amber)]';
          if (rBtn) rBtn.classList.add('hidden');
        }
      }
      const di = document.getElementById('batch-device-id');
      if (di) di.textContent = `ব্রাউজার: ${batchState.deviceId || '—'}`;
    }
    function setBatchField(k, v) {
      if (k === 'activeMember') {
        const clean = TEAM.includes(v) ? v : '';
        batchState.activeMember = clean;
        if (clean && !batchState.batchMode) {
          batchState.batchMode = true;
        }
        saveBatchSettings();
        ['student', 'teacher'].forEach(kind => syncDraftField(kind, 'collectorMember', clean, false));
        syncBatchUI();
        if (currentView === 'student-form' && !editTarget.student) renderDynamicForm('student', true);
        if (currentView === 'teacher-form' && !editTarget.teacher) renderDynamicForm('teacher', true);
        showToast(clean ? `এই ব্রাউজার/ফোনে "${clean}" অটো-সিলেক্টেড থাকবে` : 'সদস্য নির্বাচন রিসেট করা হয়েছে');
        return;
      }
      if (k === 'batchDivision') {
        batchState.batchDivision = v || '';
        if (typeof BDGeo !== 'undefined' && batchState.batchDistrict && BDGeo.divisionOf(batchState.batchDistrict) !== batchState.batchDivision) {
          batchState.batchDistrict = '';
          const bdist = document.getElementById('batch-district'); if (bdist) bdist.value = '';
          if (batchState.batchMode) ['student', 'teacher'].forEach(kind => syncDraftField(kind, 'district', '', false));
        }
        saveBatchSettings();
        if (batchState.batchMode) {
          ['student', 'teacher'].forEach(kind => {
            syncDraftField(kind, 'division', batchState.batchDivision, false);
            if (currentView === `${kind}-form` && !editTarget[kind]) {
              const dv = document.getElementById(`track-${kind}-division`); if (dv) dv.value = batchState.batchDivision;
              const dt = document.getElementById(`track-${kind}-district`); if (dt && !batchState.batchDistrict) dt.value = '';
            }
          });
        }
        return;
      }
      batchState[k] = v;
      if (k === 'batchDate') batchState.batchDateDay = today();
      saveBatchSettings();
      const map = { batchInst: 'instCode', batchDivision: 'division', batchDistrict: 'district', batchDate: 'date' };
      const formKey = map[k];
      if (formKey && batchState.batchMode) {
        ['student', 'teacher'].forEach(kind => {
          syncDraftField(kind, formKey, v, false);
          if (currentView === `${kind}-form` && !editTarget[kind]) {
            const inp = document.getElementById(`track-${kind}-${formKey}`);
            if (inp && document.activeElement !== inp) inp.value = v || '';
          }
        });
      }
    }
    function toggleBatchMode(v) {
      batchState.batchMode = !!v;
      saveBatchSettings();
      if (batchState.batchMode) {
        const validMember = TEAM.includes(batchState.activeMember) ? batchState.activeMember : '';
        ['student', 'teacher'].forEach(kind => {
          if (validMember) syncDraftField(kind, 'collectorMember', validMember, false);
          if (batchState.batchInst) syncDraftField(kind, 'instCode', batchState.batchInst, true);
          if (batchState.batchDivision) syncDraftField(kind, 'division', batchState.batchDivision, true);
          if (batchState.batchDistrict) syncDraftField(kind, 'district', batchState.batchDistrict, true);
          if (batchState.batchDate) syncDraftField(kind, 'date', batchState.batchDate, true);
        });
        showToast(validMember ? `ব্যাচ মোড চালু — "${validMember}" অটো-সিলেক্টেড থাকবে` : 'ব্যাচ মোড চালু — একটি নাম সিলেক্ট করুন');
      } else {
        ['student', 'teacher'].forEach(kind => syncDraftField(kind, 'collectorMember', '', false));
        showToast('ব্যাচ মোড বন্ধ — প্রতি ফরমে আলাদাভাবে সদস্য নির্বাচন করতে হবে', 'warn');
      }
      syncBatchUI();
      if (currentView === 'student-form' && !editTarget.student) renderDynamicForm('student', true);
      if (currentView === 'teacher-form' && !editTarget.teacher) renderDynamicForm('teacher', true);
    }
    function clearBatchMember() {
      batchState.activeMember = '';
      saveBatchSettings();
      ['student', 'teacher'].forEach(kind => syncDraftField(kind, 'collectorMember', '', false));
      syncBatchUI();
      if (currentView === 'student-form' && !editTarget.student) renderDynamicForm('student', true);
      if (currentView === 'teacher-form' && !editTarget.teacher) renderDynamicForm('teacher', true);
      showToast('ব্যাচ সদস্য রিসেট করা হয়েছে — নতুন নাম সিলেক্ট করুন');
    }
    function clearAllBatchSettings() {
      batchState.activeMember = '';
      batchState.batchInst = '';
      batchState.batchCollector = '';
      batchState.batchDivision = '';
      batchState.batchDistrict = '';
      batchState.batchDate = today(); batchState.batchDateDay = today();
      saveBatchSettings();
      ['student', 'teacher'].forEach(kind => {
        syncDraftField(kind, 'collectorMember', '', false);
        syncDraftField(kind, 'instCode', '', false);
        syncDraftField(kind, 'division', '', false);
        syncDraftField(kind, 'district', '', false);
      });
      syncBatchUI();
      if (currentView === 'student-form' && !editTarget.student) renderDynamicForm('student');
      if (currentView === 'teacher-form' && !editTarget.teacher) renderDynamicForm('teacher');
      showToast('এই ব্রাউজারের সকল ব্যাচ সেটিংস রিসেট করা হয়েছে');
    }

    function openDB() {
      return new Promise((res) => {
        try {
          if (!('indexedDB' in window)) return res(null);
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const idb = e.target.result;
            if (!idb.objectStoreNames.contains('students')) idb.createObjectStore('students', { keyPath: 'id' });
            if (!idb.objectStoreNames.contains('teachers')) idb.createObjectStore('teachers', { keyPath: 'id' });
          };
          req.onsuccess = (e) => res(e.target.result);
          req.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    }
    function idbAll(st) {
      return new Promise((res) => {
        if (!db) return res(null);
        try {
          const req = db.transaction(st, 'readonly').objectStore(st).getAll();
          req.onsuccess = () => res(req.result || []);
          req.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    }
    function idbPut(st, obj) {
      return new Promise((res) => {
        if (!db) return res(false);
        try {
          const tx = db.transaction(st, 'readwrite');
          tx.objectStore(st).put(obj);
          tx.oncomplete = () => res(true);
          tx.onerror = () => res(false);
        } catch (e) { res(false); }
      });
    }
    function idbDel(st, id) {
      return new Promise((res) => {
        if (!db) return res(false);
        try {
          const tx = db.transaction(st, 'readwrite');
          tx.objectStore(st).delete(id);
          tx.oncomplete = () => res(true);
          tx.onerror = () => res(false);
        } catch (e) { res(false); }
      });
    }

    // =========================================================================
    // UI HELPERS
    // =========================================================================
    function toggleSidebar(open) {
      document.getElementById('sidebar').classList.toggle('open', !!open);
      document.getElementById('drawer-backdrop').classList.toggle('open', !!open);
    }
    function syncThemeIcons() {
      const name = settings.theme === 'dark' ? 'sun' : 'moon';
      ['theme-icon-mob', 'theme-icon-desk'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.setAttribute('data-lucide', name);
      });
      if (window.lucide) lucide.createIcons();
    }
    function syncMonoBtn() {
      const l = document.getElementById('mono-btn-label'), b = document.getElementById('mono-btn');
      if (l) l.textContent = settings.mono ? 'Deactive Monochrome' : 'Active Monochrome';
      if (b) b.setAttribute('aria-pressed', String(!!settings.mono));
    }
    function toggleMono() {            // Colorful ↔ Monochrome (সাদা-কালো)
      settings.mono = !settings.mono;
      document.documentElement.setAttribute('data-mode', settings.mono ? 'mono' : 'color');
      saveSettings(); syncMonoBtn();
      refreshActiveView();             // চার্টের রং নতুন মোডে আঁকতে
    }
    function toggleTheme() {
      settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', settings.theme);
      saveSettings(); syncThemeIcons();
      refreshActiveView();
    }
    function setScope(sc) {
      currentScope = sc;
      document.querySelectorAll('.seg-btn[data-scope]').forEach(b => b.classList.toggle('active', b.dataset.scope === sc));
      saveUIState();
      if (currentView !== 'dashboard') switchView('dashboard');
      else renderDashboard();
    }
    function switchView(v) {
      if (!VALID_VIEWS.includes(v)) v = 'dashboard';
      currentView = v;
      document.querySelectorAll('.view-pane').forEach(p => p.classList.add('hidden'));
      document.getElementById(`view-${v}`)?.classList.remove('hidden');
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === v));
      const titles = {
        dashboard: 'হোম / অ্যানালাইসিস',
        explorer: 'প্রশ্নভিত্তিক বিশ্লেষণ (সব)',
        'student-form': 'শিক্ষার্থী ফরম (৯২টি প্রশ্ন)',
        'teacher-form': 'শিক্ষক ফরম (পূর্ণাঙ্গ)',
        'team-tracker': 'টিম ট্র্যাকার',
        crosstab: 'ক্রস-ট্যাব ও পরিসংখ্যান',
        thematic: 'থিমেটিক কোডিং (লিখিত উত্তর)',
        records: 'ডাটা টেবিল ও এক্সপোর্ট',
        sync: 'সিঙ্ক ও ব্যাকআপ'
      };
      document.getElementById('topbar-title').textContent = titles[v] || '';
      toggleSidebar(false);
      saveUIState();
      refreshActiveView();
      if (window.lucide) lucide.createIcons();
    }
    function refreshActiveView() {
      updateBadges();
      if (currentView === 'dashboard') renderDashboard();
      if (currentView === 'explorer') { initExplorerSelectors(); renderExplorer(); }
      if (currentView === 'student-form') renderDynamicForm('student');
      if (currentView === 'teacher-form') renderDynamicForm('teacher');
      if (currentView === 'team-tracker') renderTeamTracker();
      if (currentView === 'crosstab') { initCTSelectors(); runCrossTab(); renderDescStats(); }
      if (currentView === 'thematic') { initThematicSelect(); renderThematic(); }
      if (currentView === 'records') renderRecordsTable();
      if (currentView === 'sync') renderHealth();
    }
    function openModal(title, bodyHtml, footerHtml = '') {
      document.getElementById('modal-title').textContent = title;
      document.getElementById('modal-body').innerHTML = bodyHtml;
      document.getElementById('modal-footer').innerHTML = footerHtml;
      const m = document.getElementById('modal-root');
      m.classList.remove('hidden'); m.classList.add('flex');
      (document.querySelector('#modal-footer button') || m).focus?.();
      if (window.lucide) lucide.createIcons();
    }
    function closeModal() {
      const m = document.getElementById('modal-root');
      m.classList.add('hidden'); m.classList.remove('flex');
    }

    function updateBadges() {
      const demoCnt = studentData.filter(r => r.isDemo).length + teacherData.filter(r => r.isDemo).length;
      const dBtn = document.getElementById('demo-toggle-btn');
      const dTxt = document.getElementById('demo-toggle-text');
      if (demoCnt > 0) {
        dBtn.className = 'btn-danger hdr-demo-btn shrink-0';
        dBtn.setAttribute('title', `ডেমো ডাটা মুছুন (${demoCnt})`);
        dTxt.textContent = `মুছুন (${demoCnt})`;
      } else {
        dBtn.className = 'btn-amber hdr-demo-btn shrink-0';
        dBtn.setAttribute('title', 'ডেমো ডাটা লোড করুন');
        dTxt.textContent = 'ডেমো ডাটা';
      }
      document.getElementById('db-footer-counts').textContent = `শিক্ষার্থী: ${studentData.length} • শিক্ষক: ${teacherData.length}`;
      const cs = document.getElementById('cnt-st'); if (cs) cs.textContent = studentData.length;
      const ct = document.getElementById('cnt-tc'); if (ct) ct.textContent = teacherData.length;

      syncBatchUI();
      renderBackupBanner();
      const tm = document.getElementById('tbl-member');
      if (tm) { const cur = tm.value; tm.innerHTML = `<option value="">সকল মেম্বার</option>` + TEAM.map(m => `<option ${cur === m ? 'selected' : ''}>${m}</option>`).join(''); }
      const insts = [...new Set([...studentData, ...teacherData].map(r => r.instCode).filter(Boolean))].sort();
      const ti = document.getElementById('tbl-inst');
      if (ti) { const cur = ti.value; ti.innerHTML = `<option value="">সকল প্রতিষ্ঠান</option>` + insts.map(i => `<option ${cur === i ? 'selected' : ''}>${i}</option>`).join(''); }
    }

    // =========================================================================
    // SCHEMA-DRIVEN FORM RENDERER (REQUIRED MEMBER + SINGLE-LINE STEPPER)
    // =========================================================================
    function renderDynamicForm(kind, keepScroll) {
      const keepY = window.scrollY;
      // Preserve horizontal stepper scroll position BEFORE host.innerHTML replaces the DOM
      const oldTrack = document.querySelector(`#${kind}-form-host .stepper-track`);
      if (oldTrack) stepperScroll[kind] = oldTrack.scrollLeft;
      renderDynamicFormCore(kind);
      // Restore horizontal stepper scroll position & keep active step visible WITHOUT resetting to left
      const newTrack = document.querySelector(`#${kind}-form-host .stepper-track`);
      if (newTrack) {
        newTrack.scrollLeft = stepperScroll[kind] || 0;
        const activeTab = newTrack.querySelector('.step-tab.active');
        if (activeTab) {
          const tRect = newTrack.getBoundingClientRect();
          const aRect = activeTab.getBoundingClientRect();
          if (aRect.left < tRect.left) newTrack.scrollLeft -= (tRect.left - aRect.left) + 8;
          else if (aRect.right > tRect.right) newTrack.scrollLeft += (aRect.right - tRect.right) + 8;
        }
        stepperScroll[kind] = newTrack.scrollLeft;
        newTrack.addEventListener('scroll', () => { stepperScroll[kind] = newTrack.scrollLeft; }, { passive: true });
      }
      if (keepScroll) window.scrollTo(0, keepY);
    }
    function renderDynamicFormCore(kind) {
      const host = document.getElementById(`${kind}-form-host`);
      const schema = kind === 'student' ? STUDENT_SCHEMA : TEACHER_SCHEMA;
      const isEdit = !!editTarget[kind];
      const draftKey = kind === 'student' ? LS_DRAFT_S : LS_DRAFT_T;
      let vals = {};
      if (isEdit) vals = { ...editTarget[kind] };
      else {
        vals = readRawDraft(kind);
        if (batchState.batchMode) {
          const validMember = TEAM.includes(batchState.activeMember) ? batchState.activeMember : '';
          if (!vals.collectorMember && validMember) vals.collectorMember = validMember;
          if (!vals.instCode && batchState.batchInst) vals.instCode = batchState.batchInst;
          if (!vals.division && batchState.batchDivision) vals.division = batchState.batchDivision;
          if (!vals.district && batchState.batchDistrict) vals.district = batchState.batchDistrict;
          if (!vals.date && batchState.batchDate) vals.date = batchState.batchDate;
          // Persist effective pre-selected collectorMember so validation and next-step stay synced
          if (vals.collectorMember && !TEAM.includes(vals.collectorMember)) delete vals.collectorMember;
        } else {
          if (vals.collectorMember && !TEAM.includes(vals.collectorMember)) delete vals.collectorMember;
        }
      }

      const secIdx = Math.max(0, schema.findIndex(s => s.id === activeStep[kind]));
      const curSec = schema[secIdx];

      const memberPills = TEAM.map(m =>
        `<button type="button" class="member-pill ${vals.collectorMember === m ? 'active' : ''}" title="সিরিয়াল রেঞ্জ: ${formatSerialRange('student', m)} / ${formatSerialRange('teacher', m)}" onclick="setFormVal('${kind}','collectorMember','${m}',true)">${m}</button>`
      ).join('');
      const autoSerialVal = isEdit ? (vals.formNo || '') : (vals.collectorMember ? nextSerialFor(kind, vals.collectorMember) : '');
      const serialHint = isEdit
        ? 'সম্পাদনা মোড (সিরিয়াল পরিবর্তনযোগ্য নয়)'
        : (vals.collectorMember
            ? (autoSerialVal ? `অটো রেঞ্জ: ${formatSerialRange(kind, vals.collectorMember)}` : `⚠️ রেঞ্জ শেষ (${formatSerialRange(kind, vals.collectorMember)})`)
            : 'মেম্বার সিলেক্ট করলে সিরিয়াল বসবে');

      const stepperHtml = schema.map((s, i) =>
        `<button type="button" class="step-tab ${s.id === curSec.id ? 'active' : ''}" onclick="jumpFormStep('${kind}','${s.id}',true)"><span class="step-num">${i + 1}</span><span>${s.title}</span></button>`
      ).join('');

      const hid = hiddenKeys(vals);
      const fieldsHtml = curSec.fields.filter(f => !hid.has(f.k)).map(f => renderFieldHTML(kind, f, vals)).join('');
      const errs = formErrors[kind] || [];
      const errorsHtml = errs.length ? `<div class="form-errors" role="alert"><div class="font-bold text-xs mb-1.5">${errs.length}টি সমস্যা ঠিক করে আবার সংরক্ষণ করুন:</div><ul>${errs.slice(0, 8).map(er => `<li><button type="button" class="link-btn" onclick="jumpToError('${kind}','${er.key || ''}')">${esc(er.msg)}</button></li>`).join('')}</ul>${errs.length > 8 ? `<div class="text-[11px] mt-1">…আরও ${errs.length - 8}টি</div>` : ''}</div>` : '';
      const ratioHtml = kind === 'teacher' && curSec.fields.some(f => f.ratioBadge) ? `<div id="tc-ratio-live" class="text-xs font-bold text-[var(--accent-teal)] num mt-1"></div>` : '';

      host.innerHTML = `
        <form onsubmit="submitForm(event,'${kind}',false,true)" class="card p-4 sm:p-6 space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <h2 class="text-lg font-bold">${kind === 'student' ? 'শিক্ষার্থী তথ্য সংগ্রহ ফরম (৯২টি প্রশ্ন)' : 'শিক্ষক তথ্য সংগ্রহ ফরম (পূর্ণাঙ্গ)'}</h2>
              <p class="text-xs text-[var(--text-secondary)]">${isEdit ? 'সম্পাদনা মোড (ফরম নং: ' + vals.formNo + ')' : 'টাইপ করলেই স্বয়ংক্রিয় খসড়া সংরক্ষিত হবে'}</p>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="clearDraft('${kind}')" class="btn-ghost text-xs">খসড়া মুছুন</button>
              ${isEdit ? `<button type="button" onclick="cancelEdit('${kind}')" class="btn-danger text-xs">বাতিল</button>` : ''}
            </div>
          </div>

          <!-- Collector & Tracking -->
          <div class="card-subtle p-4 space-y-3">
            <div id="member-box-${kind}" class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="text-xs font-bold">ডাটা এন্ট্রি মেম্বার নির্বাচন করুন * <span class="text-[var(--accent-amber)] font-semibold">(আবশ্যক)</span></label>
                ${isEdit
                  ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full tint-soft text-[var(--accent-amber)]">সম্পাদনা মোড (ডিভাইসের লক বদলাবে না)</span>`
                  : `<div class="flex flex-wrap items-center gap-2">
                      <label class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer select-none">
                        <input type="checkbox" autocomplete="off" ${batchState.batchMode ? 'checked' : ''} onchange="toggleBatchMode(this.checked)" class="accent-teal-500 w-3.5 h-3.5 cursor-pointer" />
                        <span>এই ব্রাউজার/ফোনে নাম অটো-সিলেক্ট (ব্যাচ মোড)</span>
                      </label>
                      ${(batchState.batchMode && batchState.activeMember)
                        ? `<button type="button" onclick="clearBatchMember()" class="text-[10px] font-bold px-2 py-0.5 rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 cursor-pointer">রিসেট</button>`
                        : ''}
                    </div>`
                }
              </div>
              <div class="flex flex-wrap gap-2">${memberPills}</div>
              ${!isEdit ? `<div class="text-[11px] ${batchState.batchMode ? (batchState.activeMember ? 'text-[var(--accent-teal)]' : 'text-[var(--accent-amber)]') : 'text-[var(--text-muted)]'}">
                ${batchState.batchMode
                  ? (batchState.activeMember
                      ? `🔒 লকড (${batchState.deviceId}): পরবর্তী সব ফরমে "${batchState.activeMember}" অটোমেটিক সিলেক্ট থাকবে (সিরিয়াল রেঞ্জ: ${formatSerialRange('student', batchState.activeMember)} / ${formatSerialRange('teacher', batchState.activeMember)})।`
                      : `যেকোনো একটি নাম সিলেক্ট করলে শুধুমাত্র এই ব্রাউজার/ফোনে (${batchState.deviceId}) অটোমেটিক সিলেক্টেড থাকবে ও আলাদা সিরিয়াল রেঞ্জ চালু হবে।`)
                  : `ব্যাচ মোড বন্ধ — প্রতিটি ফরম এন্ট্রির সময় আলাদাভাবে নাম সিলেক্ট করতে হবে।`}
              </div>` : ''}
            </div>
            <div class="tracking-grid">
              <div>
                <label class="text-[11px] font-semibold flex items-center gap-1">ফরম নম্বর (অটো) <span class="text-[10px] px-1.5 py-0.2 rounded-full tint-soft text-[var(--accent-teal)] font-bold">🔒 লকড</span></label>
                <input id="track-${kind}-formNo" readonly tabindex="-1" autocomplete="off" aria-readonly="true" class="field-input mt-1 num font-bold text-[var(--accent-teal)] cursor-not-allowed select-all opacity-95" value="${esc(autoSerialVal)}" placeholder="${vals.collectorMember ? '' : 'মেম্বার সিলেক্ট করুন'}" title="স্বয়ংক্রিয় সিরিয়াল নম্বর — ম্যানুয়ালি পরিবর্তন করা যাবে না" />
                <div id="track-${kind}-serial-hint" class="text-[10px] text-[var(--text-muted)] mt-0.5 num">${esc(serialHint)}</div>
              </div>
              <div><label class="text-[11px] font-semibold">প্রতিষ্ঠান কোড *</label><input id="track-${kind}-instCode" autocomplete="off" class="field-input mt-1 num" value="${esc(vals.instCode)}" oninput="setFormVal('${kind}','instCode',this.value)" placeholder="DM-101" /></div>
              <div>
                <label class="text-[11px] font-semibold">বিভাগ</label>
                <select id="track-${kind}-division" autocomplete="off" class="field-select mt-1" onchange="setFormVal('${kind}','division',this.value)">
                  <option value="">বিভাগ নির্বাচন করুন</option>
                  ${(typeof BDGeo !== 'undefined' ? BDGeo.DIVISIONS : []).map(d => `<option value="${esc(d)}" ${vals.division === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
                </select>
              </div>
              <div class="geo-combo">
                <label class="text-[11px] font-semibold">জেলা (সার্চ করুন)</label>
                <input id="track-${kind}-district" autocomplete="off" class="field-input mt-1" value="${esc(vals.district || '')}" placeholder="জেলা খুঁজুন বা বেছে নিন" onfocus="openGeoList('${kind}', this.value)" oninput="setFormVal('${kind}','district',this.value);openGeoList('${kind}', this.value)" />
                <div id="geo-dd-${kind}" class="geo-dropdown hidden"></div>
              </div>
              <div><label class="text-[11px] font-semibold">তারিখ</label><input id="track-${kind}-date" type="date" autocomplete="off" class="field-input mt-1" value="${esc(vals.date)}" onchange="setFormVal('${kind}','date',this.value)" /></div>
            </div>
          </div>

          <!-- Clean Single-Line Pill Stepper -->
          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs font-semibold">
              <span>বিভাগ: ${curSec.title}</span>
              <span class="num text-[var(--accent-teal)]">${secIdx + 1} / ${schema.length}</span>
            </div>
            <div class="h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
              <div class="h-full bg-gradient-to-r from-teal-500 to-amber-400 transition-all" style="width:${((secIdx + 1) / schema.length) * 100}%"></div>
            </div>
            <div class="stepper-track">${stepperHtml}</div>
          </div>

          <!-- Fields -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">${fieldsHtml}</div>
          ${ratioHtml}

          ${errorsHtml}
          <!-- Step Navigation & Save -->
          <div class="form-actions-bar">
            <div class="form-actions-group">
              <button type="button" class="btn-ghost" ${secIdx === 0 ? 'disabled style="opacity:.4"' : ''} onclick="jumpFormStep('${kind}','${schema[Math.max(0, secIdx - 1)].id}')">পূর্ববর্তী</button>
              <button type="button" class="btn-ghost" ${secIdx === schema.length - 1 ? 'disabled style="opacity:.4"' : ''} onclick="jumpFormStep('${kind}','${schema[Math.min(schema.length - 1, secIdx + 1)].id}')">পরবর্তী</button>
            </div>
            <div class="form-actions-group">
              <button type="button" onclick="submitForm(event,'${kind}',false,false)" class="btn-ghost"><i data-lucide="save" class="w-4 h-4"></i> শুধু ফোনে রাখুন</button>
              <button type="submit" class="btn-primary"><i data-lucide="cloud-upload" class="w-4 h-4"></i> সাবমিট ও সিঙ্ক করুন</button>
            </div>
          </div>
        </form>
      `;
      if (kind === 'teacher') updateLiveRatio();
      if (window.lucide) lucide.createIcons();
    }


    function renderFieldHTML(kind, f, vals) {
      const val = vals[f.k];
      const otherVal = vals[f.k + '_other'] || '';
      const hint = f.hint ? `<div class="text-[11px] text-[var(--accent-amber)] mt-0.5">${f.hint}</div>` : '';
      const PAIRED_SUBFIELDS = new Set(['s_q6_gpa', 's_q6_status', 's_q6_fail_sub', 's_q35_total', 's_q35_sib', 's_q60_sci', 's_q60_comp', 's_q60_lib', 's_q92_1', 's_q92_2', 's_q92_3', 't_ny1_students', 't_ny1_teachers', 't_d2_1', 't_d2_2', 't_d2_3', 't_dh_sug1', 't_dh_sug2', 't_dh_sug3']);
      const fullSpan = PAIRED_SUBFIELDS.has(f.k) ? '' : 'md:col-span-2';

      let input = '';
      if (f.t === 'text') {
        input = `<input class="field-input mt-1" value="${esc(val)}" oninput="setFormVal('${kind}','${f.k}',this.value)" />`;
      } else if (f.t === 'number') {
        input = `<input type="number" inputmode="decimal" step="${f.step || '1'}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} class="field-input mt-1 num" value="${esc(val)}" oninput="setFormVal('${kind}','${f.k}',this.value);${f.k.startsWith('t_ny1') ? 'updateLiveRatio()' : ''}" />`;
      } else if (f.t === 'textarea') {
        input = `<textarea rows="3" class="field-textarea mt-1" oninput="setFormVal('${kind}','${f.k}',this.value)">${esc(val)}</textarea>`;
      } else if (f.t === 'select') {
        input = `<select class="field-select mt-1" onchange="setFormVal('${kind}','${f.k}',this.value,true)"><option value="">নির্বাচন করুন</option>${f.o.map(o => `<option ${val === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
      } else if (f.t === 'radio') {
        input = `<div class="flex flex-wrap gap-1.5 mt-1.5">${f.o.map(o => `
          <label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${val === o ? 'border-teal-400 tint-sel text-[var(--text-primary)]' : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'}">
            <input type="radio" class="sr-only" ${val === o ? 'checked' : ''} onchange="setFormVal('${kind}','${f.k}','${o.replace(/'/g, "\\'")}',true)" />
            <span>${o}</span>
          </label>`).join('')}</div>`;
      } else if (f.t === 'checkbox') {
        const arr = Array.isArray(val) ? val : (val ? [val] : []);
        const maxInfo = f.max ? `<span class="text-[11px] text-[var(--accent-teal)] num ml-2">(${arr.length}/${f.max})</span>` : '';
        input = `<div class="flex flex-wrap gap-1.5 mt-1.5">${f.o.map(o => {
          const chk = arr.includes(o);
          return `<label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${chk ? 'border-amber-400 tint-sel text-[var(--text-primary)]' : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'}">
            <input type="checkbox" class="accent-amber-500" ${chk ? 'checked' : ''} onchange="toggleFormCheck('${kind}','${f.k}','${o.replace(/'/g, "\\'")}',${f.max || 0})" />
            <span>${o}</span>
          </label>`;
        }).join('')}</div>${maxInfo}`;
      }

      const showOther = f.other && ((Array.isArray(val) && val.includes('অন্যান্য')) || val === 'অন্যান্য');
      const otherHtml = showOther ? `<input class="field-input mt-2 text-xs" placeholder="অন্যান্য উল্লেখ করুন..." value="${esc(otherVal)}" oninput="setFormVal('${kind}','${f.k}_other',this.value)" />` : '';

      const hasErr = (formErrors[kind] || []).some(e => e.key === f.k);
      return `<div class="${fullSpan} ${hasErr ? 'field-error' : ''}" data-fk="${f.k}"><label class="text-xs font-bold block">${f.l}</label>${hint}${input}${otherHtml}</div>`;
    }

    function getDraftObj(kind) {
      if (editTarget[kind]) return editTarget[kind];
      const d = readRawDraft(kind);
      if (batchState.batchMode) {
        if (!d.collectorMember && TEAM.includes(batchState.activeMember)) d.collectorMember = batchState.activeMember;
        if (!d.instCode && batchState.batchInst) d.instCode = batchState.batchInst;
        if (!d.division && batchState.batchDivision) d.division = batchState.batchDivision;
        if (!d.district && batchState.batchDistrict) d.district = batchState.batchDistrict;
        if (!d.date && batchState.batchDate) d.date = batchState.batchDate;
      }
      return d;
    }
    function setDraftObj(kind, obj) {
      if (editTarget[kind]) editTarget[kind] = obj;
      else writeRawDraft(kind, obj);
    }
    function clearHiddenDraftKeys(obj) {
      const hid = hiddenKeys(obj);
      let cleared = false;
      hid.forEach(k => {
        if (Object.prototype.hasOwnProperty.call(obj, k)) { delete obj[k]; cleared = true; }
        if (Object.prototype.hasOwnProperty.call(obj, k + '_other')) { delete obj[k + '_other']; cleared = true; }
      });
      return cleared;
    }
    function setFormVal(kind, key, val, rerender = false) {
      if (key === 'formNo' && !editTarget[kind]) return; // সিরিয়াল নম্বর সম্পূর্ণ অটো ও রিড-অনলি
      const obj = getDraftObj(kind);
      obj[key] = val;
      if (key === 'collectorMember' && !editTarget[kind]) {
        const cleanMem = TEAM.includes(fixMember(val)) ? fixMember(val) : '';
        obj.formNo = cleanMem ? nextSerialFor(kind, cleanMem) : '';
      }
      if (key === 'division' && typeof BDGeo !== 'undefined' && obj.district && BDGeo.divisionOf(obj.district) !== val) {
        obj.district = '';
        const dt = document.getElementById(`track-${kind}-district`); if (dt) dt.value = '';
      }
      if (SKIP_RULES.some(r => r.trigger === key)) clearHiddenDraftKeys(obj);
      setDraftObj(kind, obj);
      if (!editTarget[kind] && batchState.batchMode) {
        if (key === 'collectorMember') {
          const clean = TEAM.includes(val) ? val : '';
          const changed = batchState.activeMember !== clean;
          batchState.activeMember = clean;
          saveBatchSettings();
          const otherKind = kind === 'student' ? 'teacher' : 'student';
          syncDraftField(otherKind, 'collectorMember', clean, false);
          syncBatchUI();
          if (changed && clean) showToast(`"${clean}" এই ব্রাউজার/ফোনের জন্য অটো-সিলেক্টেড হলো (${formatSerialRange(kind, clean)})`);
        } else if (key === 'instCode') {
          batchState.batchInst = val; saveBatchSettings();
          const el = document.getElementById('batch-inst'); if (el && document.activeElement !== el) el.value = val || '';
          syncDraftField(kind === 'student' ? 'teacher' : 'student', 'instCode', val, false);
        } else if (key === 'division') {
          batchState.batchDivision = val;
          if (!obj.district) batchState.batchDistrict = '';
          saveBatchSettings();
          const el = document.getElementById('batch-division'); if (el) el.value = val || '';
          const bdt = document.getElementById('batch-district'); if (bdt && !obj.district) bdt.value = '';
          const other = kind === 'student' ? 'teacher' : 'student';
          syncDraftField(other, 'division', val, false);
          if (!obj.district) syncDraftField(other, 'district', '', false);
        } else if (key === 'district') {
          batchState.batchDistrict = val; saveBatchSettings();
          const el = document.getElementById('batch-district'); if (el && document.activeElement !== el) el.value = val || '';
          syncDraftField(kind === 'student' ? 'teacher' : 'student', 'district', val, false);
        } else if (key === 'date') {
          batchState.batchDate = val; batchState.batchDateDay = today(); saveBatchSettings();
          const el = document.getElementById('batch-date'); if (el && document.activeElement !== el) el.value = val || '';
          syncDraftField(kind === 'student' ? 'teacher' : 'student', 'date', val, false);
        }
      }
      if (rerender) { if (key === 'collectorMember') renderDynamicForm(kind, true); else refreshField(kind, key); }
    }
    function toggleFormCheck(kind, key, opt, max) {
      const obj = getDraftObj(kind);
      let arr = Array.isArray(obj[key]) ? [...obj[key]] : (obj[key] ? [obj[key]] : []);
      if (arr.includes(opt)) arr = arr.filter(x => x !== opt);
      else {
        if (max && arr.length >= max) { showToast(`সর্বোচ্চ ${max}টি নির্বাচন করা যাবে`, 'warn'); return; }
        arr.push(opt);
      }
      obj[key] = arr;
      if (SKIP_RULES.some(r => r.trigger === key)) clearHiddenDraftKeys(obj);
      setDraftObj(kind, obj);
      refreshField(kind, key);
    }
    function requireMemberSelected(kind) {
      const obj = getDraftObj(kind);
      if (!obj.collectorMember) {
        showToast('প্রথমে ডাটা এন্ট্রি মেম্বার নির্বাচন করুন', 'error');
        const box = document.getElementById(`member-box-${kind}`);
        if (box) {
          box.classList.remove('member-missing');
          void box.offsetWidth;
          box.classList.add('member-missing');
          box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return false;
      }
      return true;
    }
    function jumpFormStep(kind, stepId, stay) {
      const schema = kind === 'student' ? STUDENT_SCHEMA : TEACHER_SCHEMA;
      const curIdx = Math.max(0, schema.findIndex(s => s.id === activeStep[kind]));
      const nextIdx = schema.findIndex(s => s.id === stepId);
      if (nextIdx > curIdx && !requireMemberSelected(kind)) return;
      activeStep[kind] = stepId;
      saveUIState();
      if (stay) { renderDynamicForm(kind, true); return; }   // উপরের ধাপ-ট্যাবে ক্লিক: পেজ ও ধাপ-বার যেখানে আছে সেখানেই থাকবে
      renderDynamicForm(kind);
      document.getElementById(`${kind}-form-host`).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function updateLiveRatio() {
      const el = document.getElementById('tc-ratio-live');
      if (!el) return;
      const obj = getDraftObj('teacher');
      const s = parseFloat(obj.t_ny1_students);
      const t = parseFloat(obj.t_ny1_teachers);
      el.textContent = (s > 0 && t > 0) ? `শিক্ষক-শিক্ষার্থী অনুপাত = ${(s / t).toFixed(1)} : 1` : '';
    }
    function clearDraft(kind) {
      formErrors[kind] = [];
      if (editTarget[kind]) editTarget[kind] = null;
      else { try { localStorage.removeItem(draftKeyOf(kind)); } catch (e) {} }
      activeStep[kind] = kind === 'student' ? 'k' : 'tk';
      renderDynamicForm(kind);
      showToast(batchState.batchMode && batchState.activeMember ? `খসড়া মুছে ফেলা হয়েছে (ব্যাচ সদস্য "${batchState.activeMember}" লকড রয়েছে)` : 'খসড়া মুছে ফেলা হয়েছে');
    }
    function cancelEdit(kind) {
      formErrors[kind] = [];
      editTarget[kind] = null;
      renderDynamicForm(kind);
    }


    // =========================================================================
    // SMART DEMO DATA TOGGLE (80 Students + 20 Teachers)
    // =========================================================================
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const pickN = (a, max = 3) => [...a].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * max));

    async function toggleDemoData() {
      const ds = studentData.filter(r => r.isDemo);
      const dt = teacherData.filter(r => r.isDemo);
      if (ds.length + dt.length > 0) {
        for (const r of ds) await idbDel('students', r.id);
        for (const r of dt) await idbDel('teachers', r.id);
        studentData = studentData.filter(r => !r.isDemo);
        teacherData = teacherData.filter(r => !r.isDemo);
        mirrorLS(); updateBadges(); refreshActiveView();
        showToast(`${ds.length + dt.length}টি ডেমো ডাটা মুছে ফেলা হয়েছে। আসল ডাটা অক্ষত আছে।`);
        return;
      }

      const insts = ['DM-101', 'DM-102', 'DM-103', 'DM-104', 'DM-105', 'DM-106'];
      const sugs = [
        'ইংরেজি ও গণিতে দক্ষ বিষয়ভিত্তিক শিক্ষক নিয়োগ জরুরি।',
        'বিজ্ঞানাগার ও কম্পিউটার ল্যাব চালু করলে ফলাফল ভালো হবে।',
        'দরিদ্র শিক্ষার্থীদের উপবৃত্তি ও আর্থিক সহায়তা বাড়ানো দরকার।',
        'গাইড বই নির্ভরতা কমিয়ে পাঠ্যবই ও সৃজনশীল অনুশীলন বাড়ানো উচিত।',
        'অভিভাবক সভা ও নিয়মিত ক্লাস উপস্থিতি তদারকি জোরদার করতে হবে।'
      ];
      for (let i = 1; i <= 80; i++) {
        const inc = pick(INCOMES);
        const mob = pick(['১ ঘণ্টার কম', '১ থেকে ৩ ঘণ্টার কম', '৩ থেকে ৫ ঘণ্টার কম', '৫ ঘণ্টা বা তার বেশি', 'মোবাইল ফোন ব্যবহার করি না']);
        let base = inc.includes('৫০,০০০') ? 4.3 : inc.includes('৪০,০০১') ? 4.0 : inc.includes('৩০,০০১') ? 3.8 : inc.includes('২০,০০১') ? 3.5 : 3.05;
        if (mob.includes('৫ ঘণ্টা')) base -= 0.45;
        const gpa = Math.min(5, Math.max(1.4, +(base + (Math.random() - 0.42) * 1.3).toFixed(2)));
        const rec = {
          id: `demo_s_${i}_${Date.now()}`, type: 'student', isDemo: true,
          collectorMember: pick(TEAM), collectorName: 'গবেষণা টিম',
          ...(typeof BDGeo !== 'undefined' ? (() => { const d = pick(BDGeo.ALL_DISTRICTS); return { division: d.division, district: d.name }; })() : {}),
          formNo: `S-${100 + i}`, instCode: pick(insts), date: '2026-12-20',
          s_consent: 'হ্যাঁ', s_q1: Math.random() > 0.45 ? 'ছেলে' : 'মেয়ে', s_q2: 14 + Math.floor(Math.random() * 4),
          s_q3: pick(['৯ম', '১০ম', 'একাদশ', 'দ্বাদশ']), s_q4: pick(['বিজ্ঞান', 'মানবিক', 'ব্যবসায় শিক্ষা']),
          s_q5: pick(AREAS), s_q6_gpa: gpa, s_q6_status: gpa >= 2.2 ? 'পাস' : 'ফেল',
          s_q12: pick(['১ ঘণ্টার কম', '১ থেকে ২ ঘণ্টার কম', '২ থেকে ৩ ঘণ্টার কম', '৩ থেকে ৪ ঘণ্টার কম', '৪ থেকে ৫ ঘণ্টার কম']),
          s_q14: mob, s_q15: pickN(['অনলাইন পড়াশোনা ও শিক্ষামূলক ভিডিও দেখা', 'TikTok', 'YouTube-এ বিনোদনমূলক ভিডিও দেখা', 'Facebook ব্যবহার', 'অনলাইন গেমস খেলা'], 2),
          s_q16: pick(['না', '১ থেকে ২টি বিষয়ে', '৩টি বা তার বেশি বিষয়ে']),
          s_q18: pick(['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করি না']),
          s_q19: pick(['৯০% বা তার বেশি', '৭৫ থেকে ৮৯%', '৫০ থেকে ৭৪%', '৫০%-এর কম']),
          s_q20: pickN(['অসুস্থতা', 'পারিবারিক কাজ', 'আর্থিক সমস্যা', 'বন্যা বা খারাপ আবহাওয়া', 'যাতায়াত সমস্যা', 'পড়ায় আগ্রহ কম'], 2),
          s_q23: pickN(['ইংরেজি', 'গণিত', 'আরবি', 'পদার্থবিজ্ঞান', 'রসায়ন', 'আইসিটি', 'উচ্চতর গণিত'], 3),
          s_q24: pickN(['মৌলিক ধারণা বুঝি না', 'শিক্ষককে প্রশ্ন করতে সংকোচ', 'অনুশীলন কম', 'ভাষা বুঝতে সমস্যা', 'সময় কম', 'পরীক্ষার ভয়'], 2),
          s_q28: pickN(['বহুনির্বাচনি (MCQ)', 'সংক্ষিপ্ত প্রশ্ন', 'সৃজনশীল বা বর্ণনামূলক প্রশ্ন', 'অনুবাদ বা ব্যাকরণ', 'গাণিতিক সমস্যা সমাধান'], 2),
          s_q30: pick(EDU_PARENT), s_q34: inc,
          s_q38: pick(['নিয়মিত', 'মাঝে মাঝে', 'না']),
          s_q60_sci: pick(['হ্যাঁ', 'আংশিকভাবে', 'না', 'এই সুবিধা নেই']),
          s_q60_comp: pick(['হ্যাঁ', 'আংশিকভাবে', 'না', 'এই সুবিধা নেই']),
          s_q60_lib: pick(['হ্যাঁ', 'আংশিকভাবে', 'না', 'এই সুবিধা নেই']),
          s_q62: pickN(['ইংরেজি', 'গণিত', 'পদার্থবিজ্ঞান', 'রসায়ন', 'আইসিটি', 'আরবি'], 2),
          s_q63: pick(['হ্যাঁ', 'না', 'আংশিকভাবে']), s_q64: pick(['হ্যাঁ', 'না', 'আংশিকভাবে']),
          s_q74: pick(['নিয়মিত', 'মাঝে মাঝে', 'এক বা দুবার', 'কখনো না']),
          s_q75: pickN(['কঠিন বিষয় বুঝতে', 'গণিতের সমাধান পেতে', 'ইংরেজি অনুবাদ বা ব্যাকরণ শিখতে', 'আরবি অনুবাদ বা অর্থ বুঝতে'], 2),
          s_q81: pickN(['ইন্টারনেট বা ডিভাইস নেই', 'কীভাবে ব্যবহার করতে হয় জানি না', 'ইংরেজিতে প্রশ্ন লিখতে সমস্যা', 'ভুল উত্তর পাই'], 2),
          s_q86: pickN(['মাদ্রাসায় উচ্চশিক্ষা (আলিম, ফাজিল বা কামিল)', 'কলেজ বা বিশ্ববিদ্যালয়ে উচ্চশিক্ষা', 'কারিগরি শিক্ষা বা ডিপ্লোমা', 'চাকরি বা আয়মূলক কাজ', 'ধর্মীয় পেশা (ইমাম, খতিব বা শিক্ষকতা)'], 2),
          s_q88: pickN(['বাল্যবিবাহ', 'আর্থিক অসচ্ছলতা', 'কাজে যোগ দেওয়া', 'পড়াশোনায় অনাগ্রহ', 'পরীক্ষায় ফেলের ভয় বা ফেল করা'], 2),
          s_q89_k: pick(LIKERT), s_q89_kh: pick(LIKERT), s_q89_g: pick(LIKERT), s_q89_gh: pick(LIKERT),
          s_q89_ng: pick(LIKERT), s_q89_ch: pick(LIKERT), s_q89_chh: pick(LIKERT), s_q89_jh: pick(LIKERT),
          s_q90: pick(sugs), s_q92_1: pick(sugs),
          _ts: new Date(Date.now() - Math.floor(Math.random() * 86400000 * 3)).toISOString()
        };
        studentData.push(rec); await idbPut('students', rec);
      }
      for (let i = 1; i <= 20; i++) {
        const rec = {
          id: `demo_t_${i}_${Date.now()}`, type: 'teacher', isDemo: true,
          collectorMember: pick(TEAM), collectorName: 'গবেষণা টিম',
          ...(typeof BDGeo !== 'undefined' ? (() => { const d = pick(BDGeo.ALL_DISTRICTS); return { division: d.division, district: d.name }; })() : {}),
          formNo: `T-${10 + i}`, instCode: pick(insts), date: '2026-12-20',
          t_consent: 'হ্যাঁ', t_edu: pick(['স্নাতকোত্তর বা কামিল', 'স্নাতক (অনার্স, পাস বা ফাজিল)']),
          t_age: pick(['৩০ বছরের কম', '৩০ থেকে ৩৯ বছর', '৪০ থেকে ৪৯ বছর', '৫০ বছর বা তার বেশি']),
          t_gender: Math.random() > 0.25 ? 'পুরুষ' : 'নারী',
          t_exp: pick(['১ থেকে ৩ বছর', '৪ থেকে ৯ বছর', '৯ বছরের বেশি']),
          t_prof_deg: Math.random() > 0.35 ? ['বিএড', ...(Math.random() > 0.6 ? ['এমএড'] : [])] : ['নেই'],
          t_recruit: pick(['এনটিআরসিএর সুপারিশে', 'ব্যবস্থাপনা কমিটির মাধ্যমে']),
          t_g1: pick(['হ্যাঁ', 'না', 'প্রক্রিয়াধীন']),
          t_g2: pick(['সবসময় সময়মতো পান', 'অধিকাংশ সময় সময়মতো পান', 'মাঝে মাঝে বিলম্ব হয়']),
          t_g3: pick(['হ্যাঁ', 'আংশিকভাবে', 'না']),
          t_g10: pickN(['ইংরেজি', 'গণিত', 'পদার্থবিজ্ঞান', 'রসায়ন', 'আইসিটি', 'আরবি'], 3),
          t_g13: pick(['হ্যাঁ', 'না']),
          t_g14: pickN(['বিষয়ভিত্তিক প্রশিক্ষণ', 'আইসিটি প্রশিক্ষণ', 'মূল্যায়ন ও পরীক্ষা পদ্ধতির প্রশিক্ষণ'], 2),
          t_g16: pickN(['বাংলাদেশ মাদ্রাসা শিক্ষক প্রশিক্ষণ ইনস্টিটিউট', 'জেলা শিক্ষা অফিস', 'উপজেলা মাধ্যমিক শিক্ষা অফিস'], 2),
          t_g21: pick(['খুব সন্তুষ্ট', 'সন্তুষ্ট', 'মোটামুটি', 'অসন্তুষ্ট']),
          t_gh1: pickN(['ইংরেজি', 'গণিত', 'আরবি', 'পদার্থবিজ্ঞান', 'রসায়ন', 'আইসিটি'], 3),
          t_gh2: pick(['খুব দুর্বল', 'দুর্বল', 'মাঝারি', 'ভালো']),
          t_gh5: pickN(['সৃজনশীল ও বর্ণনামূলক প্রশ্ন', 'অনুবাদ বা ব্যাকরণ', 'গাণিতিক সমস্যা সমাধান', 'সংক্ষিপ্ত প্রশ্ন'], 2),
          t_gh9: pick(['হ্যাঁ, সবাইকে', 'শর্তসাপেক্ষে কিছু শিক্ষার্থীকে', 'না']),
          t_gh18: pick(['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করে না']),
          t_ch1: 68 + Math.floor(Math.random() * 24),
          t_ch8: pick(['২৫%-এর কম', '২৫ থেকে ৫০%', '৫১ থেকে ৭৫%', '৭৫%-এর বেশি']),
          t_ch13: pickN(['বাল্যবিবাহ', 'আর্থিক অসচ্ছলতা', 'কাজে যোগ দেওয়া', 'পড়াশোনায় অনাগ্রহ', 'পরীক্ষায় ফেলের ভয় বা ফেল করা'], 2),
          t_chh1: pick(['হ্যাঁ', 'না', 'আংশিকভাবে']), t_chh2: pick(['হ্যাঁ', 'না', 'আংশিকভাবে']),
          t_chh3: pick(['হ্যাঁ', 'না', 'আংশিকভাবে']), t_chh4: pick(['হ্যাঁ', 'না', 'আংশিকভাবে']),
          t_chh7: pick(['হ্যাঁ', 'না', 'আংশিকভাবে']),
          t_j1: pick(['আছে, পর্যাপ্ত বড়', 'আছে, তবে ছোট', 'নেই']),
          t_ny1_students: 90 + Math.floor(Math.random() * 140),
          t_ny1_teachers: 5 + Math.floor(Math.random() * 8),
          t_ny2: pick(['যথাযথ', 'শিক্ষার্থীর তুলনায় শিক্ষক কিছুটা কম', 'শিক্ষার্থীর তুলনায় শিক্ষক অনেক কম']),
          t_t1: pick(['নিয়মিত', 'মাঝে মাঝে', 'এক বা দুবার', 'কখনো না']),
          t_t2: pickN(['পাঠ পরিকল্পনা তৈরি', 'প্রশ্নপত্র ও MCQ তৈরি', 'ইংরেজি বা আরবি অনুবাদ'], 2),
          t_t5: pickN(['ব্যবহারের দক্ষতা বা প্রশিক্ষণের অভাব', 'ইন্টারনেট বা ডিভাইসের অভাব', 'বাংলা বা আরবিতে সঠিক উত্তর না পাওয়া'], 2),
          t_t12: pick(['মূলত ইতিবাচক', 'ইতিবাচক ও নেতিবাচক দুটোই', 'মূলত নেতিবাচক']),
          t_th1: pickN(['সাধারণ বিষয়ে দক্ষ ও বিষয়ভিত্তিক শিক্ষকের অভাব', 'দরিদ্র ও কম শিক্ষিত পরিবার থেকে বেশি শিক্ষার্থী আসে', 'দুর্বল ব্যবস্থাপনা ও তদারকি', 'ধর্মীয় ও সাধারণ মিলিয়ে বিষয় ও নম্বরের চাপ বেশি'], 3),
          t_d1_k: pick(LIKERT), t_d1_kh: pick(LIKERT), t_d1_g: pick(LIKERT), t_d1_gh: pick(LIKERT),
          t_d1_ng: pick(LIKERT), t_d1_ch: pick(LIKERT), t_d1_chh: pick(LIKERT), t_d1_j: pick(LIKERT),
          t_d1_jh: pick(LIKERT), t_d1_ny: pick(LIKERT), t_d1_t: pick(LIKERT), t_d1_th: pick(LIKERT),
          t_dh_sug1: pick(sugs), t_dh_complaint: pick(sugs),
          _ts: new Date(Date.now() - Math.floor(Math.random() * 86400000 * 3)).toISOString()
        };
        teacherData.push(rec); await idbPut('teachers', rec);
      }
      mirrorLS(); updateBadges(); refreshActiveView();
      showToast('৮০টি শিক্ষার্থী ও ২০টি শিক্ষক ডেমো ডাটা লোড হয়েছে!');
    }

    // =========================================================================
    // CHART ENGINE
    // =========================================================================
    let chartQueue = [], chartTimer = null;
    function destroyAllCharts() {
      chartQueue = []; clearTimeout(chartTimer); chartTimer = null;
      Object.values(charts).forEach(ch => { try { ch.destroy(); } catch (e) {} });
      charts = {};
    }
    // Build charts a few at a time so the phone UI never freezes while 30 charts appear
    function pumpCharts() {
      chartTimer = null;
      const t0 = performance.now();
      while (chartQueue.length && performance.now() - t0 < 30) {
        const [id, cfg] = chartQueue.shift();
        try {
          const el = document.getElementById(id); if (!el) continue;
          if (charts[id]) charts[id].destroy();
          charts[id] = new Chart(el.getContext('2d'), cfg);
        } catch (e) { console.warn('chart failed', id, e); }
      }
      if (chartQueue.length) chartTimer = setTimeout(pumpCharts, 16);
    }
    function ctPalette() {
      const dark = settings.theme === 'dark';
      if (!settings.mono) return {     // Colorful
        text: dark ? '#B8D4CC' : '#2C4A44', grid: dark ? 'rgba(45,212,191,0.1)' : 'rgba(15,118,110,0.1)',
        teal: '#14B8A6', deep: '#0F766E', amber: '#F59E0B', sky: '#38BDF8', rose: '#F43F5E', emerald: '#10B981', slate: '#64748B',
        lk: ['#0F766E', '#14B8A6', '#94A3B8', '#F59E0B', '#F43F5E']
      };
      return dark ? {                  // Monochrome · dark
        text: '#BDBDBD', grid: 'rgba(255,255,255,0.12)',
        teal: '#FFFFFF', deep: '#E0E0E0', amber: '#888888', sky: '#C8C8C8', rose: '#5A5A5A', emerald: '#A8A8A8', slate: '#707070',
        lk: ['#FFFFFF', '#D0D0D0', '#9A9A9A', '#6A6A6A', '#444444']
      } : {                            // Monochrome · light
        text: '#404040', grid: 'rgba(0,0,0,0.12)',
        teal: '#000000', deep: '#2A2A2A', amber: '#707070', sky: '#B8B8B8', rose: '#9A9A9A', emerald: '#4A4A4A', slate: '#858585',
        lk: ['#000000', '#3A3A3A', '#6E6E6E', '#A3A3A3', '#D0D0D0']
      };
    }
    // Horizontal-bar options with EXPLICIT scale types (so Chart.js never has to guess which axis is the category axis)
    function wrapLbl(t, n = 26) {
      t = String(t); if (t.length <= n) return t;
      const out = []; let line = '';
      t.split(' ').forEach(w => { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); });
      if (line) out.push(line);
      return out;
    }
    function hOpt(p, o = {}) {
      return {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: o.legendBottom ? 'bottom' : 'top', labels: { color: p.text, font: { family: 'Hind Siliguri' } } } },
        scales: {
          x: { type: 'linear', axis: 'x', beginAtZero: true, stacked: !!o.stacked, ...(o.max ? { max: o.max } : {}), ticks: { color: p.text, precision: 0 }, grid: { color: p.grid } },
          y: { type: 'category', axis: 'y', stacked: !!o.stacked, ticks: { color: p.text, autoSkip: false, font: { family: 'Hind Siliguri', size: 11 } }, grid: { display: false } }
        }
      };
    }
    // Keep the labels on horizontal charts readable: wrap long text into lines
    function wrapAll(cfg) {
      try { if (cfg.options && cfg.options.indexAxis === 'y' && cfg.data && cfg.data.labels) cfg.data.labels = cfg.data.labels.map(l => wrapLbl(l)); } catch (_) {}
      return cfg;
    }
    function mkChart(id, cfg) {
      if (typeof Chart === 'undefined') return;
      try { Chart.defaults.elements.bar.borderRadius = settings.mono ? 0 : 6; } catch (_) {}   // Colorful: গোল-কোণা বার
      cfg = wrapAll(cfg);
      cfg.options = Object.assign({ animation: false }, cfg.options || {});
      try {
        const cnt = (cfg.data && cfg.data.labels ? cfg.data.labels.length : 0);
        if (cfg.options && cfg.options.indexAxis === 'y' && cnt > 6) { const box = document.getElementById(id)?.parentElement; if (box) box.style.height = Math.max(290, cnt * 36 + 90) + 'px'; }
      } catch (_) {}
      if (!document.getElementById(id)) return;
      chartQueue.push([id, cfg]);
      if (!chartTimer) chartTimer = setTimeout(pumpCharts, 0);
    }
    function pct(n, d) { return d > 0 ? +((n / d) * 100).toFixed(1) : 0; }
    function cntField(arr, k) {
      const m = {};
      arr.forEach(r => {
        const v = r[k];
        (Array.isArray(v) ? v : (v ? [v] : [])).forEach(x => { m[x] = (m[x] || 0) + 1; });
      });
      return m;
    }

    // =========================================================================
    // HOMEPAGE / ANALYSIS
    // =========================================================================
    let dashFilters = {};
    function setDashFilter(k, v) { dashFilters[k] = v; renderDashboard(); }
    function resetDashFilters() { dashFilters = {}; renderDashboard(); }

    function renderDashboard() {
      destroyAllCharts();
      const insts = [...new Set([...studentData, ...teacherData].map(r => r.instCode).filter(Boolean))].sort();

      const s = studentData.filter(r =>
        (!dashFilters.inst || r.instCode === dashFilters.inst) &&
        (!dashFilters.division || r.division === dashFilters.division) &&
        (!dashFilters.member || r.collectorMember === dashFilters.member) &&
        (!dashFilters.area || r.s_q5 === dashFilters.area) &&
        (currentScope !== 'student' || (
          (!dashFilters.gender || r.s_q1 === dashFilters.gender) &&
          (!dashFilters.cls || r.s_q3 === dashFilters.cls) &&
          (!dashFilters.group || r.s_q4 === dashFilters.group) &&
          (!dashFilters.status || r.s_q6_status === dashFilters.status)
        ))
      );
      const t = teacherData.filter(r =>
        (!dashFilters.inst || r.instCode === dashFilters.inst) &&
        (!dashFilters.division || r.division === dashFilters.division) &&
        (!dashFilters.member || r.collectorMember === dashFilters.member) &&
        (currentScope !== 'teacher' || (
          (!dashFilters.tgender || r.t_gender === dashFilters.tgender) &&
          (!dashFilters.tage || r.t_age === dashFilters.tage) &&
          (!dashFilters.texp || r.t_exp === dashFilters.texp) &&
          (!dashFilters.mpo || r.t_g1 === dashFilters.mpo) &&
          (!dashFilters.trec || r.t_recruit === dashFilters.trec)
        ))
      );

      const hero = document.getElementById('dash-hero');
      const flt = document.getElementById('dash-filters');
      const kpi = document.getElementById('dash-kpis');
      const body = document.getElementById('dash-body');
      const p = ctPalette();
      const bOpt = {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: p.text, font: { family: 'Hind Siliguri' } } } },
        scales: { x: { type: 'category', axis: 'x', ticks: { color: p.text, font: { family: 'Hind Siliguri', size: 11 } }, grid: { display: false } }, y: { type: 'linear', axis: 'y', beginAtZero: true, ticks: { color: p.text }, grid: { color: p.grid } } }
      };

      const sel = (id, lbl, opts, key) => `<div><label class="text-[11px] font-bold text-[var(--text-secondary)]">${lbl}</label><select class="field-select mt-1" onchange="setDashFilter('${key}',this.value)"><option value="">সকল</option>${opts.map(o => `<option ${dashFilters[key] === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
      const divisions = typeof BDGeo !== 'undefined' ? BDGeo.DIVISIONS : [];

      const isEmpty = (currentScope === 'both' && s.length === 0 && t.length === 0) ||
                      (currentScope === 'student' && s.length === 0) ||
                      (currentScope === 'teacher' && t.length === 0);

      if (currentScope === 'both') {
        hero.innerHTML = `<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1.5">
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full tint-soft border border-[var(--border-strong)] text-[11px] font-bold text-[var(--accent-teal)]">
              <span class="pulse-dot"></span><span>শিক্ষার্থী: ${s.length} জন | শিক্ষক: ${t.length} জন</span>
            </div>
            <h2 class="text-xl sm:text-2xl font-extrabold">সমন্বিত দাখিল মাদ্রাসা গবেষণা ড্যাশবোর্ড</h2>
            <p class="text-xs sm:text-sm text-[var(--text-secondary)]">শিক্ষার্থী ও শিক্ষকদের তুলনামূলক বিশ্লেষণ ও মূল সূচকসমূহ</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button onclick="switchView('explorer')" class="btn-ghost">সব প্রশ্ন বিশ্লেষণ →</button>
            <button onclick="switchView('student-form')" class="btn-primary">নতুন শিক্ষার্থী ফরম</button>
            <button onclick="switchView('teacher-form')" class="btn-amber">নতুন শিক্ষক ফরম</button>
          </div>
        </div>`;

        flt.innerHTML = `<div class="dash-filter-both">
          ${sel('f-inst', 'প্রতিষ্ঠান কোড', insts, 'inst')}
          ${sel('f-div', 'বিভাগ', divisions, 'division')}
          ${sel('f-mem', 'ডাটা এন্ট্রি মেম্বার', TEAM, 'member')}
          ${sel('f-area', 'এলাকা (শিক্ষার্থী)', AREAS, 'area')}
          <button onclick="resetDashFilters()" class="btn-ghost h-btn-38 filter-reset">রিসেট</button>
        </div>`;

        const gpas = s.map(r => parseFloat(r.s_q6_gpa)).filter(x => !isNaN(x) && x >= 0 && x <= 5);
        const avgGpa = gpas.length ? (gpas.reduce((a, b) => a + b, 0) / gpas.length).toFixed(2) : '0.00';
        const pf = s.filter(r => r.s_q6_status === 'পাস' || r.s_q6_status === 'ফেল');
        const passPct = pct(pf.filter(r => r.s_q6_status === 'পাস').length, pf.length);
        const mpoPct = pct(t.filter(r => r.t_g1 === 'হ্যাঁ').length, t.length);
        const atts = t.map(r => parseFloat(r.t_ch1)).filter(x => !isNaN(x) && x >= 0 && x <= 100);
        const avgAtt = atts.length ? (atts.reduce((a, b) => a + b, 0) / atts.length).toFixed(1) : '0.0';

        kpi.innerHTML = [
          ['মোট শিক্ষার্থী', s.length, p.teal], ['মোট শিক্ষক', t.length, p.amber],
          ['শিক্ষার্থী গড় GPA', avgGpa, p.emerald], ['শিক্ষার্থী পাসের হার', `${passPct}%`, p.sky],
          ['MPO ভুক্ত (শিক্ষক)', `${mpoPct}%`, p.teal], ['গড় উপস্থিতি (শিক্ষক রিপোর্ট)', `${avgAtt}%`, p.amber]
        ].map(([l, v, c]) => `<div class="card p-3.5"><div class="text-[11px] font-semibold text-[var(--text-secondary)]">${l}</div><div class="num text-2xl font-extrabold mt-1" style="color:${c}">${v}</div></div>`).join('');

        if (isEmpty) { body.innerHTML = emptyStateHTML('উভয়'); return; }

        body.innerHTML = `
          <div class="space-y-3">
            <h3 class="text-sm font-bold text-[var(--accent-teal)]">ক) তুলনামূলক রিপোর্ট (শিক্ষার্থী বনাম শিক্ষক)</h3>
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div class="card p-4"><div class="text-sm font-bold mb-2">বিষয়ভিত্তিক সংকট তুলনা (%)</div><div class="chart-box-tall"><canvas id="cb-1"></canvas></div></div>
              <div class="card p-4"><div class="text-sm font-bold mb-2">AI ব্যবহারের হার তুলনা (%)</div><div class="chart-box"><canvas id="cb-2"></canvas></div></div>
              <div class="card p-4"><div class="text-sm font-bold mb-2">গাইড / নোট বই নির্ভরতা তুলনা (%)</div><div class="chart-box"><canvas id="cb-3"></canvas></div></div>
              <div class="card p-4"><div class="text-sm font-bold mb-2">যৌথ সিলেবাসের চাপ ধারণা তুলনা (%)</div><div class="chart-box"><canvas id="cb-4"></canvas></div></div>
            </div>
          </div>
          <div class="flex items-center justify-between pt-2">
            <h3 class="text-sm font-bold text-[var(--accent-teal)]">খ) শিক্ষার্থী মূল বিশ্লেষণ (সংক্ষিপ্ত)</h3>
            <button onclick="setScope('student')" class="btn-ghost text-xs">সব শিক্ষার্থী রিপোর্ট দেখুন →</button>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="card p-4"><div class="text-sm font-bold mb-2">কঠিন বিষয়সমূহ (%)</div><div class="chart-box"><canvas id="cs-1"></canvas></div></div>
            <div class="card p-4"><div class="text-sm font-bold mb-2">ক্লাস উপস্থিতির হার</div><div class="chart-box"><canvas id="cs-2"></canvas></div></div>
          </div>
          <div class="flex items-center justify-between pt-2">
            <h3 class="text-sm font-bold text-[var(--accent-amber)]">গ) শিক্ষক মূল বিশ্লেষণ (সংক্ষিপ্ত)</h3>
            <button onclick="setScope('teacher')" class="btn-ghost text-xs">সব শিক্ষক রিপোর্ট দেখুন →</button>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="card p-4"><div class="text-sm font-bold mb-2">দাখিল বনাম এসএসসি পার্থক্যের কারণ</div><div class="chart-box"><canvas id="ct-1"></canvas></div></div>
            <div class="card p-4"><div class="text-sm font-bold mb-2">পেশাগত সন্তুষ্টি</div><div class="chart-box"><canvas id="ct-2"></canvas></div></div>
          </div>
          <div class="flex items-center justify-between pt-2">
            <h3 class="text-sm font-bold text-[var(--accent-teal)]">ঘ) বিভাগীয় বিস্তার ও টিম অগ্রগতি রিপোর্ট</h3>
            <button onclick="switchView('team-tracker')" class="btn-ghost text-xs">টিম ট্র্যাকার →</button>
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="card p-4"><div class="text-sm font-bold mb-2">বিভাগভিত্তিক রেকর্ড বিতরণ (শিক্ষার্থী বনাম শিক্ষক)</div><div class="chart-box"><canvas id="cb-div"></canvas></div></div>
            <div class="card p-4"><div class="text-sm font-bold mb-2">টিম সদস্যভিত্তিক সংগ্রহ তুলনা</div><div class="chart-box"><canvas id="cb-mem"></canvas></div></div>
          </div>
        `;
        const sHard = cntField(s, 's_q23'), tWeak = cntField(t, 't_gh1'), tShort = cntField(t, 't_g10');
        mkChart('cb-1', { type: 'bar', data: { labels: SUBJECTS, datasets: [
          { label: 'শিক্ষার্থী কঠিন (%)', data: SUBJECTS.map(x => pct(sHard[x] || 0, s.length)), backgroundColor: p.rose },
          { label: 'শিক্ষক দুর্বলতা (%)', data: SUBJECTS.map(x => pct(tWeak[x] || 0, t.length)), backgroundColor: p.amber },
          { label: 'শিক্ষক সংকট (%)', data: SUBJECTS.map(x => pct(tShort[x] || 0, t.length)), backgroundColor: p.teal }
        ]}, options: bOpt });
        const aiO = ['নিয়মিত', 'মাঝে মাঝে', 'এক বা দুবার', 'কখনো না'];
        mkChart('cb-2', { type: 'bar', data: { labels: aiO, datasets: [
          { label: 'শিক্ষার্থী (%)', data: aiO.map(x => pct(s.filter(r => r.s_q74 === x).length, s.length)), backgroundColor: p.sky },
          { label: 'শিক্ষক (%)', data: aiO.map(x => pct(t.filter(r => r.t_t1 === x).length, t.length)), backgroundColor: p.amber }
        ]}, options: bOpt });
        const gO = ['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করি না'];
        mkChart('cb-3', { type: 'bar', data: { labels: gO, datasets: [
          { label: 'শিক্ষার্থী (%)', data: gO.map(x => pct(s.filter(r => r.s_q18 === x).length, s.length)), backgroundColor: p.teal },
          { label: 'শিক্ষক (%)', data: gO.map(x => pct(t.filter(r => r.t_gh18 === x).length, t.length)), backgroundColor: p.rose }
        ]}, options: bOpt });
        const cO = ['হ্যাঁ', 'না', 'আংশিকভাবে'];
        mkChart('cb-4', { type: 'bar', data: { labels: cO, datasets: [
          { label: 'শিক্ষার্থী (Q63 %)', data: cO.map(x => pct(s.filter(r => r.s_q63 === x).length, s.length)), backgroundColor: p.emerald },
          { label: 'শিক্ষক (ছ-১ %)', data: cO.map(x => pct(t.filter(r => r.t_chh1 === x).length, t.length)), backgroundColor: p.amber }
        ]}, options: bOpt });
        const topH = Object.entries(sHard).sort((a, b) => b[1] - a[1]).slice(0, 6);
        mkChart('cs-1', { type: 'bar', data: { labels: topH.map(x => x[0]), datasets: [{ label: '%', data: topH.map(x => pct(x[1], s.length)), backgroundColor: p.rose }] }, options: hOpt(p) });
        const attO = ['৯০% বা তার বেশি', '৭৫ থেকে ৮৯%', '৫০ থেকে ৭৪%', '৫০%-এর কম'];
        mkChart('cs-2', { type: 'bar', data: { labels: attO, datasets: [{ label: 'শিক্ষার্থী', data: attO.map(x => s.filter(r => r.s_q19 === x).length), backgroundColor: p.teal }] }, options: bOpt });
        const th1 = cntField(t, 't_th1');
        const th1E = Object.entries(th1).sort((a, b) => b[1] - a[1]).slice(0, 6);
        mkChart('ct-1', { type: 'bar', data: { labels: th1E.map(e => e[0]), datasets: [{ label: 'শিক্ষক', data: th1E.map(e => e[1]), backgroundColor: p.amber }] }, options: hOpt(p) });
        const satO = ['খুব সন্তুষ্ট', 'সন্তুষ্ট', 'মোটামুটি', 'অসন্তুষ্ট', 'খুব অসন্তুষ্ট'];
        mkChart('ct-2', { type: 'bar', data: { labels: satO, datasets: [{ label: 'শিক্ষক', data: satO.map(x => t.filter(r => r.t_g21 === x).length), backgroundColor: p.sky }] }, options: bOpt });
        const sDiv = {}, tDiv = {};
        s.forEach(r => { const k = r.division || 'অনির্ধারিত'; sDiv[k] = (sDiv[k] || 0) + 1; });
        t.forEach(r => { const k = r.division || 'অনির্ধারিত'; tDiv[k] = (tDiv[k] || 0) + 1; });
        const divLabels = [...new Set([...Object.keys(sDiv), ...Object.keys(tDiv)])].sort();
        mkChart('cb-div', { type: 'bar', data: { labels: divLabels, datasets: [
          { label: 'শিক্ষার্থী', data: divLabels.map(k => sDiv[k] || 0), backgroundColor: p.teal },
          { label: 'শিক্ষক', data: divLabels.map(k => tDiv[k] || 0), backgroundColor: p.amber }
        ]}, options: bOpt });
        mkChart('cb-mem', { type: 'bar', data: { labels: TEAM, datasets: [
          { label: 'শিক্ষার্থী', data: TEAM.map(m => s.filter(r => r.collectorMember === m).length), backgroundColor: p.teal },
          { label: 'শিক্ষক', data: TEAM.map(m => t.filter(r => r.collectorMember === m).length), backgroundColor: p.amber }
        ]}, options: hOpt(p, { stacked: true }) });
      }
      else if (currentScope === 'student') {
        hero.innerHTML = `<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1.5">
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full tint-soft border border-[var(--border-strong)] text-[11px] font-bold text-[var(--accent-teal)]">
              <span class="pulse-dot"></span><span>মোট শিক্ষার্থী: ${s.length} জন</span>
            </div>
            <h2 class="text-xl sm:text-2xl font-extrabold">শিক্ষার্থী জরিপ বিশ্লেষণ রিপোর্ট</h2>
            <p class="text-xs sm:text-sm text-[var(--text-secondary)]">শিক্ষার্থী জরিপের ২২টি বিস্তারিত পরিসংখ্যান চার্ট (৯২টি প্রশ্নের সব দেখতে প্রশ্নভিত্তিক বিশ্লেষণ ব্যবহার করুন)</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button onclick="setExplorerDataset('student');switchView('explorer')" class="btn-ghost shrink-0">সব ৯২ প্রশ্ন →</button>
            <button onclick="switchView('student-form')" class="btn-primary shrink-0">নতুন শিক্ষার্থী ফরম</button>
          </div>
        </div>`;

        flt.innerHTML = `<div class="dash-filter-wide">
          ${sel('f-inst', 'প্রতিষ্ঠান', insts, 'inst')}
          ${sel('f-div', 'বিভাগ', divisions, 'division')}
          ${sel('f-area', 'এলাকা', AREAS, 'area')}
          ${sel('f-gen', 'লিঙ্গ', ['ছেলে', 'মেয়ে'], 'gender')}
          ${sel('f-cls', 'শ্রেণি', ['৯ম', '১০ম', 'একাদশ', 'দ্বাদশ'], 'cls')}
          ${sel('f-grp', 'গ্রুপ', ['বিজ্ঞান', 'মানবিক', 'ব্যবসায় শিক্ষা'], 'group')}
          ${sel('f-mem', 'মেম্বার', TEAM, 'member')}
          ${sel('f-pf', 'ফলাফল', ['পাস', 'ফেল'], 'status')}
          <button onclick="resetDashFilters()" class="btn-ghost h-[38px]">রিসেট</button>
        </div>`;

        const gpas = s.map(r => parseFloat(r.s_q6_gpa)).filter(x => !isNaN(x) && x >= 0 && x <= 5);
        const avgGpa = gpas.length ? (gpas.reduce((a, b) => a + b, 0) / gpas.length).toFixed(2) : '0.00';
        const pf = s.filter(r => r.s_q6_status === 'পাস' || r.s_q6_status === 'ফেল');
        kpi.innerHTML = [
          ['মোট শিক্ষার্থী', s.length, p.teal],
          ['গড় GPA', avgGpa, p.emerald],
          ['পাসের হার (%)', `${pct(pf.filter(r => r.s_q6_status === 'পাস').length, pf.length)}%`, p.sky],
          ['৯০%+ উপস্থিতি', `${pct(s.filter(r => r.s_q19 === '৯০% বা তার বেশি').length, s.length)}%`, p.teal],
          ['AI ব্যবহারকারী', `${pct(s.filter(r => r.s_q74 && r.s_q74 !== 'কখনো না').length, s.length)}%`, p.amber],
          ['আর্থিক সমস্যা', `${pct(s.filter(r => r.s_q38 === 'নিয়মিত' || r.s_q38 === 'মাঝে মাঝে').length, s.length)}%`, p.rose]
        ].map(([l, v, c]) => `<div class="card p-3.5"><div class="text-[11px] font-semibold text-[var(--text-secondary)]">${l}</div><div class="num text-2xl font-extrabold mt-1" style="color:${c}">${v}</div></div>`).join('');

        if (isEmpty) { body.innerHTML = emptyStateHTML('শিক্ষার্থী'); return; }

        const stTitles = [
          '১. শ্রেণি ও বিভাগ অনুযায়ী গড় GPA', '২. সবচেয়ে কঠিন বিষয়সমূহ — Q23 (%)',
          '৩. পারিবারিক মাসিক আয় বনাম গড় GPA', '৪. বাবার শিক্ষাগত যোগ্যতা বনাম গড় GPA',
          '৫. মোবাইল ব্যবহারের সময় বনাম গড় GPA', '৬. ক্লাস উপস্থিতির হার (Q19)',
          '৭. গাইড বই নির্ভরতা (Q18)', '৮. ল্যাব ও লাইব্রেরি সুবিধা প্রাপ্যতা (Q60)',
          '৯. পড়াশোনায় AI ব্যবহারের হার (Q74)', '১০. ভবিষ্যৎ পরিকল্পনা (Q86)',
          '১১. মাদ্রাসা শিক্ষা সংস্কার মতামত — Likert (Q89)', '১২. পরীক্ষায় সমস্যার প্রশ্নের ধরন (Q28)',
          '১৩. দৈনিক পড়াশোনার সময় বনাম গড় GPA (Q12)', '১৪. প্রাইভেট টিউশন বা কোচিং (Q16)',
          '১৫. মোবাইল ব্যবহারের প্রধান খাত (Q15)', '১৬. কঠিন বিষয়ে সমস্যার ধরন (Q24)',
          '১৭. ক্লাস মিস করার প্রধান কারণ (Q20)', '১৮. বিদ্যুৎ সরবরাহ ও বিভ্রাটের প্রভাব (Q68/Q70)',
          '১৯. AI ব্যবহারের প্রধান খাত (Q75)', '২০. AI ব্যবহারে প্রধান বাধা (Q81)',
          '২১. সহপাঠী ঝরে পড়ার প্রধান কারণ (Q88)', '২২. দক্ষ শিক্ষকের অভাব — বিষয়ভিত্তিক (Q62)'
        ];
        body.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          ${stTitles.map((title, i) => `<div class="card p-4 ${i === 10 ? 'lg:col-span-2' : ''}"><div class="text-sm font-bold mb-2">${title}</div><div class="${i === 10 ? 'chart-box-tall' : 'chart-box'}"><canvas id="st-c-${i + 1}"></canvas></div></div>`).join('')}
        </div>`;

        const avgGpaOf = (arr) => { const g = arr.map(r => parseFloat(r.s_q6_gpa)).filter(x => !isNaN(x) && x >= 0 && x <= 5); return g.length ? +(g.reduce((a, b) => a + b, 0) / g.length).toFixed(2) : 0; };
        const clss = ['৯ম', '১০ম', 'একাদশ', 'দ্বাদশ'];
        mkChart('st-c-1', { type: 'bar', data: { labels: clss, datasets: [
          { label: 'বিজ্ঞান', data: clss.map(c => avgGpaOf(s.filter(r => r.s_q3 === c && r.s_q4 === 'বিজ্ঞান'))), backgroundColor: p.teal },
          { label: 'মানবিক', data: clss.map(c => avgGpaOf(s.filter(r => r.s_q3 === c && r.s_q4 === 'মানবিক'))), backgroundColor: p.amber },
          { label: 'ব্যবসায়', data: clss.map(c => avgGpaOf(s.filter(r => r.s_q3 === c && r.s_q4 === 'ব্যবসায় শিক্ষা'))), backgroundColor: p.sky }
        ]}, options: bOpt });
        const q23 = cntField(s, 's_q23'); const q23E = Object.entries(q23).sort((a, b) => b[1] - a[1]);
        mkChart('st-c-2', { type: 'bar', data: { labels: q23E.map(x => x[0]), datasets: [{ label: '%', data: q23E.map(x => pct(x[1], s.length)), backgroundColor: p.rose }] }, options: hOpt(p) });
        mkChart('st-c-3', { type: 'bar', data: { labels: INCOMES.slice(0, 6), datasets: [{ label: 'গড় GPA', data: INCOMES.slice(0, 6).map(x => avgGpaOf(s.filter(r => r.s_q34 === x))), backgroundColor: p.deep }] }, options: bOpt });
        mkChart('st-c-4', { type: 'bar', data: { labels: EDU_PARENT.slice(0, 7), datasets: [{ label: 'গড় GPA', data: EDU_PARENT.slice(0, 7).map(x => avgGpaOf(s.filter(r => r.s_q30 === x))), backgroundColor: p.emerald }] }, options: bOpt });
        const mO = ['১ ঘণ্টার কম', '১ থেকে ৩ ঘণ্টার কম', '৩ থেকে ৫ ঘণ্টার কম', '৫ ঘণ্টা বা তার বেশি', 'মোবাইল ফোন ব্যবহার করি না'];
        mkChart('st-c-5', { type: 'bar', data: { labels: mO, datasets: [{ label: 'গড় GPA', data: mO.map(x => avgGpaOf(s.filter(r => r.s_q14 === x))), backgroundColor: p.sky }] }, options: bOpt });
        const aO = ['৯০% বা তার বেশি', '৭৫ থেকে ৮৯%', '৫০ থেকে ৭৪%', '৫০%-এর কম'];
        mkChart('st-c-6', { type: 'bar', data: { labels: aO, datasets: [{ label: 'শিক্ষার্থী', data: aO.map(x => s.filter(r => r.s_q19 === x).length), backgroundColor: p.teal }] }, options: bOpt });
        const gO = ['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করি না'];
        mkChart('st-c-7', { type: 'bar', data: { labels: gO, datasets: [{ label: 'শিক্ষার্থী', data: gO.map(x => s.filter(r => r.s_q18 === x).length), backgroundColor: p.amber }] }, options: bOpt });
        const labCats = ['হ্যাঁ', 'আংশিকভাবে', 'না', 'এই সুবিধা নেই'];
        const labCols = [p.emerald, p.amber, p.rose, p.slate];
        mkChart('st-c-8', { type: 'bar', data: { labels: ['বিজ্ঞানাগার', 'কম্পিউটার ল্যাব', 'লাইব্রেরি'], datasets: labCats.map((c, i) => ({ label: c, data: ['s_q60_sci', 's_q60_comp', 's_q60_lib'].map(k => pct(s.filter(r => r[k] === c).length, s.length)), backgroundColor: labCols[i] })) }, options: { ...bOpt, scales: { x: { stacked: true, ticks: { color: p.text } }, y: { stacked: true, max: 100, ticks: { color: p.text }, grid: { color: p.grid } } } } });
        const aiO = ['নিয়মিত', 'মাঝে মাঝে', 'এক বা দুবার', 'কখনো না'];
        mkChart('st-c-9', { type: 'bar', data: { labels: aiO, datasets: [{ label: 'শিক্ষার্থী', data: aiO.map(x => s.filter(r => r.s_q74 === x).length), backgroundColor: p.sky }] }, options: bOpt });
        const fp = cntField(s, 's_q86');
        mkChart('st-c-10', { type: 'bar', data: { labels: Object.keys(fp), datasets: [{ label: 'শিক্ষার্থী', data: Object.values(fp), backgroundColor: p.teal }] }, options: hOpt(p) });
        const lkKeys = ['s_q89_k', 's_q89_kh', 's_q89_g', 's_q89_gh', 's_q89_ng', 's_q89_ch', 's_q89_chh', 's_q89_jh'];
        const lkCols = p.lk;
        mkChart('st-c-11', { type: 'bar', data: { labels: ['ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ', 'ছ', 'জ'].map(x => '৮৯(' + x + ')'), datasets: LIKERT.map((l, i) => ({ label: l, data: lkKeys.map(k => pct(s.filter(r => r[k] === l).length, s.length)), backgroundColor: lkCols[i] })) }, options: hOpt(p, { stacked: true, max: 100, legendBottom: true }) });
        const q28 = cntField(s, 's_q28');
        mkChart('st-c-12', { type: 'bar', data: { labels: Object.keys(q28), datasets: [{ label: 'শিক্ষার্থী', data: Object.values(q28), backgroundColor: p.rose }] }, options: hOpt(p) });
        // New Student Charts 13-22
        const stHrs = ['১ ঘণ্টার কম', '১ থেকে ২ ঘণ্টার কম', '২ থেকে ৩ ঘণ্টার কম', '৩ থেকে ৪ ঘণ্টার কম', '৪ থেকে ৫ ঘণ্টার কম', '৫ ঘণ্টা বা তার বেশি'];
        mkChart('st-c-13', { type: 'bar', data: { labels: stHrs, datasets: [{ label: 'গড় GPA', data: stHrs.map(x => avgGpaOf(s.filter(r => r.s_q12 === x))), backgroundColor: p.emerald }] }, options: bOpt });
        const q16O = ['না', '১ থেকে ২টি বিষয়ে', '৩টি বা তার বেশি বিষয়ে'];
        mkChart('st-c-14', { type: 'bar', data: { labels: q16O, datasets: [{ label: 'শিক্ষার্থী', data: q16O.map(x => s.filter(r => r.s_q16 === x).length), backgroundColor: p.teal }] }, options: bOpt });
        const q15 = cntField(s, 's_q15');
        mkChart('st-c-15', { type: 'bar', data: { labels: Object.keys(q15), datasets: [{ label: 'শিক্ষার্থী', data: Object.values(q15), backgroundColor: p.sky }] }, options: hOpt(p) });
        const q24 = cntField(s, 's_q24');
        mkChart('st-c-16', { type: 'bar', data: { labels: Object.keys(q24), datasets: [{ label: 'শিক্ষার্থী', data: Object.values(q24), backgroundColor: p.amber }] }, options: hOpt(p) });
        const q20 = cntField(s, 's_q20');
        mkChart('st-c-17', { type: 'bar', data: { labels: Object.keys(q20), datasets: [{ label: 'শিক্ষার্থী', data: Object.values(q20), backgroundColor: p.rose }] }, options: hOpt(p) });
        const eO = ['সবসময়', 'অধিকাংশ সময়', 'মাঝে মাঝে', 'প্রায়ই বিদ্যুৎ থাকে না'];
        mkChart('st-c-18', { type: 'bar', data: { labels: eO, datasets: [{ label: 'শিক্ষার্থী (বিদ্যুৎ সরবরাহ Q68)', data: eO.map(x => s.filter(r => r.s_q68 === x).length), backgroundColor: p.deep }] }, options: bOpt });
        const q75 = cntField(s, 's_q75');
        mkChart('st-c-19', { type: 'bar', data: { labels: Object.keys(q75), datasets: [{ label: 'শিক্ষার্থী', data: Object.values(q75), backgroundColor: p.teal }] }, options: hOpt(p) });
        const q81 = cntField(s, 's_q81');
        mkChart('st-c-20', { type: 'bar', data: { labels: Object.keys(q81), datasets: [{ label: 'শিক্ষার্থী', data: Object.values(q81), backgroundColor: p.amber }] }, options: hOpt(p) });
        const q88 = cntField(s, 's_q88');
        mkChart('st-c-21', { type: 'bar', data: { labels: Object.keys(q88), datasets: [{ label: 'শিক্ষার্থী', data: Object.values(q88), backgroundColor: p.rose }] }, options: hOpt(p) });
        const q62 = cntField(s, 's_q62'); const q62E = Object.entries(q62).sort((a, b) => b[1] - a[1]);
        mkChart('st-c-22', { type: 'bar', data: { labels: q62E.map(x => x[0]), datasets: [{ label: '%', data: q62E.map(x => pct(x[1], s.length)), backgroundColor: p.deep }] }, options: hOpt(p) });
      }
      else {
        hero.innerHTML = `<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1.5">
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full tint-soft border border-[var(--border-strong)] text-[11px] font-bold text-[var(--accent-amber)]">
              <span class="pulse-dot"></span><span>মোট শিক্ষক: ${t.length} জন</span>
            </div>
            <h2 class="text-xl sm:text-2xl font-extrabold">শিক্ষক জরিপ বিশ্লেষণ রিপোর্ট</h2>
            <p class="text-xs sm:text-sm text-[var(--text-secondary)]">শিক্ষক জরিপের ১৮টি বিস্তারিত পরিসংখ্যান চার্ট (সব প্রশ্ন দেখতে প্রশ্নভিত্তিক বিশ্লেষণ ব্যবহার করুন)</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button onclick="setExplorerDataset('teacher');switchView('explorer')" class="btn-ghost shrink-0">সব প্রশ্ন →</button>
            <button onclick="switchView('teacher-form')" class="btn-amber shrink-0">নতুন শিক্ষক ফরম</button>
          </div>
        </div>`;

        flt.innerHTML = `<div class="dash-filter-wide">
          ${sel('f-inst', 'প্রতিষ্ঠান', insts, 'inst')}
          ${sel('f-div', 'বিভাগ', divisions, 'division')}
          ${sel('f-tg', 'লিঙ্গ', ['পুরুষ', 'নারী'], 'tgender')}
          ${sel('f-ta', 'বয়স', ['৩০ বছরের কম', '৩০ থেকে ৩৯ বছর', '৪০ থেকে ৪৯ বছর', '৫০ বছর বা তার বেশি'], 'tage')}
          ${sel('f-te', 'অভিজ্ঞতা', ['১ বছরের কম', '১ থেকে ৩ বছর', '৪ থেকে ৯ বছর', '৯ বছরের বেশি'], 'texp')}
          ${sel('f-tm', 'MPO ভুক্তি', ['হ্যাঁ', 'না', 'প্রক্রিয়াধীন'], 'mpo')}
          ${sel('f-tr', 'নিয়োগ', ['এনটিআরসিএর সুপারিশে', 'ব্যবস্থাপনা কমিটির মাধ্যমে'], 'trec')}
          ${sel('f-mem', 'মেম্বার', TEAM, 'member')}
          <button onclick="resetDashFilters()" class="btn-ghost h-[38px]">রিসেট</button>
        </div>`;

        const atts = t.map(r => parseFloat(r.t_ch1)).filter(x => !isNaN(x) && x >= 0 && x <= 100);
        const avgAtt = atts.length ? (atts.reduce((a, b) => a + b, 0) / atts.length).toFixed(1) : '0.0';
        kpi.innerHTML = [
          ['মোট শিক্ষক', t.length, p.amber],
          ['MPO ভুক্ত প্রতিষ্ঠান', `${pct(t.filter(r => r.t_g1 === 'হ্যাঁ').length, t.length)}%`, p.teal],
          ['প্রশিক্ষণপ্রাপ্ত শিক্ষক', `${pct(t.filter(r => r.t_g13 === 'হ্যাঁ').length, t.length)}%`, p.emerald],
          ['গড় শিক্ষার্থী উপস্থিতি', `${avgAtt}%`, p.sky],
          ['AI ব্যবহারকারী শিক্ষক', `${pct(t.filter(r => r.t_t1 && r.t_t1 !== 'কখনো না').length, t.length)}%`, p.teal],
          ['পেশায় সন্তুষ্ট', `${pct(t.filter(r => r.t_g21 === 'খুব সন্তুষ্ট' || r.t_g21 === 'সন্তুষ্ট').length, t.length)}%`, p.amber]
        ].map(([l, v, c]) => `<div class="card p-3.5"><div class="text-[11px] font-semibold text-[var(--text-secondary)]">${l}</div><div class="num text-2xl font-extrabold mt-1" style="color:${c}">${v}</div></div>`).join('');

        if (isEmpty) { body.innerHTML = emptyStateHTML('শিক্ষক'); return; }

        const tcTitles = [
          '১. শিক্ষকদের সর্বোচ্চ শিক্ষাগত যোগ্যতা', '২. বিষয়ভিত্তিক শিক্ষক সংকট (গ-১০) বনাম দুর্বল বিষয় (ঘ-১)',
          '৩. পেশাগত সন্তুষ্টি (গ-২১)', '৪. প্রশিক্ষণের ধরন (গ-১৪)',
          '৫. নবম শ্রেণির পূর্ববর্তী শেখার ভিত্তি (ঘ-২)', '৬. গাইড বই নির্ভরতা (ঘ-১৮)',
          '৭. দাখিল বনাম এসএসসি পার্থক্যের কারণ (ঠ-১)', '৮. শিক্ষার্থী ঝরে পড়ার কারণ (চ-১৩)',
          '৯. অবকাঠামো ও পরিবেশ (ছ-২, ছ-৪, ছ-৭)', '১০. শিক্ষক-শিক্ষার্থী অনুপাত মূল্যায়ন (ঞ-২)',
          '১১. শিক্ষাক্ষেত্রে AI-এর প্রভাব (ট-১২)', '১২. মাদ্রাসা শিক্ষা সংস্কার মতামত — Likert (ড-১ ক–ঠ)',
          '১৩. বেতন-ভাতা সময়মতো প্রাপ্তি (গ-২)', '১৪. নিয়োগ মাধ্যম (তথ্য)',
          '১৫. ক্লাসে গড় শিক্ষার্থী (গ-৬)', '১৬. প্রশিক্ষণ প্রদানকারী সংস্থা (গ-১৬)',
          '১৭. শিক্ষকদের AI ব্যবহারের ক্ষেত্র (ট-২)', '১৮. শিক্ষকদের AI ব্যবহারে বাধা (ট-৫)'
        ];
        body.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          ${tcTitles.map((title, i) => `<div class="card p-4 ${i === 11 ? 'lg:col-span-2' : ''}"><div class="text-sm font-bold mb-2">${title}</div><div class="${i === 11 ? 'chart-box-tall' : 'chart-box'}"><canvas id="tc-c-${i + 1}"></canvas></div></div>`).join('')}
        </div>`;

        const ed = cntField(t, 't_edu');
        mkChart('tc-c-1', { type: 'bar', data: { labels: Object.keys(ed), datasets: [{ label: 'শিক্ষক', data: Object.values(ed), backgroundColor: p.teal }] }, options: bOpt });
        const sh = cntField(t, 't_g10'), wk = cntField(t, 't_gh1');
        mkChart('tc-c-2', { type: 'bar', data: { labels: SUBJECTS, datasets: [
          { label: 'শিক্ষক সংকট (%)', data: SUBJECTS.map(x => pct(sh[x] || 0, t.length)), backgroundColor: p.rose },
          { label: 'দুর্বল বিষয় (%)', data: SUBJECTS.map(x => pct(wk[x] || 0, t.length)), backgroundColor: p.amber }
        ]}, options: hOpt(p) });
        const satO = ['খুব সন্তুষ্ট', 'সন্তুষ্ট', 'মোটামুটি', 'অসন্তুষ্ট', 'খুব অসন্তুষ্ট'];
        mkChart('tc-c-3', { type: 'bar', data: { labels: satO, datasets: [{ label: 'শিক্ষক', data: satO.map(x => t.filter(r => r.t_g21 === x).length), backgroundColor: p.emerald }] }, options: bOpt });
        const tr = cntField(t, 't_g14');
        mkChart('tc-c-4', { type: 'bar', data: { labels: Object.keys(tr), datasets: [{ label: 'শিক্ষক', data: Object.values(tr), backgroundColor: p.sky }] }, options: hOpt(p) });
        const bsO = ['খুব দুর্বল', 'দুর্বল', 'মাঝারি', 'ভালো', 'খুব ভালো'];
        mkChart('tc-c-5', { type: 'bar', data: { labels: bsO, datasets: [{ label: 'শিক্ষক', data: bsO.map(x => t.filter(r => r.t_gh2 === x).length), backgroundColor: p.amber }] }, options: bOpt });
        const gO = ['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করে না'];
        mkChart('tc-c-6', { type: 'bar', data: { labels: gO, datasets: [{ label: 'শিক্ষক', data: gO.map(x => t.filter(r => r.t_gh18 === x).length), backgroundColor: p.rose }] }, options: bOpt });
        const th1 = cntField(t, 't_th1');
        mkChart('tc-c-7', { type: 'bar', data: { labels: Object.keys(th1), datasets: [{ label: 'শিক্ষক', data: Object.values(th1), backgroundColor: p.deep }] }, options: hOpt(p) });
        const dr = cntField(t, 't_ch13');
        mkChart('tc-c-8', { type: 'bar', data: { labels: Object.keys(dr), datasets: [{ label: 'শিক্ষক', data: Object.values(dr), backgroundColor: p.teal }] }, options: hOpt(p) });
        const infO = ['হ্যাঁ', 'আংশিকভাবে', 'না'];
        mkChart('tc-c-9', { type: 'bar', data: { labels: ['শ্রেণিকক্ষ (ছ-২)', 'মাল্টিমিডিয়া (ছ-৪)', 'ছাত্রী শৌচাগার (ছ-৭)'], datasets: infO.map((c, i) => ({ label: c, data: ['t_chh2', 't_chh4', 't_chh7'].map(k => pct(t.filter(r => r[k] === c).length, t.length)), backgroundColor: [p.emerald, p.amber, p.rose][i] })) }, options: { ...bOpt, scales: { x: { stacked: true, ticks: { color: p.text } }, y: { stacked: true, max: 100, ticks: { color: p.text } } } } });
        const ny = cntField(t, 't_ny2');
        mkChart('tc-c-10', { type: 'bar', data: { labels: Object.keys(ny), datasets: [{ label: 'শিক্ষক', data: Object.values(ny), backgroundColor: p.sky }] }, options: bOpt });
        const aiInf = cntField(t, 't_t12');
        mkChart('tc-c-11', { type: 'bar', data: { labels: Object.keys(aiInf), datasets: [{ label: 'শিক্ষক', data: Object.values(aiInf), backgroundColor: p.amber }] }, options: bOpt });
        const lkKeys = ['t_d1_k', 't_d1_kh', 't_d1_g', 't_d1_gh', 't_d1_ng', 't_d1_ch', 't_d1_chh', 't_d1_j', 't_d1_jh', 't_d1_ny', 't_d1_t', 't_d1_th'];
        const lkCols = p.lk;
        mkChart('tc-c-12', { type: 'bar', data: { labels: ['ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ', 'ছ', 'জ', 'ঝ', 'ঞ', 'ট', 'ঠ'].map(x => 'ড-১(' + x + ')'), datasets: LIKERT.map((l, i) => ({ label: l, data: lkKeys.map(k => pct(t.filter(r => r[k] === l).length, t.length)), backgroundColor: lkCols[i] })) }, options: hOpt(p, { stacked: true, max: 100, legendBottom: true }) });
        // New Teacher Charts 13-18
        const g2 = cntField(t, 't_g2');
        mkChart('tc-c-13', { type: 'bar', data: { labels: Object.keys(g2), datasets: [{ label: 'শিক্ষক', data: Object.values(g2), backgroundColor: p.emerald }] }, options: hOpt(p) });
        const rec = cntField(t, 't_recruit');
        mkChart('tc-c-14', { type: 'bar', data: { labels: Object.keys(rec), datasets: [{ label: 'শিক্ষক', data: Object.values(rec), backgroundColor: p.teal }] }, options: bOpt });
        const cs6 = cntField(t, 't_g6');
        mkChart('tc-c-15', { type: 'bar', data: { labels: Object.keys(cs6), datasets: [{ label: 'শিক্ষক', data: Object.values(cs6), backgroundColor: p.sky }] }, options: bOpt });
        const g16 = cntField(t, 't_g16');
        mkChart('tc-c-16', { type: 'bar', data: { labels: Object.keys(g16), datasets: [{ label: 'শিক্ষক', data: Object.values(g16), backgroundColor: p.deep }] }, options: hOpt(p) });
        const tt2 = cntField(t, 't_t2');
        mkChart('tc-c-17', { type: 'bar', data: { labels: Object.keys(tt2), datasets: [{ label: 'শিক্ষক', data: Object.values(tt2), backgroundColor: p.amber }] }, options: hOpt(p) });
        const tt5 = cntField(t, 't_t5');
        mkChart('tc-c-18', { type: 'bar', data: { labels: Object.keys(tt5), datasets: [{ label: 'শিক্ষক', data: Object.values(tt5), backgroundColor: p.rose }] }, options: hOpt(p) });
      }
    }

    // =========================================================================
    // ALL-QUESTIONS ANALYSIS EXPLORER (Dynamic Chart + Table for every field)
    // =========================================================================
    let expDataset = 'both', expFilter = '', expLastCsv = null;
    const EXP_PAIRED = [
      { k: 'pair:division', l: 'তুলনা: বিভাগ (শিক্ষার্থী বনাম শিক্ষক)', pair: 'meta', mk: 'division', sec: 'তুলনামূলক (শিক্ষার্থী বনাম শিক্ষক)' },
      { k: 'pair:district', l: 'তুলনা: জেলা (শিক্ষার্থী বনাম শিক্ষক)', pair: 'meta', mk: 'district', sec: 'তুলনামূলক (শিক্ষার্থী বনাম শিক্ষক)' },
      { k: 'pair:collectorMember', l: 'তুলনা: ডাটা এন্ট্রি মেম্বার (উভয়)', pair: 'meta', mk: 'collectorMember', sec: 'তুলনামূলক (শিক্ষার্থী বনাম শিক্ষক)' },
      { k: 'pair:instCode', l: 'তুলনা: প্রতিষ্ঠান কোড (উভয়)', pair: 'meta', mk: 'instCode', sec: 'তুলনামূলক (শিক্ষার্থী বনাম শিক্ষক)' },
      { k: 'pair:subjects', l: 'তুলনা: বিষয়ভিত্তিক সংকট / দুর্বলতা (%)', pair: 'subjects', sec: 'তুলনামূলক (শিক্ষার্থী বনাম শিক্ষক)' },
      { k: 'pair:ai', l: 'তুলনা: পড়াশোনায় AI টুল ব্যবহার (%)', pair: 'single', sk: 's_q74', tk: 't_t1', opts: ['নিয়মিত', 'মাঝে মাঝে', 'এক বা দুবার', 'কখনো না'], sec: 'তুলনামূলক (শিক্ষার্থী বনাম শিক্ষক)' },
      { k: 'pair:guide', l: 'তুলনা: গাইড / নোট বই নির্ভরতা (%)', pair: 'single', sk: 's_q18', tk: 't_gh18', opts: ['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করি না'], sec: 'তুলনামূলক (শিক্ষার্থী বনাম শিক্ষক)' },
      { k: 'pair:syllabus', l: 'তুলনা: যৌথ সিলেবাসের চাপ ধারণা (%)', pair: 'single', sk: 's_q63', tk: 't_chh1', opts: ['হ্যাঁ', 'না', 'আংশিকভাবে'], sec: 'তুলনামূলক (শিক্ষার্থী বনাম শিক্ষক)' }
    ];
    function explorerFields(ds) {
      const meta = [
        { k: 'division', l: 'বিভাগ', t: 'select', o: (typeof BDGeo !== 'undefined' ? BDGeo.DIVISIONS : []), sec: 'ট্র্যাকিং ও অবস্থান' },
        { k: 'district', l: 'জেলা', t: 'text', sec: 'ট্র্যাকিং ও অবস্থান' },
        { k: 'collectorMember', l: 'ডাটা এন্ট্রি মেম্বার', t: 'select', o: TEAM, sec: 'ট্র্যাকিং ও অবস্থান' }
      ];
      if (ds === 'both') {
        const stFields = STUDENT_SCHEMA.flatMap(sec => sec.fields.map(f => ({ ...f, k: `s:${f.k}`, rawKey: f.k, owner: 'student', sec: `শিক্ষার্থী • ${sec.title}` })));
        const tcFields = TEACHER_SCHEMA.flatMap(sec => sec.fields.map(f => ({ ...f, k: `t:${f.k}`, rawKey: f.k, owner: 'teacher', sec: `শিক্ষক • ${sec.title}` })));
        return EXP_PAIRED.concat(stFields, tcFields);
      }
      const schema = ds === 'teacher' ? TEACHER_SCHEMA : STUDENT_SCHEMA;
      return meta.concat(schema.flatMap(sec => sec.fields.map(f => ({ ...f, rawKey: f.k, owner: ds, sec: sec.title }))));
    }
    function setExplorerDataset(ds) {
      expDataset = (ds === 'teacher' || ds === 'student') ? ds : 'both';
      document.getElementById('exp-ds-both')?.classList.toggle('active', expDataset === 'both');
      document.getElementById('exp-ds-student')?.classList.toggle('active', expDataset === 'student');
      document.getElementById('exp-ds-teacher')?.classList.toggle('active', expDataset === 'teacher');
      initExplorerSelectors(true);
      renderExplorer();
    }
    function initExplorerSelectors(force) {
      const sel = document.getElementById('exp-field');
      if (!sel) return;
      if (!force && sel.options.length) return;
      const q = nfc(expFilter).toLowerCase().trim();
      const prev = sel.value;
      const list = explorerFields(expDataset).filter(f => !q || nfc(f.l + ' ' + f.sec + ' ' + f.k).toLowerCase().includes(q));
      const groups = {};
      list.forEach(f => { (groups[f.sec] = groups[f.sec] || []).push(f); });
      sel.innerHTML = list.length
        ? Object.entries(groups).map(([sec, fs]) => `<optgroup label="${esc(sec)}">${fs.map(f => `<option value="${esc(f.k)}">${esc(f.l)}</option>`).join('')}</optgroup>`).join('')
        : '<option value="">কোনো প্রশ্ন পাওয়া যায়নি</option>';
      if (prev && list.some(f => f.k === prev)) sel.value = prev;
    }
    function filterExplorerFields(val) {
      expFilter = val || '';
      initExplorerSelectors(true);
      renderExplorer();
    }
    function stepExplorer(dir) {
      const sel = document.getElementById('exp-field');
      if (!sel || !sel.options.length) return;
      const idx = Math.max(0, Math.min(sel.options.length - 1, sel.selectedIndex + dir));
      sel.selectedIndex = idx;
      renderExplorer();
    }
    function renderExplorer() {
      const host = document.getElementById('exp-output');
      const sel = document.getElementById('exp-field');
      if (!host || !sel) return;
      const key = sel.value;
      const f = explorerFields(expDataset).find(x => x.k === key);
      if (!f) { host.innerHTML = '<div class="card p-6 text-center text-xs text-[var(--text-muted)]">একটি প্রশ্ন নির্বাচন করুন।</div>'; expLastCsv = null; return; }

      // Comparative Student vs Teacher mode
      if (f.pair) {
        if (!studentData.length && !teacherData.length) { host.innerHTML = emptyStateHTML('উভয়'); expLastCsv = null; return; }
        destroyAllCharts();
        const p = ctPalette();
        const sLen = studentData.length, tLen = teacherData.length;
        const kpiHtml = `<div class="exp-kpis">
          <div class="card p-3"><div class="text-[11px] text-[var(--text-secondary)]">শিক্ষার্থী রেকর্ড</div><div class="num text-xl font-extrabold text-[var(--accent-teal)]">${sLen}</div></div>
          <div class="card p-3"><div class="text-[11px] text-[var(--text-secondary)]">শিক্ষক রেকর্ড</div><div class="num text-xl font-extrabold text-[var(--accent-amber)]">${tLen}</div></div>
          <div class="card p-3"><div class="text-[11px] text-[var(--text-secondary)]">মোট রেকর্ড</div><div class="num text-xl font-extrabold">${sLen + tLen}</div></div>
          <div class="card p-3"><div class="text-[11px] text-[var(--text-secondary)]">মোড</div><div class="text-sm font-extrabold text-[var(--accent-teal)] mt-1">তুলনামূলক (উভয়)</div></div>
        </div>`;

        let labels = [], sCounts = [], tCounts = [], t2Counts = null, isPct = true;
        if (f.pair === 'subjects') {
          const sHard = cntField(studentData, 's_q23'), tWeak = cntField(teacherData, 't_gh1'), tShort = cntField(teacherData, 't_g10');
          labels = SUBJECTS.slice();
          sCounts = labels.map(x => sHard[x] || 0);
          tCounts = labels.map(x => tWeak[x] || 0);
          t2Counts = labels.map(x => tShort[x] || 0);
        } else if (f.pair === 'single') {
          labels = f.opts.slice();
          sCounts = labels.map(x => studentData.filter(r => r[f.sk] === x).length);
          tCounts = labels.map(x => teacherData.filter(r => r[f.tk] === x).length);
        } else {
          const sm = cntField(studentData, f.mk), tm = cntField(teacherData, f.mk);
          labels = [...new Set([...Object.keys(sm), ...Object.keys(tm)])].sort();
          sCounts = labels.map(x => sm[x] || 0);
          tCounts = labels.map(x => tm[x] || 0);
          isPct = false;
        }
        const sVals = isPct ? sCounts.map(n => pct(n, sLen)) : sCounts;
        const tVals = isPct ? tCounts.map(n => pct(n, tLen)) : tCounts;
        const t2Vals = t2Counts ? t2Counts.map(n => pct(n, tLen)) : null;

        const headers = t2Vals
          ? ['অপশন / বিষয়', 'শিক্ষার্থী সংখ্যা', 'শিক্ষার্থী %', 'শিক্ষক দুর্বলতা', 'দুর্বলতা %', 'শিক্ষক সংকট', 'সংকট %']
          : ['অপশন', 'শিক্ষার্থী সংখ্যা', 'শিক্ষার্থী %', 'শিক্ষক সংখ্যা', 'শিক্ষক %', 'মোট'];
        const csvRows = labels.map((l, i) => t2Vals
          ? [l, sCounts[i], pct(sCounts[i], sLen), tCounts[i], pct(tCounts[i], tLen), t2Counts[i], pct(t2Counts[i], tLen)]
          : [l, sCounts[i], pct(sCounts[i], sLen), tCounts[i], pct(tCounts[i], tLen), sCounts[i] + tCounts[i]]
        );
        expLastCsv = { name: `BMEPAP_Compare_${f.k.replace('pair:', '')}.csv`, headers, rows: csvRows };

        const ds = [
          { label: isPct ? 'শিক্ষার্থী (%)' : 'শিক্ষার্থী', data: sVals, backgroundColor: p.teal },
          { label: t2Vals ? 'শিক্ষক দুর্বলতা (%)' : (isPct ? 'শিক্ষক (%)' : 'শিক্ষক'), data: tVals, backgroundColor: p.amber }
        ];
        if (t2Vals) ds.push({ label: 'শিক্ষক সংকট (%)', data: t2Vals, backgroundColor: p.rose });

        host.innerHTML = `${kpiHtml}
          <div class="card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="font-bold text-sm">${esc(f.l)}</h3>
              <span class="text-[11px] text-[var(--text-muted)]">শিক্ষার্থী বনাম শিক্ষক পাশাপাশি তুলনা</span>
            </div>
            <div class="chart-box${labels.length > 6 ? '-tall' : ''}"><canvas id="c-explorer"></canvas></div>
            <div class="table-scroll">
              <table class="w-full text-xs text-left min-w-[460px]">
                <thead class="text-[var(--text-secondary)] border-b border-[var(--border)]"><tr>${headers.map(h => `<th class="py-2 pr-2">${h}</th>`).join('')}</tr></thead>
                <tbody class="divide-y divide-[var(--border)]">${csvRows.map(r => `<tr><td class="py-2 pr-2 font-semibold">${esc(r[0])}</td>${r.slice(1).map((v, idx) => `<td class="num pr-2">${v}${(t2Vals ? (idx === 1 || idx === 3 || idx === 5) : (idx === 1 || idx === 3)) ? '%' : ''}</td>`).join('')}</tr>`).join('')}</tbody>
              </table>
            </div>
          </div>`;
        mkChart('c-explorer', {
          type: 'bar',
          data: { labels, datasets: ds },
          options: labels.length > 6 ? hOpt(p) : { responsive: true, maintainAspectRatio: false, scales: { x: { ticks: { color: p.text, font: { family: 'Hind Siliguri', size: 11 } }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: p.text, precision: isPct ? 1 : 0 }, grid: { color: p.grid } } }, plugins: { legend: { labels: { color: p.text, font: { family: 'Hind Siliguri' } } } } }
        });
        return;
      }

      const owner = f.owner || (expDataset === 'teacher' ? 'teacher' : 'student');
      const rKey = f.rawKey || f.k;
      const src = owner === 'teacher' ? teacherData : studentData;
      const ownerLabel = owner === 'teacher' ? 'শিক্ষক' : 'শিক্ষার্থী';
      if (!src.length) { host.innerHTML = emptyStateHTML(ownerLabel); expLastCsv = null; return; }

      destroyAllCharts();
      const nonEmpty = src.filter(r => {
        const v = r[rKey];
        return Array.isArray(v) ? v.length > 0 : (v !== undefined && v !== null && String(v).trim() !== '');
      });
      const missing = src.length - nonEmpty.length;
      const rate = pct(nonEmpty.length, src.length);
      const p = ctPalette();

      const kpiHtml = `<div class="exp-kpis">
        <div class="card p-3"><div class="text-[11px] text-[var(--text-secondary)]">মোট রেকর্ড (${ownerLabel})</div><div class="num text-xl font-extrabold text-[var(--accent-teal)]">${src.length}</div></div>
        <div class="card p-3"><div class="text-[11px] text-[var(--text-secondary)]">উত্তরদাতা (N)</div><div class="num text-xl font-extrabold">${nonEmpty.length}</div></div>
        <div class="card p-3"><div class="text-[11px] text-[var(--text-secondary)]">ফাঁকা / প্রযোজ্য নয়</div><div class="num text-xl font-extrabold text-[var(--accent-amber)]">${missing}</div></div>
        <div class="card p-3"><div class="text-[11px] text-[var(--text-secondary)]">উত্তরের হার</div><div class="num text-xl font-extrabold">${rate}%</div></div>
      </div>`;

      if (f.t === 'number') {
        const vals = nonEmpty.map(r => num(r[rKey])).filter(x => !isNaN(x));
        const d = describe(vals, f.min, f.max);
        if (!d) { host.innerHTML = kpiHtml + '<div class="card p-6 text-xs text-[var(--text-muted)]">সংখ্যাগত ডাটা পাওয়া যায়নি।</div>'; expLastCsv = null; return; }
        const bins = 6, span = Math.max(0.0001, d.max - d.min), step = span / bins;
        const labels = [], counts = [];
        for (let i = 0; i < bins; i++) {
          const lo = d.min + i * step, hi = i === bins - 1 ? d.max : d.min + (i + 1) * step;
          labels.push(`${lo.toFixed(d.max <= 5 ? 2 : 0)}–${hi.toFixed(d.max <= 5 ? 2 : 0)}`);
          counts.push(vals.filter(v => v >= lo && (i === bins - 1 ? v <= hi : v < hi)).length);
        }
        const fx = (x) => isNaN(x) ? '—' : x.toFixed(2);
        expLastCsv = { name: `BMEPAP_${owner}_${rKey}.csv`, headers: ['পরিসীমা', 'সংখ্যা', 'শতাংশ %'], rows: labels.map((l, i) => [l, counts[i], pct(counts[i], vals.length)]) };
        host.innerHTML = `${kpiHtml}
          <div class="card p-5 space-y-4">
            <h3 class="font-bold text-sm">[${ownerLabel}] ${esc(f.l)}</h3>
            <div class="chart-box"><canvas id="c-explorer"></canvas></div>
            <div class="table-scroll">
              <table class="w-full text-xs text-left min-w-[540px]">
                <thead class="text-[var(--text-secondary)] border-b border-[var(--border)]"><tr><th class="py-2">N</th><th>গড়</th><th>মধ্যমা</th><th>Min</th><th>Max</th><th>SD</th><th>Q1</th><th>Q3</th><th>IQR</th></tr></thead>
                <tbody><tr><td class="py-2 num">${d.n}</td><td class="num">${fx(d.mean)}</td><td class="num">${fx(d.med)}</td><td class="num">${fx(d.min)}</td><td class="num">${fx(d.max)}</td><td class="num">${fx(d.sd)}</td><td class="num">${fx(d.q1)}</td><td class="num">${fx(d.q3)}</td><td class="num">${fx(d.q3 - d.q1)}</td></tr></tbody>
              </table>
            </div>
          </div>`;
        mkChart('c-explorer', { type: 'bar', data: { labels, datasets: [{ label: 'সংখ্যা', data: counts, backgroundColor: p.teal }] }, options: { responsive: true, maintainAspectRatio: false, scales: { x: { ticks: { color: p.text } }, y: { beginAtZero: true, ticks: { color: p.text, precision: 0 }, grid: { color: p.grid } } }, plugins: { legend: { labels: { color: p.text } } } } });
        return;
      }

      if (f.t === 'textarea' || (f.t === 'text' && !f.o)) {
        const items = nonEmpty.map(r => ({ formNo: r.formNo, instCode: r.instCode, member: r.collectorMember || '—', txt: String(r[rKey]).trim() }));
        expLastCsv = { name: `BMEPAP_${owner}_${rKey}.csv`, headers: ['ফরম নম্বর', 'প্রতিষ্ঠান কোড', 'মেম্বার', 'উত্তর'], rows: items.map(x => [x.formNo, x.instCode, x.member, x.txt]) };
        host.innerHTML = `${kpiHtml}
          <div class="card p-5 space-y-3">
            <h3 class="font-bold text-sm">[${ownerLabel}] ${esc(f.l)} <span class="text-xs font-normal text-[var(--text-muted)]">(${items.length}টি লিখিত উত্তর)</span></h3>
            <div class="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              ${items.slice(0, 150).map(it => `<div class="card-subtle p-2.5 text-xs space-y-1"><div class="text-[var(--text-muted)] num">ফরম ${esc(it.formNo)} • ${esc(it.instCode)} • ${esc(it.member)}</div><div>${esc(it.txt)}</div></div>`).join('') || '<p class="text-xs text-[var(--text-muted)]">কোনো লিখিত উত্তর নেই।</p>'}
            </div>
          </div>`;
        return;
      }

      // Categorical (radio / select / checkbox)
      const countsMap = cntField(nonEmpty, rKey);
      const allLabels = f.o ? [...f.o, ...Object.keys(countsMap).filter(k => !f.o.includes(k))] : Object.keys(countsMap);
      const rows = allLabels.map(lbl => ({ lbl, n: countsMap[lbl] || 0, p: pct(countsMap[lbl] || 0, nonEmpty.length) }));
      const otherItems = f.other ? src.filter(r => r[rKey + '_other'] && String(r[rKey + '_other']).trim()).map(r => `${r.formNo}: ${String(r[rKey + '_other']).trim()}`) : [];
      expLastCsv = { name: `BMEPAP_${owner}_${rKey}.csv`, headers: ['অপশন', 'সংখ্যা', 'শতাংশ % (উত্তরদাতার ভিত্তিতে)'], rows: rows.map(r => [r.lbl, r.n, r.p]) };

      host.innerHTML = `${kpiHtml}
        <div class="card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="font-bold text-sm">[${ownerLabel}] ${esc(f.l)}</h3>
            <span class="text-[11px] text-[var(--text-muted)]">${f.t === 'checkbox' ? 'একাধিক উত্তর অনুমোদিত (শতাংশ N-এর ভিত্তিতে)' : 'একক উত্তর'}</span>
          </div>
          <div class="chart-box"><canvas id="c-explorer"></canvas></div>
          <div class="table-scroll">
            <table class="w-full text-xs text-left min-w-[320px]">
              <thead class="text-[var(--text-secondary)] border-b border-[var(--border)]"><tr><th class="py-2">অপশন</th><th>সংখ্যা</th><th>শতাংশ (%)</th></tr></thead>
              <tbody class="divide-y divide-[var(--border)]">${rows.map(r => `<tr><td class="py-2 font-semibold">${esc(r.lbl)}</td><td class="num">${r.n}</td><td class="num font-bold text-[var(--accent-teal)]">${r.p}%</td></tr>`).join('')}</tbody>
            </table>
          </div>
          ${otherItems.length ? `<details class="text-xs"><summary class="cursor-pointer font-bold text-[var(--accent-amber)]">"অন্যান্য" লিখিত উত্তর (${otherItems.length}টি)</summary><ul class="list-disc pl-5 mt-2 space-y-1">${otherItems.slice(0, 60).map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
        </div>`;
      mkChart('c-explorer', {
        type: 'bar',
        data: { labels: rows.map(r => r.lbl), datasets: [{ label: 'সংখ্যা', data: rows.map(r => r.n), backgroundColor: f.t === 'checkbox' ? p.amber : p.teal }] },
        options: rows.length > 5 ? hOpt(p) : { responsive: true, maintainAspectRatio: false, scales: { x: { ticks: { color: p.text, font: { family: 'Hind Siliguri', size: 11 } }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: p.text, precision: 0 }, grid: { color: p.grid } } }, plugins: { legend: { labels: { color: p.text, font: { family: 'Hind Siliguri' } } } } }
      });
    }
    function exportExplorerCSV() {
      if (!expLastCsv || !expLastCsv.rows.length) return showToast('এক্সপোর্টের জন্য কোনো ডাটা নেই', 'warn');
      const lines = [expLastCsv.headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(',')]
        .concat(expLastCsv.rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(','))).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines], { type: 'text/csv;charset=utf-8;' }));
      a.download = expLastCsv.name;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      showToast('প্রশ্নভিত্তিক CSV নামানো হয়েছে');
    }

    function emptyStateHTML(label) {
      return `<div class="card p-8 text-center space-y-3 mb-6">
        <div class="text-base font-bold text-[var(--accent-amber)]">এই মোডে (${label}) এখনো কোনো ডাটা নেই</div>
        <p class="text-xs text-[var(--text-secondary)]">নতুন ফরম এন্ট্রি করুন, Excel/CSV ইমপোর্ট করুন, অথবা বিশ্লেষণ চার্ট দেখতে উপরের <strong>ডেমো লোড</strong> বাটনে ক্লিক করুন।</p>
        <div class="flex flex-wrap justify-center gap-2.5 pb-6">
          <button onclick="switchView('${label === 'শিক্ষক' ? 'teacher-form' : 'student-form'}')" class="btn-primary">নতুন ফরম যোগ করুন</button>
          <button onclick="toggleDemoData()" class="btn-amber">ডেমো ডাটা লোড</button>
        </div>
      </div>`;
    }

    // =========================================================================
    // TEAM TRACKER
    // =========================================================================
    function renderTeamTracker() {
      const total = studentData.length + teacherData.length;
      const target = Math.max(1, parseInt(settings.teamTarget, 10) || DEFAULT_TEAM_TARGET);
      const tPct = Math.min(100, pct(total, target));
      const rows = TEAM.map(name => {
        const sc = studentData.filter(r => r.collectorMember === name).length;
        const tc = teacherData.filter(r => r.collectorMember === name).length;
        const last = [...studentData, ...teacherData].filter(r => r.collectorMember === name).map(r => r._ts).filter(Boolean).sort().reverse()[0];
        return { name, sc, tc, total: sc + tc, share: pct(sc + tc, total), last };
      }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

      document.getElementById('team-tracker-host').innerHTML = `
        <div class="card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div><h2 class="text-lg font-bold">টিম ডাটা এন্ট্রি ট্র্যাকার (${TEAM.length} জন সদস্য)</h2><p class="text-xs text-[var(--text-secondary)]">${TEAM.slice(0, -1).join(', ')} ও ${TEAM[TEAM.length - 1]}</p></div>
            <div class="flex items-center gap-2 text-xs"><span>টার্গেট:</span><input type="number" min="1" value="${target}" onchange="settings.teamTarget=Math.max(1,parseInt(this.value,10)||DEFAULT_TEAM_TARGET);saveSettings();renderTeamTracker()" class="field-input !w-20 !py-1 text-center num font-bold" /></div>
          </div>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="card-subtle p-3.5"><div class="text-xs text-[var(--text-secondary)]">মোট এন্ট্রি</div><div class="num text-2xl font-bold text-[var(--accent-teal)]">${total}</div></div>
            <div class="card-subtle p-3.5"><div class="text-xs text-[var(--text-secondary)]">টার্গেট অগ্রগতি</div><div class="num text-2xl font-bold text-[var(--accent-amber)]">${tPct}%</div></div>
            <div class="card-subtle p-3.5"><div class="text-xs text-[var(--text-secondary)]">বাকি আছে</div><div class="num text-2xl font-bold">${Math.max(0, target - total)}</div></div>
            <div class="card-subtle p-3.5"><div class="text-xs text-[var(--text-secondary)]">সর্বোচ্চ এন্ট্রিদাতা</div><div class="text-xl font-bold text-[var(--accent-teal)]">${rows[0].total > 0 ? rows[0].name : '—'}</div></div>
          </div>
          <div class="h-2.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden"><div class="h-full bg-gradient-to-r from-teal-500 to-amber-400" style="width:${tPct}%"></div></div>
        </div>
        <div class="card p-4 table-scroll">
          <table class="w-full text-sm text-left min-w-[640px]">
            <thead class="text-xs text-[var(--text-secondary)] border-b border-[var(--border)]"><tr><th class="py-2">র‍্যাংক</th><th>সদস্য</th><th>শিক্ষার্থী</th><th>শিক্ষক</th><th>মোট</th><th>% অংশ</th><th>সর্বশেষ এন্ট্রি</th><th>অ্যাকশন</th></tr></thead>
            <tbody class="divide-y divide-[var(--border)]">${rows.map((m, i) => `<tr><td class="py-2.5 num font-bold">#${i + 1}</td><td class="font-bold">${m.name}</td><td class="num">${m.sc}</td><td class="num">${m.tc}</td><td class="num font-bold text-[var(--accent-teal)]">${m.total}</td><td class="num">${m.share}%</td><td class="text-xs text-[var(--text-secondary)]">${m.last ? new Date(m.last).toLocaleString('bn-BD') : '—'}</td><td><button onclick="switchView('records');document.getElementById('tbl-member').value='${m.name}';renderRecordsTable()" class="btn-ghost !py-1 !px-2 text-xs">ডাটা দেখুন</button></td></tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="card p-5"><div class="text-sm font-bold mb-2">সদস্যভিত্তিক তুলনা (শিক্ষার্থী বনাম শিক্ষক)</div><div class="chart-box"><canvas id="c-team-stack"></canvas></div></div>
      `;
      const p = ctPalette();
      mkChart('c-team-stack', { type: 'bar', data: { labels: TEAM, datasets: [
        { label: 'শিক্ষার্থী', data: TEAM.map(n => studentData.filter(r => r.collectorMember === n).length), backgroundColor: p.teal },
        { label: 'শিক্ষক', data: TEAM.map(n => teacherData.filter(r => r.collectorMember === n).length), backgroundColor: p.amber }
      ]}, options: hOpt(p, { stacked: true }) });
    }

    // =========================================================================
    // CROSS-TAB, CHI-SQUARE (LANCZOS GAMMA) & DESCRIPTIVE STATS
    // =========================================================================
    function logGamma(z) {
      const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
      let x = z, y = z, tmp = x + 5.5;
      tmp -= (x + 0.5) * Math.log(tmp);
      let ser = 1.000000000190015;
      for (let j = 0; j < 6; j++) ser += c[j] / ++y;
      return -tmp + Math.log(2.5066282746310005 * ser / x);
    }
    function lowerIncGammaQ(a, x) {
      if (x <= 0) return 1;
      if (x < a + 1) {
        let ap = a, sum = 1 / a, del = sum;
        for (let n = 1; n <= 100; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-10) break; }
        return 1 - sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
      }
      let b = x + 1 - a, c = 1 / 1e-30, d = 1 / b, h = d;
      for (let i = 1; i <= 100; i++) {
        const an = -i * (i - a); b += 2;
        d = an * d + b; if (Math.abs(d) < 1e-30) d = 1e-30;
        c = b + an / c; if (Math.abs(c) < 1e-30) c = 1e-30;
        d = 1 / d; const del = d * c; h *= del;
        if (Math.abs(del - 1) < 1e-10) break;
      }
      return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
    }
    function chiSquareP(chi2, df) {
      if (chi2 <= 0 || df <= 0) return 1;
      return Math.max(0, Math.min(1, lowerIncGammaQ(df / 2, chi2 / 2)));
    }
    function setCTDataset(ds) {
      currentCTDataset = ds;
      document.getElementById('ct-ds-student').classList.toggle('active', ds === 'student');
      document.getElementById('ct-ds-teacher').classList.toggle('active', ds === 'teacher');
      saveUIState();
      initCTSelectors(); runCrossTab(); renderDescStats();
    }
    function initCTSelectors() {
      const opts = currentCTDataset === 'student'
        ? [['s_q5', 'এলাকা'], ['s_q1', 'লিঙ্গ'], ['s_q3', 'শ্রেণি'], ['s_q4', 'বিভাগ'], ['s_q6_status', 'পাস/ফেল'], ['s_q19', 'উপস্থিতি'], ['s_q34', 'পরিবারের আয়'], ['s_q74', 'AI ব্যবহার'], ['s_q18', 'গাইড নির্ভরতা']]
        : [['t_g1', 'MPO ভুক্তি'], ['t_gender', 'লিঙ্গ'], ['t_age', 'বয়স'], ['t_exp', 'অভিজ্ঞতা'], ['t_g13', 'প্রশিক্ষণ'], ['t_g21', 'সন্তুষ্টি'], ['t_t1', 'AI ব্যবহার'], ['t_gh18', 'গাইড নির্ভরতা']];
      const rEl = document.getElementById('ct-row'), cEl = document.getElementById('ct-col');
      rEl.innerHTML = opts.map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
      cEl.innerHTML = opts.map(([k, l], i) => `<option value="${k}" ${i === 4 || i === 1 ? 'selected' : ''}>${l}</option>`).join('');
    }
    function runCrossTab() {
      const src = currentCTDataset === 'student' ? studentData : teacherData;
      const rk = document.getElementById('ct-row').value, ck = document.getElementById('ct-col').value;
      const data = src.filter(r => r[rk] && r[ck]);
      const out = document.getElementById('ct-output');
      if (!data.length) { out.innerHTML = '<p class="text-xs text-[var(--text-muted)]">পর্যাপ্ত ডাটা নেই।</p>'; return; }
      const rVals = [...new Set(data.map(r => r[rk]))], cVals = [...new Set(data.map(r => r[ck]))];
      const mat = {}, rTot = {}, cTot = {};
      rVals.forEach(rv => { mat[rv] = {}; rTot[rv] = 0; cVals.forEach(cv => { mat[rv][cv] = 0; cTot[cv] = cTot[cv] || 0; }); });
      data.forEach(r => { mat[r[rk]][r[ck]]++; rTot[r[rk]]++; cTot[r[ck]]++; });
      const N = data.length;
      let chi2 = 0;
      rVals.forEach(rv => cVals.forEach(cv => { const e = (rTot[rv] * cTot[cv]) / N; if (e > 0) chi2 += Math.pow(mat[rv][cv] - e, 2) / e; }));
      const df = Math.max(1, (rVals.length - 1) * (cVals.length - 1));
      const pVal = chiSquareP(chi2, df);
      const minDim = Math.max(1, Math.min(rVals.length - 1, cVals.length - 1));
      const v = Math.sqrt(chi2 / (N * minDim));

      out.innerHTML = `
        <div class="mb-3 flex flex-wrap gap-3 text-xs font-bold num text-[var(--accent-teal)]">
          <span>N = ${N}</span><span>χ² = ${chi2.toFixed(3)}</span><span>df = ${df}</span><span>Cramér's V = ${v.toFixed(3)}</span>
          <span class="text-[var(--accent-amber)]">p-value = ${pVal < 0.0001 ? '< 0.0001' : pVal.toFixed(4)}</span>
        </div>
        <table class="w-full text-xs text-left border border-[var(--border)]">
          <thead class="bg-[var(--bg-subtle)]"><tr><th class="p-2 border border-[var(--border)]">Row \\ Col</th>${cVals.map(c => `<th class="p-2 border border-[var(--border)]">${esc(c)}</th>`).join('')}<th class="p-2 border border-[var(--border)]">মোট</th></tr></thead>
          <tbody>${rVals.map(rv => `<tr><td class="p-2 font-bold border border-[var(--border)]">${esc(rv)}</td>${cVals.map(cv => `<td class="p-2 num border border-[var(--border)]">${mat[rv][cv]} (${pct(mat[rv][cv], rTot[rv])}%)</td>`).join('')}<td class="p-2 num font-bold border border-[var(--border)]">${rTot[rv]}</td></tr>`).join('')}</tbody>
        </table>`;
    }

    // =========================================================================
    // THEMATIC CODING
    // =========================================================================

    // =========================================================================
    // DATA TABLE, DETAIL MODAL, EXPORTS & BULK IMPORT
    // =========================================================================
    function setTableTab(tab) {
      currentTableTab = tab;
      document.getElementById('tbl-tab-student').classList.toggle('active', tab === 'student');
      document.getElementById('tbl-tab-teacher').classList.toggle('active', tab === 'teacher');
      saveUIState();
      renderRecordsTable();
    }


    // =========================================================================
    // SYNC, BACKUP & CLEAR ALL MODAL
    // =========================================================================
    function openClearAllModal() {
      openModal('সব ডাটা মুছবেন?', `${Sync.localCount() + Sync.counts().pending ? `<p class="text-sm font-bold text-amber-400 mb-2">⚠️ ${Sync.localCount() + Sync.counts().pending}টি ফরম এখনো সাবমিট করা হয়নি (শুধু এই ফোনে আছে) — মুছলে সেগুলো আর ফিরবে না!</p>` : ''}<p class="text-sm">${Sync.enabled() ? 'সিঙ্ক চালু আছে: এতে শুধু <b>এই ফোনের কপি</b> মুছবে এবং Google Sheet থেকে আবার নামবে। শিট ও অন্যদের ডাটা মুছবে না।' : 'আপনি কি নিশ্চিত যে শিক্ষার্থী ও শিক্ষকের সকল ডাটা স্থায়ীভাবে মুছে ফেলতে চান?'}</p>`,
        `<button onclick="closeModal()" class="btn-ghost">বাতিল</button><button onclick="confirmClearAll()" class="btn-danger">হ্যাঁ, সব মুছুন</button>`);
    }
    async function confirmClearAll() {
      const live = Sync.enabled();
      for (const r of studentData) await idbDel('students', r.id);
      for (const r of teacherData) await idbDel('teachers', r.id);
      studentData = []; teacherData = []; Sync.dropLocal();
      mirrorLS(); updateBadges(); closeModal(); refreshActiveView();
      if (live) { Sync.resetCursor(); Sync.syncNow(false); showToast('এই ফোনের ডাটা মুছেছে; Google Sheet-এর ডাটা অক্ষত — এখনই আবার নামানো হচ্ছে', 'warn'); }
      else showToast('সকল ডাটা মুছে ফেলা হয়েছে', 'warn');
    }

    function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    // ---- UI / feature functions (replace the originals) ----
    function showToast(msg, type = 'info', action) {
      const w = document.getElementById('toast-wrap');
      const el = document.createElement('div');
      el.className = 'toast';
      const dot = document.createElement('span');   // info = ok, warn, error (মনোক্রোমে আকৃতি দিয়ে আলাদা)
      dot.className = 'sdot ' + (type === 'error' ? 'err' : type === 'warn' ? 'warn' : 'ok');
      dot.style.cssText = 'width:8px;height:8px;border-radius:99px;flex-shrink:0;';
      const t = document.createElement('span'); t.textContent = msg;
      el.append(dot, t);
      if (action) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-action'; b.textContent = action.label;
        b.onclick = () => { action.fn(); el.remove(); };
        el.append(b);
      }
      w.appendChild(el);
      setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, action ? 8000 : 3400);
    }
    let lsMirrorOk = true, formErrors = { student: [], teacher: [] }, saving = false, renamedMembers = [];
    let mirrorTimer = null;
    function mirrorLS() { clearTimeout(mirrorTimer); mirrorTimer = setTimeout(mirrorNow, 800); }
    function mirrorNow() {
      clearTimeout(mirrorTimer); mirrorTimer = null;
      let ok = true;
      try {
        const s = JSON.stringify(studentData), t = JSON.stringify(teacherData);
        if (s.length + t.length > 3800000) throw new Error('size-guard');
        localStorage.setItem(LS_S, s); localStorage.setItem(LS_T, t);
      } catch (e) {
        ok = false;
        try { localStorage.removeItem(LS_S); localStorage.removeItem(LS_T); } catch (_) {}
      }
      if (!ok && lsMirrorOk) showToast('ব্রাউজারের অতিরিক্ত ব্যাকআপের জায়গা ভরে গেছে। এখনই JSON ব্যাকআপ নামিয়ে রাখুন।', 'warn');
      lsMirrorOk = ok;
      const bm = document.getElementById('backup-meta');
      if (bm) bm.textContent = `সর্বশেষ সংরক্ষণ: ${new Date().toLocaleString('bn-BD')} (শিক্ষার্থী: ${studentData.length}, শিক্ষক: ${teacherData.length})`;
      renderBackupBanner();
    }
    const flushMirror = () => { if (mirrorTimer) mirrorNow(); };
    window.addEventListener('pagehide', flushMirror);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushMirror(); });
    async function initDB() {
      db = await openDB();
      const s = await idbAll('students'), t = await idbAll('teachers');
      if (s && t) { studentData = s; teacherData = t; }
      else {
        try {
          studentData = JSON.parse(localStorage.getItem(LS_S) || '[]');
          teacherData = JSON.parse(localStorage.getItem(LS_T) || '[]');
        } catch (e) { studentData = []; teacherData = []; }
      }
      // One-time normalisation of old data: NFC text, tidy codes, safe ids
      for (const [kind, arr, store] of [['student', studentData, 'students'], ['teacher', teacherData, 'teachers']]) {
        for (let i = 0; i < arr.length; i++) {
          const old = arr[i], n = normalizeRecord(old, kind);
          if (JSON.stringify(old) !== JSON.stringify(n)) {
            arr[i] = n;
            if (old.collectorMember === 'Nuri') renamedMembers.push([kind, n]);
            if (old.id !== n.id) await idbDel(store, old.id);
            await idbPut(store, n);
          }
        }
      }
      mirrorLS();
    }
    function renderBackupBanner() {
      const el = document.getElementById('backup-banner'); if (!el) return;
      const total = studentData.filter(r => !r.isDemo).length + teacherData.filter(r => !r.isDemo).length;
      const stale = settings.lastBackupAt && (Date.now() - settings.lastBackupAt > 864e5);
      let msg = '';
      if (!lsMirrorOk && total) msg = 'ব্রাউজারের ব্যাকআপ-জায়গা ভরে গেছে — এখনই JSON ব্যাকআপ নিন।';
      else if (settings.sinceBackup >= 20) msg = `ব্যাকআপের পর ${settings.sinceBackup}টি নতুন ফরম জমেছে — ব্যাকআপ নিয়ে রাখুন।`;
      else if (total && settings.sinceBackup > 0 && (stale || !settings.lastBackupAt) && total >= 5) msg = 'আজকের ডাটার ব্যাকআপ নেওয়া হয়নি।';
      el.classList.toggle('hidden', !msg);
      el.innerHTML = msg ? `<span>${esc(msg)}</span><button type="button" class="btn-amber !py-1 !px-3 text-xs" onclick="downloadJSONBackup()">এখনই ব্যাকআপ নিন</button>` : '';
    }
    async function renderHealth() {
      Sync.renderStatus();
      const host = document.getElementById('health-host'); if (!host) return;
      const dups = {}; [...studentData.map(r => ['s', r]), ...teacherData.map(r => ['t', r])].forEach(([k, r]) => { const key = k + dupKey(r); (dups[key] = dups[key] || []).push(r); });
      const dupN = Object.values(dups).filter(a => a.length > 1).length;
      const low = studentData.filter(r => completeness('student', r) < 30).length + teacherData.filter(r => completeness('teacher', r) < 30).length;
      const demo = studentData.filter(r => r.isDemo).length + teacherData.filter(r => r.isDemo).length;
      const row = (ok, label, extra = '') => `<li class="flex items-start gap-2"><span class="mt-1.5 w-2 h-2 rounded-full shrink-0 sdot ${ok ? 'ok' : 'bad'}"></span><span>${label}${extra ? ` <span class="text-[var(--text-muted)]">${extra}</span>` : ''}</span></li>`;
      host.innerHTML = `<h3 class="font-bold text-base">ডাটা পরীক্ষা</h3><ul class="text-sm space-y-1.5">
        ${db ? '' : row(false, 'ফোনের মূল স্টোরেজ চালু নেই। JSON ব্যাকআপ নিন।')}
        ${lsMirrorOk ? '' : row(false, 'অতিরিক্ত ব্যাকআপের জায়গা ভরে গেছে। JSON ব্যাকআপ নিন।')}
        ${row(dupN === 0, dupN ? `${dupN}টি ডুপ্লিকেট ফরম নম্বর পাওয়া গেছে` : 'কোনো ডুপ্লিকেট ফরম নেই', dupN ? '(ডাটা টেবিলে ফরম নং খুঁজে একটি মুছুন)' : '')}
        ${row(low === 0, low ? `${low}টি ফরমের পূর্ণতা ৩০%-এর কম` : 'সব ফরমের পূর্ণতা ৩০%-এর বেশি')}
        ${row(demo === 0, demo ? `${demo}টি ডেমো রেকর্ড আছে — চূড়ান্ত বিশ্লেষণের আগে মুছুন` : 'ডেমো ডাটা নেই')}
        ${row(!!navigator.serviceWorker?.controller, navigator.serviceWorker?.controller ? 'ইন্টারনেট ছাড়াও চলবে' : 'ইন্টারনেট ছাড়া চালাতে একবার রিলোড দিন')}</ul>`;
    }
    function refreshField(kind, key) {
      const f = flatFields(kind).find(x => x.k === key);
      const wrap = document.querySelector(`#${kind}-form-host [data-fk="${key}"]`);
      if (!f || !wrap) return renderDynamicForm(kind, true);
      if (SKIP_RULES.some(r => r.trigger === key)) return renderDynamicForm(kind, true);
      const t = document.createElement('div');
      t.innerHTML = renderFieldHTML(kind, f, getDraftObj(kind));
      wrap.replaceWith(t.firstElementChild);
      if (kind === 'teacher') updateLiveRatio();
    }
    function jumpToError(kind, key) {
      const er = (formErrors[kind] || []).find(e => e.key === key);
      if (er && er.step) activeStep[kind] = er.step;
      renderDynamicForm(kind, true);
      const el = key && document.querySelector(`#${kind}-form-host [data-fk="${key}"]`);
      (el || document.getElementById(`${kind}-form-host`)).scrollIntoView({ behavior: 'smooth', block: 'center' });
      const inp = el && el.querySelector('input,textarea,select'); if (inp && inp.type !== 'radio' && inp.type !== 'checkbox') inp.focus({ preventScroll: true });
    }
    function showSubmitToast(kindLabel, formNo, r, ok) {
      const s = (r && r.status) || 'error';
      if (s === 'ok') showToast(`${kindLabel} ফরম (${formNo}) সাবমিট হয়েছে — Google Sheet-এ সিঙ্ক ✓`);
      else if (s === 'nosheet') showToast(`${kindLabel} ফরম (${formNo}) সংরক্ষিত — Google Sheet এখনো সংযুক্ত নয়; সংযোগ দিলে নিজেই যাবে`, 'warn');
      else if (s === 'offline') showToast(`${kindLabel} ফরম (${formNo}) সাবমিট করা আছে — ইন্টারনেট নেই, নেট এলে নিজেই শিটে যাবে`, 'warn');
      else if (s === 'demo') showToast('ডেমো ফরম শিটে যায় না', 'warn');
      else showToast(`${kindLabel} ফরম (${formNo}) এখনো শিটে যায়নি${r && r.error ? ' (' + r.error + ')' : ''} — আবার চেষ্টা হবে, "সিঙ্ক সমস্যা" চাপলে এখনই চেষ্টা করবে`, 'error');
    }
    async function submitLocal(kind, id) {
      const r = (kind === 'student' ? studentData : teacherData).find(x => x.id === id); if (!r) return;
      const res = await Sync.submit(kind, r);
      showSubmitToast(kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক', r.formNo, res, true);
      if (currentView === 'records') renderRecordsTable();
    }
    async function submitForm(e, kind, batchNext, doSubmit) {
      if (e && e.preventDefault) e.preventDefault();
      if (saving) return; saving = true;
      try {
        const isEdit = !!editTarget[kind];
        const list = kind === 'student' ? studentData : teacherData;
        if (!requireMemberSelected(kind)) return;
        const obj = getDraftObj(kind);
        if (!isEdit) {
          obj.formNo = nextSerialFor(kind, obj.collectorMember);
        } else {
          obj.formNo = normCode(obj.formNo);
        }
        obj.instCode = normCode(obj.instCode);
        const res = validateRecord(kind, obj);
        const pre = [];
        if (!obj.formNo) {
          pre.push({
            key: null,
            msg: serialRangeOf(obj.collectorMember)
              ? `"${obj.collectorMember}"-এর সিরিয়াল রেঞ্জ (${formatSerialRange(kind, obj.collectorMember)}) শেষ হয়ে গেছে`
              : 'সিরিয়াল নম্বর তৈরি করা যায়নি — মেম্বার নির্বাচন করুন',
            step: null
          });
        }
        if (!obj.instCode) pre.push({ key: null, msg: 'প্রতিষ্ঠান কোড আবশ্যক', step: null });
        if (obj.formNo && isEdit && obj.instCode && list.some(r => r.id !== obj.id && dupKey(r) === dupKey(obj)))
          pre.push({ key: null, msg: `ফরম নম্বর "${obj.formNo}" এই প্রতিষ্ঠানে আগেই এন্ট্রি করা হয়েছে`, step: null });
        if (obj.formNo && !isEdit && list.some(r => !r.isDemo && r.id !== obj.id && normCode(r.formNo) === obj.formNo))
          pre.push({ key: null, msg: `সিরিয়াল নম্বর "${obj.formNo}" আগেই ব্যবহৃত হয়েছে — আবার চেষ্টা করুন`, step: null });
        formErrors[kind] = [...pre, ...res.errors];
        if (formErrors[kind].length) {
          renderDynamicForm(kind, true);
          showToast(`${formErrors[kind].length}টি সমস্যা ঠিক করে আবার সংরক্ষণ করুন`, 'error');
          document.querySelector(`#${kind}-form-host .form-errors`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        const prev = isEdit ? list.find(r => r.id === obj.id) : null;
        if (!isEdit) {
          res.cleaned.formNo = allocateLocalSerial(kind, obj.collectorMember);
          if (!res.cleaned.formNo) {
            showToast('সিরিয়াল রেঞ্জ শেষ হয়ে গেছে', 'error');
            return;
          }
        }
        const rec = {
          ...res.cleaned,
          id: isEdit ? obj.id : newId(kind),
          type: kind,
          isDemo: isEdit ? !!obj.isDemo : false,
          _ts: prev && prev._ts ? prev._ts : new Date().toISOString(),
          ...(isEdit ? { _upd: new Date().toISOString() } : {})
        };
        if (rec.formNo && rec.collectorMember) bumpSerialHwm(kind, rec.collectorMember, rec.formNo);
        if (!doSubmit) Sync.stage(kind, rec, !isEdit);       // সংরক্ষণ: শুধু এই ফোনে থাকে, শিটে যায় না
        const ok = await idbPut(kind === 'student' ? 'students' : 'teachers', rec);
        if (isEdit) { const idx = list.findIndex(r => r.id === rec.id); if (idx >= 0) list[idx] = rec; else list.push(rec); editTarget[kind] = null; }
        else { list.push(rec); settings.sinceBackup = (settings.sinceBackup || 0) + 1; saveSettings(); try { localStorage.removeItem(draftKeyOf(kind)); } catch (_) {} }
        formErrors[kind] = [];
        mirrorLS(); updateBadges();
        const kindLabel = kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক';
        if (!db) mirrorNow();
        if (!ok && db) showToast('ডাটাবেজে লিখতে সমস্যা হয়েছে — এখনই JSON ব্যাকআপ নিন', 'error');
        else if (!doSubmit) showToast(`${kindLabel} ফরম (${rec.formNo}) এই ফোনে সংরক্ষিত হয়েছে — শিটে পাঠাতে "সাবমিট করুন" চাপুন`);
        if (doSubmit) Sync.submit(kind, rec, { isNew: !isEdit }).then(r => showSubmitToast(kindLabel, r && r.formNo ? r.formNo : rec.formNo, r, ok));
        if (isEdit) { currentTableTab = kind; switchView('records'); setTableTab(kind); return; }
        if (batchState.batchMode) {
          if (TEAM.includes(rec.collectorMember)) batchState.activeMember = rec.collectorMember;
          if (rec.instCode) batchState.batchInst = rec.instCode;
          if (rec.division) batchState.batchDivision = rec.division;
          if (rec.district) batchState.batchDistrict = rec.district;
          if (rec.date) { batchState.batchDate = rec.date; batchState.batchDateDay = today(); }
          saveBatchSettings(); syncBatchUI();
          if (batchNext && kind === 'student' && rec.s_q5) setDraftObj(kind, { s_q5: rec.s_q5 });
        } else if (batchNext) {
          setDraftObj(kind, { division: rec.division, district: rec.district, instCode: rec.instCode, date: rec.date, ...(kind === 'student' && rec.s_q5 ? { s_q5: rec.s_q5 } : {}) });
        }
        activeStep[kind] = kind === 'student' ? 'k' : 'tk';
        saveUIState();
        renderDynamicForm(kind);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } finally { saving = false; }
    }

    // ---------- Descriptive statistics (sample SD, linear-interpolated quartiles, zeros kept) ----------
    function quantile(a, p) { const h = (a.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h); return a[lo] + (a[hi] - a[lo]) * (h - lo); }
    function describe(raw, lo, hi) {
      const a = raw.filter(x => !isNaN(x) && isFinite(x) && (lo === undefined || x >= lo) && (hi === undefined || x <= hi)).sort((x, y) => x - y);
      if (!a.length) return null;
      const n = a.length, mean = a.reduce((s, x) => s + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : NaN;
      return { n, mean, med: quantile(a, .5), min: a[0], max: a[n - 1], sd, q1: quantile(a, .25), q3: quantile(a, .75) };
    }
    function renderDescStats() {
      const S = studentData, T = teacherData;
      const specs = currentCTDataset === 'student'
        ? [['GPA (Q6)', S.map(r => num(r.s_q6_gpa)), 0, 5], ['বয়স (Q2)', S.map(r => num(r.s_q2)), 5, 40], ['পরিবারের সদস্য', S.map(r => num(r.s_q35_total)), 0], ['ভাইবোন', S.map(r => num(r.s_q35_sib)), 0]]
        : [['গড় উপস্থিতি % (চ-১)', T.map(r => num(r.t_ch1)), 0, 100], ['মোট শিক্ষার্থী (ঞ-১)', T.map(r => num(r.t_ny1_students)), 0], ['শিক্ষক-শিক্ষার্থী অনুপাত', T.map(r => num(r.t_ny1_teachers) > 0 ? num(r.t_ny1_students) / num(r.t_ny1_teachers) : NaN), 0]];
      const f = (x) => isNaN(x) ? '—' : x.toFixed(2);
      const rows = specs.map(([label, raw, lo, hi]) => {
        const d = describe(raw, lo, hi);
        if (!d) return `<tr><td class="py-2 font-semibold">${label}</td><td colspan="9" class="num text-[var(--text-muted)]">ডাটা নেই</td></tr>`;
        return `<tr><td class="py-2 font-semibold">${label}</td><td class="num">${d.n}</td><td class="num">${f(d.mean)}</td><td class="num">${f(d.med)}</td><td class="num">${f(d.min)}</td><td class="num">${f(d.max)}</td><td class="num">${f(d.sd)}</td><td class="num">${f(d.q1)}</td><td class="num">${f(d.q3)}</td><td class="num">${f(d.q3 - d.q1)}</td></tr>`;
      }).join('');
      document.getElementById('desc-stats-host').innerHTML = `<table class="w-full text-xs text-left min-w-[720px]"><thead class="text-[var(--text-secondary)] border-b border-[var(--border)]"><tr><th class="py-2">ভেরিয়েবল</th><th>N</th><th>গড়</th><th>মধ্যমা</th><th>Min</th><th>Max</th><th>SD (n−1)</th><th>Q1</th><th>Q3</th><th>IQR</th></tr></thead><tbody class="divide-y divide-[var(--border)]">${rows}</tbody></table><p class="text-[11px] text-[var(--text-muted)] mt-2">শূন্য (০) মান গণনায় থাকে; ফাঁকা ও সীমার বাইরের মান বাদ যায়। SD নমুনা-সূত্রে (n−1), কোয়ার্টাইল রৈখিক ইন্টারপোলেশনে।</p>`;
    }

    // ---------- Thematic coding ----------
    let thFilter = '', thLimit = 30;
    const textFieldList = () => [...STUDENT_SCHEMA.flatMap(s => s.fields.map(f => ({ ...f, kind: 'student' }))), ...TEACHER_SCHEMA.flatMap(s => s.fields.map(f => ({ ...f, kind: 'teacher' })))].filter(f => f.t === 'textarea');
    function initThematicSelect() {
      const sel = document.getElementById('th-field'); if (sel.options.length) return;
      sel.innerHTML = `<option value="__all__">সব লিখিত উত্তর (একত্রে)</option>` + textFieldList().map(f => `<option value="${f.k}">${f.kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'}: ${esc(f.l)}</option>`).join('');
    }
    function allThemes() { return [...DEFAULT_THEMES, ...(settings.customThemes || [])]; }
    function addCustomTheme() {
      const n = nfc(document.getElementById('th-new-name').value).trim();
      const k = nfc(document.getElementById('th-new-keys').value).split(',').map(x => x.trim()).filter(Boolean);
      if (!n || !k.length) return showToast('থিমের নাম ও কিওয়ার্ড লিখুন', 'warn');
      settings.customThemes.push({ name: n, keys: k }); saveSettings();
      document.getElementById('th-new-name').value = ''; document.getElementById('th-new-keys').value = '';
      renderThematic();
    }
    const thNorm = (s) => nfc(s).toLowerCase().replace(/\s+/g, ' ');
    const matchers = new Map();
    function matcher(k) {
      let m = matchers.get(k);
      if (!m) {
        const kk = thNorm(k);
        if (/^[a-z0-9 ]+$/.test(kk)) { const re = new RegExp(`(^|[^a-z0-9])${kk}([^a-z0-9]|$)`); m = (t) => re.test(t); } else m = (t) => t.includes(kk);
        matchers.set(k, m);
      }
      return m;
    }
    function themeHit(theme, txt) {
      return theme.keys.some(k => matcher(k)(txt));
    }
    function setThFilter(name) { thFilter = thFilter === name ? '' : name; thLimit = 30; renderThematic(); }
    function renderThematic() {
      const key = document.getElementById('th-field').value || '__all__';
      const fields = textFieldList().filter(f => key === '__all__' || f.k === key);
      const items = [];
      fields.forEach(f => (f.kind === 'student' ? studentData : teacherData).forEach(r => { const v = r[f.k]; if (v && String(v).trim()) items.push({ txt: String(v), n: thNorm(v), form: r.formNo, q: f.l }); }));
      const themes = allThemes();
      items.forEach(it => { it.th = themes.filter(t => themeHit(t, it.n)).map(t => t.name); });
      const counts = themes.map(t => items.filter(it => it.th.includes(t.name)).length);
      const none = items.filter(it => !it.th.length).length;
      document.getElementById('th-tags').innerHTML = themes.map(t => `<button type="button" onclick="setThFilter(this.dataset.n)" data-n="${esc(t.name)}" class="chip ${thFilter === t.name ? 'chip-on' : ''}">${esc(t.name)}</button>`).join('')
        + `<button type="button" onclick="setThFilter('__none__')" class="chip ${thFilter === '__none__' ? 'chip-on' : ''}">অশ্রেণিভুক্ত (${none})</button>`;
      const p = ctPalette();
      mkChart('c-thematic', { type: 'bar', data: { labels: [...themes.map(t => t.name), 'অশ্রেণিভুক্ত'], datasets: [{ label: `মতামত সংখ্যা (মোট ${items.length}টি উত্তর)`, data: [...counts, none], backgroundColor: [...themes.map(() => p.teal), p.slate], borderRadius: 6 }] }, options: hOpt(p) });
      const shown = items.filter(it => !thFilter || (thFilter === '__none__' ? !it.th.length : it.th.includes(thFilter)));
      document.getElementById('th-matches').innerHTML = (shown.slice(0, thLimit).map(it => `<div class="card-subtle p-2.5 text-xs space-y-1"><div class="text-[var(--text-muted)] num">ফরম ${esc(it.form)} · ${esc(it.q)}</div><div>${esc(it.txt)}</div>${it.th.length ? `<div class="flex flex-wrap gap-1">${it.th.map(n => `<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border)]">${esc(n)}</span>`).join('')}</div>` : ''}</div>`).join('')
        + (shown.length > thLimit ? `<button type="button" class="btn-ghost w-full text-xs" onclick="thLimit+=30;renderThematic()">আরও দেখান (${shown.length - thLimit}টি বাকি)</button>` : '')) || '<p class="text-xs text-[var(--text-muted)]">এই ফিল্ডে কোনো লিখিত উত্তর পাওয়া যায়নি।</p>';
    }
    // ---------- Data table (search, sort, pages, completeness) ----------
    let tblPage = 1, tblSig = '';
    const TBL_PER = 50;
    // ---- ডাটার স্ট্যাটাস (সিঙ্কড / অপেক্ষমাণ / লোকাল) ----
    const ST_LABEL = { synced: 'সিঙ্কড', pending: 'অপেক্ষমাণ', local: 'লোকাল (নতুন)', localedit: 'লোকাল এডিট', off: 'ফোনে (সিঙ্ক বন্ধ)', demo: 'ডেমো' };
    const ST_TIP = {
      synced: 'Google Sheet-এ আছে ও সবার ফোনে পৌঁছেছে', pending: 'সাবমিট করা হয়েছে — নেট/সার্ভারের অপেক্ষায় (নিজেই যাবে)',
      local: 'শুধু এই ফোনে সংরক্ষিত — এখনো সাবমিট করা হয়নি', localedit: 'শিটে আগের সংস্করণ আছে; নতুন এডিট শুধু এই ফোনে — সাবমিট করলে শিটে যাবে',
      off: 'Google Sheet সংযুক্ত নেই — ডাটা শুধু এই ফোনে', demo: 'ডেমো ডাটা — শিটে যায় না'
    };
    const ST_GROUP = { synced: 'synced', pending: 'pending', local: 'local', localedit: 'local', off: 'off', demo: 'demo' };
    const recStatus = (kind, r) => r.isDemo ? 'demo' : Sync.status(kind, r.id);
    const stBadge = (x) => `<span class="st-badge st-${x}" title="${ST_TIP[x]}">${ST_LABEL[x]}</span>`;
    let tblStatus = 'all';
    const hayCache = new WeakMap();
    const HAY_SKIP_KEYS = new Set(['id', 'type', 'isDemo', '_upd']);
    function flattenSearchVal(v, out) {
      if (v === null || v === undefined || v === '') return;
      if (Array.isArray(v)) { for (const x of v) flattenSearchVal(x, out); return; }
      if (typeof v === 'object') { for (const k in v) flattenSearchVal(v[k], out); return; }
      out.push(nfc(v));
    }
    const haystack = (r) => {
      let h = hayCache.get(r);
      if (h === undefined) {
        const parts = [];
        for (const k in r) {
          if (HAY_SKIP_KEYS.has(k)) continue;
          flattenSearchVal(r[k], parts);
        }
        h = parts.join(' ').toLowerCase();
        hayCache.set(r, h);
      }
      return h;
    };
    let searchTimer = null;
    function syncTblSearchUI() {
      const inp = document.getElementById('tbl-search');
      const clr = document.getElementById('tbl-search-clear');
      if (clr) clr.classList.toggle('hidden', !(inp && inp.value));
    }
    function searchRecords() {
      syncTblSearchUI();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(renderRecordsTable, 40);
    }
    function clearTblSearch() {
      const inp = document.getElementById('tbl-search');
      if (inp) { inp.value = ''; inp.focus(); }
      syncTblSearchUI();
      renderRecordsTable();
    }
    function setTblStatus(v) { tblStatus = v; renderRecordsTable(); }
    function renderRecordsTable() {
      const rawQ = nfc((document.getElementById('tbl-search') || {}).value || '').trim();
      const q = rawQ.toLowerCase();
      const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
      syncTblSearchUI();
      const mf = (document.getElementById('tbl-member') || {}).value || '';
      const inf = (document.getElementById('tbl-inst') || {}).value || '';
      const sort = (document.getElementById('tbl-sort') || {}).value || 'new';
      const sig = [currentTableTab, q, mf, inf, sort, tblStatus].join('|');
      if (sig !== tblSig) { tblSig = sig; tblPage = 1; }
      const isS = currentTableTab === 'student';
      let rows = (isS ? studentData : teacherData).filter(r => {
        if (mf && r.collectorMember !== mf) return false;
        if (inf && r.instCode !== inf) return false;
        if (!tokens.length) return true;
        const h = haystack(r);
        return tokens.every(tok => h.includes(tok));
      });
      const gc = { all: rows.length, synced: 0, pending: 0, local: 0, off: 0, demo: 0 };
      rows.forEach(r => { gc[ST_GROUP[recStatus(currentTableTab, r)]]++; });
      const chips = [['all', 'সব'], ...(Sync.enabled() ? [['synced', 'সিঙ্কড'], ['pending', 'অপেক্ষমাণ']] : [['off', 'ফোনে (সিঙ্ক বন্ধ)']]), ['local', 'লোকাল'], ...(gc.demo ? [['demo', 'ডেমো']] : [])];
      if (tblStatus !== 'all' && !chips.some(c => c[0] === tblStatus)) tblStatus = 'all';
      const strip = document.getElementById('tbl-status-strip');
      if (strip) strip.innerHTML = '<span class="text-[11px] text-[var(--text-muted)]">স্ট্যাটাস:</span>' + chips.map(([k, l]) => `<button type="button" class="st-chip ${tblStatus === k ? 'on' : ''}" onclick="setTblStatus('${k}')">${l} <span class="num">${gc[k]}</span></button>`).join('') + (q ? `<span class="text-[11px] font-semibold text-[var(--accent-teal)] ml-auto">সার্চ ফলাফল: <span class="num">${gc.all}</span>টি</span>` : '');
      if (tblStatus !== 'all') rows = rows.filter(r => ST_GROUP[recStatus(currentTableTab, r)] === tblStatus);
      const ts = (r) => r._ts || '';
      rows.sort(sort === 'old' ? (a, b) => ts(a).localeCompare(ts(b)) : sort === 'form' ? (a, b) => String(a.formNo).localeCompare(String(b.formNo), 'en', { numeric: true }) : sort === 'low' ? (a, b) => completeness(currentTableTab, a) - completeness(currentTableTab, b) : (a, b) => ts(b).localeCompare(ts(a)));
      const pages = Math.max(1, Math.ceil(rows.length / TBL_PER)); tblPage = Math.min(tblPage, pages);
      document.getElementById('tbl-head').innerHTML = `<tr><th class="py-2 pr-3">ফরম নং</th><th>স্ট্যাটাস</th><th>প্রতিষ্ঠান</th><th>জেলা</th><th>মেম্বার</th><th>${isS ? 'এলাকা' : 'লিঙ্গ'}</th><th>${isS ? 'GPA' : 'MPO'}</th><th>${isS ? 'ফলাফল' : 'সন্তুষ্টি'}</th><th>পূর্ণতা</th><th>অ্যাকশন</th></tr>`;
      const page = rows.slice((tblPage - 1) * TBL_PER, tblPage * TBL_PER);
      document.getElementById('tbl-body').innerHTML = page.length ? page.map(r => {
        const c = completeness(currentTableTab, r);
        const sx = recStatus(currentTableTab, r);
        const loc = r.district ? `${r.district}${r.division ? ` (${r.division})` : ''}` : (r.division || '—');
        return `<tr class="row-${sx}">
          <td class="py-2.5 pr-3 font-bold"><span class="num">${esc(r.formNo)}</span></td>
          <td class="pr-3">${stBadge(sx)}</td>
          <td class="num pr-3">${esc(r.instCode)}</td>
          <td class="pr-3 text-xs">${esc(loc)}</td>
          <td class="font-semibold text-[var(--accent-teal)] pr-3">${esc(r.collectorMember || '—')}</td>
          <td class="pr-3">${esc(isS ? (r.s_q5 || '—') : (r.t_gender || '—'))}</td>
          <td class="num pr-3">${esc(isS ? (r.s_q6_gpa || '—') : (r.t_g1 || '—'))}</td>
          <td class="pr-3">${esc(isS ? (r.s_q6_status || '—') : (r.t_g21 || '—'))}</td>
          <td class="num pr-3 ${c < 30 ? 'text-amber-400 font-bold' : ''}">${c}%</td>
          <td class="py-2"><div class="act-cell"><button onclick="viewDetail('${currentTableTab}','${r.id}')" class="btn-ghost !py-1 !px-2 text-xs">দেখুন</button><button onclick="editRec('${currentTableTab}','${r.id}')" class="btn-ghost !py-1 !px-2 text-xs">এডিট</button>${Sync.isLocal(currentTableTab, r.id) ? `<button onclick="submitLocal('${currentTableTab}','${r.id}')" class="btn-amber !py-1 !px-2 text-xs">সাবমিট</button>` : ''}<button onclick="deleteRec('${currentTableTab}','${r.id}')" class="btn-danger !py-1 !px-2 text-xs">মুছুন</button></div></td>
        </tr>`;
      }).join('') : `<tr><td colspan="10" class="py-10 text-center text-[var(--text-muted)]">${q ? `<div class="space-y-2"><div class="font-bold text-sm text-[var(--text-primary)]">No Results Found</div><div class="text-xs">"${esc(rawQ)}"-এর সাথে কোনো ফরম পাওয়া যায়নি।</div><button type="button" onclick="clearTblSearch()" class="btn-ghost !py-1 !px-3 text-xs">সার্চ ক্লিয়ার করুন</button></div>` : 'কোনো ফরম পাওয়া যায়নি। ফিল্টার বদলান বা নতুন ফরম যোগ করুন।'}</td></tr>`;
      document.getElementById('tbl-pager').innerHTML = rows.length > TBL_PER ? `<button class="btn-ghost text-xs" ${tblPage <= 1 ? 'disabled' : ''} onclick="tblPage--;renderRecordsTable()">আগের পাতা</button><span class="num text-xs">${tblPage} / ${pages} (মোট ${rows.length}টি)</span><button class="btn-ghost text-xs" ${tblPage >= pages ? 'disabled' : ''} onclick="tblPage++;renderRecordsTable()">পরের পাতা</button>` : `<span class="num text-xs text-[var(--text-muted)]">মোট ${rows.length}টি</span>`;
    }
    function viewDetail(kind, id) {
      const r = (kind === 'student' ? studentData : teacherData).find(x => x.id === id);
      if (!r) return;
      const schema = kind === 'student' ? STUDENT_SCHEMA : TEACHER_SCHEMA, hid = hiddenKeys(r);
      const html = schema.map(sec => {
        const items = sec.fields.filter(f => !hid.has(f.k) && r[f.k] && (!Array.isArray(r[f.k]) || r[f.k].length)).map(f =>
          `<div class="text-xs"><span class="text-[var(--text-secondary)]">${esc(f.l)}:</span> <span class="font-semibold">${esc(Array.isArray(r[f.k]) ? r[f.k].join(', ') : r[f.k])}</span>${r[f.k + '_other'] ? ` <span class="text-[var(--accent-amber)]">(অন্যান্য: ${esc(r[f.k + '_other'])})</span>` : ''}</div>`).join('');
        return `<div class="card-subtle p-3 space-y-1.5"><div class="font-bold text-xs text-[var(--accent-teal)]">${esc(sec.title)}</div>${items || '<div class="text-[11px] text-[var(--text-muted)]">কোনো উত্তর নেই</div>'}</div>`;
      }).join('');
      openModal(`ফরম বিবরণ — ${r.formNo}`, `<div class="mb-2">${stBadge(recStatus(kind, r))} <span class="text-[11px] text-[var(--text-muted)]">${ST_TIP[recStatus(kind, r)]}</span></div>` + html, `<button onclick="closeModal()" class="btn-primary">বন্ধ করুন</button>`);
    }
    function editRec(kind, id) {
      const r = (kind === 'student' ? studentData : teacherData).find(x => x.id === id);
      if (!r) return;
      editTarget[kind] = JSON.parse(JSON.stringify(r)); formErrors[kind] = [];
      activeStep[kind] = kind === 'student' ? 'k' : 'tk';
      switchView(kind === 'student' ? 'student-form' : 'teacher-form');
    }
    function deleteRec(kind, id) {
      const r = (kind === 'student' ? studentData : teacherData).find(x => x.id === id); if (!r) return;
      openModal('এই ফরমটি মুছবেন?', `<p class="text-sm">ফরম <b class="num">${esc(r.formNo)}</b> (প্রতিষ্ঠান <span class="num">${esc(r.instCode)}</span>) ডাটাবেজ থেকে মুছে যাবে। মোছার পর কয়েক সেকেন্ডের মধ্যে "পূর্বাবস্থায় ফেরান" চাপলে ফিরে পাবেন।</p>`,
        `<button onclick="closeModal()" class="btn-ghost">বাতিল</button><button onclick="confirmDelete('${kind}','${r.id}')" class="btn-danger">হ্যাঁ, মুছুন</button>`);
    }
    async function confirmDelete(kind, id) {
      const arr = kind === 'student' ? studentData : teacherData, rec = arr.find(x => x.id === id); if (!rec) return closeModal();
      const wasLocal = Sync.isLocal(kind, id);
      if (kind === 'student') studentData = studentData.filter(r => r.id !== id); else teacherData = teacherData.filter(r => r.id !== id);
      await idbDel(kind === 'student' ? 'students' : 'teachers', id);
      Sync.del(kind, id);
      mirrorLS(); updateBadges(); renderRecordsTable(); closeModal();
      showToast('ফরমটি মুছে ফেলা হয়েছে', 'warn', { label: 'পূর্বাবস্থায় ফেরান', fn: async () => {
        rec._upd = new Date().toISOString();
          (kind === 'student' ? studentData : teacherData).push(rec);
        await idbPut(kind === 'student' ? 'students' : 'teachers', rec);
        if (wasLocal) Sync.stage(kind, rec, true); else Sync.put(kind, rec);
        mirrorLS(); updateBadges(); refreshActiveView(); showToast('ফরমটি ফিরিয়ে আনা হয়েছে');
      } });
    }

    // ---------- Exports ----------
    const OTHER_SUFFIX = ' — অন্যান্য লেখা';
    const META_COLS = { 'ফরম নম্বর': 'formNo', 'প্রতিষ্ঠান কোড': 'instCode', 'বিভাগ': 'division', 'জেলা': 'district', 'তারিখ': 'date', 'ডাটা এন্ট্রি মেম্বার': 'collectorMember', 'সংগ্রহকারীর নাম': 'collectorName' };
    function exportList(kind) { const a = kind === 'student' ? studentData : teacherData; return settings.excludeDemo ? a.filter(r => !r.isDemo) : a; }
    function setExcludeDemo(v) { settings.excludeDemo = !!v; saveSettings(); }
    function safeCell(v) { return (typeof v === 'string' && /^[=+@\t\r]/.test(v)) ? "'" + v : v; }
    function schemaToRows(kind, arr) {
      const flat = flatFields(kind);
      return arr.map(r => {
        const o = { 'ফরমের ধরন': kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক', 'ডেমো?': r.isDemo ? 'হ্যাঁ' : 'না', 'এন্ট্রির সময়': r._ts ? new Date(r._ts).toLocaleString('en-GB') : '' };
        Object.entries(META_COLS).forEach(([label, k]) => { o[label] = safeCell(r[k] || ''); });
        flat.forEach(f => {
          const v = r[f.k];
          o[f.l] = Array.isArray(v) ? v.join(', ') : (f.t === 'number' && !isNaN(num(v)) ? num(v) : safeCell(v ?? ''));
          if (f.other) o[f.l + OTHER_SUFFIX] = safeCell(r[f.k + '_other'] || '');
        });
        return o;
      });
    }
    function codebookRows() {
      return ['student', 'teacher'].flatMap(kind => flatFields(kind).map(f => ({
        'ফরম': kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক', 'প্রশ্ন-কী': f.k, 'প্রশ্ন': f.l, 'ধরন': f.t,
        'অপশন ও কোড': f.o ? f.o.map((o, i) => `${i + 1}=${o}`).join(' ; ') : (f.min !== undefined ? `${f.min}–${f.max}` : '')
      })));
    }
    const stamp = () => today();
    let xlsxP = null;
    function loadXLSX() {
      if (typeof XLSX !== 'undefined') return Promise.resolve(true);
      if (!xlsxP) xlsxP = new Promise((ok) => {
        const sc = document.createElement('script'); sc.src = 'assets/vendor/xlsx.full.min.js';
        sc.onload = () => ok(true); sc.onerror = () => { xlsxP = null; ok(false); }; document.head.appendChild(sc);
      });
      return xlsxP;
    }
    async function needXLSX() {
      showToast('Excel টুল লোড হচ্ছে…');
      if (await loadXLSX()) return true;
      showToast('Excel টুল লোড হয়নি — ইন্টারনেট দিয়ে একবার চেষ্টা করুন', 'warn'); return false;
    }
    async function exportExcel(kind) {
      if (!(await needXLSX())) return;
      const arr = exportList(kind); if (!arr.length) return showToast('ডাউনলোডের জন্য কোনো ডাটা নেই', 'warn');
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(schemaToRows(kind, arr)), kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক');
      XLSX.writeFile(wb, `BMEPAP_${kind === 'student' ? 'Student' : 'Teacher'}_${stamp()}.xlsx`);
      showToast(`${arr.length}টি ফরম এক্সেলে নামানো হয়েছে${settings.excludeDemo ? ' (ডেমো বাদে)' : ''}`);
    }
    async function exportCombinedExcel() {
      if (!(await needXLSX())) return;
      const S = exportList('student'), T = exportList('teacher');
      const wb = XLSX.utils.book_new();
      const sum = TEAM.map(m => ({ 'মেম্বার': m, 'শিক্ষার্থী': S.filter(r => r.collectorMember === m).length, 'শিক্ষক': T.filter(r => r.collectorMember === m).length }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sum), 'সারসংক্ষেপ');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(schemaToRows('student', S)), 'শিক্ষার্থী');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(schemaToRows('teacher', T)), 'শিক্ষক');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(codebookRows()), 'কোডবুক');
      XLSX.writeFile(wb, `BMEPAP_Combined_${stamp()}.xlsx`);
      showToast('সমন্বিত এক্সেল (সারসংক্ষেপ, শিক্ষার্থী, শিক্ষক, কোডবুক) নামানো হয়েছে');
    }
    function exportCSV(kind) {
      const rows = schemaToRows(kind, exportList(kind)); if (!rows.length) return showToast('ডাউনলোডের জন্য ডাটা নেই', 'warn');
      const h = Object.keys(rows[0]);
      const csv = [h.map(x => `"${x.replace(/"/g, '""')}"`).join(',')].concat(rows.map(r => h.map(k => `"${String(r[k]).replace(/"/g, '""')}"`).join(','))).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
      a.download = `BMEPAP_${kind === 'student' ? 'Student' : 'Teacher'}_${stamp()}.csv`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      showToast('UTF-8 বাংলা CSV নামানো হয়েছে');
    }

    const normHdr = (s) => nfc(s)
      .replace(/\u09df/g, '\u09af\u09bc')
      .replace(/\u09dc/g, '\u09a1\u09bc')
      .replace(/\u09dd/g, '\u09a2\u09bc')
      .replace(/\s+/g, ' ')
      .replace(/^\uFEFF/, '')
      .trim()
      .toLowerCase();
    const META_ALIASES = {
      formNo: ['ফরম নম্বর', 'formno', 'form no', 'form_no', 'ফরম নং'],
      instCode: ['প্রতিষ্ঠান কোড', 'instcode', 'inst code', 'inst_code', 'institution code', 'madrasa code'],
      respCode: ['উত্তরদাতার কোড', 'respcode', 'resp code', 'resp_code', 'respondent code'],
      division: ['বিভাগ', 'division'],
      district: ['জেলা', 'district'],
      date: ['তারিখ', 'date', 'entry date'],
      collectorMember: ['ডাটা এন্ট্রি মেম্বার', 'মেম্বার', 'collectormember', 'collector member', 'member'],
      collectorName: ['সংগ্রহকারীর নাম', 'তথ্য সংগ্রহকারীর নাম', 'collectorname', 'collector name']
    };
    function parseFlexibleTs(v) {
      if (!v) return '';
      const s = String(v).trim();
      const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[, T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      if (dmy) {
        const dd = dmy[1].padStart(2, '0'), mm = dmy[2].padStart(2, '0'), yy = dmy[3];
        const hh = (dmy[4] || '00').padStart(2, '0'), mi = (dmy[5] || '00').padStart(2, '0'), ss = (dmy[6] || '00').padStart(2, '0');
        return `${yy}-${mm}-${dd}T${hh}:${mi}:${ss}`;
      }
      const parsed = Date.parse(s);
      return !isNaN(parsed) ? new Date(parsed).toISOString() : '';
    }
    function rowToRaw(kind, row, track) {
      const raw = {};
      const byNorm = {};
      Object.keys(row).forEach(k => { byNorm[normHdr(k)] = { orig: k, val: row[k] }; });
      const matched = new Set();

      Object.entries(META_ALIASES).forEach(([fieldKey, aliases]) => {
        for (const al of aliases) {
          const hit = byNorm[normHdr(al)];
          if (hit !== undefined) {
            matched.add(hit.orig);
            if (hit.val !== undefined && hit.val !== '') { raw[fieldKey] = hit.val; break; }
          }
        }
      });

      // Fallback auto-fill division from district when importing legacy sheets
      if (!raw.division && raw.district && typeof BDGeo !== 'undefined') {
        const inferred = BDGeo.divisionOf(raw.district);
        if (inferred) raw.division = inferred;
      }

      const LEGACY_FIELD_ALIASES = {
        t_dh_sug1: ['পরামর্শ ১', 'ণ-১. পরামর্শ ১'],
        t_dh_sug2: ['পরামর্শ ২', 'ণ-২. পরামর্শ ২'],
        t_dh_sug3: ['পরামর্শ ৩', 'ণ-৩. পরামর্শ ৩']
      };
      flatFields(kind).forEach(f => {
        const candidates = [f.l, ...(LEGACY_FIELD_ALIASES[f.k] || []), f.k];
        for (const cand of candidates) {
          const hit = byNorm[normHdr(cand)];
          if (hit !== undefined) {
            matched.add(hit.orig);
            if (hit.val !== undefined && hit.val !== '') { raw[f.k] = hit.val; break; }
          }
        }
        if (f.other) {
          const otherCandidates = [f.l + OTHER_SUFFIX, f.l + ' - অন্যান্য লেখা', f.k + '_other'];
          for (const oc of otherCandidates) {
            const oh = byNorm[normHdr(oc)];
            if (oh !== undefined) {
              matched.add(oh.orig);
              if (oh.val !== undefined && oh.val !== '') { raw[f.k + '_other'] = oh.val; break; }
            }
          }
        }
      });

      ['ফরমের ধরন', 'ডেমো?', 'এন্ট্রির সময়'].forEach(lbl => {
        const h = byNorm[normHdr(lbl)];
        if (h) matched.add(h.orig);
      });
      if (byNorm[normHdr('ডেমো?')]?.val === 'হ্যাঁ') raw.isDemo = true;
      const tsVal = byNorm[normHdr('এন্ট্রির সময়')]?.val;
      if (tsVal) { const iso = parseFlexibleTs(tsVal); if (iso) raw._ts = iso; }

      if (track) {
        track.matched = Math.max(track.matched, matched.size);
        Object.keys(row).forEach(k => {
          if (!matched.has(k) && String(k).trim()) track.unmapped.add(k);
        });
      }
      return raw;
    }
    function guessKind(sheetName, row) {
      if (row['ফরমের ধরন'] === 'শিক্ষক' || /শিক্ষক|teacher/i.test(sheetName) && !/শিক্ষার্থী/.test(sheetName)) return 'teacher';
      if (row['ফরমের ধরন'] === 'শিক্ষার্থী' || /শিক্ষার্থী|student/i.test(sheetName)) return 'student';
      const score = (k) => flatFields(k).filter(f => row[f.l] !== undefined).length;
      return score('teacher') > score('student') ? 'teacher' : 'student';
    }
    async function mergeRecords(kind, raws, res, lenient) {
      const list = kind === 'student' ? studentData : teacherData, store = kind === 'student' ? 'students' : 'teachers';
      const seen = new Set(list.map(dupKey));
      for (const raw of raws) {
        if (!raw.formNo || !raw.instCode) { res.bad++; continue; }
        const { rec, dropped } = sanitizeRecord(kind, raw);
        if (!TEAM.includes(rec.collectorMember) && batchState.batchMode && TEAM.includes(batchState.activeMember)) rec.collectorMember = batchState.activeMember;
        if (!rec.date) rec.date = today();
        const v = lenient ? { errors: [], cleaned: rec } : validateRecord(kind, rec);
        if (v.errors.length) { res.bad++; if (res.samples.length < 5) res.samples.push(`ফরম ${rec.formNo}: ${v.errors[0].msg}`); continue; }
        if (seen.has(dupKey(rec)) || list.some(x => x.id === rec.id)) { res.dup++; continue; }
        seen.add(dupKey(rec)); res.dropped += dropped;
        const final = { ...v.cleaned, id: rec.id, type: kind, isDemo: rec.isDemo, _ts: rec._ts };
        list.push(final); await idbPut(store, final); Sync.stage(kind, final, true); res.added++;
      }
    }
    function showImportSummary(title, res) {
      const unmappedArr = res.unmapped ? Array.from(res.unmapped) : [];
      openModal(title, `<ul class="text-sm space-y-1.5"><li>নতুন যোগ হয়েছে: <b class="num">${res.added}</b></li>${res.added ? '<li>নতুন ফরমগুলো “লোকাল” আছে। শিটে পাঠাতে সিঙ্ক পেজ থেকে সাবমিট করুন।</li>' : ''}<li>আগে থেকেই ছিল (বাদ): <b class="num">${res.dup}</b></li><li>অবৈধ বা অসম্পূর্ণ (বাদ): <b class="num">${res.bad}</b></li>${res.matchedCols ? `<li>সফলভাবে ম্যাপিং হওয়া কলাম: <b class="num">${res.matchedCols}টি</b></li>` : ''}${res.dropped ? `<li>স্কিমার সঙ্গে না-মেলা ${res.dropped}টি উত্তর বাদ পড়েছে</li>` : ''}</ul>${unmappedArr.length ? `<div class="mt-3 text-xs text-[var(--accent-amber)]"><div class="font-bold mb-1">অচেনা / অতিরিক্ত কলাম (${unmappedArr.length}টি):</div><div class="break-words">${unmappedArr.slice(0, 12).map(esc).join(', ')}${unmappedArr.length > 12 ? '…' : ''}</div></div>` : ''}${res.samples.length ? `<div class="mt-3 text-xs text-[var(--text-secondary)]"><div class="font-bold mb-1">কয়েকটি বাদ-পড়া ফরমের কারণ:</div>${res.samples.map(s => `<div>${esc(s)}</div>`).join('')}</div>` : ''}`,
        `<button onclick="closeModal()" class="btn-primary">ঠিক আছে</button>`);
    }
    async function handleBulkImport(e) {
      const file = (e.target && e.target.files ? e.target.files[0] : e.dataTransfer && e.dataTransfer.files[0]); if (e.target && e.target.value) e.target.value = '';
      if (!file) return;
      if (!(await needXLSX())) return;
      try {
        const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
        const track = { matched: 0, unmapped: new Set() };
        const res = { added: 0, dup: 0, bad: 0, dropped: 0, samples: [], matchedCols: 0, unmapped: track.unmapped };
        for (const name of wb.SheetNames) {
          if (/সারসংক্ষেপ|কোডবুক|summary|codebook/i.test(name)) continue;
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: '', raw: false });
          if (!rows.length) continue;
          const byKind = { student: [], teacher: [] };
          rows.forEach(row => { const k = guessKind(name, row); byKind[k].push(rowToRaw(k, row, track)); });
          for (const k of ['student', 'teacher']) await mergeRecords(k, byKind[k], res);
        }
        res.matchedCols = track.matched;
        mirrorLS(); updateBadges(); refreshActiveView();
        showImportSummary('ইমপোর্ট সম্পন্ন', res);
      } catch (err) { console.error(err); showToast('ফাইলটি পড়া যায়নি — BMEPAP থেকে নামানো .xlsx বা .csv ফাইল দিন', 'error'); }
    }

    // ---------- Google Sheets, backup, restore ----------
    function saveGSheetUrl() {
      settings.gsheetUrl = document.getElementById('gsheet-url').value.trim().replace(/^["']|["']$/g, '');
      settings.gsheetToken = ((document.getElementById('gsheet-token') || {}).value || '').trim();
      if (settings.gsheetUrl && !/^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/|macros\/)s\/[\w-]+\/exec$/.test(settings.gsheetUrl)) {
        return showToast('URL টি https://script.google.com/macros/s/…/exec ধরনের হতে হবে', 'error');
      }
      saveSettings(); showToast('সেটিংস সংরক্ষিত হয়েছে');
      Sync.configure();
    }
    function pushToGSheet() { return Sync.pushAll(); }
    function downloadJSONBackup() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'BMEPAP', schema: 4, students: studentData, teachers: teacherData, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' }));
      a.download = `BMEPAP_Backup_${stamp()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      settings.lastBackupAt = Date.now(); settings.sinceBackup = 0; saveSettings(); renderBackupBanner();
      showToast('JSON ব্যাকআপ নামানো হয়েছে — ফাইলটি নিরাপদ জায়গায় রাখুন');
    }
    async function restoreJSONBackup(e) {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return;
      try {
        const d = JSON.parse(await file.text());
        if (!d || typeof d !== 'object' || (!Array.isArray(d.students) && !Array.isArray(d.teachers))) throw new Error('shape');
        const res = { added: 0, dup: 0, bad: 0, dropped: 0, samples: [] };
        await mergeRecords('student', (d.students || []).map(r => r && typeof r === 'object' ? r : {}), res, true);
        await mergeRecords('teacher', (d.teachers || []).map(r => r && typeof r === 'object' ? r : {}), res, true);
        mirrorLS(); updateBadges(); refreshActiveView();
        showImportSummary('রিস্টোর সম্পন্ন', res);
      } catch (err) { showToast('ফাইলটি বৈধ BMEPAP ব্যাকআপ নয়', 'error'); }
    }

    // =========================================================================
    // INIT (v4): offline support, install prompt, drag-drop, keyboard
    // =========================================================================
    let deferredInstall = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.isNativeApp === 'function' && window.AndroidBridge.isNativeApp()) {
        const ib = document.getElementById('install-btn');
        if (ib) {
          ib.href = 'https://bmepap.netlify.app';
          ib.removeAttribute('download');
          ib.setAttribute('target', '_blank');
          ib.setAttribute('rel', 'noopener');
          ib.setAttribute('title', 'ওয়েবসাইট ভিজিট করুন (bmepap.netlify.app)');
          ib.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg><span>ভিজিট ওয়েবসাইট</span>';
        }
      }
    } catch (e) {}
    async function installApp() {
      if (deferredInstall) { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; return; }
      const a = document.createElement('a');
      a.href = 'downloads/BMEPAP-v6.0.7.apk';
      a.download = 'BMEPAP-v6.0.7.apk';
      a.click();
    }
    window.showAppUpdateBanner = function (info) {
      try {
        if (!info || !info.downloadUrl || document.getElementById('app-update-banner')) return;
        const main = document.getElementById('main');
        if (!main) return;
        const bar = document.createElement('div');
        bar.id = 'app-update-banner';
        bar.setAttribute('role', 'status');
        bar.className = 'card p-3 flex flex-wrap items-center justify-between gap-2 border border-teal-500/40';
        bar.innerHTML = `<div class="text-xs font-semibold min-w-0">
            <span class="text-[var(--accent-teal)] font-bold">নতুন অ্যাপ আপডেট (v${esc(info.versionName || '')})</span>
            <span class="text-[var(--text-secondary)]"> — ${esc(info.releaseNotes || 'উন্নত সংস্করণ পাওয়া গেছে।')}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <a href="${esc(info.downloadUrl)}" target="_blank" rel="noopener" class="btn-primary !py-1 !px-3 text-[11px]" onclick="try{if(window.AndroidBridge&&AndroidBridge.openExternalUrl){AndroidBridge.openExternalUrl('${esc(info.downloadUrl)}');return false;}}catch(e){}">ডাউনলোড করুন</a>
            <button type="button" class="btn-ghost !py-1 !px-2 text-[11px]" onclick="this.closest('#app-update-banner')?.remove()">পরে</button>
          </div>`;
        main.insertBefore(bar, main.firstChild);
      } catch (e) {}
    };
    function updateNet() {
      const el = document.getElementById('net-pill'); if (!el) return;
      el.textContent = navigator.onLine ? 'অনলাইন' : 'অফলাইন — ডাটা এই ফোনেই সংরক্ষিত হচ্ছে';
      el.className = 'net-pill ' + (navigator.onLine ? 'on' : 'off');
    }
    window.addEventListener('online', () => { updateNet(); showToast('ইন্টারনেট ফিরেছে'); });
    window.addEventListener('offline', () => { updateNet(); showToast('অফলাইন মোড — এন্ট্রি চালিয়ে যান, ডাটা সংরক্ষিত থাকবে', 'warn'); });
    function syncHeaderHeight() {
      const h = document.getElementById('app-header');
      if (h) document.documentElement.style.setProperty('--header-h', Math.ceil(h.getBoundingClientRect().height) + 'px');
    }
    window.addEventListener('resize', syncHeaderHeight);
    window.addEventListener('orientationchange', () => setTimeout(syncHeaderHeight, 120));
    window.addEventListener('DOMContentLoaded', async () => {
      try {
        loadSettings(); updateNet();
        loadUIState();
        document.querySelectorAll('.seg-btn[data-scope]').forEach(b => b.classList.toggle('active', b.dataset.scope === currentScope));
        document.getElementById('tbl-tab-student')?.classList.toggle('active', currentTableTab === 'student');
        document.getElementById('tbl-tab-teacher')?.classList.toggle('active', currentTableTab === 'teacher');
        document.getElementById('ct-ds-student')?.classList.toggle('active', currentCTDataset === 'student');
        document.getElementById('ct-ds-teacher')?.classList.toggle('active', currentCTDataset === 'teacher');
        await initDB();
        updateBadges();
        switchView(currentView);
        if (window.lucide) lucide.createIcons();
      } catch (err) { console.error('BMEPAP init error:', err); }
      document.getElementById('boot')?.remove();
      syncHeaderHeight();
      setTimeout(syncHeaderHeight, 250);
      try {
        const hdr = document.getElementById('app-header');
        if (hdr && typeof ResizeObserver !== 'undefined') new ResizeObserver(syncHeaderHeight).observe(hdr);
      } catch (_) {}
      if (window.lucide) lucide.createIcons();
      Sync.init();
      maybeShowWelcome();
      renamedMembers.forEach(([k, r]) => { if (!Sync.isLocal(k, r.id)) Sync.put(k, r); }); renamedMembers = [];
      try { navigator.storage?.persist?.(); } catch (_) {}
      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) rollBatchDate(); });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { closeModal(); toggleSidebar(false); Sync.togglePresenceMenu?.(false); closeGeoLists(); }
      });
      document.addEventListener('click', (e) => {
        const pop = document.getElementById('presence-popover');
        const pill = document.getElementById('presence-pill');
        if (pop && !pop.classList.contains('hidden') && !pop.contains(e.target) && (!pill || !pill.contains(e.target))) {
          Sync.togglePresenceMenu?.(false);
        }
        if (!e.target.closest?.('.geo-combo')) closeGeoLists();
      });
      document.getElementById('modal-root').addEventListener('click', (e) => { if (e.target.id === 'modal-root') closeModal(); });
      const dz = document.getElementById('drop-zone');
      if (dz) {
        ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag-on'); }));
        ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag-on'); }));
        dz.addEventListener('drop', (e) => handleBulkImport(e));
      }
      const dup = [...studentData, ...teacherData].length && (() => {
        let n = 0;
        [studentData, teacherData].forEach(arr => {
          const m = {};
          arr.forEach(r => { const k = dupKey(r); if (m[k]) n++; m[k] = 1; });
        });
        return n;
      })();
      if (dup) showToast(`${dup}টি ডুপ্লিকেট ফরম নম্বর পাওয়া গেছে — সিঙ্ক ও ব্যাকআপ পেজে দেখুন`, 'warn');
    });
