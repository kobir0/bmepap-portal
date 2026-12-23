import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Search, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { SurveyKind } from '../types';
import { LayoutShell } from '../components/LayoutShell';
import { flatFields } from '../data/schemas';
import { THEMATIC_BUCKETS, toBnNum } from '../data/constants';
import { useAppStore } from '../store/useAppStore';
import { haptics } from '../services/haptics';

interface ThemeBucket {
  name: string;
  keys: string[];
  custom?: boolean;
}

export function ThematicPage() {
  const records = useAppStore((s) => s.records);
  const [kind, setKind] = useState<SurveyKind>('student');
  const [selectedKey, setSelectedKey] = useState('');
  const [selectedTheme, setSelectedTheme] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [customBuckets, setCustomBuckets] = useState<ThemeBucket[]>([]);
  const [newName, setNewName] = useState('');
  const [newKeys, setNewKeys] = useState('');

  const textFields = useMemo(() => {
    const all = flatFields(kind);
    return all.filter((f) => f.t === 'textarea' || f.k.endsWith('_other') || f.l.includes('মতামত') || f.l.includes('পরামর্শ') || f.l.includes('লিখুন') || f.l.includes('বর্ণনা'));
  }, [kind]);

  const activeField = useMemo(() => {
    const hit = textFields.find((f) => f.k === selectedKey);
    return hit || textFields[0] || null;
  }, [textFields, selectedKey]);

  const allBuckets = useMemo<ThemeBucket[]>(() => [...THEMATIC_BUCKETS, ...customBuckets], [customBuckets]);

  const answers = useMemo(() => {
    if (!activeField) return [];
    const src = records.filter((r) => r.type === kind);
    const items: Array<{ id: string; formNo: string; member: string; district: string; text: string; themes: string[] }> = [];
    for (const r of src) {
      const raw = r[activeField.k];
      const text = raw == null ? '' : String(raw).trim();
      if (!text) continue;
      const lower = text.toLowerCase();
      const matched = allBuckets.filter((b) => b.keys.some((k) => lower.includes(k.toLowerCase()))).map((b) => b.name);
      items.push({
        id: r.id,
        formNo: r.formNo,
        member: r.collectorMember || '—',
        district: r.district || r.division || '—',
        text,
        themes: matched.length ? matched : ['অন্যান্য / আনক্লাসিফায়েড'],
      });
    }
    return items;
  }, [records, kind, activeField, allBuckets]);

  const chartData = useMemo(() => {
    const counts = new Map<string, number>();
    allBuckets.forEach((b) => counts.set(b.name, 0));
    counts.set('অন্যান্য / আনক্লাসিফায়েড', 0);
    for (const a of answers) {
      for (const th of a.themes) counts.set(th, (counts.get(th) || 0) + 1);
    }
    return [...counts.entries()].map(([name, count]) => ({ name, count })).filter((x) => x.count > 0 || !x.name.includes('অন্যান্য'));
  }, [answers, allBuckets]);

  const filteredAnswers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return answers.filter((a) => {
      if (selectedTheme !== 'ALL' && !a.themes.includes(selectedTheme)) return false;
      if (q && !`${a.text} ${a.formNo} ${a.district} ${a.member}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [answers, selectedTheme, searchText]);

  const addBucket = () => {
    const name = newName.trim();
    const keys = newKeys.split(/[,،\n]+/).map((k) => k.trim()).filter(Boolean);
    if (!name || !keys.length) {
      haptics.warning();
      toast.error('থিমের নাম ও অন্তত একটি কিওয়ার্ড লিখুন।');
      return;
    }
    setCustomBuckets((prev) => [...prev, { name, keys, custom: true }]);
    setNewName('');
    setNewKeys('');
    haptics.success();
    toast.success(`"${name}" থিম বাকেট যোগ হয়েছে ✓`);
  };

  return (
    <LayoutShell
      title="থিমেটিক কোডিং (লিখিত উত্তর)"
      subtitle="শিক্ষার্থী ও শিক্ষক ফরমের সব ওপেন-এন্ডেড/লিখিত বক্স উত্তরের থিমভিত্তিক শ্রেণিবিন্যাস ও চার্ট"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Selector Controls */}
        <div className="surface" style={{ padding: 18, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <div className="choice-grid">
            <button
              type="button"
              className={`choice-pill ${kind === 'student' ? 'active' : ''}`}
              onClick={() => {
                haptics.tap();
                setKind('student');
                setSelectedKey('');
                setSelectedTheme('ALL');
              }}
            >
              শিক্ষার্থী ফরম
            </button>
            <button
              type="button"
              className={`choice-pill ${kind === 'teacher' ? 'active' : ''}`}
              onClick={() => {
                haptics.tap();
                setKind('teacher');
                setSelectedKey('');
                setSelectedTheme('ALL');
              }}
            >
              শিক্ষক ফরম
            </button>
          </div>

          <select
            className="select"
            style={{ flex: 1, minWidth: 240 }}
            value={activeField?.k || ''}
            onChange={(e) => {
              setSelectedKey(e.target.value);
              setSelectedTheme('ALL');
            }}
          >
            {textFields.map((f) => (
              <option key={f.k} value={f.k}>{f.l}</option>
            ))}
          </select>

          <select className="select" style={{ minWidth: 190 }} value={selectedTheme} onChange={(e) => setSelectedTheme(e.target.value)}>
            <option value="ALL">সকল থিম ({toBnNum(answers.length)})</option>
            {allBuckets.map((b) => (
              <option key={b.name} value={b.name}>{b.name}</option>
            ))}
            <option value="অন্যান্য / আনক্লাসিফায়েড">অন্যান্য / আনক্লাসিফায়েড</option>
          </select>

          <div className="search-wrap" style={{ minWidth: 190 }}>
            <Search size={15} className="search-icon" />
            <input className="input" placeholder="লিখিত উত্তরে খুঁজুন…" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
          </div>
        </div>

        {/* Summary Chart + Custom Bucket Builder */}
        <div className="grid-2">
          <div className="surface" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="heading-sm">থিমভিত্তিক উল্লেখ সংখ্যা</h2>
              <span className="badge badge-primary mono">মোট লিখিত উত্তর: {toBnNum(answers.length)}</span>
            </div>
            <div style={{ height: 270 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ bottom: 28, left: -12 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} interval={0} angle={-16} textAnchor="end" />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--surface-solid)', border: '1px solid var(--border-strong)', borderRadius: 10 }} />
                  <Bar dataKey="count" name="উল্লেখ সংখ্যা" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="surface" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 className="heading-sm" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Tags size={16} style={{ color: 'var(--accent)' }} /> কাস্টম থিম বাকেট তৈরি করুন
            </h2>
            <input className="input" placeholder="থিমের নাম (যেমন: পরিবহন ও দূরত্ব)" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <input className="input" placeholder="কিওয়ার্ড (কমা দিয়ে: রাস্তা, বাস, দূর, বৃষ্টি)" value={newKeys} onChange={(e) => setNewKeys(e.target.value)} />
            <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={addBucket}>
              <Plus size={14} /> বাকেট যোগ করুন
            </button>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {allBuckets.map((b) => (
                <span key={b.name} className={`badge ${b.custom ? 'badge-accent' : ''}`} style={{ gap: 6 }}>
                  {b.name}
                  {b.custom && (
                    <button
                      type="button"
                      onClick={() => setCustomBuckets((prev) => prev.filter((x) => x.name !== b.name))}
                      style={{ background: 'transparent', border: 0, cursor: 'pointer', padding: 0, display: 'inline-flex', color: 'inherit' }}
                      aria-label="মুছুন"
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Answer Cards */}
        <div className="surface" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 className="heading-sm">{activeField?.l || 'লিখিত উত্তরসমূহ'}</h2>
            <span className="xs muted mono">দেখানো হচ্ছে: {toBnNum(filteredAnswers.length)}টি</span>
          </div>

          {filteredAnswers.length ? (
            <div className="grid-2">
              {filteredAnswers.map((a) => (
                <div key={a.id} className="surface-elev" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="badge badge-primary mono">{a.formNo}</span>
                    <span className="xs muted">{a.district} · {a.member}</span>
                  </div>
                  <p className="small" style={{ margin: 0, lineHeight: 1.65 }}>{a.text}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {a.themes.map((th) => (
                      <span key={th} className="badge badge-accent">{th}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="muted small" style={{ padding: 40, textAlign: 'center' }}>
              এই প্রশ্নে বা নির্বাচিত ফিল্টারে এখনো কোনো লিখিত উত্তর পাওয়া যায়নি। ডেমো ডাটা লোড করে বা ফর্মে লিখিত উত্তর দিয়ে পরীক্ষা করুন।
            </div>
          )}
        </div>
      </div>
    </LayoutShell>
  );
}
