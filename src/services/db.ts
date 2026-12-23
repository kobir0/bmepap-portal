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

export async function ensureDeletePassword(): Promise<void> {
  const existing = await db.meta.get(DELETE_PW_HASH_KEY);
  if (existing?.value) return;
  const { hash, salt } = await hashPassword('DelBmepap@2026');
  await db.meta.bulkPut([
    { key: DELETE_PW_HASH_KEY, value: hash },
    { key: DELETE_PW_SALT_KEY, value: salt },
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
  const count = await db.users.count();
  if (count > 0) return;

  const now = new Date().toISOString();
  const adminPw = await hashPassword('Admin@2026');
  const opPw = await hashPassword('Team@2026');
  const visPw = await hashPassword('Visit@2026');

  const seeded: AppUser[] = [
    {
      id: 'usr_admin_kobir',
      name: 'Kobir (Admin)',
      email: 'admin@bmepap.org',
      role: 'admin',
      status: 'active',
      operatorKey: 'Kobir',
      passwordHash: adminPw.hash,
      passwordSalt: adminPw.salt,
      avatarColor: '#d4a259',
      createdAt: now,
    },
    ...TEAM.map((name, idx) => ({
      id: `usr_op_${name.toLowerCase().replace(/\s+/g, '_')}`,
      name,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@bmepap.org`,
      role: 'operator' as const,
      status: 'active' as const,
      operatorKey: name,
      passwordHash: opPw.hash,
      passwordSalt: opPw.salt,
      avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
      createdAt: now,
    })),
    {
      id: 'usr_visitor_public',
      name: 'গবেষণা ভিজিটর',
      email: 'visitor@bmepap.org',
      role: 'visitor',
      status: 'active',
      passwordHash: visPw.hash,
      passwordSalt: visPw.salt,
      avatarColor: '#528098',
      createdAt: now,
    },
  ];

  await db.users.bulkPut(seeded);
  await db.audit.put({
    id: `aud_init_${Date.now()}`,
    actorId: 'system',
    actorName: 'System',
    actorRole: 'admin',
    action: 'SYSTEM_INIT',
    detail: 'BMEPAP ডেটাবেজ ও প্রাথমিক ৬ জন অপারেটর + Admin + Visitor অ্যাকাউন্ট প্রস্তুত হয়েছে।',
    at: now,
  });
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
