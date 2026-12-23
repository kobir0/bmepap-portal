import { useMemo, useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bot, Send, Sparkles } from 'lucide-react';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { askLocalAI, QUICK_AI_PROMPTS, type AIInsightResponse } from '../services/aiEngine';
import { THEMATIC_BUCKETS } from '../data/constants';

export function AIStudioPage() {
  const records = useAppStore((s) => s.records);
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<Array<{ q: string; res: AIInsightResponse }>>(() => [
    { q: 'বর্তমান গবেষণার সারসংক্ষেপ দেখাও', res: askLocalAI('overview', records) },
  ]);

  const ask = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setHistory((prev) => [{ q: clean, res: askLocalAI(clean, records) }, ...prev].slice(0, 8));
    setQuestion('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    ask(question);
  };

  // Automatic thematic coding on open-ended Bangla written responses
  const themes = useMemo(() => {
    const textItems: string[] = [];
    records.forEach((r) => {
      [r.s_q90, r.s_q92_1, r.t_dh_sug1, r.t_gh6].forEach((v) => {
        if (typeof v === 'string' && v.trim()) textItems.push(v.toLowerCase());
      });
    });
    return THEMATIC_BUCKETS.map((b) => ({
      name: b.name,
      count: textItems.filter((txt) => b.keys.some((k) => txt.includes(k.toLowerCase()))).length,
    })).sort((a, b) => b.count - a.count);
  }, [records]);

  return (
    <LayoutShell title="AI কমান্ড সেন্টার ও থিমেটিক কোডিং" subtitle="বাংলা বা ইংরেজিতে প্রশ্ন করুন — লাইভ ডাটাবেজ থেকে তাৎক্ষণিক উত্তর ও চার্ট">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 10 }}>
            <input className="input" placeholder="প্রশ্ন লিখুন (যেমন: পাস ও ফেলের হার কত? কোন জেলায় বেশি ফরম?)" value={question} onChange={(e) => setQuestion(e.target.value)} />
            <button type="submit" className="btn btn-primary"><Send size={15} /> বিশ্লেষণ</button>
          </form>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {QUICK_AI_PROMPTS.map((p) => (
              <button key={p} type="button" className="choice-pill xs" onClick={() => ask(p)}>
                <Sparkles size={12} style={{ color: 'var(--accent)' }} /> {p}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {history.map((item, idx) => (
            <div key={idx} className="surface" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bot size={18} style={{ color: 'var(--primary)' }} />
                <strong>{item.q}</strong>
              </div>
              <p className="text-2" style={{ margin: 0 }}>{item.res.answer}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {item.res.highlights.map((h) => (
                  <div key={h.label} className="surface-elev" style={{ padding: '10px 14px' }}>
                    <div className="xs muted">{h.label}</div>
                    <div className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>{h.value}</div>
                  </div>
                ))}
              </div>
              {item.res.chartData && item.res.chartData.length > 0 && (
                <div style={{ height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={item.res.chartData}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                      <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                      <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10 }} />
                      <Bar dataKey="value" fill="var(--chart-2)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="surface" style={{ padding: 22 }}>
          <h2 className="heading-sm" style={{ marginBottom: 12 }}>লিখিত মতামতের অটো থিমেটিক কোডিং</h2>
          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={themes} layout="vertical" margin={{ left: 32 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                <YAxis dataKey="name" type="category" width={140} tick={{ fill: 'var(--text-2)', fontSize: 12 }} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10 }} />
                <Bar dataKey="count" fill="var(--chart-1)" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </LayoutShell>
  );
}
