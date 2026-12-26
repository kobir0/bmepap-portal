import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Ban, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { AppUser, UserRole, UserStatus } from '../types';
import { LayoutShell } from '../components/LayoutShell';
import { db, logAudit } from '../services/db';
import { generateId, hashPassword } from '../services/crypto';
import { useAppStore } from '../store/useAppStore';
import { AVATAR_COLORS, formatSerialRange, TEAM } from '../data/constants';

export function AdminUsersPage() {
  const session = useAppStore((s) => s.session);
  const refreshAudit = useAppStore((s) => s.refreshAudit);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('operator');
  const [newOpKey, setNewOpKey] = useState<string>(TEAM[1]);

  const load = async () => setUsers(await db.users.toArray());
  useEffect(() => {
    let active = true;
    db.users.toArray().then((list) => {
      if (active) setUsers(list);
    });
    return () => { active = false; };
  }, []);

  const updateUser = async (u: AppUser, patch: Partial<AppUser>, note: string) => {
    const updated = { ...u, ...patch };
    await db.users.put(updated);
    if (session) await logAudit({ id: session.id, name: session.name, role: session.role }, 'USER_UPDATE', `${u.email} — ${note}`, u.id);
    await load();
    await refreshAudit();
    toast.success(`আপডেট সম্পন্ন: ${u.name}`);
  };

  const createUser = async (e: FormEvent) => {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    if (!email || newPw.length < 6) return toast.error('সঠিক ইমেইল ও অন্তত ৬ অক্ষরের পাসওয়ার্ড দিন।');
    const exists = await db.users.where('email').equals(email).first();
    if (exists) return toast.error('এই ইমেইল আগেই ব্যবহৃত হয়েছে।');
    const { hash, salt } = await hashPassword(newPw);
    const u: AppUser = {
      id: generateId('usr'),
      name: newName.trim(),
      email,
      role: newRole,
      status: 'active',
      operatorKey: newRole === 'operator' ? newOpKey : undefined,
      passwordHash: hash,
      passwordSalt: salt,
      avatarColor: AVATAR_COLORS[users.length % AVATAR_COLORS.length],
      createdAt: new Date().toISOString(),
    };
    await db.users.put(u);
    if (session) await logAudit({ id: session.id, name: session.name, role: session.role }, 'USER_CREATE', `নতুন ${newRole} অ্যাকাউন্ট তৈরি: ${email}`, u.id);
    setNewName('');
    setNewEmail('');
    setNewPw('');
    await load();
    await refreshAudit();
    toast.success(`নতুন অ্যাকাউন্ট "${u.name}" তৈরি হয়েছে ✓`);
  };

  const statusBadge = (st: UserStatus) =>
    st === 'active' ? 'badge-primary' : st === 'pending' ? 'badge-accent' : 'badge-danger';

  return (
    <LayoutShell title="ইউজার ও RBAC ম্যানেজমেন্ট" subtitle="অ্যাকাউন্ট তৈরি, অনুমোদন, স্থগিত, রোল পরিবর্তন ও সিরিয়াল রেঞ্জ বরাদ্দ">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <form onSubmit={createUser} className="surface" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="heading-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={16} style={{ color: 'var(--primary)' }} /> নতুন অ্যাকাউন্ট তৈরি (Executive / Supervisor)
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            <input className="input" placeholder="পূর্ণ নাম" required value={newName} onChange={(e) => setNewName(e.target.value)} />
            <input className="input" type="email" placeholder="ইমেইল" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            <input className="input" type="password" placeholder="পাসওয়ার্ড (৬+)" required minLength={6} value={newPw} onChange={(e) => setNewPw(e.target.value)} />
            <select className="select" value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)}>
              <option value="operator">Operator</option>
              <option value="supervisor">Supervisor</option>
              <option value="visitor">Visitor</option>
              <option value="admin">Admin</option>
              {session?.role === 'executive' && <option value="executive">Executive</option>}
            </select>
            {newRole === 'operator' && (
              <select className="select" value={newOpKey} onChange={(e) => setNewOpKey(e.target.value)}>
                {TEAM.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            )}
            <button type="submit" className="btn btn-primary">তৈরি করুন</button>
          </div>
        </form>

        <div className="surface" style={{ overflow: 'hidden' }}>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>নাম / ইমেইল</th>
                  <th>রোল</th>
                  <th>সিরিয়াল রেঞ্জ</th>
                  <th>স্ট্যাটাস</th>
                  <th>অ্যাকশন</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const lockedExec = u.role === 'executive' && session?.role !== 'executive';
                  return (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{u.name}</div>
                        <div className="xs muted mono">{u.email}</div>
                      </td>
                      <td>
                        <select
                          className="select"
                          style={{ width: 132, padding: '6px 8px' }}
                          value={u.role}
                          disabled={u.id === session?.id || lockedExec}
                          onChange={(e) => updateUser(u, { role: e.target.value as UserRole }, `রোল → ${e.target.value}`)}
                        >
                          {session?.role === 'executive' || u.role === 'executive' ? <option value="executive">executive</option> : null}
                          <option value="admin">admin</option>
                          <option value="supervisor">supervisor</option>
                          <option value="operator">operator</option>
                          <option value="visitor">visitor</option>
                        </select>
                      </td>
                      <td className="mono xs">
                        {u.operatorKey ? formatSerialRange('student', u.operatorKey) : '—'}
                      </td>
                      <td><span className={`badge ${statusBadge(u.status)}`}>{u.status}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {!lockedExec && u.status !== 'active' && (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => updateUser(u, { status: 'active' }, 'সক্রিয় করা হয়েছে')}>
                              <CheckCircle2 size={13} /> অনুমোদন
                            </button>
                          )}
                          {!lockedExec && u.status === 'active' && u.id !== session?.id && (
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => updateUser(u, { status: 'suspended' }, 'স্থগিত করা হয়েছে')}>
                              <Ban size={13} /> স্থগিত
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </LayoutShell>
  );
}
