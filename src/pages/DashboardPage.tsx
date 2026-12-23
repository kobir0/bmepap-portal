import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bot, ChevronDown, FilePlus2, RotateCcw, TrendingUp } from 'lucide-react';
import type { SurveyRecord } from '../types';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { BD_DIVISIONS } from '../data/bdGeo';
import { AREAS, EDU_PARENT, INCOMES, LIKERT, SUBJECTS } from '../data/schemas';
import { parseNum, TEAM, toBnNum } from '../data/constants';
import { haptics } from '../services/haptics';

type Scope = 'both' | 'student' | 'teacher';

const C_TEAL = 'var(--chart-1)';
const C_AMBER = 'var(--chart-2)';
const C_SKY = 'var(--chart-3)';
const C_ROSE = 'var(--chart-4)';
const C_EMERALD = 'var(--chart-5)';
const C_DEEP = 'var(--chart-6)';
const TOOLTIP_STYLE = {
  background: 'var(--surface-solid)',
  border: '1px solid var(--border-strong)',
  borderRadius: 10,
  color: 'var(--text)',
};

const pct = (n: number, d: number) => (d > 0 ? Number(((n / d) * 100).toFixed(1)) : 0);
const avgGpaOf = (rows: SurveyRecord[]) => {
  const gs = rows.map((r) => parseNum(r.s_q6_gpa)).filter((n) => !Number.isNaN(n) && n >= 0 && n <= 5);
  return gs.length ? Number((gs.reduce((a, b) => a + b, 0) / gs.length).toFixed(2)) : 0;
};
const countValues = (rows: SurveyRecord[], key: string): Record<string, number> => {
  const map: Record<string, number> = {};
  for (const r of rows) {
    const v = r[key];
    if (Array.isArray(v)) v.forEach((x) => { const k = String(x).trim(); if (k) map[k] = (map[k] || 0) + 1; });
    else if (v !== undefined && v !== null && String(v).trim()) {
      const k = String(v).trim();
      map[k] = (map[k] || 0) + 1;
    }
  }
  return map;
};
const topEntries = (obj: Record<string, number>, limit = 8) =>
  Object.entries(obj)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);

function ChartCard({ title, wide, tall, children }: { title: string; wide?: boolean; tall?: boolean; children: ReactNode }) {
  return (
    <div className={`surface ${wide ? 'chart-span-2' : ''}`} style={{ padding: 18 }}>
      <div className="small" style={{ fontWeight: 700, marginBottom: 12 }}>{title}</div>
      <div style={{ height: tall ? 360 : 270 }}>{children}</div>
    </div>
  );
}

