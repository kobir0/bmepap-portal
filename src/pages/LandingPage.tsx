import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  GraduationCap,
  Layers,
  Moon,
  Sun,
  Target,
  TrendingDown,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  BMEB_KEY_HIGHLIGHTS,
  BOARD_COMPARISON_2025_2026,
  DAKHIL_TREND_DATA,
  DATA_SOURCES_NOTE,
  RESEARCH_ARTICLES,
  RESEARCH_METHODOLOGY,
  RESEARCH_OBJECTIVES,
  type ResearchArticle,
} from '../data/bmebStats';
import { ScrollProgressRail, ScrollReveal } from '../components/ScrollReveal';
import { haptics } from '../services/haptics';

const TOOLTIP_STYLE = {
  background: 'var(--surface-solid)',
  border: '1px solid var(--border-strong)',
  borderRadius: 12,
  color: 'var(--text)',
  fontSize: 12,
};

export function LandingPage() {
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const [activeArticle, setActiveArticle] = useState<ResearchArticle | null>(null);

  const openArticle = (article: ResearchArticle) => {
    haptics.tap();
    setActiveArticle(article);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <ScrollProgressRail />

      {/* Clean Opaque Sticky Navbar — strictly BMEPAP */}
      <header className="public-nav">
        <div className="container public-nav-inner">
          <Link to="/" className="brand-mark" style={{ fontSize: '1.08rem', letterSpacing: '0.02em' }}>
            <span className="brand-emblem">
              <GraduationCap size={18} />
            </span>
            <span>BMEPAP</span>
          </Link>

          <nav className="landing-nav-links">
            <a href="#about" className="xs" style={{ color: 'var(--text-2)', fontWeight: 600 }}>About</a>
            <a href="#trends" className="xs" style={{ color: 'var(--text-2)', fontWeight: 600 }}>Board Trends</a>
            <a href="#methodology" className="xs" style={{ color: 'var(--text-2)', fontWeight: 600 }}>Methodology</a>
            <a href="#insights" className="xs" style={{ color: 'var(--text-2)', fontWeight: 600 }}>Research Blog</a>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn-icon"
              onClick={() => {
                haptics.tap();
                toggleTheme();
              }}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
      </header>

      {/* Modern Editorial Centered Hero — Single CTA: Get Started -> /auth/signin */}
      <section className="container" style={{ padding: '72px 24px 56px', textAlign: 'center', position: 'relative' }}>
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}
        >
          <span className="badge badge-primary" style={{ padding: '6px 14px', fontSize: '0.76rem', letterSpacing: '0.06em' }}>
            <span className="dot dot-on" /> NATIONAL EDUCATION RESEARCH INITIATIVE · 2022–2026
          </span>

          <h1 className="display-xl" style={{ fontSize: 'clamp(2.35rem, 5.4vw, 4.4rem)', lineHeight: 1.08 }}>
            BMEPAP
          </h1>

          <h2 className="heading-md" style={{ fontSize: 'clamp(1.18rem, 2.2vw, 1.65rem)', color: 'var(--text)', fontWeight: 600, maxWidth: 720, lineHeight: 1.38 }}>
            Bangladesh Madrasah Education Board Poor Academic Performance Research
          </h2>

          <p className="text-2" style={{ maxWidth: 650, fontSize: '1rem', margin: 0, lineHeight: 1.7 }}>
            An empirical, multi-district investigation into declining Dakhil pass rates across Bangladesh—combining structured student and teacher surveys, national examination benchmarks, and qualitative insights to inform policy reform.
          </p>

          <div style={{ marginTop: 8 }}>
            <Link
              to="/auth/signin"
              onClick={() => haptics.tap()}
              className="btn btn-primary"
              style={{ padding: '14px 32px', fontSize: '1rem', borderRadius: 14 }}
            >
              Get Started <ArrowRight size={18} />
            </Link>
          </div>
        </motion.div>

        {/* Key Verified Snapshot Strip */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.12 }}
          className="grid-kpis"
          style={{ marginTop: 52, textAlign: 'left' }}
        >
          {BMEB_KEY_HIGHLIGHTS.map((item) => (
            <div key={item.label} className="surface" style={{ padding: '20px 22px' }}>
              <div className="xs label-caps" style={{ color: 'var(--text-muted)' }}>{item.label}</div>
              <div className="mono" style={{ fontSize: '2.05rem', fontWeight: 700, color: 'var(--primary)', marginTop: 6 }}>
                {item.value}
              </div>
              <div className="xs muted" style={{ marginTop: 4 }}>{item.note}</div>
            </div>
          ))}
        </motion.div>
      </section>

      {/* About & Objectives */}
      <section id="about" className="container" style={{ padding: '44px 24px' }}>
        <ScrollReveal>
          <div className="hero-card" style={{ padding: 'clamp(24px, 4vw, 44px)', display: 'flex', flexDirection: 'column', gap: 28 }}>
            <div style={{ maxWidth: 740 }}>
              <div className="label-caps" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Compass size={14} /> About the Research
              </div>
              <h2 className="display-lg" style={{ marginTop: 8 }}>Understanding Why Madrasah Students Are Falling Behind</h2>
              <p className="text-2" style={{ marginTop: 12, lineHeight: 1.75 }}>
                Between 2022 and 2026, the Bangladesh Madrasah Education Board (BMEB) experienced one of the steepest academic performance declines among national education boards. BMEPAP brings together field researchers, educators, and data analysts to examine institutional, pedagogical, socio-economic, and digital factors affecting Dakhil learners across all 8 divisions of Bangladesh.
              </p>
            </div>

            <div className="grid-2">
              {RESEARCH_OBJECTIVES.map((obj) => (
                <div key={obj.title} className="surface-elev" style={{ padding: 20, display: 'flex', gap: 14 }}>
                  <span className="brand-emblem" style={{ width: 32, height: 32, borderRadius: 9 }}>
                    <Target size={15} />
                  </span>
                  <div>
                    <h3 className="heading-sm">{obj.title}</h3>
                    <p className="small text-2" style={{ margin: '6px 0 0', lineHeight: 1.65 }}>{obj.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Verified Multi-Year Board Comparison Charts */}
      <section id="trends" className="container" style={{ padding: '44px 24px' }}>
        <ScrollReveal>
          <div style={{ marginBottom: 24, maxWidth: 760 }}>
            <div className="label-caps" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <TrendingDown size={14} /> National Examination Benchmarks
            </div>
            <h2 className="display-lg" style={{ marginTop: 8 }}>Dakhil Pass &amp; Fail Rates vs. Other Education Boards</h2>
            <p className="small text-2" style={{ marginTop: 8, lineHeight: 1.65 }}>
              Verified public examination results (2022–2026) comparing the Madrasah Education Board against the 11-board average, Technical Board (BTEB), and regional general education boards.
            </p>
          </div>

          <div className="grid-2">
            {/* Multi-Year Pass Rate Trend */}
            <div className="surface" style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
                <div>
                  <h3 className="heading-sm">5-Year Pass Rate Trajectory (2022–2026)</h3>
                  <div className="xs muted">Madrasah (Dakhil) vs. 11-Board Average &amp; Technical</div>
                </div>
                <span className="badge badge-danger mono">−26.7 pts</span>
              </div>
              <div style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={DAKHIL_TREND_DATA} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                    <defs>
                      <linearGradient id="gradBmeb" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradAll" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#2DD4BF" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis dataKey="year" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                    <YAxis domain={[45, 95]} unit="%" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => `${Number(v).toFixed(2)}%`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="allBoards" name="11-Board Avg (%)" stroke="#2DD4BF" strokeWidth={2.4} fill="url(#gradAll)" />
                    <Area type="monotone" dataKey="technical" name="Technical Board (%)" stroke="#38BDF8" strokeWidth={2} fillOpacity={0} />
                    <Area type="monotone" dataKey="madrasah" name="Madrasah (Dakhil %)" stroke="#F59E0B" strokeWidth={2.8} fill="url(#gradBmeb)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Pass vs Fail Share (Madrasah) */}
            <div className="surface" style={{ padding: 22 }}>
              <div style={{ marginBottom: 14 }}>
                <h3 className="heading-sm">Dakhil Pass vs. Failure Share (%)</h3>
                <div className="xs muted">Rising failure rate from 17.78% (2022) to 44.51% (2026)</div>
              </div>
              <div style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={DAKHIL_TREND_DATA} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis dataKey="year" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => `${Number(v).toFixed(2)}%`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="madrasah" name="Pass (%)" stackId="a" fill="#2DD4BF" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="madrasahFail" name="Fail (%)" stackId="a" fill="#FB7185" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Board-by-Board Comparison 2024 vs 2025 vs 2026 */}
            <div className="surface chart-span-2" style={{ padding: 22 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
                <div>
                  <h3 className="heading-sm">Board-by-Board Comparison (2024 · 2025 · 2026)</h3>
                  <div className="xs muted">Madrasah Board highlighted against Technical and general education boards</div>
                </div>
                <span className="badge badge-accent">Verified Public Releases</span>
              </div>
              <div style={{ height: 340 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={BOARD_COMPARISON_2025_2026} margin={{ top: 8, right: 8, left: -10, bottom: 36 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis dataKey="board" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} interval={0} angle={-22} textAnchor="end" />
                    <YAxis domain={[40, 100]} unit="%" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => (v == null ? 'N/A' : `${Number(v).toFixed(2)}%`)} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                    <Bar dataKey="pass2024" name="2024 (%)" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="pass2025" name="2025 (%)" fill="#2DD4BF" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="pass2026" name="2026 (%)" radius={[4, 4, 0, 0]}>
                      {BOARD_COMPARISON_2025_2026.map((entry) => (
                        <Cell key={entry.board} fill={entry.isMadrasah ? '#FB7185' : '#F59E0B'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="xs muted" style={{ marginTop: 12, lineHeight: 1.6 }}>{DATA_SOURCES_NOTE}</div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Methodology & Scope */}
      <section id="methodology" className="container" style={{ padding: '44px 24px' }}>
        <ScrollReveal>
          <div style={{ marginBottom: 24, maxWidth: 740 }}>
            <div className="label-caps" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Layers size={14} /> Methodology &amp; Activities
            </div>
            <h2 className="display-lg" style={{ marginTop: 8 }}>How BMEPAP Collects &amp; Validates Field Evidence</h2>
          </div>

          <div className="grid-kpis">
            {RESEARCH_METHODOLOGY.map((m) => (
              <div key={m.step} className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span className="mono badge badge-primary" style={{ alignSelf: 'flex-start' }}>PHASE {m.step}</span>
                <h3 className="heading-sm">{m.title}</h3>
                <p className="small text-2" style={{ margin: 0, lineHeight: 1.65 }}>{m.text}</p>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* Interactive Research Blog / Insights */}
      <section id="insights" className="container" style={{ padding: '44px 24px 72px' }}>
        <ScrollReveal>
          <div style={{ marginBottom: 24, maxWidth: 740 }}>
            <div className="label-caps" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <BookOpen size={14} /> Research Blog &amp; Policy Notes
            </div>
            <h2 className="display-lg" style={{ marginTop: 8 }}>Key Themes Driving Academic Outcomes</h2>
            <p className="small text-2" style={{ marginTop: 8 }}>
              Explore concise research briefings outlining the core hypotheses examined in the BMEPAP survey instruments.
            </p>
          </div>

          <div className="grid-2">
            {RESEARCH_ARTICLES.map((art) => (
              <motion.article
                key={art.id}
                whileHover={{ y: -3 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                className="surface"
                style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12, cursor: 'pointer' }}
                onClick={() => openArticle(art)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-accent">{art.category}</span>
                  <span className="xs muted mono">{art.readTime}</span>
                </div>
                <h3 className="heading-md" style={{ fontSize: '1.16rem', lineHeight: 1.38 }}>{art.title}</h3>
                <p className="small text-2" style={{ margin: 0, lineHeight: 1.68, flex: 1 }}>{art.excerpt}</p>
                <span className="small" style={{ color: 'var(--primary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  Read full note <ArrowRight size={14} />
                </span>
              </motion.article>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* Bottom CTA Strip */}
      <section className="container" style={{ padding: '0 24px 56px' }}>
        <div className="hero-card" style={{ padding: 'clamp(28px, 4vw, 44px)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 20 }}>
          <div style={{ maxWidth: 620 }}>
            <h2 className="heading-md" style={{ fontSize: '1.5rem' }}>Ready to Enter the BMEPAP Workspace?</h2>
            <p className="small text-2" style={{ margin: '8px 0 0' }}>
              Sign in with your assigned researcher or administrator account to access live surveys, dashboards, and analytical tools.
            </p>
          </div>
          <Link to="/auth/signin" onClick={() => haptics.tap()} className="btn btn-primary" style={{ padding: '12px 26px' }}>
            Get Started <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* Footer with 76px Netlify Badge Clearance */}
      <footer className="site-footer">
        <div className="container" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span>BMEPAP · Bangladesh Madrasah Education Board Poor Academic Performance Research</span>
          <span>Developed by <strong style={{ color: 'var(--accent)' }}>@KOBIR</strong></span>
        </div>
      </footer>

      {/* Smooth Animated Research Article Modal */}
      <AnimatePresence>
        {activeArticle && (
          <motion.div
            className="overlay-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveArticle(null)}
          >
            <motion.div
              className="surface"
              style={{
                width: 'min(680px, 100%)',
                maxHeight: '86vh',
                overflowY: 'auto',
                padding: 'clamp(20px, 4vw, 32px)',
                background: 'var(--surface-solid)',
                border: '1px solid var(--border-strong)',
              }}
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 14 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-accent">{activeArticle.category}</span>
                  <span className="xs muted mono">{activeArticle.readTime}</span>
                </div>
                <button type="button" className="btn-icon" onClick={() => setActiveArticle(null)} aria-label="Close article">
                  <X size={16} />
                </button>
              </div>
              <h2 className="display-lg" style={{ fontSize: 'clamp(1.35rem, 2.5vw, 1.85rem)', marginBottom: 16 }}>
                {activeArticle.title}
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {activeArticle.body.map((para, i) => (
                  <p key={i} className="text-2" style={{ margin: 0, lineHeight: 1.78, fontSize: '0.96rem' }}>
                    {para}
                  </p>
                ))}
              </div>
              <div className="surface-elev" style={{ marginTop: 22, padding: 16 }}>
                <div className="xs label-caps" style={{ marginBottom: 10 }}>Key Takeaways</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activeArticle.keyTakeaways.map((kt) => (
                    <div key={kt} className="small" style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                      <CheckCircle2 size={15} style={{ color: 'var(--primary)', marginTop: 3, flexShrink: 0 }} />
                      <span>{kt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
