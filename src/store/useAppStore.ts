import { create } from 'zustand';
import type {
  AuditEvent,
  PresenceActivity,
  PresenceEntry,
  PublicSessionUser,
  SurveyKind,
  SurveyRecord,
  SyncConfig,
  UserRole,
} from '../types';
import { db, ensureSeedUsers, logAudit } from '../services/db';
import { generateId, hashPassword, verifyPassword } from '../services/crypto';
import { clearLoginFailures, formatRemainingMinutes, getLoginLockout, recordFailedLogin } from '../services/authSecurity';
import { canEditSyncCredentials, isAdminPanelRole } from '../services/permissions';
import { DEFAULT_TEAM_TARGET, fixMember, normCode, SERIAL_RANGES, serialPrefixOf } from '../data/constants';
import { generateDemoDataset } from '../data/demoGenerator';

const LS_SESSION = 'bmepap_react_session_v1';
const LS_THEME = 'bmepap_react_theme_v1';
const LS_SYNC = 'bmepap_react_sync_v1';

interface AppState {
  ready: boolean;
  theme: 'dark' | 'light';
  reducedMotion: boolean;
  session: PublicSessionUser | null;
  records: SurveyRecord[];
  audit: AuditEvent[];
  hwms: Record<string, number>;
  teamTarget: number;
  syncConfig: SyncConfig;
  presence: PresenceEntry[];
  presenceActivity: PresenceActivity[];
  commandOpen: boolean;
  syncing: boolean;
  init: () => Promise<void>;
  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
  setReducedMotion: (v: boolean) => void;
  setCommandOpen: (v: boolean) => void;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string; user?: PublicSessionUser }>;
  signUp: (params: { name: string; email: string; password: string; requestedRole: 'operator' | 'visitor'; operatorKey?: string }) => Promise<{ ok: boolean; error?: string; pending?: boolean; user?: PublicSessionUser }>;
  signOut: () => Promise<void>;
  setTeamTarget: (n: number) => Promise<void>;
  saveRecord: (rec: SurveyRecord, isNew: boolean) => Promise<SurveyRecord>;
  deleteRecord: (id: string) => Promise<void>;
  toggleDemoData: () => Promise<{ added: number; removed: number }>;
  updateSyncConfig: (partial: Partial<SyncConfig>) => void;
  setPresence: (list: PresenceEntry[], activity?: PresenceActivity[]) => void;
  pushPresenceActivity: (ev: Omit<PresenceActivity, 'id'>) => void;
  bulkPurgeRecords: (mode: 'demo' | 'student' | 'teacher' | 'operator' | 'all', operatorName?: string) => Promise<number>;
  mergeHwms: (remote: Record<string, number>) => Promise<void>;
  bumpHwm: (kind: SurveyKind, member: string, formNoOrNum: string | number) => Promise<void>;
  refreshAudit: () => Promise<void>;
  refreshRecords: () => Promise<void>;
  setSyncing: (v: boolean) => void;
  canEditRecord: (rec: SurveyRecord) => boolean;
}

function toPublicUser(u: {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: 'active' | 'pending' | 'suspended';
  operatorKey?: string;
  avatarColor: string;
  createdAt: string;
  lastLoginAt?: string;
}): PublicSessionUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    operatorKey: u.operatorKey,
    avatarColor: u.avatarColor,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

const ENV_GSHEET_URL = String(import.meta.env.VITE_GSHEET_URL || '').trim();
const ENV_GSHEET_TOKEN = String(import.meta.env.VITE_GSHEET_TOKEN || '').trim();

