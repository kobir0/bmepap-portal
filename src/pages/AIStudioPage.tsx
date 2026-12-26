import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bot, RotateCcw, Send, ShieldCheck, Sparkles, User as UserIcon } from 'lucide-react';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { askLocalAI, QUICK_AI_PROMPTS, type AIInsightResponse } from '../services/aiEngine';
import { haptics } from '../services/haptics';

export interface ChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  at: number;
  report?: AIInsightResponse;
}

const TOOLTIP_STYLE = {
  background: 'var(--surface-solid)',
  border: '1px solid var(--border-strong)',
  borderRadius: 10,
  color: 'var(--text)',
  fontSize: 12,
};

function makeWelcomeMessage(recordsCount: number): ChatMessage {
  return {
    id: 'welcome',
    role: 'bot',
    text: '',
    at: 0,
    report: {
      answer: `আসসালামু আলাইকুম! আমি BMEPAP Research Assistant। বর্তমানে আপনার ডাটাবেজে ${recordsCount}টি ফরম রয়েছে। আমি শুধুমাত্র এই গবেষণা প্রজেক্ট, লাইভ ডাটা, বিভাগ/জেলা তুলনা এবং মাদ্রাসা বনাম অন্যান্য শিক্ষা বোর্ডের ফলাফল নিয়ে বিশ্লেষণ, বার চার্ট ও টেবিল রিপোর্ট দিতে পারি।`,
      highlights: [
        { label: 'মোট ফরম', value: String(recordsCount) },
        { label: 'স্কোপ', value: 'শুধু BMEPAP' },
        { label: 'রিপোর্ট', value: 'চার্ট + টেবিল' },
      ],
      suggestions: QUICK_AI_PROMPTS.slice(0, 4),
    },
  };
}

