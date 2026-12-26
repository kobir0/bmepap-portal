import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Bot,
  Cloud,
  Database,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Shield,
  Sparkles,
  Sun,
  Table2,
  Tags,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppStore } from '../store/useAppStore';
import { usePresence } from '../hooks/usePresence';
import { useAutoSheetSync } from '../hooks/useSheetSync';
import { useIdleLogout } from '../hooks/useIdleLogout';
import { TEAM, toBnNum } from '../data/constants';
import { haptics } from '../services/haptics';
import { canFillSurveyForms, canManageUserAccess, isAdminPanelRole, isWorkspaceRole } from '../services/permissions';
import { ScrollProgressRail } from './ScrollReveal';
import { ChatBubble } from './ChatBubble';

export function LayoutShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  usePresence();
  useAutoSheetSync();
  useIdleLogout();
  const session = useAppStore((s) => s.session);
  const records = useAppStore((s) => s.records);
  const presence = useAppStore((s) => s.presence);
  const presenceActivity = useAppStore((s) => s.presenceActivity);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const toggleDemoData = useAppStore((s) => s.toggleDemoData);
  const signOut = useAppStore((s) => s.signOut);
  const setCommandOpen = useAppStore((s) => s.setCommandOpen);
  const navigate = useNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [presenceOpen, setPresenceOpen] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!presenceOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setPresenceOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [presenceOpen]);

  const demoCount = records.filter((r) => r.isDemo).length;
  const studentCount = records.filter((r) => r.type === 'student').length;
  const teacherCount = records.filter((r) => r.type === 'teacher').length;

  const isAdminOrExec = isAdminPanelRole(session?.role);
  const isUserManager = canManageUserAccess(session?.role);
  const isWorkspaceUser = isWorkspaceRole(session?.role);
  const canFillForms = canFillSurveyForms(session?.role);

  const meLabel = session?.operatorKey || session?.name || 'User';
  const onlineList = presence.length
    ? presence
    : [{ user: meLabel, role: session?.role, state: 'active' as const, tabs: 1, deviceCount: 1, lastSeen: 0 }];
  const onlineCount = onlineList.length;
  const onlineSummary =
    onlineCount <= 2
      ? `${onlineList.map((p) => p.user).join(' + ')} Online`
      : `${onlineList[0].user} + ${onlineList[1].user} + ${onlineCount - 2} others Online`;

  const handleDemo = async () => {
    haptics.tap();
    const res = await toggleDemoData();
    if (res.removed) {
      haptics.warning();
      toast.info(`${res.removed}টি ডেমো ডাটা মুছে ফেলা হয়েছে।`);
    } else {
      haptics.success();
      toast.success(`${res.added}টি ডেমো ডাটা (৮০ শিক্ষার্থী + ২০ শিক্ষক) লোড হয়েছে।`);
    }
  };

  const handleSignOut = async () => {
    haptics.tap();
    await signOut();
    navigate('/auth/signin');
  };

  const closeNav = () => setDrawerOpen(false);

  return (
    <div className="app-shell">
      <ScrollProgressRail />
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="sidebar-backdrop open"
            onClick={closeNav}
          />
        )}
      </AnimatePresence>

      <aside className={`app-sidebar ${drawerOpen ? 'open' : ''}`}>
        <div style={{ padding: '16px 16px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link to="/" className="brand-mark" onClick={closeNav}>
            <span className="brand-emblem"><GraduationCap size={18} /></span>
            <div style={{ fontSize: '1.06rem', fontWeight: 700, letterSpacing: '0.02em' }}>BMEPAP</div>
          </Link>
          <button type="button" className="btn-icon mobile-menu-btn" onClick={closeNav} aria-label="মেনু বন্ধ">
            <X size={16} />
          </button>
        </div>

        <nav style={{ flex: 1, overflowY: 'auto', paddingBottom: 16 }}>
          {isWorkspaceUser && (
            <>
              <div className="nav-section-label">গবেষণা ওয়ার্কস্পেস</div>
              <NavLink to="/app/dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <LayoutDashboard size={17} /> ড্যাশবোর্ড
              </NavLink>
              <NavLink to="/app/analytics" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <BarChart3 size={17} /> প্রশ্নভিত্তিক বিশ্লেষণ
              </NavLink>
              <NavLink to="/app/crosstab" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <Table2 size={17} /> ক্রস-ট্যাব ও পরিসংখ্যান
              </NavLink>
              <NavLink to="/app/thematic" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <Tags size={17} /> থিমেটিক কোডিং
              </NavLink>
              {canFillForms && (
                <>
                  <NavLink to="/app/forms/student" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                    <FileSpreadsheet size={17} /> শিক্ষার্থী ফরম (৯২)
                  </NavLink>
                  <NavLink to="/app/forms/teacher" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                    <FileSpreadsheet size={17} /> শিক্ষক ফরম (পূর্ণাঙ্গ)
                  </NavLink>
                </>
              )}
              <NavLink to="/app/records" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <Database size={17} /> ডাটা টেবিল ও সার্চ
              </NavLink>
              <NavLink to="/app/sync" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <Cloud size={17} /> সিঙ্ক ও এক্সেল হাব
              </NavLink>
              <NavLink to="/app/ai-studio" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <Bot size={17} /> AI কমান্ড সেন্টার
              </NavLink>
              <NavLink to="/app/team" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <Users size={17} /> টিম ও প্রেজেন্স
              </NavLink>
            </>
          )}

          {isAdminOrExec && (
            <>
              <div className="nav-section-label" style={{ color: 'var(--accent)' }}>গোপন Admin কন্ট্রোল</div>
              <NavLink to="/admin/overview" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <Shield size={17} /> Admin ওভারভিউ
              </NavLink>
              {isUserManager && (
                <NavLink to="/admin/users" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                  <UserCog size={17} /> ইউজার ও RBAC
                </NavLink>
              )}
              <NavLink to="/admin/audit" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
                <Activity size={17} /> অডিট লগ
              </NavLink>
            </>
          )}

          <div className="nav-section-label">অ্যাকাউন্ট</div>
          <NavLink to="/app/profile" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeNav}>
            <UserCheck size={17} /> প্রোফাইল ও সেটিংস
          </NavLink>
        </nav>

        <div className="sidebar-footer-pad" style={{ padding: 14, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {isWorkspaceUser && (
            <div className="xs muted mono" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>শিক্ষার্থী: {toBnNum(studentCount)}</span>
              <span>শিক্ষক: {toBnNum(teacherCount)}</span>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: session?.avatarColor || 'var(--primary)',
                  color: '#fff',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {(session?.name || 'U').charAt(0)}
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="small" style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {session?.name}
                </div>
                <div className="xs" style={{ color: 'var(--accent)', textTransform: 'uppercase', fontWeight: 700 }}>
                  {session?.role}
                </div>
              </div>
            </div>
            <button type="button" className="btn-icon" onClick={handleSignOut} title="সাইন আউট" aria-label="সাইন আউট">
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main-wrap">
        <header className="app-topbar">
          <div className="topbar-left">
            <button type="button" className="btn-icon mobile-menu-btn" onClick={() => { haptics.tap(); setDrawerOpen(true); }} aria-label="মেনু খুলুন">
              <Menu size={18} />
            </button>
            <div className="topbar-titles">
              <h1 className="topbar-title">{title}</h1>
              {subtitle && <div className="xs muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{subtitle}</div>}
            </div>
          </div>

          <div className="topbar-actions">
            {/* Profile Icon + Active User Name pill */}
            <Link
              to="/app/profile"
              onClick={() => haptics.tap()}
              className="topbar-profile-pill"
              title={`${session?.name || ''} (${session?.role || ''})`}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: session?.avatarColor || 'var(--primary)',
                  color: '#fff',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {(session?.name || 'U').charAt(0)}
              </span>
              <span className="topbar-profile-name">{meLabel}</span>
            </Link>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ height: 36 }}
              onClick={() => {
                haptics.tap();
                setCommandOpen(true);
              }}
              title="কমান্ড প্যালেট (Ctrl+K)"
              aria-label="খুঁজুন"
            >
              <Search size={14} />
              <span className="xs mono muted ctrlk-label">Ctrl+K</span>
            </button>

            {/* Rich Presence Dropdown Popover */}
            <div ref={popRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ height: 36 }}
                onClick={() => {
                  haptics.tap();
                  setPresenceOpen((v) => !v);
                }}
                aria-expanded={presenceOpen}
                aria-label="অনলাইন টিম প্রেজেন্স"
              >
                <span className="dot dot-on" />
                <span className="mono">{onlineCount}</span>
              </button>
              <AnimatePresence>
                {presenceOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    className="surface presence-popover"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 44,
                      width: 292,
                      padding: 16,
                      zIndex: 130,
                      background: 'var(--surface-solid)',
                      border: '1px solid var(--border-strong)',
                      boxShadow: 'var(--shadow-lg)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span className="xs label-caps">অনলাইন প্রেজেন্স</span>
                      <span className="badge badge-primary mono">{toBnNum(onlineCount)} জন সক্রিয়</span>
                    </div>
                    <div className="xs muted" style={{ marginBottom: 12 }}>{onlineSummary}</div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                      {TEAM.map((member) => {
                        const hit = onlineList.find((p) => p.user === member);
                        return (
                          <div key={member} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span className={`dot ${hit ? (hit.state === 'idle' ? 'dot-idle' : 'dot-on') : 'dot-off'}`} />
                              <strong style={{ color: hit ? 'var(--text)' : 'var(--text-muted)', fontWeight: hit ? 700 : 500 }}>{member}</strong>
                            </span>
                            <span className="xs muted mono">{hit ? (hit.state === 'idle' ? 'Idle' : 'Online') : 'Offline'}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div style={{ marginTop: 10 }}>
                      <div className="xs muted" style={{ fontWeight: 700, marginBottom: 6 }}>সাম্প্রতিক Join / Leave লগ</div>
                      {presenceActivity.length ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 112, overflowY: 'auto', paddingRight: 10 }}>
                          {presenceActivity.slice(0, 6).map((act) => (
                            <div key={act.id} className="xs" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: 'var(--text-2)' }}>
                              <span>
                                <span style={{ color: act.type === 'join' ? 'var(--primary)' : 'var(--accent)', fontWeight: 700 }}>
                                  {act.type === 'join' ? '●' : '○'}
                                </span>{' '}
                                {act.user} {act.type === 'join' ? 'is Online' : 'Left'}
                              </span>
                              <span className="mono muted">{new Date(act.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="xs muted">এখনো কোনো পরিবর্তন নেই।</div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              className="btn-icon"
              onClick={() => {
                haptics.tap();
                toggleTheme();
              }}
              aria-label="থিম পরিবর্তন"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {(isAdminOrExec || session?.role === 'operator') && (
              <button type="button" className="btn btn-accent btn-sm" style={{ height: 36 }} onClick={handleDemo}>
                <Sparkles size={14} />
                <span>{demoCount ? `মুছুন (${demoCount})` : 'ডেমো ডাটা'}</span>
              </button>
            )}
          </div>
        </header>

        <main className="app-content">{children}</main>

        <footer className="site-footer">
          <div className="container" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
            <span>BMEPAP</span>
            <span>Developed by <strong style={{ color: 'var(--accent)' }}>@KOBIR</strong></span>
          </div>
        </footer>
      </div>
      <ChatBubble />
    </div>
  );
}