function loadSyncConfig(): SyncConfig {
  try {
    const raw = localStorage.getItem(LS_SYNC);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        gsheetUrl: typeof p.gsheetUrl === 'string' && p.gsheetUrl.trim() ? p.gsheetUrl.trim() : ENV_GSHEET_URL,
        gsheetToken: typeof p.gsheetToken === 'string' && p.gsheetToken.trim() ? p.gsheetToken.trim() : ENV_GSHEET_TOKEN,
        autoSync: typeof p.autoSync === 'boolean' ? p.autoSync : true,
        lastSyncAt: typeof p.lastSyncAt === 'number' ? p.lastSyncAt : undefined,
        lastVersion: typeof p.lastVersion === 'string' ? p.lastVersion : undefined,
        cursor: typeof p.cursor === 'number' ? p.cursor : 0,
      };
    }
  } catch { /* ignore */ }
  return { gsheetUrl: ENV_GSHEET_URL, gsheetToken: ENV_GSHEET_TOKEN, autoSync: true, cursor: 0 };
}

function loadTheme(): 'dark' | 'light' {
  try {
    const t = localStorage.getItem(LS_THEME);
    if (t === 'light' || t === 'dark') return t;
  } catch { /* ignore */ }
  return 'dark';
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  theme: loadTheme(),
  reducedMotion: false,
  session: null,
  records: [],
  audit: [],
  hwms: {},
  teamTarget: DEFAULT_TEAM_TARGET,
  syncConfig: loadSyncConfig(),
  presence: [],
  presenceActivity: [],
  commandOpen: false,
  syncing: false,

  init: async () => {
    const theme = loadTheme();
    document.documentElement.setAttribute('data-theme', theme);
    await ensureSeedUsers();

    const [records, audit, hwmRows, targetRow] = await Promise.all([
      db.records.toArray(),
      db.audit.orderBy('at').reverse().limit(120).toArray(),
      db.hwms.toArray(),
      db.meta.get('teamTarget'),
    ]);

    const hwms: Record<string, number> = {};
    for (const h of hwmRows) hwms[h.key] = h.value;

    const teamTarget = targetRow && Number(targetRow.value) > 0 ? Number(targetRow.value) : DEFAULT_TEAM_TARGET;

    let session: PublicSessionUser | null = null;
    try {
      const savedId = localStorage.getItem(LS_SESSION);
      if (savedId) {
        const u = await db.users.get(savedId);
        if (u && u.status === 'active') session = toPublicUser(u);
        else localStorage.removeItem(LS_SESSION);
      }
    } catch { /* ignore */ }

    set({ ready: true, theme, session, records, audit, hwms, teamTarget });
  },

  setTheme: (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(LS_THEME, theme); } catch { /* ignore */ }
    set({ theme });
  },
  toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setSyncing: (syncing) => set({ syncing }),

  signIn: async (email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    const lock = getLoginLockout(cleanEmail);
    if (lock.locked) {
      return { ok: false, error: `অনেকবার ভুল পাসওয়ার্ড দিয়েছেন। নিরাপত্তার জন্য ${formatRemainingMinutes(lock.remainingMs)} পর আবার চেষ্টা করুন।` };
    }
    const u = await db.users.where('email').equals(cleanEmail).first();
    if (!u) {
      const f = recordFailedLogin(cleanEmail);
      return {
        ok: false,
        error: f.locked
          ? `টানা ৫ বার ভুল চেষ্টায় ১৫ মিনিটের জন্য লক করা হয়েছে।`
          : `ইমেইল বা পাসওয়ার্ড সঠিক নয় (বাকি চেষ্টা: ${f.remainingAttempts})।`,
      };
    }
    if (u.status === 'pending') return { ok: false, error: 'আপনার অ্যাকাউন্ট এখনো অনুমোদনের অপেক্ষায় আছে।' };
    if (u.status === 'suspended') return { ok: false, error: 'এই অ্যাকাউন্টটি স্থগিত করা হয়েছে। Executive/Supervisor-এর সাথে যোগাযোগ করুন।' };
    const valid = await verifyPassword(password, u.passwordHash, u.passwordSalt);
    if (!valid) {
      const f = recordFailedLogin(cleanEmail);
      return {
        ok: false,
        error: f.locked
          ? `টানা ৫ বার ভুল পাসওয়ার্ডে ১৫ মিনিটের জন্য অ্যাকাউন্ট লক করা হয়েছে।`
          : `পাসওয়ার্ড সঠিক নয় (বাকি চেষ্টা: ${f.remainingAttempts})।`,
      };
    }

    clearLoginFailures(cleanEmail);
    const now = new Date().toISOString();
    u.lastLoginAt = now;
    await db.users.put(u);
    const pub = toPublicUser(u);
    try { localStorage.setItem(LS_SESSION, u.id); } catch { /* ignore */ }
    await logAudit({ id: u.id, name: u.name, role: u.role }, 'SIGN_IN', `${u.email} সফলভাবে সাইন-ইন করেছেন।`);
    set({ session: pub, audit: await db.audit.orderBy('at').reverse().limit(120).toArray() });
    return { ok: true, user: pub };
  },

  signUp: async ({ name, email, password }) => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || cleanName.length < 2) return { ok: false, error: 'সঠিক নাম লিখুন।' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { ok: false, error: 'সঠিক ইমেইল দিন।' };
    if (password.length < 6) return { ok: false, error: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।' };
    const exists = await db.users.where('email').equals(cleanEmail).first();
    if (exists) return { ok: false, error: 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে।' };

    // All self-registered accounts strictly start as basic read-only Visitor (zero personal data)
    const { hash, salt } = await hashPassword(password);
    const userObj = {
      id: generateId('usr'),
      name: cleanName,
      email: cleanEmail,
      role: 'visitor' as const,
      status: 'active' as const,
      operatorKey: undefined,
      passwordHash: hash,
      passwordSalt: salt,
      avatarColor: '#528098',
      createdAt: new Date().toISOString(),
    };
    await db.users.put(userObj);
    await logAudit(
      { id: userObj.id, name: cleanName, role: 'visitor' },
      'SIGN_UP',
      `নতুন ডিফল্ট Visitor অ্যাকাউন্ট তৈরি (${cleanEmail})।`
    );
    const audit = await db.audit.orderBy('at').reverse().limit(120).toArray();
    const pub = toPublicUser(userObj);
    try { localStorage.setItem(LS_SESSION, userObj.id); } catch { /* ignore */ }
    set({ session: pub, audit });
    return { ok: true, user: pub };
  },

  signOut: async () => {
    const s = get().session;
    if (s) await logAudit({ id: s.id, name: s.name, role: s.role }, 'SIGN_OUT', `${s.email} সাইন-আউট করেছেন।`);
    try { localStorage.removeItem(LS_SESSION); } catch { /* ignore */ }
    set({ session: null, audit: await db.audit.orderBy('at').reverse().limit(120).toArray() });
  },

  setTeamTarget: async (n) => {
    const clean = Math.max(10, Math.min(100000, Math.round(n)));
    await db.meta.put({ key: 'teamTarget', value: String(clean) });
    const s = get().session;
    if (s) await logAudit({ id: s.id, name: s.name, role: s.role }, 'TARGET_CHANGE', `টিম টার্গেট পরিবর্তন করে ${clean} করা হয়েছে।`);
    set({ teamTarget: clean, audit: await db.audit.orderBy('at').reverse().limit(120).toArray() });
  },

  bumpHwm: async (kind, member, formNoOrNum) => {
    const m = fixMember(member);
    const range = SERIAL_RANGES[m];
    if (!range) return;
    const p = serialPrefixOf(kind);
    let n = typeof formNoOrNum === 'number' ? formNoOrNum : NaN;
    if (Number.isNaN(n)) {
      const match = normCode(formNoOrNum).match(new RegExp(`^${p}-(\\d+)$`));
      n = match ? Number(match[1]) : NaN;
    }
    if (!Number.isFinite(n) || n < range.start || n > range.end) return;
    const key = `${kind}|${m}`;
    const cur = get().hwms[key] || 0;
    if (n > cur) {
      await db.hwms.put({ key, value: n });
      set({ hwms: { ...get().hwms, [key]: n } });
    }
  },

  mergeHwms: async (remote) => {
    const cur = { ...get().hwms };
    let changed = false;
    const puts: Array<{ key: string; value: number }> = [];
    for (const [k, v] of Object.entries(remote || {})) {
      const n = Number(v);
      if (Number.isFinite(n) && n > (cur[k] || 0)) {
        cur[k] = n;
        puts.push({ key: k, value: n });
        changed = true;
      }
    }
    if (changed) {
      await db.hwms.bulkPut(puts);
      set({ hwms: cur });
    }
  },

  saveRecord: async (rec, isNew) => {
    const s = get().session;
    const clean: SurveyRecord = {
      ...rec,
      formNo: normCode(rec.formNo),
      instCode: normCode(rec.instCode),
      createdByUserId: rec.createdByUserId || s?.id,
      _ts: rec._ts || new Date().toISOString(),
      ...(!isNew ? { _upd: new Date().toISOString() } : {}),
    };
    await db.records.put(clean);
    if (clean.formNo && clean.collectorMember) await get().bumpHwm(clean.type, clean.collectorMember, clean.formNo);
    if (s) {
      await logAudit(
        { id: s.id, name: s.name, role: s.role },
        isNew ? 'RECORD_CREATE' : 'RECORD_UPDATE',
        `${clean.type === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'} ফরম ${clean.formNo} (${clean.collectorMember || '—'}) ${isNew ? 'সংরক্ষণ' : 'আপডেট'}।`,
        clean.id
      );
    }
    const [records, audit] = await Promise.all([db.records.toArray(), db.audit.orderBy('at').reverse().limit(120).toArray()]);
    set({ records, audit });
    return clean;
  },

  deleteRecord: async (id) => {
    const target = get().records.find((r) => r.id === id);
    if (!target) return;
    await db.records.delete(id);
    const s = get().session;
    if (s) {
      await logAudit(
        { id: s.id, name: s.name, role: s.role },
        'RECORD_DELETE',
        `${target.type === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'} ফরম ${target.formNo} মুছে ফেলা হয়েছে।`,
        id
      );
    }
    const [records, audit] = await Promise.all([db.records.toArray(), db.audit.orderBy('at').reverse().limit(120).toArray()]);
    set({ records, audit });
  },

  toggleDemoData: async () => {
    const demos = get().records.filter((r) => r.isDemo);
    const s = get().session;
    if (demos.length > 0) {
      await db.records.bulkDelete(demos.map((d) => d.id));
      if (s) await logAudit({ id: s.id, name: s.name, role: s.role }, 'DEMO_CLEAR', `${demos.length}টি ডেমো রেকর্ড মুছে ফেলা হয়েছে।`);
      const [records, audit] = await Promise.all([db.records.toArray(), db.audit.orderBy('at').reverse().limit(120).toArray()]);
      set({ records, audit });
      return { added: 0, removed: demos.length };
    }
    const batch = generateDemoDataset();
    await db.records.bulkPut(batch);
    if (s) await logAudit({ id: s.id, name: s.name, role: s.role }, 'DEMO_LOAD', `${batch.length}টি ডেমো রেকর্ড (৮০ শিক্ষার্থী + ২০ শিক্ষক) লোড করা হয়েছে।`);
    const [records, audit] = await Promise.all([db.records.toArray(), db.audit.orderBy('at').reverse().limit(120).toArray()]);
    set({ records, audit });
    return { added: batch.length, removed: 0 };
  },

  updateSyncConfig: (partial) => {
    const s = get().session;
    const canEditSync = canEditSyncCredentials(s?.role);
    const cur = get().syncConfig;
    const safePartial: Partial<SyncConfig> = canEditSync
      ? partial
      : {
          // Admin / Operator can only update runtime sync cursor/timestamp/version — URL, TOKEN & autoSync stay locked!
          ...(partial.cursor !== undefined ? { cursor: partial.cursor } : {}),
          ...(partial.lastSyncAt !== undefined ? { lastSyncAt: partial.lastSyncAt } : {}),
          ...(partial.lastVersion !== undefined ? { lastVersion: partial.lastVersion } : {}),
        };
    const next: SyncConfig = {
      ...cur,
      ...safePartial,
      gsheetUrl: safePartial.gsheetUrl ?? (cur.gsheetUrl || ENV_GSHEET_URL),
      gsheetToken: safePartial.gsheetToken ?? (cur.gsheetToken || ENV_GSHEET_TOKEN),
      autoSync: canEditSync && safePartial.autoSync !== undefined ? safePartial.autoSync : s?.role === 'admin' ? true : cur.autoSync,
    };
    try { localStorage.setItem(LS_SYNC, JSON.stringify(next)); } catch { /* ignore */ }
    set({ syncConfig: next });
  },

  setPresence: (presence, activity) =>
    set((st) => ({ presence, presenceActivity: activity ?? st.presenceActivity })),

  pushPresenceActivity: (ev) =>
    set((st) => {
      const latestForUser = st.presenceActivity.find((a) => a.user === ev.user);
      if (latestForUser && latestForUser.type === ev.type) return st;
      const entry: PresenceActivity = {
        ...ev,
        id: `pa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      };
      return { presenceActivity: [entry, ...st.presenceActivity].slice(0, 20) };
    }),

  bulkPurgeRecords: async (mode, operatorName) => {
    const all = get().records;
    const s = get().session;
    let targets: SurveyRecord[] = [];
    let label = '';

    if (mode === 'demo') {
      targets = all.filter((r) => r.isDemo);
      label = 'সব ডেমো ডাটা';
    } else if (mode === 'student') {
      targets = all.filter((r) => r.type === 'student');
      label = 'সব শিক্ষার্থী রেকর্ড';
    } else if (mode === 'teacher') {
      targets = all.filter((r) => r.type === 'teacher');
      label = 'সব শিক্ষক রেকর্ড';
    } else if (mode === 'operator' && operatorName) {
      targets = all.filter((r) => r.collectorMember === operatorName);
      label = `${operatorName}-এর সব রেকর্ড`;
    } else if (mode === 'all') {
      targets = all;
      label = 'সম্পূর্ণ ডাটাবেজ রিসেট (রেকর্ড + খসড়া + সিরিয়াল HWM)';
      await db.records.clear();
      await db.drafts.clear();
      await db.hwms.clear();
    }

    if (mode !== 'all' && targets.length > 0) {
      await db.records.bulkDelete(targets.map((r) => r.id));
    }

    if (s) {
      await logAudit(
        { id: s.id, name: s.name, role: s.role },
        'ADMIN_BULK_PURGE',
        `${label}: ${targets.length}টি রেকর্ড মুছে ফেলা হয়েছে।`,
        mode === 'operator' ? operatorName : mode
      );
    }

    const [records, audit, hwmRows] = await Promise.all([
      db.records.toArray(),
      db.audit.orderBy('at').reverse().limit(120).toArray(),
      db.hwms.toArray(),
    ]);
    const hwms: Record<string, number> = {};
    for (const h of hwmRows) hwms[h.key] = h.value;
    set({ records, audit, hwms });
    return targets.length;
  },

  refreshAudit: async () => set({ audit: await db.audit.orderBy('at').reverse().limit(120).toArray() }),
  refreshRecords: async () => set({ records: await db.records.toArray() }),

  canEditRecord: (rec) => {
    const s = get().session;
    if (!s) return false;
    if (isAdminPanelRole(s.role)) return true;
    if (s.role === 'operator') {
      if (rec.isDemo) return false;
      return rec.createdByUserId === s.id || (!!s.operatorKey && rec.collectorMember === s.operatorKey);
    }
    return false;
  },
}));
