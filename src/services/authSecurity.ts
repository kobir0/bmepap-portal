const LS_LOCKOUT = 'bmepap_login_lockout_v1';
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

interface LockoutEntry {
  fails: number;
  lockedUntil: number;
}

type LockoutStore = Record<string, LockoutEntry>;

function readStore(): LockoutStore {
  try {
    const raw = localStorage.getItem(LS_LOCKOUT);
    return raw ? (JSON.parse(raw) as LockoutStore) : {};
  } catch {
    return {};
  }
}

function writeStore(store: LockoutStore) {
  try {
    localStorage.setItem(LS_LOCKOUT, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export function getLoginLockout(email: string): { locked: boolean; remainingMs: number; fails: number } {
  const key = email.trim().toLowerCase();
  if (!key) return { locked: false, remainingMs: 0, fails: 0 };
  const store = readStore();
  const entry = store[key];
  if (!entry) return { locked: false, remainingMs: 0, fails: 0 };

  const now = Date.now();
  if (entry.lockedUntil > now) {
    return { locked: true, remainingMs: entry.lockedUntil - now, fails: entry.fails };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    delete store[key];
    writeStore(store);
    return { locked: false, remainingMs: 0, fails: 0 };
  }
  return { locked: false, remainingMs: 0, fails: entry.fails };
}

export function recordFailedLogin(email: string): { locked: boolean; remainingAttempts: number; remainingMs: number } {
  const key = email.trim().toLowerCase();
  if (!key) return { locked: false, remainingAttempts: MAX_LOGIN_ATTEMPTS, remainingMs: 0 };
  const store = readStore();
  const prev = store[key] || { fails: 0, lockedUntil: 0 };
  const fails = prev.fails + 1;

  if (fails >= MAX_LOGIN_ATTEMPTS) {
    const lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
    store[key] = { fails, lockedUntil };
    writeStore(store);
    return { locked: true, remainingAttempts: 0, remainingMs: LOCKOUT_DURATION_MS };
  }

  store[key] = { fails, lockedUntil: 0 };
  writeStore(store);
  return { locked: false, remainingAttempts: MAX_LOGIN_ATTEMPTS - fails, remainingMs: 0 };
}

export function clearLoginFailures(email: string) {
  const key = email.trim().toLowerCase();
  if (!key) return;
  const store = readStore();
  if (store[key]) {
    delete store[key];
    writeStore(store);
  }
}

export function formatRemainingMinutes(ms: number): string {
  const mins = Math.max(1, Math.ceil(ms / 60000));
  return `${mins} মিনিট`;
}
