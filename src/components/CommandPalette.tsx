import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Bot,
  Database,
  FilePlus2,
  LayoutDashboard,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { buildRecordHaystack } from '../hooks/useRecordSearch';

export function CommandPalette() {
  const open = useAppStore((s) => s.commandOpen);
  const setOpen = useAppStore((s) => s.setCommandOpen);
  const session = useAppStore((s) => s.session);
  const records = useAppStore((s) => s.records);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const actions = useMemo(() => {
    const items: Array<{ label: string; sub: string; icon: typeof Search; run: () => void }> = [];
    if (session && (session.role === 'executive' || session.role === 'admin' || session.role === 'supervisor' || session.role === 'operator')) {
      items.push(
        { label: 'ড্যাশবোর্ড', sub: '/app/dashboard', icon: LayoutDashboard, run: () => navigate('/app/dashboard') },
        ...(session.role !== 'supervisor'
          ? [
              { label: 'শিক্ষার্থী ফরম (৯২ প্রশ্ন)', sub: 'অটো সিরিয়াল S-XXXX', icon: FilePlus2, run: () => navigate('/app/forms/student') },
              { label: 'শিক্ষক ফরম (পূর্ণাঙ্গ)', sub: 'অটো সিরিয়াল T-XXXX', icon: FilePlus2, run: () => navigate('/app/forms/teacher') },
            ]
          : []),
        { label: 'ডাটা টেবিল ও সার্চ হাব', sub: 'TanStack Table', icon: Database, run: () => navigate('/app/records') },
        { label: 'সিঙ্ক ও এক্সেল হাব', sub: 'Google Sheets + .xlsx', icon: Database, run: () => navigate('/app/sync') },
        { label: 'প্রশ্নভিত্তিক বিশ্লেষণ', sub: 'সব ২৪৯টি ফিল্ড', icon: BarChart3, run: () => navigate('/app/analytics') },
        { label: 'ক্রস-ট্যাব ও পরিসংখ্যান', sub: 'Cross-Tab + Mean/SD/IQR', icon: BarChart3, run: () => navigate('/app/crosstab') },
        { label: 'থিমেটিক কোডিং (লিখিত উত্তর)', sub: 'Open-ended buckets', icon: BarChart3, run: () => navigate('/app/thematic') },
        { label: 'AI কমান্ড সেন্টার', sub: 'প্রশ্ন করুন ও স্ক্যান AutoFill', icon: Bot, run: () => navigate('/app/ai-studio') },
        { label: 'টিম ট্র্যাকার ও প্রেজেন্স', sub: '৬ অপারেটর', icon: Users, run: () => navigate('/app/team') }
      );
    }
    if (session?.role === 'executive' || session?.role === 'admin') {
      items.push(
        { label: 'Admin ওভারভিউ', sub: 'টার্গেট, হেলথ ও ডেঞ্জার জোন', icon: ShieldCheck, run: () => navigate('/admin/overview') },
        { label: 'ইউজার ও রোল ম্যানেজমেন্ট', sub: 'RBAC কন্ট্রোল', icon: Users, run: () => navigate('/admin/users') }
      );
    }
    items.push({
      label: theme === 'dark' ? 'লাইট থিম (Sunlit Parchment)' : 'ডার্ক থিম (Obsidian Glass)',
      sub: 'ভিজ্যুয়াল থিম পরিবর্তন',
      icon: theme === 'dark' ? Sun : Moon,
      run: () => toggleTheme(),
    });
    const q = query.trim().toLowerCase();
    const matched = q ? items.filter((i) => `${i.label} ${i.sub}`.toLowerCase().includes(q)) : items;

    const recordHits =
      q && session && session.role !== 'visitor'
        ? records
            .filter((r) => buildRecordHaystack(r).includes(q))
            .slice(0, 5)
            .map((r) => ({
              label: `${r.formNo} • ${r.district || r.division || '—'}`,
              sub: `${r.type === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'} • ${r.collectorMember || '—'}`,
              icon: Database,
              run: () => navigate(`/app/records?q=${encodeURIComponent(r.formNo)}`),
            }))
        : [];
    return [...matched, ...recordHits];
  }, [session, query, theme, toggleTheme, navigate, records]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="overlay-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
        >
          <motion.div
            className="cmd-modal"
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
              <Search size={18} className="muted" />
              <input
                autoFocus
                className="input"
                style={{ border: 0, boxShadow: 'none', background: 'transparent', padding: '4px 0' }}
                placeholder="পেজ, ফরম নম্বর, জেলা বা কমান্ড খুঁজুন…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <span className="badge mono">ESC</span>
            </div>
            <div style={{ maxHeight: 360, overflowY: 'auto', padding: '6px 0' }}>
              {actions.length ? (
                actions.map((a, idx) => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={`${a.label}_${idx}`}
                      className="cmd-item"
                      onClick={() => {
                        setOpen(false);
                        setQuery('');
                        a.run();
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Icon size={16} style={{ color: 'var(--primary)' }} />
                        <span>{a.label}</span>
                      </span>
                      <span className="xs muted mono">{a.sub}</span>
                    </button>
                  );
                })
              ) : (
                <div style={{ padding: 28, textAlign: 'center' }} className="muted small">
                  কোনো কমান্ড বা রেকর্ড পাওয়া যায়নি।
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
