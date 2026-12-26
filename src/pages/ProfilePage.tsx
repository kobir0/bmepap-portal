import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, RotateCcw, Shield, Sun, Trash2, Volume2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { db, logAudit } from '../services/db';
import { hashPassword, verifyPassword } from '../services/crypto';
import { formatSerialRange } from '../data/constants';
import { haptics } from '../services/haptics';
import { isSoundEnabled, playSound, setSoundEnabled } from '../services/sound';

export function ProfilePage() {
  const session = useAppStore((s) => s.session);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [cacheModalOpen, setCacheModalOpen] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!session || newPw.length < 6) {
      haptics.warning();
      return toast.error('নতুন পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।');
    }
    setBusy(true);
    try {
      const u = await db.users.get(session.id);
      if (!u) return;
      const ok = await verifyPassword(curPw, u.passwordHash, u.passwordSalt);
      if (!ok) {
        haptics.danger();
        return toast.error('বর্তমান পাসওয়ার্ড সঠিক নয়।');
      }
      const { hash, salt } = await hashPassword(newPw);
      u.passwordHash = hash;
      u.passwordSalt = salt;
      await db.users.put(u);
      await logAudit({ id: session.id, name: session.name, role: session.role }, 'PASSWORD_CHANGE', 'ব্যবহারকারী নিজে পাসওয়ার্ড পরিবর্তন করেছেন।');
      setCurPw('');
      setNewPw('');
      haptics.success();
      toast.success('পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে ✓');
    } finally {
      setBusy(false);
    }
  };

  const handleClearCacheReset = async () => {
    if (!session) return;
    setClearingCache(true);
    haptics.danger();
    try {
      // Remove only THIS user's drafts (never touch other users' saved records in IndexedDB!)
      const allDrafts = await db.drafts.toArray();
      const ownKeys = allDrafts.filter((d) => d.key.endsWith(`|${session.id}`)).map((d) => d.key);
      if (ownKeys.length) await db.drafts.bulkDelete(ownKeys);

      // Clear localStorage preferences / UI / sync cache
      localStorage.removeItem('bmepap_react_theme_v1');
      localStorage.removeItem('bmepap_react_sync_v1');
      localStorage.removeItem('bmepap_react_session_v1');

      // Clear CacheStorage if available
      if (typeof caches !== 'undefined') {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }

      await logAudit(
        { id: session.id, name: session.name, role: session.role },
        'CLEAR_CACHE_RESET',
        'ব্যবহারকারী নিজস্ব ক্যাশ, খসড়া ও লোকাল সেটিংস রিসেট করেছেন।'
      );
      toast.success('ক্যাশ রিসেট সম্পন্ন! পেজ রিলোড হচ্ছে…');
      setTimeout(() => {
        window.location.href = '/auth/signin';
      }, 650);
    } catch {
      haptics.warning();
      toast.error('ক্যাশ পরিষ্কার করতে সমস্যা হয়েছে।');
      setClearingCache(false);
    }
  };

  return (
    <LayoutShell title="প্রোফাইল ও সেটিংস" subtitle="অ্যাকাউন্ট নিরাপত্তা, রোল, থিম পছন্দ ও ক্যাশ রিসেট">
      <div className="grid-2">
        <div className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ width: 52, height: 52, borderRadius: '50%', background: session?.avatarColor || 'var(--primary)', color: '#fff', fontSize: '1.4rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              {(session?.name || 'U').charAt(0)}
            </span>
            <div>
              <h2 className="heading-md">{session?.name}</h2>
              <div className="small muted mono">{session?.email}</div>
              <span className="badge badge-accent" style={{ marginTop: 4 }}><Shield size={11} /> {session?.role.toUpperCase()}</span>
            </div>
          </div>

          {session?.operatorKey && (
            <div className="surface-elev small mono" style={{ padding: 12 }}>
              <div>সিরিয়াল প্রোফাইল: <strong>{session.operatorKey}</strong></div>
              <div className="xs muted" style={{ marginTop: 4 }}>
                S: {formatSerialRange('student', session.operatorKey)} · T: {formatSerialRange('teacher', session.operatorKey)}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <div>
              <div className="small" style={{ fontWeight: 600 }}>থিম পছন্দ</div>
              <div className="xs muted">{theme === 'dark' ? 'Obsidian Glass (ডার্ক)' : 'Sunlit Parchment (লাইট)'}</div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { haptics.tap(); toggleTheme(); }}>
              {theme === 'dark' ? <><Sun size={14} /> লাইট</> : <><Moon size={14} /> ডার্ক</>}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <div>
              <div className="small" style={{ fontWeight: 600 }}>নোটিফিকেশন সাউন্ড</div>
              <div className="xs muted">{soundOn ? 'সাকসেস, প্রেজেন্স ও অ্যালার্মে সফট সাউন্ড চালু আছে' : 'সাউন্ড বন্ধ (মিউট)'}</div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                setSoundEnabled(next);
                if (next) playSound('notify');
                toast.info(next ? 'নোটিফিকেশন সাউন্ড চালু হয়েছে' : 'নোটিফিকেশন সাউন্ড বন্ধ হয়েছে');
              }}
            >
              {soundOn ? <><Volume2 size={14} /> চালু</> : <><VolumeX size={14} /> বন্ধ</>}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <div>
              <div className="small" style={{ fontWeight: 700, color: 'var(--danger)' }}>Clear Cache &amp; Reset</div>
              <div className="xs muted">শুধুমাত্র আপনার খসড়া, থিম ও লোকাল ক্যাশ পরিষ্কার করবে (অন্য ইউজারদের ডাটা নিরাপদ থাকবে)।</div>
            </div>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                haptics.warning();
                setCacheModalOpen(true);
              }}
            >
              <RotateCcw size={13} /> রিসেট
            </button>
          </div>
        </div>

        <form onSubmit={changePassword} className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 className="heading-sm">পাসওয়ার্ড পরিবর্তন</h3>
          <div>
            <label className="field-label">বর্তমান পাসওয়ার্ড</label>
            <input type="password" className="input" required value={curPw} onChange={(e) => setCurPw(e.target.value)} />
          </div>
          <div>
            <label className="field-label">নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</label>
            <input type="password" className="input" required minLength={6} value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'আপডেট হচ্ছে…' : 'পাসওয়ার্ড আপডেট করুন'}
          </button>
        </form>
      </div>

      {/* Animated Clear Cache Confirmation Modal */}
      <AnimatePresence>
        {cacheModalOpen && (
          <motion.div
            className="overlay-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !clearingCache && setCacheModalOpen(false)}
          >
            <motion.div
              className="surface"
              style={{
                width: 'min(440px, 100%)',
                padding: 24,
                background: 'var(--surface-solid)',
                border: '1px solid var(--danger-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
              initial={{ opacity: 0, scale: 0.92, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--danger)' }}>
                <Trash2 size={20} />
                <h3 className="heading-md">Clear Cache &amp; Reset নিশ্চিত করুন</h3>
              </div>
              <p className="small text-2" style={{ margin: 0, lineHeight: 1.65 }}>
                এতে আপনার সেভ না করা ফর্মের খসড়া, লোকাল ক্যাশ ও থিম সেটিংস রিসেট হবে এবং আপনাকে সাইন-ইন পেজে ফিরিয়ে নেওয়া হবে। <strong>সংরক্ষিত মূল সার্ভে ডাটা মুছে যাবে না।</strong>
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn btn-ghost btn-sm" disabled={clearingCache} onClick={() => setCacheModalOpen(false)}>
                  বাতিল
                </button>
                <button type="button" className="btn btn-danger btn-sm" disabled={clearingCache} onClick={handleClearCacheReset}>
                  {clearingCache ? 'রিসেট হচ্ছে…' : 'হ্যাঁ, ক্যাশ রিসেট করুন'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutShell>
  );
}
