import Dexie, { type Table } from 'dexie';
import type { AppUser, AuditEvent, DraftEntry, SerialHwmEntry, SurveyRecord } from '../types';
import { hashPassword, verifyPassword } from './crypto';
import { AVATAR_COLORS, TEAM } from '../data/constants';

export interface MetaSetting {
  key: string;
  value: string;
}

class BmepapDatabase extends Dexie {
  users!: Table<AppUser, string>;
  records!: Table<SurveyRecord, string>;
  audit!: Table<AuditEvent, string>;
  hwms!: Table<SerialHwmEntry, string>;
  drafts!: Table<DraftEntry, string>;
  meta!: Table<MetaSetting, string>;

  constructor() {
    super('BmepapResearchOS_v1');
    this.version(1).stores({
      users: 'id, &email, role, status, operatorKey',
      records: 'id, type, formNo, instCode, collectorMember, division, district, isDemo, _ts',
      audit: 'id, actorId, actorRole, action, at',
      hwms: 'key',
      drafts: 'key',
      meta: 'key',
    });
  }
}

export const db = new BmepapDatabase();

export const DELETE_PW_HASH_KEY = 'delete_pw_hash';
export const DELETE_PW_SALT_KEY = 'delete_pw_salt';

// Pre-computed salted PBKDF2-SHA256 hashes (120,000 iterations) — zero plaintext passwords in source/GitHub!
const SEED_HASHES = {
  exec: {
    hash: 'd12e5148e540346d02b4d276cd5dfba827a29996cbbc64871824cd103f6910f6',
    salt: '4160025c5b9f64a5aceb88f5fc479bc9',
  },
  admin: {
    hash: '44bb994732aaa1e12413a30d1f3f95c02de3325ba587f40544faa4ed1c1e0e99',
    salt: '5b2ae85215c99ec19fa24e0160e1edeb',
  },
  supv: {
    hash: 'ebd7e3ed3a3c6ecdf4854baf4a6629db85a2c4890949f8ce0624ff34fad5e70f',
    salt: '0aea0b3686dc847eab45aceb497a24ba',
  },
  op: {
    hash: '87f0e4be30140f88d13759fe7906acf479e88f507e341e4d820ac94f24c3a8aa',
    salt: '75cafd61ae49922bd5c633fcd55512bd',
  },
  vis: {
    hash: '3ccd0b0a53d354bcdefdfdd4159975d70f062c1e79c6ff5e17f2e83506734586',
    salt: '6f00bc3d4ea2a9582e5d453cc6687ae2',
  },
  del: {
    hash: 'b2c720ef985aa598e34ce4b7f6d8e4cb6a18cd6cc773c1141f3460f9516aa151',
    salt: '8a49294e7a6bc84443e50bddf7eb9dc3',
  },
};

export async function ensureDeletePassword(): Promise<void> {
  const existing = await db.meta.get(DELETE_PW_HASH_KEY);
  if (existing?.value) return;
  await db.meta.bulkPut([
    { key: DELETE_PW_HASH_KEY, value: SEED_HASHES.del.hash },
    { key: DELETE_PW_SALT_KEY, value: SEED_HASHES.del.salt },
  ]);
}

export async function verifyDeletePassword(password: string): Promise<boolean> {
  await ensureDeletePassword();
  const [hashRow, saltRow] = await Promise.all([
    db.meta.get(DELETE_PW_HASH_KEY),
    db.meta.get(DELETE_PW_SALT_KEY),
  ]);
  if (!hashRow?.value || !saltRow?.value) return false;
  return verifyPassword(password, hashRow.value, saltRow.value);
}

export async function updateDeletePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const ok = await verifyDeletePassword(currentPassword);
  if (!ok) return { ok: false, error: 'বর্তমান ডিলিট পাসওয়ার্ড সঠিক নয়।' };
  if (newPassword.length < 6) return { ok: false, error: 'নতুন ডিলিট পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।' };
  const { hash, salt } = await hashPassword(newPassword);
  await db.meta.bulkPut([
    { key: DELETE_PW_HASH_KEY, value: hash },
    { key: DELETE_PW_SALT_KEY, value: salt },
  ]);
  return { ok: true };
}