function SimpleBar({ data, dataKey = 'value', color = C_TEAL, horizontal = false }: { data: Array<Record<string, unknown>>; dataKey?: string; color?: string; horizontal?: boolean }) {
  if (!data.length) return <div className="muted xs" style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>এই ফিল্টারে কোনো ডাটা নেই</div>;
  return (
    <ResponsiveContainer width="100%" height="100%">
      {horizontal ? (
        <BarChart data={data} layout="vertical" margin={{ left: 16, right: 12 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <YAxis dataKey="name" type="category" width={125} tick={{ fill: 'var(--text-2)', fontSize: 11 }} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey={dataKey} fill={color} radius={[0, 5, 5, 0]} />
        </BarChart>
      ) : (
        <BarChart data={data} margin={{ bottom: 18 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} interval={0} angle={data.length > 5 ? -18 : 0} textAnchor={data.length > 5 ? 'end' : 'middle'} />
          <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey={dataKey} fill={color} radius={[5, 5, 0, 0]} />
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}

export function DashboardPage() {
  const records = useAppStore((s) => s.records);
  const teamTarget = useAppStore((s) => s.teamTarget);
  const session = useAppStore((s) => s.session);
  const navigate = useNavigate();

  const [scope, setScope] = useState<Scope>('both');
  const [newFormOpen, setNewFormOpen] = useState(false);
  const formMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!newFormOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (formMenuRef.current && !formMenuRef.current.contains(e.target as Node)) {
        setNewFormOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [newFormOpen]);
  const [fInst, setFInst] = useState('');
  const [fDiv, setFDiv] = useState('');
  const [fArea, setFArea] = useState('');
  const [fGen, setFGen] = useState('');
  const [fCls, setFCls] = useState('');
  const [fGrp, setFGrp] = useState('');
  const [fMem, setFMem] = useState('');
  const [fStatus, setFStatus] = useState('');

  const insts = useMemo(() => [...new Set(records.map((r) => r.instCode).filter(Boolean))].sort(), [records]);

  const s = useMemo(
    () =>
      records.filter((r) => {
        if (r.type !== 'student') return false;
        if (fInst && r.instCode !== fInst) return false;
        if (fDiv && r.division !== fDiv) return false;
        if (fArea && r.s_q5 !== fArea) return false;
        if (fGen && r.s_q1 !== fGen) return false;
        if (fCls && r.s_q3 !== fCls) return false;
        if (fGrp && r.s_q4 !== fGrp) return false;
        if (fMem && r.collectorMember !== fMem) return false;
        if (fStatus && r.s_q6_status !== fStatus) return false;
        return true;
      }),
    [records, fInst, fDiv, fArea, fGen, fCls, fGrp, fMem, fStatus]
  );

  const t = useMemo(
    () =>
      records.filter((r) => {
        if (r.type !== 'teacher') return false;
        if (fInst && r.instCode !== fInst) return false;
        if (fDiv && r.division !== fDiv) return false;
        if (fMem && r.collectorMember !== fMem) return false;
        return true;
      }),
    [records, fInst, fDiv, fMem]
  );

  const resetFilters = () => {
    setFInst(''); setFDiv(''); setFArea(''); setFGen(''); setFCls(''); setFGrp(''); setFMem(''); setFStatus('');
  };

  const progressPct = Math.min(100, Math.round((records.length / Math.max(1, teamTarget)) * 100));
  const avgGpa = avgGpaOf(s).toFixed(2);
  const pf = s.filter((r) => r.s_q6_status === 'পাস' || r.s_q6_status === 'ফেল');
  const passPct = pct(pf.filter((r) => r.s_q6_status === 'পাস').length, pf.length);

  // ---------- Combined ("উভয়") 10 charts ----------
  const sHard = useMemo(() => countValues(s, 's_q23'), [s]);
  const tWeak = useMemo(() => countValues(t, 't_gh1'), [t]);
  const tShort = useMemo(() => countValues(t, 't_g10'), [t]);

  const cb1 = useMemo(
    () =>
      SUBJECTS.map((sub) => ({
        name: sub,
        'শিক্ষার্থী কঠিন (%)': pct(sHard[sub] || 0, s.length),
        'শিক্ষক দুর্বলতা (%)': pct(tWeak[sub] || 0, t.length),
        'শিক্ষক সংকট (%)': pct(tShort[sub] || 0, t.length),
      })),
    [sHard, tWeak, tShort, s.length, t.length]
  );
  const aiOpts = ['নিয়মিত', 'মাঝে মাঝে', 'এক বা দুবার', 'কখনো না'];
  const cb2 = useMemo(
    () => aiOpts.map((o) => ({ name: o, 'শিক্ষার্থী (%)': pct(s.filter((r) => r.s_q74 === o).length, s.length), 'শিক্ষক (%)': pct(t.filter((r) => r.t_t1 === o).length, t.length) })),
    [s, t]
  );
  const gOpts = ['খুব বেশি', 'মোটামুটি', 'কম', 'নির্ভর করি না'];
  const cb3 = useMemo(
    () => gOpts.map((o) => ({ name: o, 'শিক্ষার্থী (%)': pct(s.filter((r) => r.s_q18 === o).length, s.length), 'শিক্ষক (%)': pct(t.filter((r) => r.t_gh18 === o).length, t.length) })),
    [s, t]
  );
  const cOpts = ['হ্যাঁ', 'না', 'আংশিকভাবে'];
  const cb4 = useMemo(
    () => cOpts.map((o) => ({ name: o, 'শিক্ষার্থী (Q63 %)': pct(s.filter((r) => r.s_q63 === o).length, s.length), 'শিক্ষক (ছ-১ %)': pct(t.filter((r) => r.t_chh1 === o).length, t.length) })),
    [s, t]
  );
  const divCompare = useMemo(() => {
    const names = [...new Set([...s.map((r) => r.division || 'অনির্ধারিত'), ...t.map((r) => r.division || 'অনির্ধারিত')])].sort();
    return names.map((d) => ({
      name: d,
      শিক্ষার্থী: s.filter((r) => (r.division || 'অনির্ধারিত') === d).length,
      শিক্ষক: t.filter((r) => (r.division || 'অনির্ধারিত') === d).length,
    }));
  }, [s, t]);
  const teamCompare = useMemo(
    () => TEAM.map((m) => ({
      name: m,
      শিক্ষার্থী: s.filter((r) => r.collectorMember === m).length,
      শিক্ষক: t.filter((r) => r.collectorMember === m).length,
    })),
    [s, t]
  );

  // ---------- Student 22 charts ----------
  const st1 = useMemo(
    () => ['৯ম', '১০ম', 'একাদশ', 'দ্বাদশ'].map((c) => ({
      name: c,
      বিজ্ঞান: avgGpaOf(s.filter((r) => r.s_q3 === c && r.s_q4 === 'বিজ্ঞান')),
      মানবিক: avgGpaOf(s.filter((r) => r.s_q3 === c && r.s_q4 === 'মানবিক')),
      'ব্যবসায় শিক্ষা': avgGpaOf(s.filter((r) => r.s_q3 === c && r.s_q4 === 'ব্যবসায় শিক্ষা')),
    })),
    [s]
  );
  const st2 = useMemo(() => topEntries(sHard, 12).map((x) => ({ name: x.name, value: pct(x.value, s.length) })), [sHard, s.length]);
  const st3 = useMemo(() => INCOMES.map((inc) => ({ name: inc.replace(' থেকে ', '–').replace(' টাকা', ''), value: avgGpaOf(s.filter((r) => r.s_q34 === inc)) })), [s]);
  const st4 = useMemo(() => EDU_PARENT.slice(0, 7).map((ed) => ({ name: ed.split(' (')[0], value: avgGpaOf(s.filter((r) => r.s_q30 === ed)) })), [s]);
  const mobOpts = ['মোবাইল ফোন ব্যবহার করি না', '১ ঘণ্টার কম', '১ থেকে ৩ ঘণ্টার কম', '৩ থেকে ৫ ঘণ্টার কম', '৫ ঘণ্টা বা তার বেশি'];
  const st5 = useMemo(() => mobOpts.map((m) => ({ name: m.replace(' ব্যবহার করি না', ' নেই'), value: avgGpaOf(s.filter((r) => r.s_q14 === m)) })), [s]);
  const attOpts = ['৯০% বা তার বেশি', '৭৫ থেকে ৮৯%', '৫০ থেকে ৭৪%', '৫০%-এর কম'];
  const st6 = useMemo(() => attOpts.map((a) => ({ name: a, value: s.filter((r) => r.s_q19 === a).length })), [s]);
  const st7 = useMemo(() => gOpts.map((g) => ({ name: g, value: s.filter((r) => r.s_q18 === g).length })), [s]);
  const st8 = useMemo(() => {
    const opts = ['হ্যাঁ', 'আংশিকভাবে', 'না', 'এই সুবিধা নেই'];
    return ['বিজ্ঞানাগার', 'কম্পিউটার ল্যাব', 'লাইব্রেরি'].map((lbl, idx) => {
      const k = ['s_q60_sci', 's_q60_comp', 's_q60_lib'][idx];
      const obj: Record<string, unknown> = { name: lbl };
      opts.forEach((o) => { obj[o] = pct(s.filter((r) => r[k] === o).length, s.length); });
      return obj;
    });
  }, [s]);
  const st9 = useMemo(() => aiOpts.map((o) => ({ name: o, value: s.filter((r) => r.s_q74 === o).length })), [s]);
  const st10 = useMemo(() => topEntries(countValues(s, 's_q86'), 8), [s]);
  const st11 = useMemo(() => {
    const keys = ['s_q89_k', 's_q89_kh', 's_q89_g', 's_q89_gh', 's_q89_ng', 's_q89_ch', 's_q89_chh', 's_q89_jh'];
    const labels = ['ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ', 'ছ', 'জ'];
    return keys.map((k, i) => {
      const obj: Record<string, unknown> = { name: `৮৯(${labels[i]})` };
      LIKERT.forEach((l) => { obj[l] = pct(s.filter((r) => r[k] === l).length, s.length); });
      return obj;
    });
  }, [s]);
  const st12 = useMemo(() => topEntries(countValues(s, 's_q28'), 8), [s]);
  const st13 = useMemo(() => ['১ ঘণ্টার কম', '১ থেকে ২ ঘণ্টার কম', '২ থেকে ৩ ঘণ্টার কম', '৩ থেকে ৪ ঘণ্টার কম', '৪ থেকে ৫ ঘণ্টার কম'].map((o) => ({ name: o.replace(' থেকে ', '–'), value: avgGpaOf(s.filter((r) => r.s_q12 === o)) })), [s]);
  const st14 = useMemo(() => ['না', '১ থেকে ২টি বিষয়ে', '৩টি বা তার বেশি বিষয়ে'].map((o) => ({ name: o, value: s.filter((r) => r.s_q16 === o).length })), [s]);
  const st15 = useMemo(() => topEntries(countValues(s, 's_q15'), 8), [s]);
  const st16 = useMemo(() => topEntries(countValues(s, 's_q24'), 8), [s]);
  const st17 = useMemo(() => topEntries(countValues(s, 's_q20'), 8), [s]);
  const st18 = useMemo(() => topEntries(countValues(s, 's_q68'), 6), [s]);
  const st19 = useMemo(() => topEntries(countValues(s, 's_q75'), 8), [s]);
  const st20 = useMemo(() => topEntries(countValues(s, 's_q81'), 8), [s]);
  const st21 = useMemo(() => topEntries(countValues(s, 's_q88'), 8), [s]);
  const st22 = useMemo(() => topEntries(countValues(s, 's_q62'), 10).map((x) => ({ name: x.name, value: pct(x.value, s.length) })), [s]);

  // ---------- Teacher 18 charts ----------
  const tc1 = useMemo(() => topEntries(countValues(t, 't_edu'), 6), [t]);
  const tc2 = useMemo(() => SUBJECTS.map((sub) => ({ name: sub, সংকট: tShort[sub] || 0, দুর্বলতা: tWeak[sub] || 0 })), [tShort, tWeak]);
  const satOpts = ['খুব সন্তুষ্ট', 'সন্তুষ্ট', 'মোটামুটি', 'অসন্তুষ্ট', 'খুব অসন্তুষ্ট'];
  const tc3 = useMemo(() => satOpts.map((o) => ({ name: o, value: t.filter((r) => r.t_g21 === o).length })), [t]);
  const tc4 = useMemo(() => topEntries(countValues(t, 't_g14'), 8), [t]);
  const tc5 = useMemo(() => topEntries(countValues(t, 't_gh2'), 6), [t]);
  const tc6 = useMemo(() => gOpts.map((o) => ({ name: o, value: t.filter((r) => r.t_gh18 === o).length })), [t]);
  const tc7 = useMemo(() => topEntries(countValues(t, 't_th1'), 8), [t]);
  const tc8 = useMemo(() => topEntries(countValues(t, 't_ch13'), 8), [t]);
  const tc9 = useMemo(() => {
    const infO = ['ভালো', 'মোটামুটি', 'খারাপ'];
    return ['শ্রেণিকক্ষ (ছ-২)', 'মাল্টিমিডিয়া (ছ-৪)', 'ছাত্রী শৌচাগার (ছ-৭)'].map((lbl, idx) => {
      const k = ['t_chh2', 't_chh4', 't_chh7'][idx];
      const obj: Record<string, unknown> = { name: lbl };
      infO.forEach((o) => { obj[o] = pct(t.filter((r) => r[k] === o).length, t.length); });
      return obj;
    });
  }, [t]);
  const tc10 = useMemo(() => topEntries(countValues(t, 't_ny2'), 6), [t]);
  const tc11 = useMemo(() => topEntries(countValues(t, 't_t12'), 6), [t]);
  const tc12 = useMemo(() => {
    const keys = ['t_d1_k', 't_d1_kh', 't_d1_g', 't_d1_gh', 't_d1_ng', 't_d1_ch', 't_d1_chh', 't_d1_j', 't_d1_jh', 't_d1_ny', 't_d1_t', 't_d1_th'];
    const labels = ['ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ', 'ছ', 'জ', 'ঝ', 'ঞ', 'ট', 'ঠ'];
    return keys.map((k, i) => {
      const obj: Record<string, unknown> = { name: `ড-১(${labels[i]})` };
      LIKERT.forEach((l) => { obj[l] = pct(t.filter((r) => r[k] === l).length, t.length); });
      return obj;
    });
  }, [t]);
  const tc13 = useMemo(() => topEntries(countValues(t, 't_g2'), 6), [t]);
  const tc14 = useMemo(() => topEntries(countValues(t, 't_recruit'), 6), [t]);
  const tc15 = useMemo(() => topEntries(countValues(t, 't_g6'), 6), [t]);
  const tc16 = useMemo(() => topEntries(countValues(t, 't_g16'), 6), [t]);
  const tc17 = useMemo(() => topEntries(countValues(t, 't_t2'), 6), [t]);
  const tc18 = useMemo(() => topEntries(countValues(t, 't_t5'), 6), [t]);

  const likertColors = ['#059669', '#2DD4BF', '#94A3B8', '#F59E0B', '#F43F5E'];

  return (
    <LayoutShell
      title={`হোম / অ্যানালাইসিস`}
      subtitle={`স্বাগতম, ${session?.name || ''} • লক্ষ্যমাত্রা ${toBnNum(teamTarget)} (${toBnNum(progressPct)}%)`}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Hero Card + Scope Switcher */}
        <div className="hero-card" style={{ padding: 22, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="badge badge-primary" style={{ alignSelf: 'flex-start' }}>
              <span className="dot dot-on" /> মোট ফরম: {toBnNum(s.length + t.length)} (শিক্ষার্থী {toBnNum(s.length)} • শিক্ষক {toBnNum(t.length)})
            </span>
            <h2 className="heading-md">পূর্ণাঙ্গ গবেষণা রিপোর্ট ও ৫০টি ডিফল্ট বার চার্ট</h2>
            <p className="xs muted" style={{ margin: 0 }}>
              আগের ভ্যানিলা অ্যাপের সব পরিসংখ্যান ও বার চার্ট (`উভয় ১০`, `শিক্ষার্থী ২২`, `শিক্ষক ১৮`) এখানে সম্পূর্ণ সক্রিয়।
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <button type="button" className={`choice-pill ${scope === 'both' ? 'active' : ''}`} onClick={() => { haptics.tap(); setScope('both'); }}>উভয় (১০)</button>
            <button type="button" className={`choice-pill ${scope === 'student' ? 'active' : ''}`} onClick={() => { haptics.tap(); setScope('student'); }}>শিক্ষার্থী (২২)</button>
            <button type="button" className={`choice-pill ${scope === 'teacher' ? 'active' : ''}`} onClick={() => { haptics.tap(); setScope('teacher'); }}>শিক্ষক (১৮)</button>
            <div ref={formMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  haptics.tap();
                  if (scope === 'student') navigate('/app/forms/student');
                  else if (scope === 'teacher') navigate('/app/forms/teacher');
                  else setNewFormOpen((v) => !v);
                }}
              >
                <FilePlus2 size={14} /> নতুন ফরম {scope === 'both' && <ChevronDown size={13} />}
              </button>
              <AnimatePresence>
                {scope === 'both' && newFormOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className="surface"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 40,
                      minWidth: 205,
                      padding: 6,
                      zIndex: 95,
                      background: 'var(--surface-solid)',
                      border: '1px solid var(--border-strong)',
                      boxShadow: 'var(--shadow-lg)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <button
                      type="button"
                      className="cmd-item"
                      style={{ borderRadius: 8, padding: '9px 12px' }}
                      onClick={() => {
                        haptics.tap();
                        setNewFormOpen(false);
                        navigate('/app/forms/student');
                      }}
                    >
                      <span>শিক্ষার্থী ফরম</span>
                      <span className="badge badge-primary mono">S-</span>
                    </button>
                    <button
                      type="button"
                      className="cmd-item"
                      style={{ borderRadius: 8, padding: '9px 12px' }}
                      onClick={() => {
                        haptics.tap();
                        setNewFormOpen(false);
                        navigate('/app/forms/teacher');
                      }}
                    >
                      <span>শিক্ষক ফরম</span>
                      <span className="badge badge-accent mono">T-</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <Link to="/app/ai-studio" className="btn btn-accent btn-sm"><Bot size={14} /> AI</Link>
          </div>
        </div>

        {/* Target Progress Bar */}
        <div className="surface" style={{ padding: '14px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span className="xs" style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <TrendingUp size={14} style={{ color: 'var(--primary)' }} /> লক্ষ্যমাত্রা অগ্রগতি ({toBnNum(records.length)} / {toBnNum(teamTarget)})
            </span>
            <span className="mono xs" style={{ color: 'var(--accent)', fontWeight: 700 }}>{progressPct}%</span>
          </div>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${progressPct}%` }} /></div>
        </div>

        {/* Filters */}
        <div className="surface" style={{ padding: 14 }}>
          <div className="dash-filter-wide">
            <select className="select" value={fInst} onChange={(e) => setFInst(e.target.value)} aria-label="প্রতিষ্ঠান"><option value="">সকল প্রতিষ্ঠান</option>{insts.map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <select className="select" value={fDiv} onChange={(e) => setFDiv(e.target.value)} aria-label="বিভাগ"><option value="">সকল বিভাগ</option>{BD_DIVISIONS.map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <select className="select" value={fArea} onChange={(e) => setFArea(e.target.value)} aria-label="এলাকা"><option value="">সকল এলাকা</option>{AREAS.map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <select className="select" value={fGen} onChange={(e) => setFGen(e.target.value)} aria-label="লিঙ্গ"><option value="">সকল লিঙ্গ</option><option value="ছেলে">ছেলে</option><option value="মেয়ে">মেয়ে</option></select>
            <select className="select" value={fCls} onChange={(e) => setFCls(e.target.value)} aria-label="শ্রেণি"><option value="">সকল শ্রেণি</option>{['৯ম', '১০ম', 'একাদশ', 'দ্বাদশ'].map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <select className="select" value={fGrp} onChange={(e) => setFGrp(e.target.value)} aria-label="গ্রুপ"><option value="">সকল গ্রুপ</option>{['বিজ্ঞান', 'মানবিক', 'ব্যবসায় শিক্ষা'].map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <select className="select" value={fMem} onChange={(e) => setFMem(e.target.value)} aria-label="মেম্বার"><option value="">সকল মেম্বার</option>{TEAM.map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <select className="select" value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="ফলাফল"><option value="">সব ফলাফল</option><option value="পাস">পাস</option><option value="ফেল">ফেল</option></select>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}><RotateCcw size={13} /> রিসেট</button>
          </div>
        </div>

        {/* 6 KPIs */}
        <div className="grid-kpis-6">
          {(scope === 'teacher'
            ? [
                ['মোট শিক্ষক', toBnNum(t.length), C_TEAL],
                ['MPO-ভুক্ত (%)', `${pct(t.filter((r) => r.t_g1 === 'হ্যাঁ').length, t.length)}%`, C_EMERALD],
                ['প্রশিক্ষণপ্রাপ্ত (%)', `${pct(t.filter((r) => r.t_g13 === 'হ্যাঁ').length, t.length)}%`, C_SKY],
                ['সন্তুষ্ট/খুব সন্তুষ্ট', `${pct(t.filter((r) => r.t_g21 === 'সন্তুষ্ট' || r.t_g21 === 'খুব সন্তুষ্ট').length, t.length)}%`, C_TEAL],
                ['AI ব্যবহারকারী', `${pct(t.filter((r) => r.t_t1 && r.t_t1 !== 'কখনো না').length, t.length)}%`, C_AMBER],
                ['অন্য পেশায় যুক্ত', `${pct(t.filter((r) => r.t_g12 === 'হ্যাঁ').length, t.length)}%`, C_ROSE],
              ]
            : [
                ['মোট শিক্ষার্থী', toBnNum(s.length), C_TEAL],
                ['গড় GPA', toBnNum(avgGpa), C_EMERALD],
                ['পাসের হার (%)', `${toBnNum(passPct)}%`, C_SKY],
                ['৯০%+ উপস্থিতি', `${pct(s.filter((r) => r.s_q19 === '৯০% বা তার বেশি').length, s.length)}%`, C_TEAL],
                ['AI ব্যবহারকারী', `${pct(s.filter((r) => r.s_q74 && r.s_q74 !== 'কখনো না').length, s.length)}%`, C_AMBER],
                ['আর্থিক সমস্যা', `${pct(s.filter((r) => r.s_q38 === 'নিয়মিত' || r.s_q38 === 'মাঝে মাঝে').length, s.length)}%`, C_ROSE],
              ]
          ).map(([lbl, val, col]) => (
            <div key={String(lbl)} className="surface" style={{ padding: 14 }}>
              <div className="xs muted">{lbl}</div>
              <div className="mono" style={{ fontSize: '1.65rem', fontWeight: 700, color: String(col), marginTop: 4 }}>{val}</div>
            </div>
          ))}
        </div>

        {/* ---------- BOTH (10 Charts) ---------- */}
        {scope === 'both' && (
          <div className="grid-2">
            <ChartCard title="ক-১. বিষয়ভিত্তিক তুলনা: কঠিন বিষয় বনাম শিক্ষক দুর্বলতা ও সংকট (%)" wide>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cb1} margin={{ bottom: 24 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} interval={0} angle={-20} textAnchor="end" />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="শিক্ষার্থী কঠিন (%)" fill={C_ROSE} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="শিক্ষক দুর্বলতা (%)" fill={C_AMBER} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="শিক্ষক সংকট (%)" fill={C_TEAL} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="ক-২. AI ব্যবহারের হার তুলনা (%)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cb2}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="শিক্ষার্থী (%)" fill={C_SKY} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="শিক্ষক (%)" fill={C_AMBER} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="ক-৩. গাইড / নোট বই নির্ভরতা তুলনা (%)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cb3}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="শিক্ষার্থী (%)" fill={C_TEAL} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="শিক্ষক (%)" fill={C_ROSE} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="ক-৪. যৌথ সিলেবাসের চাপ ধারণা তুলনা (%)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cb4}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="শিক্ষার্থী (Q63 %)" fill={C_EMERALD} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="শিক্ষক (ছ-১ %)" fill={C_AMBER} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="খ-১. কঠিন বিষয়সমূহ (শিক্ষার্থী %)"><SimpleBar data={st2.slice(0, 6)} color={C_ROSE} horizontal /></ChartCard>
            <ChartCard title="খ-২. ক্লাস উপস্থিতির হার"><SimpleBar data={st6} color={C_TEAL} /></ChartCard>
            <ChartCard title="গ-১. দাখিল বনাম এসএসসি পার্থক্যের কারণ"><SimpleBar data={tc7.slice(0, 6)} color={C_AMBER} horizontal /></ChartCard>
            <ChartCard title="গ-২. পেশাগত সন্তুষ্টি"><SimpleBar data={tc3} color={C_SKY} /></ChartCard>

            <ChartCard title="ঘ-১. বিভাগভিত্তিক রেকর্ড বিতরণ (শিক্ষার্থী বনাম শিক্ষক)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={divCompare}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="শিক্ষার্থী" fill={C_TEAL} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="শিক্ষক" fill={C_AMBER} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="ঘ-২. টিম সদস্যভিত্তিক সংগ্রহ তুলনা">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={teamCompare} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={85} tick={{ fill: 'var(--text-2)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="শিক্ষার্থী" stackId="a" fill={C_TEAL} />
                  <Bar dataKey="শিক্ষক" stackId="a" fill={C_AMBER} radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        )}

        {/* ---------- STUDENT (22 Charts) ---------- */}
        {scope === 'student' && (
          <div className="grid-2">
            <ChartCard title="১. শ্রেণি ও বিভাগ অনুযায়ী গড় GPA">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={st1}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis domain={[0, 5]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="বিজ্ঞান" fill={C_TEAL} /><Bar dataKey="মানবিক" fill={C_AMBER} /><Bar dataKey="ব্যবসায় শিক্ষা" fill={C_SKY} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="২. সবচেয়ে কঠিন বিষয়সমূহ — Q23 (%)"><SimpleBar data={st2} color={C_ROSE} horizontal /></ChartCard>
            <ChartCard title="৩. পারিবারিক মাসিক আয় বনাম গড় GPA"><SimpleBar data={st3} color={C_EMERALD} /></ChartCard>
            <ChartCard title="৪. বাবার শিক্ষাগত যোগ্যতা বনাম গড় GPA"><SimpleBar data={st4} color={C_SKY} horizontal /></ChartCard>
            <ChartCard title="৫. মোবাইল ব্যবহারের সময় বনাম গড় GPA"><SimpleBar data={st5} color={C_AMBER} /></ChartCard>
            <ChartCard title="৬. ক্লাস উপস্থিতির হার (Q19)"><SimpleBar data={st6} color={C_TEAL} /></ChartCard>
            <ChartCard title="৭. গাইড বই নির্ভরতা (Q18)"><SimpleBar data={st7} color={C_ROSE} /></ChartCard>
            <ChartCard title="৮. ল্যাব ও লাইব্রেরি সুবিধা প্রাপ্যতা (Q60)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={st8}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="হ্যাঁ" stackId="a" fill={C_EMERALD} /><Bar dataKey="আংশিকভাবে" stackId="a" fill={C_AMBER} />
                  <Bar dataKey="না" stackId="a" fill={C_ROSE} /><Bar dataKey="এই সুবিধা নেই" stackId="a" fill="#64748B" />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="৯. পড়াশোনায় AI ব্যবহারের হার (Q74)"><SimpleBar data={st9} color={C_SKY} /></ChartCard>
            <ChartCard title="১০. ভবিষ্যৎ পরিকল্পনা (Q86)"><SimpleBar data={st10} color={C_TEAL} horizontal /></ChartCard>
            <ChartCard title="১১. মাদ্রাসা শিক্ষা সংস্কার মতামত — Likert (Q89)" wide tall>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={st11} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={70} tick={{ fill: 'var(--text-2)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  {LIKERT.map((l, i) => <Bar key={l} dataKey={l} stackId="a" fill={likertColors[i]} />)}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="১২. পরীক্ষায় সমস্যার প্রশ্নের ধরন (Q28)"><SimpleBar data={st12} color={C_AMBER} horizontal /></ChartCard>
            <ChartCard title="১৩. দৈনিক পড়াশোনার সময় বনাম গড় GPA (Q12)"><SimpleBar data={st13} color={C_EMERALD} /></ChartCard>
            <ChartCard title="১৪. প্রাইভেট টিউশন বা কোচিং (Q16)"><SimpleBar data={st14} color={C_TEAL} /></ChartCard>
            <ChartCard title="১৫. মোবাইল ব্যবহারের প্রধান খাত (Q15)"><SimpleBar data={st15} color={C_SKY} horizontal /></ChartCard>
            <ChartCard title="১৬. কঠিন বিষয়ে সমস্যার ধরন (Q24)"><SimpleBar data={st16} color={C_AMBER} horizontal /></ChartCard>
            <ChartCard title="১৭. ক্লাস মিস করার প্রধান কারণ (Q20)"><SimpleBar data={st17} color={C_ROSE} horizontal /></ChartCard>
            <ChartCard title="১৮. বিদ্যুৎ সরবরাহ (Q68)"><SimpleBar data={st18} color={C_DEEP} /></ChartCard>
            <ChartCard title="১৯. AI ব্যবহারের প্রধান খাত (Q75)"><SimpleBar data={st19} color={C_TEAL} horizontal /></ChartCard>
            <ChartCard title="২০. AI ব্যবহারে প্রধান বাধা (Q81)"><SimpleBar data={st20} color={C_AMBER} horizontal /></ChartCard>
            <ChartCard title="২১. সহপাঠী ঝরে পড়ার প্রধান কারণ (Q88)"><SimpleBar data={st21} color={C_ROSE} horizontal /></ChartCard>
            <ChartCard title="২২. দক্ষ শিক্ষকের অভাব — বিষয়ভিত্তিক (Q62 %)"><SimpleBar data={st22} color={C_DEEP} horizontal /></ChartCard>
          </div>
        )}

        {/* ---------- TEACHER (18 Charts) ---------- */}
        {scope === 'teacher' && (
          <div className="grid-2">
            <ChartCard title="১. শিক্ষকদের সর্বোচ্চ শিক্ষাগত যোগ্যতা"><SimpleBar data={tc1} color={C_TEAL} /></ChartCard>
            <ChartCard title="২. বিষয়ভিত্তিক শিক্ষক সংকট (গ-১০) বনাম দুর্বল বিষয় (ঘ-১)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tc2} margin={{ bottom: 24 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} interval={0} angle={-20} textAnchor="end" />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="সংকট" fill={C_TEAL} /><Bar dataKey="দুর্বলতা" fill={C_ROSE} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="৩. পেশাগত সন্তুষ্টি (গ-২১)"><SimpleBar data={tc3} color={C_EMERALD} /></ChartCard>
            <ChartCard title="৪. প্রশিক্ষণের ধরন (গ-১৪)"><SimpleBar data={tc4} color={C_SKY} horizontal /></ChartCard>
            <ChartCard title="৫. নবম শ্রেণির পূর্ববর্তী শেখার ভিত্তি (ঘ-২)"><SimpleBar data={tc5} color={C_AMBER} /></ChartCard>
            <ChartCard title="৬. গাইড বই নির্ভরতা (ঘ-১৮)"><SimpleBar data={tc6} color={C_ROSE} /></ChartCard>
            <ChartCard title="৭. দাখিল বনাম এসএসসি পার্থক্যের কারণ (ঠ-১)"><SimpleBar data={tc7} color={C_DEEP} horizontal /></ChartCard>
            <ChartCard title="৮. শিক্ষার্থী ঝরে পড়ার কারণ (চ-১৩)"><SimpleBar data={tc8} color={C_TEAL} horizontal /></ChartCard>
            <ChartCard title="৯. অবকাঠামো ও পরিবেশ (ছ-২, ছ-৪, ছ-৭)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tc9}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="ভালো" stackId="a" fill={C_EMERALD} /><Bar dataKey="মোটামুটি" stackId="a" fill={C_AMBER} /><Bar dataKey="খারাপ" stackId="a" fill={C_ROSE} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="১০. শিক্ষক-শিক্ষার্থী অনুপাত মূল্যায়ন (ঞ-২)"><SimpleBar data={tc10} color={C_SKY} /></ChartCard>
            <ChartCard title="১১. শিক্ষাক্ষেত্রে AI-এর প্রভাব (ট-১২)"><SimpleBar data={tc11} color={C_AMBER} /></ChartCard>
            <ChartCard title="১২. মাদ্রাসা শিক্ষা সংস্কার মতামত — Likert (ড-১ ক–ঠ)" wide tall>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tc12} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={72} tick={{ fill: 'var(--text-2)', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} /><Legend wrapperStyle={{ fontSize: 11 }} />
                  {LIKERT.map((l, i) => <Bar key={l} dataKey={l} stackId="a" fill={likertColors[i]} />)}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="১৩. বেতন-ভাতা সময়মতো প্রাপ্তি (গ-২)"><SimpleBar data={tc13} color={C_EMERALD} horizontal /></ChartCard>
            <ChartCard title="১৪. নিয়োগ মাধ্যম"><SimpleBar data={tc14} color={C_TEAL} /></ChartCard>
            <ChartCard title="১৫. ক্লাসে গড় শিক্ষার্থী (গ-৬)"><SimpleBar data={tc15} color={C_SKY} /></ChartCard>
            <ChartCard title="১৬. প্রশিক্ষণ প্রদানকারী সংস্থা (গ-১৬)"><SimpleBar data={tc16} color={C_DEEP} horizontal /></ChartCard>
            <ChartCard title="১৭. শিক্ষকদের AI ব্যবহারের ক্ষেত্র (ট-২)"><SimpleBar data={tc17} color={C_AMBER} horizontal /></ChartCard>
            <ChartCard title="১৮. শিক্ষকদের AI ব্যবহারে বাধা (ট-৫)"><SimpleBar data={tc18} color={C_ROSE} horizontal /></ChartCard>
          </div>
        )}
      </div>
    </LayoutShell>
  );
}
