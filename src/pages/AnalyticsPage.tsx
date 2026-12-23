import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Search } from 'lucide-react';
import type { SurveyKind } from '../types';
import { LayoutShell } from '../components/LayoutShell';
import { flatFields } from '../data/schemas';
import { useAppStore } from '../store/useAppStore';
import { toBnNum } from '../data/constants';

export function AnalyticsPage() {
  const records = useAppStore((s) => s.records);
  const [kind, setKind] = useState<SurveyKind>('student');
  const [filterText, setFilterText] = useState('');
  const fields = useMemo(() => flatFields(kind), [kind]);
  const [selectedKey, setSelectedKey] = useState(fields[1]?.k || fields[0].k);

  const visibleFields = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return q ? fields.filter((f) => f.l.toLowerCase().includes(q) || f.k.toLowerCase().includes(q)) : fields;
  }, [fields, filterText]);

  const activeField = fields.find((f) => f.k === selectedKey) || visibleFields[0] || fields[0];
  const src = useMemo(() => records.filter((r) => r.type === kind), [records, kind]);

  const distribution = useMemo(() => {
    const counts = new Map<string, number>();
    let answered = 0;
    for (const r of src) {
      const v = r[activeField.k];
      if (Array.isArray(v) && v.length) {
        answered++;
        v.forEach((x) => counts.set(String(x), (counts.get(String(x)) || 0) + 1));
      } else if (v !== undefined && v !== null && String(v).trim()) {
        answered++;
        const s = String(v).trim();
        counts.set(s, (counts.get(s) || 0) + 1);
      }
    }
    const items = [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 14);
    return { answered, total: src.length, items };
  }, [src, activeField]);

  return (
    <LayoutShell title="প্রশ্নভিত্তিক বিশ্লেষণ (সব ২৪৯টি ফিল্ড)" subtitle="শিক্ষার্থী ১০৮টি ও শিক্ষক ১৪১টি ফিল্ডের রিয়েল-টাইম ডিস্ট্রিবিউশন">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="surface" style={{ padding: 18, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <div className="choice-grid">
            <button type="button" className={`choice-pill ${kind === 'student' ? 'active' : ''}`} onClick={() => { setKind('student'); setSelectedKey(flatFields('student')[1]?.k || 's_q1'); }}>
              শিক্ষার্থী (১০৮)
            </button>
            <button type="button" className={`choice-pill ${kind === 'teacher' ? 'active' : ''}`} onClick={() => { setKind('teacher'); setSelectedKey(flatFields('teacher')[1]?.k || 't_edu'); }}>
              শিক্ষক (১৪১)
            </button>
          </div>
          <div className="search-wrap" style={{ minWidth: 200 }}>
            <Search size={15} className="search-icon" />
            <input className="input" placeholder="প্রশ্ন খুঁজুন (GPA, মোবাইল, AI…)" value={filterText} onChange={(e) => setFilterText(e.target.value)} />
          </div>
          <select className="select" style={{ flex: 1, minWidth: 240 }} value={activeField.k} onChange={(e) => setSelectedKey(e.target.value)}>
            {visibleFields.map((f) => <option key={f.k} value={f.k}>{f.l}</option>)}
          </select>
        </div>

        <div className="surface" style={{ padding: 22 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <div>
              <div className="xs label-caps mono">{activeField.k} · {activeField.t}</div>
              <h2 className="heading-md" style={{ marginTop: 4 }}>{activeField.l}</h2>
            </div>
            <span className="badge badge-primary mono">উত্তর: {toBnNum(distribution.answered)} / {toBnNum(distribution.total)}</span>
          </div>

          {distribution.items.length ? (
            <div style={{ height: 340 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distribution.items} margin={{ bottom: 28 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} interval={0} angle={-18} textAnchor="end" />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10 }} />
                  <Bar dataKey="count" name="সংখ্যা" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="muted small" style={{ padding: 48, textAlign: 'center' }}>এই প্রশ্নে এখনো কোনো উত্তর জমা পড়েনি।</div>
          )}
        </div>
      </div>
    </LayoutShell>
  );
}