export async function ensureSeedUsers(): Promise<void> {
  await ensureDeletePassword();
  const now = new Date().toISOString();
  const count = await db.users.count();

  if (count === 0) {
    const seeded: AppUser[] = [
      {
        id: 'usr_exec_kobir',
        name: 'Kobir (Executive)',
        email: 'kobir@bmepap.org',
        role: 'executive',
        status: 'active',
        operatorKey: 'Kobir',
        passwordHash: SEED_HASHES.exec.hash,
        passwordSalt: SEED_HASHES.exec.salt,
        avatarColor: '#F59E0B',
        createdAt: now,
      },
      {
        id: 'usr_admin_bmepap',
        name: 'Admin',
        email: 'admin@bmepap.org',
        role: 'admin',
        status: 'active',
        passwordHash: SEED_HASHES.admin.hash,
        passwordSalt: SEED_HASHES.admin.salt,
        avatarColor: '#0D9488',
        createdAt: now,
      },
      {
        id: 'usr_supervisor_bmepap',
        name: 'Supervisor',
        email: 'supervisor@bmepap.org',
        role: 'supervisor',
        status: 'active',
        passwordHash: SEED_HASHES.supv.hash,
        passwordSalt: SEED_HASHES.supv.salt,
        avatarColor: '#38BDF8',
        createdAt: now,
      },
      ...TEAM.map((name, idx) => ({
        id: `usr_op_${name.toLowerCase().replace(/\s+/g, '_')}`,
        name,
        email: `${name.toLowerCase().replace(/\s+/g, '.')}@bmepap.org`,
        role: 'operator' as const,
        status: 'active' as const,
        operatorKey: name,
        passwordHash: SEED_HASHES.op.hash,
        passwordSalt: SEED_HASHES.op.salt,
        avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
        createdAt: now,
      })),
      {
        id: 'usr_visitor_public',
        name: 'Visitor',
        email: 'visitor@bmepap.org',
        role: 'visitor',
        status: 'active',
        passwordHash: SEED_HASHES.vis.hash,
        passwordSalt: SEED_HASHES.vis.salt,
        avatarColor: '#528098',
        createdAt: now,
      },
    ];

    await db.users.bulkPut(seeded);
    await db.audit.put({
      id: `aud_init_${Date.now()}`,
      actorId: 'system',
      actorName: 'System',
      actorRole: 'executive',
      action: 'SYSTEM_INIT',
      detail: 'BMEPAP ডেটাবেজ ও Executive (Kobir), Admin, Supervisor, ৬ জন Operator ও Visitor অ্যাকাউন্ট প্রস্তুত হয়েছে।',
      at: now,
    });
    return;
  }

  // Smooth migration for existing local browsers: ensure Kobir is Executive + Supervisor/Admin exist
  const execExists = await db.users.where('email').equals('kobir@bmepap.org').first();
  if (!execExists) {
    const legacyAdmin = await db.users.get('usr_admin_kobir');
    if (legacyAdmin && legacyAdmin.email === 'admin@bmepap.org') {
      // Promote legacy admin@bmepap.org to separate admin hash & add Kobir Executive cleanly
      await db.users.put({
        ...legacyAdmin,
        name: 'Admin',
        role: 'admin',
        passwordHash: SEED_HASHES.admin.hash,
        passwordSalt: SEED_HASHES.admin.salt,
      });
    }
    await db.users.put({
      id: 'usr_exec_kobir',
      name: 'Kobir (Executive)',
      email: 'kobir@bmepap.org',
      role: 'executive',
      status: 'active',
      operatorKey: 'Kobir',
      passwordHash: SEED_HASHES.exec.hash,
      passwordSalt: SEED_HASHES.exec.salt,
      avatarColor: '#F59E0B',
      createdAt: now,
    });
  }

  const supvExists = await db.users.where('email').equals('supervisor@bmepap.org').first();
  if (!supvExists) {
    await db.users.put({
      id: 'usr_supervisor_bmepap',
      name: 'Supervisor',
      email: 'supervisor@bmepap.org',
      role: 'supervisor',
      status: 'active',
      passwordHash: SEED_HASHES.supv.hash,
      passwordSalt: SEED_HASHES.supv.salt,
      avatarColor: '#38BDF8',
      createdAt: now,
    });
  }
}

export async function logAudit(
  actor: { id: string; name: string; role: AppUser['role'] },
  action: string,
  detail: string,
  target?: string
): Promise<void> {
  await db.audit.put({
    id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    target,
    detail,
    at: new Date().toISOString(),
  });
}
