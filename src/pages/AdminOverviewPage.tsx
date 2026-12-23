import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, AlertTriangle, Database, KeyRound, Shield, Trash2, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { db, logAudit, updateDeletePassword, verifyDeletePassword } from '../services/db';
import { TEAM, toBnNum } from '../data/constants';
import { haptics } from '../services/haptics';

type PurgeMode = 'demo' | 'student' | 'teacher' | 'operator' | 'all';

interface PurgeRequest {
  mode: PurgeMode;
  title: string;
  desc: string;
  operatorName?: string;
}

export function AdminOverviewPage() {
  const session = useAppStore((s) => s.session);
  const records = useAppStore((s) => s.records);
  const audit = useAppStore((s) => s.audit);
  const teamTarget = useAppStore((s) => s.teamTarget);
  const setTeamTarget = useAppStore((s) => s.setTeamTarget);
  const bulkPurgeRecords = useAppStore((s) => s.bulkPurgeRecords);

  const [targetInput, setTargetInput] = useState(String(teamTarget));
  const [userStats, setUserStats] = useState({ total: 0, pending: 0, operators: 0 });
  const [selectedOp, setSelectedOp] = useState<string>(TEAM[0]);

  // Danger Zone Password Modal
  const [purgeReq, setPurgeReq] = useState<PurgeRequest | null>(null);
  const [delPw, setDelPw] = useState('');
  const [delError, setDelError] = useState('');
  const [purging, setPurging] = useState(false);

  // Change Delete Password
  const [curDelPw, setCurDelPw] = useState('');
  const [newDelPw, setNewDelPw] = useState('');
  const [updatingDelPw, setUpdatingDelPw] = useState(false);

  useEffect(() => {
    db.users.toArray().then((users) => {
      setUserStats({
        total: users.length,
        pending: users.filter((u) => u.status === 'pending').length,
        operators: users.filter((u) => u.role === 'operator').length,
      });
    });
  }, []);

  const demoCount = records.filter((r) => r.isDemo).length;
  const studentCount = records.filter((r) => r.type === 'student').length;
  const teacherCount = records.filter((r) => r.type === 'teacher').length;
  const opCount = records.filter((r) => r.collectorMember === selectedOp).length;

  const saveTarget = async () => {
    const n = Number(targetInput);
    if (!Number.isFinite(n) || n < 10) {
      haptics.warning();
      return toast.error('সঠিক টার্গেট সংখ্যা দিন (কমপক্ষে ১০)।');
    }
    await setTeamTarget(n);
    haptics.success();
    toast.success(`কেন্দ্রীয় টার্গেট ${toBnNum(n)} আপডেট করা হয়েছে — সব ড্যাশবোর্ডে সাথে সাথে কার্যকর!`);
  };

  const openPurge = (req: PurgeRequest) => {
    haptics.danger();
    setDelPw('');
    setDelError('');
    setPurgeReq(req);
  };

  const confirmPurge = async (e: FormEvent) => {
    e.preventDefault();
    if (!purgeReq) return;
    setDelError('');
    setPurging(true);
    try {
      const ok = await verifyDeletePassword(delPw);
      if (!ok) {
        haptics.danger();
        setDelError('ভুল ডিলিট পাসওয়ার্ড! অপারেশন বাতিল হয়েছে।');
        return;
      }
      const deleted = await bulkPurgeRecords(purgeReq.mode, purgeReq.operatorName);
      haptics.success();
      toast.success(`${purgeReq.title}: ${toBnNum(deleted)}টি রেকর্ড মুছে ফেলা হয়েছে।`);
      setPurgeReq(null);
      setDelPw('');
    } finally {
      setPurging(false);
    }
  };

  const handleUpdateDeletePassword = async (e: FormEvent) => {
    e.preventDefault();
    setUpdatingDelPw(true);
    try {
      const res = await updateDeletePassword(curDelPw, newDelPw);
      if (!res.ok) {
        haptics.danger();
        toast.error(res.error || 'ডিলিট পাসওয়ার্ড আপডেট করা যায়নি।');
        return;
      }
      if (session) {
        await logAudit(
          { id: session.id, name: session.name, role: session.role },
          'DELETE_PW_CHANGE',
          'Admin আলাদা ডিলিট পাসওয়ার্ড পরিবর্তন করেছেন।'
        );
      }
      setCurDelPw('');
      setNewDelPw('');
      haptics.success();
      toast.success('আলাদা ডিলিট পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে ✓');
    } finally {
      setUpdatingDelPw(false);
    }
  };

  return (
    <LayoutShell title="Admin গোপন কন্ট্রোল ওভারভিউ" subtitle="শুধুমাত্র Admin-এর জন্য সংরক্ষিত • সিস্টেম স্বাস্থ্য, টার্গেট ও পাসওয়ার্ড-সুরক্ষিত ডেঞ্জার জোন">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div className="grid-kpis">
          {[
            { icon: Users, label: 'মোট অ্যাকাউন্ট', value: toBnNum(userStats.total), sub: `পেন্ডিং অনুমোদন: ${toBnNum(userStats.pending)}` },
            { icon: Shield, label: 'অপারেটর সংখ্যা', value: toBnNum(userStats.operators), sub: 'S/T 1000–6999' },
            { icon: Database, label: 'ডাটাবেজ রেকর্ড', value: toBnNum(records.length), sub: `আসল: ${toBnNum(records.filter((r) => !r.isDemo).length)}` },
            { icon: Activity, label: 'অডিট ইভেন্ট', value: toBnNum(audit.length), sub: 'সর্বশেষ লগ' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="surface" style={{ padding: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="xs muted">{k.label}</span>
                  <Icon size={16} style={{ color: 'var(--accent)' }} />
                </div>
                <div className="mono" style={{ fontSize: '1.85rem', fontWeight: 700, marginTop: 8, color: 'var(--primary)' }}>{k.value}</div>
                <div className="xs muted">{k.sub}</div>
              </div>
            );
          })}
        </div>

        <div className="surface" style={{ padding: 22 }}>
          <h2 className="heading-sm" style={{ marginBottom: 8 }}>কেন্দ্রীয় গবেষণা টার্গেট কনফিগারেশন</h2>
          <p className="xs muted" style={{ marginTop: 0, marginBottom: 14 }}>
            ডিফল্ট টার্গেট <strong>800</strong>। এখানে পরিবর্তন করলে সাথে সাথে সব ড্যাশবোর্ড ও টিম ট্র্যাকারে আপডেট হবে।
          </p>
          <div style={{ display: 'flex', gap: 10, maxWidth: 360 }}>
            <input type="number" className="input mono" value={targetInput} onChange={(e) => setTargetInput(e.target.value)} min={10} />
            <button type="button" className="btn btn-primary" onClick={saveTarget}>আপডেট</button>
          </div>
        </div>

        {/* Password-Protected Danger Zone */}
        <div className="surface" style={{ padding: 22, borderColor: 'var(--danger-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--danger)', marginBottom: 6 }}>
            <AlertTriangle size={18} />
            <h2 className="heading-sm">ডেঞ্জার জোন — পাসওয়ার্ড-সুরক্ষিত ডাটা ডিলিট</h2>
          </div>
          <p className="xs muted" style={{ marginTop: 0, marginBottom: 16 }}>
            যেকোনো বাল্ক ডিলিট বা সম্পূর্ণ ডাটাবেজ রিসেট করতে আলাদা <strong>Delete Password</strong> দিতে হবে (Admin লগইন পাসওয়ার্ড নয়)।
          </p>

          <div className="grid-2">
            <div className="surface-elev" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div className="small" style={{ fontWeight: 700 }}>শুধুমাত্র ডেমো ডাটা মুছুন</div>
                <div className="xs muted">মোট ডেমো: {toBnNum(demoCount)}টি</div>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => openPurge({ mode: 'demo', title: 'ডেমো ডাটা ডিলিট', desc: `${toBnNum(demoCount)}টি ডেমো রেকর্ড স্থায়ীভাবে মুছে ফেলা হবে।` })}
              >
                <Trash2 size={13} /> মুছুন
              </button>
            </div>

            <div className="surface-elev" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div className="small" style={{ fontWeight: 700 }}>সকল শিক্ষার্থী রেকর্ড মুছুন</div>
                <div className="xs muted">মোট শিক্ষার্থী: {toBnNum(studentCount)}টি</div>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => openPurge({ mode: 'student', title: 'সব শিক্ষার্থী রেকর্ড ডিলিট', desc: `${toBnNum(studentCount)}টি শিক্ষার্থী রেকর্ড স্থায়ীভাবে মুছে ফেলা হবে।` })}
              >
                <Trash2 size={13} /> মুছুন
              </button>
            </div>

            <div className="surface-elev" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div className="small" style={{ fontWeight: 700 }}>সকল শিক্ষক রেকর্ড মুছুন</div>
                <div className="xs muted">মোট শিক্ষক: {toBnNum(teacherCount)}টি</div>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => openPurge({ mode: 'teacher', title: 'সব শিক্ষক রেকর্ড ডিলিট', desc: `${toBnNum(teacherCount)}টি শিক্ষক রেকর্ড স্থায়ীভাবে মুছে ফেলা হবে।` })}
              >
                <Trash2 size={13} /> মুছুন
              </button>
            </div>

            <div className="surface-elev" style={{ padding: 14, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ minWidth: 160, flex: 1 }}>
                <div className="small" style={{ fontWeight: 700 }}>নির্দিষ্ট অপারেটরের ডাটা মুছুন</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                  <select className="select" style={{ padding: '6px 10px', fontSize: '0.8rem' }} value={selectedOp} onChange={(e) => setSelectedOp(e.target.value)}>
                    {TEAM.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <span className="xs muted mono" style={{ whiteSpace: 'nowrap' }}>{toBnNum(opCount)}টি</span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => openPurge({ mode: 'operator', operatorName: selectedOp, title: `${selectedOp}-এর রেকর্ড ডিলিট`, desc: `${selectedOp}-এর মোট ${toBnNum(opCount)}টি রেকর্ড স্থায়ীভাবে মুছে ফেলা হবে।` })}
              >
                <Trash2 size={13} /> মুছুন
              </button>
            </div>
          </div>

          <div
            className="surface-elev"
            style={{ marginTop: 14, padding: 16, borderColor: 'var(--danger-border)', background: 'var(--danger-soft)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
          >
            <div>
              <div className="small" style={{ fontWeight: 700, color: 'var(--danger)' }}>সম্পূর্ণ ডাটাবেজ রিসেট (Full Database Reset)</div>
              <div className="xs muted">সব রেকর্ড ({toBnNum(records.length)}টি), সব খসড়া এবং সিরিয়াল কাউন্টার (HWM) সম্পূর্ণ মুছে ফেলা হবে।</div>
            </div>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => openPurge({ mode: 'all', title: 'সম্পূর্ণ ডাটাবেজ রিসেট', desc: 'সতর্কতা! এতে সব শিক্ষার্থী ও শিক্ষক রেকর্ড, খসড়া এবং সিরিয়াল কাউন্টার স্থায়ীভাবে মুছে যাবে।' })}
            >
              <AlertTriangle size={14} /> সম্পূর্ণ রিসেট
            </button>
          </div>
        </div>

        {/* Change Separate Delete Password */}
        <form onSubmit={handleUpdateDeletePassword} className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="heading-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={16} style={{ color: 'var(--accent)' }} /> আলাদা ডিলিট পাসওয়ার্ড পরিবর্তন
          </h2>
          <div className="grid-2">
            <div>
              <label className="field-label">বর্তমান ডিলিট পাসওয়ার্ড</label>
              <input type="password" className="input" required value={curDelPw} onChange={(e) => setCurDelPw(e.target.value)} />
            </div>
            <div>
              <label className="field-label">নতুন ডিলিট পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</label>
              <input type="password" className="input" required minLength={6} value={newDelPw} onChange={(e) => setNewDelPw(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="btn btn-accent btn-sm" style={{ alignSelf: 'flex-start' }} disabled={updatingDelPw}>
            {updatingDelPw ? 'আপডেট হচ্ছে…' : 'ডিলিট পাসওয়ার্ড আপডেট করুন'}
          </button>
        </form>

        {/* Recent Audit */}
        <div className="surface" style={{ padding: 22 }}>
          <h2 className="heading-sm" style={{ marginBottom: 12 }}>সাম্প্রতিক নিরাপত্তা ও ডাটা অডিট</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {audit.slice(0, 8).map((ev) => (
              <div key={ev.id} className="surface-elev" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div className="small">
                  <span className="badge badge-accent mono" style={{ marginRight: 8 }}>{ev.action}</span>
                  <strong>{ev.actorName}:</strong> {ev.detail}
                </div>
                <span className="xs muted mono">{new Date(ev.at).toLocaleString('en-GB')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Alarming Password Confirmation Modal */}
      <AnimatePresence>
        {purgeReq && (
          <motion.div
            className="overlay-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !purging && setPurgeReq(null)}
          >
            <motion.form
              onSubmit={confirmPurge}
              className="surface"
              style={{
                width: 'min(450px, 100%)',
                padding: 26,
                background: 'var(--surface-solid)',
                border: '1.5px solid var(--danger-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--danger)' }}>
                  <AlertTriangle size={22} />
                  <h3 className="heading-md">{purgeReq.title}</h3>
                </div>
                <button type="button" className="btn-icon" onClick={() => setPurgeReq(null)} aria-label="বন্ধ করুন">
                  <X size={16} />
                </button>
              </div>
              <p className="small text-2" style={{ margin: 0, lineHeight: 1.65 }}>{purgeReq.desc}</p>
              <div>
                <label className="field-label" style={{ color: 'var(--danger)' }}>Delete Password লিখুন *</label>
                <input
                  type="password"
                  autoFocus
                  required
                  className="input"
                  value={delPw}
                  onChange={(e) => setDelPw(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              {delError && <div className="badge badge-danger" style={{ padding: '8px 12px', borderRadius: 10 }}>{delError}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                <button type="button" className="btn btn-ghost btn-sm" disabled={purging} onClick={() => setPurgeReq(null)}>বাতিল</button>
                <button type="submit" className="btn btn-danger btn-sm" disabled={purging}>
                  {purging ? 'যাচাই হচ্ছে…' : 'নিশ্চিত করে মুছে ফেলুন'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutShell>
  );
}