export function AIStudioPage() {
  const records = useAppStore((s) => s.records);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [makeWelcomeMessage(records.length)]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, typing]);

  const sendQuestion = (raw: string) => {
    const clean = raw.trim();
    if (!clean || typing) return;
    haptics.tap();
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
      at: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setTyping(true);

    setTimeout(() => {
      const report = askLocalAI(clean, records);
      const botMsg: ChatMessage = {
        id: `b_${Date.now()}`,
        role: 'bot',
        text: report.answer,
        at: Date.now(),
        report,
      };
      setMessages((prev) => [...prev, botMsg]);
      setTyping(false);
      if (report.outOfScope) haptics.warning();
      else haptics.success();
    }, 320);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const resetChat = () => {
    haptics.tap();
    setMessages([makeWelcomeMessage(records.length)]);
    setInput('');
  };

  return (
    <LayoutShell
      title="BMEPAP Research AI চ্যাটবট"
      subtitle="প্রজেক্ট-সীমাবদ্ধ বিশ্লেষণ সহকারী · ডাটা রিপোর্ট, বোর্ড তুলনা, বার চার্ট ও টেবিল"
    >
      <div
        className="surface"
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: 'calc(100vh - 178px)',
          minHeight: 500,
          overflow: 'hidden',
        }}
      >
        {/* Chat Header */}
        <div
          style={{
            padding: '12px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: 'var(--surface-solid)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="brand-emblem" style={{ width: 34, height: 34, borderRadius: 10 }}>
              <Bot size={18} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="small" style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                BMEPAP Research AI
                <span className="badge badge-primary" style={{ padding: '2px 7px', fontSize: '0.68rem' }}>
                  <ShieldCheck size={10} /> Scoped
                </span>
              </div>
              <div className="xs muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                শুধুমাত্র BMEPAP গবেষণা, বোর্ড তুলনা ও লাইভ জরিপ ডাটার জন্য
              </div>
            </div>
          </div>

          <button type="button" className="btn btn-ghost btn-sm" onClick={resetChat}>
            <RotateCcw size={13} /> নতুন চ্যাট
          </button>
        </div>

        {/* Scrollable Chat Thread */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                style={{
                  display: 'flex',
                  justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start',
                  gap: 10,
                  alignItems: 'flex-start',
                }}
              >
                {m.role === 'bot' && (
                  <span
                    className="brand-emblem"
                    style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, marginTop: 2 }}
                  >
                    <Bot size={15} />
                  </span>
                )}

                <div
                  style={{
                    maxWidth: m.role === 'user' ? '78%' : 'min(760px, 92%)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  {m.role === 'user' ? (
                    <div
                      style={{
                        background: 'var(--act-bg)',
                        color: '#FFFFFF',
                        padding: '10px 15px',
                        borderRadius: '16px 16px 4px 16px',
                        fontSize: '0.9rem',
                        boxShadow: 'var(--act-shadow)',
                      }}
                    >
                      {m.text}
                    </div>
                  ) : (
                    m.report && (
                      <div
                        className="surface-elev"
                        style={{
                          padding: 16,
                          borderRadius: '4px 16px 16px 16px',
                          borderColor: m.report.outOfScope ? 'var(--danger-border)' : 'var(--border)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 12,
                        }}
                      >
                        <p className="small" style={{ margin: 0, lineHeight: 1.72, color: 'var(--text)' }}>
                          {m.report.answer}
                        </p>

                        {/* KPI Highlights */}
                        {m.report.highlights.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {m.report.highlights.map((h) => (
                              <div
                                key={h.label}
                                style={{
                                  background: 'var(--input-bg)',
                                  border: '1px solid var(--border)',
                                  borderRadius: 10,
                                  padding: '8px 12px',
                                  minWidth: 100,
                                }}
                              >
                                <div className="xs muted">{h.label}</div>
                                <div className="mono" style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--accent)' }}>
                                  {h.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Interactive Bar Chart */}
                        {m.report.chart && m.report.chart.rows.length > 0 && (
                          <div
                            style={{
                              background: 'var(--input-bg)',
                              border: '1px solid var(--border)',
                              borderRadius: 12,
                              padding: '12px 10px 6px',
                            }}
                          >
                            <div className="xs" style={{ fontWeight: 700, marginBottom: 8, paddingLeft: 6, color: 'var(--primary)' }}>
                              {m.report.chart.title}
                            </div>
                            <div style={{ height: 230 }}>
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={m.report.chart.rows} margin={{ left: -14, right: 6, bottom: 20 }}>
                                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                                  <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} interval={0} angle={-16} textAnchor="end" />
                                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                                  {m.report.chart.keys.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
                                  {m.report.chart.keys.map((s) => (
                                    <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[5, 5, 0, 0]} />
                                  ))}
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          </div>
                        )}

                        {/* Structured Comparison Table */}
                        {m.report.table && m.report.table.rows.length > 0 && (
                          <div className="table-scroll" style={{ borderRadius: 10, border: '1px solid var(--border)' }}>
                            <table className="data-table" style={{ minWidth: 380, fontSize: '0.8rem' }}>
                              <thead>
                                <tr>
                                  {m.report.table.headers.map((h) => (
                                    <th key={h} style={{ padding: '8px 10px' }}>{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {m.report.table.rows.map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.map((cell, cIdx) => (
                                      <td key={cIdx} className={cIdx > 0 ? 'mono' : ''} style={{ padding: '7px 10px', fontWeight: cIdx === 0 ? 600 : 400 }}>
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {/* Dynamic Follow-Up Suggestions */}
                        {m.report.suggestions.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4 }}>
                            <div className="xs muted" style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Sparkles size={11} style={{ color: 'var(--accent)' }} /> পরবর্তী সাজেশন প্রশ্ন:
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {m.report.suggestions.map((sg) => (
                                <button
                                  key={sg}
                                  type="button"
                                  className="choice-pill xs"
                                  style={{ padding: '5px 10px', fontSize: '0.74rem' }}
                                  onClick={() => sendQuestion(sg)}
                                >
                                  {sg}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>

                {m.role === 'user' && (
                  <span
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: 2,
                    }}
                  >
                    <UserIcon size={14} />
                  </span>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {typing && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="brand-emblem" style={{ width: 30, height: 30, borderRadius: '50%' }}>
                <Bot size={15} />
              </span>
              <div className="surface-elev xs muted" style={{ padding: '10px 14px', borderRadius: '4px 16px 16px 16px' }}>
                বিশ্লেষণ ও চার্ট তৈরি হচ্ছে…
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Sticky Composer Input */}
        <form
          onSubmit={handleSubmit}
          style={{
            padding: '12px 14px',
            borderTop: '1px solid var(--border)',
            background: 'var(--surface-solid)',
            display: 'flex',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <input
            className="input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="BMEPAP ডাটা, জেলা, বোর্ড তুলনা বা রিপোর্ট নিয়ে প্রশ্ন করুন…"
            disabled={typing}
          />
          <button type="submit" className="btn btn-primary" disabled={typing || !input.trim()} style={{ flexShrink: 0 }}>
            <Send size={15} />
            <span className="ctrlk-label">পাঠান</span>
          </button>
        </form>
      </div>
    </LayoutShell>
  );
}
