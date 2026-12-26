import { useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Eye, GraduationCap, Lock, LogOut, Moon, Sun, UserCheck } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useIdleLogout } from '../hooks/useIdleLogout';
import { parseNum, toBnNum } from '../data/constants';
import { isAdminPanelRole } from '../services/permissions';
import { ScrollProgressRail, ScrollReveal } from '../components/ScrollReveal';

const COLORS = ['#1f9a82', '#d4a259', '#528098', '#b86b4b', '#7ca37e'];

export function VisitorHubPage() {
  useIdleLogout();
  const records = useAppStore((s) => s.records);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const session = useAppStore((s) => s.session);
  const signOut = useAppStore((s) => s.signOut);
  const navigate = useNavigate();

  // Strictly aggregated anonymous stats ONLY — no individual rows, no instCode, no operator details
  const stats = useMemo(() => {
    const s = records.filter((r) => r.type === 'student');
    const t = records.filter((r) => r.type === 'teacher');
    const gpas = s.map((r) => parseNum(r.s_q6_gpa)).filter((n) => !Number.isNaN(n) && n >= 0 && n <= 5);
    const avgGpa = gpas.length ? (gpas.reduce((a, b) => a + b, 0) / gpas.length).toFixed(2) : '0.00';
    const pass = s.filter((r) => r.s_q6_status === 'পাস').length;
    const fail = s.filter((r) => r.s_q6_status === 'ফেল').length;

    const divMap = new Map<string, number>();
    records.forEach((r) => {
      if (r.division) divMap.set(r.division, (divMap.get(r.division) || 0) + 1);
    });
    const byDivision = [...divMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

    const subMap = new Map<string, number>();
    s.forEach((r) => {
      if (Array.isArray(r.s_q23)) r.s_q23.forEach((x) => subMap.set(String(x), (subMap.get(String(x)) || 0) + 1));
    });
    const toughSubjects = [...subMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6);

    return {
      students: s.length,
      teachers: t.length,
      avgGpa,
      passRate: pass + fail ? ((pass / (pass + fail)) * 100).toFixed(1) : '0.0',
      passFail: [
        { name: 'পাস', value: pass },
        { name: 'ফেল', value: fail },
      ],
      byDivision,
      toughSubjects,
    };
  }, [records]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth/signin');
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <ScrollProgressRail />
      <header className="public-nav">
        <div className="container public-nav-inner">
          <Link to="/" className="brand-mark">
            <span className="brand-emblem"><GraduationCap size={18} /></span>
            <span>BMEPAP · বেসিক ভিউ</span>
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-accent"><Eye size={12} /> Visitor · Basic</span>
            <button type="button" className="btn-icon" onClick={toggleTheme} aria-label="থিম পরিবর্তন">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {session?.role === 'visitor' ? (
              <>
                <Link to="/app/profile" className="btn btn-ghost btn-sm"><UserCheck size={14} /> প্রোফাইল</Link>
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleSignOut}><LogOut size={14} /> লগআউট</button>
              </>
            ) : (
              <Link
                to={isAdminPanelRole(session?.role) ? '/admin/overview' : session?.role === 'operator' ? '/app/dashboard' : '/auth/signin'}
                className="btn btn-primary btn-sm"
              >
                {session ? 'ওয়ার্কস্পেস' : 'সাইন ইন'} <ArrowRight size={14} />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="container" style={{ flex: 1, padding: '36px 24px 64px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 14 }}>
          <div>
            <div className="label-caps">Public Research Explorer</div>
            <h1 className="display-lg" style={{ marginTop: 6 }}>সম্মিলিত ও নামবিহীন গবেষণা পরিসংখ্যান</h1>
            <p className="small muted" style={{ margin: '6px 0 0' }}>
              <Lock size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              গোপনীয়তা সুরক্ষায় এখানে কোনো ব্যক্তিগত রেকর্ড, প্রতিষ্ঠান কোড বা অপারেটরের তথ্য দেখানো হয় না।
            </p>
          </div>
        </div>

        <div className="grid-kpis">
          {[
            { label: 'মোট শিক্ষার্থী জরিপ', value: toBnNum(stats.students) },
            { label: 'মোট শিক্ষক জরিপ', value: toBnNum(stats.teachers) },
            { label: 'গড় GPA (০–৫)', value: toBnNum(stats.avgGpa) },
            { label: 'পাসের হার', value: `${toBnNum(stats.passRate)}%` },
          ].map((k) => (
            <div key={k.label} className="surface" style={{ padding: 20 }}>
              <div className="xs muted">{k.label}</div>
              <div className="mono" style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--primary)', marginTop: 6 }}>{k.value}</div>
            </div>
          ))}
        </div>

        <div className="grid-2">
          <ScrollReveal>
            <div className="surface" style={{ padding: 22 }}>
              <h2 className="heading-sm" style={{ marginBottom: 14 }}>বিভাগভিত্তিক অংশগ্রহণ</h2>
              <div style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byDivision}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                    <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10 }} />
                    <Bar dataKey="count" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.08}>
            <div className="surface" style={{ padding: 22 }}>
              <h2 className="heading-sm" style={{ marginBottom: 14 }}>পাস বনাম ফেল অনুপাত</h2>
              <div style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={stats.passFail} dataKey="value" nameKey="name" innerRadius={64} outerRadius={104} paddingAngle={4}>
                      {stats.passFail.map((_, idx) => <Cell key={idx} fill={COLORS[idx]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ScrollReveal>
        </div>

        {stats.toughSubjects.length > 0 && (
          <ScrollReveal>
            <div className="surface" style={{ padding: 22 }}>
              <h2 className="heading-sm" style={{ marginBottom: 14 }}>শিক্ষার্থীদের কাছে কঠিন মনে হওয়া শীর্ষ বিষয়সমূহ</h2>
              <div style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.toughSubjects} layout="vertical" margin={{ left: 24 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                    <YAxis dataKey="name" type="category" width={110} tick={{ fill: 'var(--text-2)', fontSize: 12 }} />
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10 }} />
                    <Bar dataKey="count" fill="var(--chart-2)" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ScrollReveal>
        )}
      </main>

      <footer className="site-footer">
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <span>BMEPAP · Public Anonymous Portal</span>
          <span>Developed by <strong style={{ color: 'var(--accent)' }}>@KOBIR</strong></span>
        </div>
      </footer>
    </div>
  );
}
