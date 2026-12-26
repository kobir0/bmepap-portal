import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bot, Brain, ChevronDown, ChevronUp, Loader2, RotateCcw, Send, Sparkles, Square, User as UserIcon } from 'lucide-react';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { askHybridAI, QUICK_AI_PROMPTS, type AIInsightResponse, type ChatTurn } from '../services/aiEngine';
import { haptics } from '../services/haptics';

interface ChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  at: number;
  report?: AIInsightResponse;
  streaming?: boolean;
}

const TOOLTIP_STYLE = {
  background: 'var(--surface-solid)',
  border: '1px solid var(--border-strong)',
  borderRadius: 10,
  color: 'var(--text)',
  fontSize: 12,
};

function renderFormattedText(text: string): ReactNode {
  return text.split('\n').map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    const rendered = parts.map((p, idx) =>
      p.startsWith('**') && p.endsWith('**') ? (
        <strong key={idx} style={{ color: 'var(--text)', fontWeight: 700 }}>
          {p.slice(2, -2)}
        </strong>
      ) : (
        <span key={idx}>{p}</span>
      )
    );
    return (
      <span key={i} style={{ display: 'block', minHeight: line.trim() ? undefined : 8 }}>
        {rendered}
      </span>
    );
  });
}

function makeWelcomeMessage(recordsCount: number): ChatMessage {
  return {
    id: 'welcome',
    role: 'bot',
    text: `আসসালামু আলাইকুম! আমি BMEPAP Research AI — তোমার গবেষণা ও AI Engineering সহযোগী। এখন ডাটাবেজে ${recordsCount}টি রিয়েল-টাইম ফরম আছে। আমাদের ডাটা বিশ্লেষণ, মাদ্রাসা বনাম অন্যান্য বোর্ডের তুলনা, Neural Network / Deep Learning, অথবা যেকোনো প্রশ্ন নিয়ে সরাসরি কথা বলো — আমি ভেবে উত্তর দেব!`,
    at: 0,
    report: {
      engine: 'local-hybrid',
      answer: `আসসালামু আলাইকুম! আমি BMEPAP Research AI — তোমার গবেষণা ও AI Engineering সহযোগী। এখন ডাটাবেজে ${recordsCount}টি রিয়েল-টাইম ফরম আছে। আমাদের ডাটা বিশ্লেষণ, মাদ্রাসা বনাম অন্যান্য বোর্ডের তুলনা, Neural Network / Deep Learning, অথবা যেকোনো প্রশ্ন নিয়ে সরাসরি কথা বলো — আমি ভেবে উত্তর দেব!`,
      highlights: [
        { label: 'লাইভ ফরম', value: String(recordsCount) },
        { label: 'বোর্ড ডাটা', value: '২০২২–২০২৬' },
        { label: 'দক্ষতা', value: 'Data + AI/ML' },
      ],
      suggestions: QUICK_AI_PROMPTS.slice(0, 4),
    },
  };
}

export function AIStudioPage() {
  const records = useAppStore((s) => s.records);
  const syncConfig = useAppStore((s) => s.syncConfig);

  const [input, setInput] = useState('');
  const [deepThink, setDeepThink] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [activeEngine, setActiveEngine] = useState<'gemini-live' | 'local-hybrid'>('local-hybrid');
  const [expandedThoughts, setExpandedThoughts] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<ChatMessage[]>(() => [makeWelcomeMessage(records.length)]);
  const [streamText, setStreamText] = useState<Record<string, string>>({});

  const endRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamTimerRef = useRef<number | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, thinking, streamText]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    };
  }, []);

  const toggleThought = (id: string) => {
    setExpandedThoughts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const revealSmoothly = (msgId: string, fullText: string) => {
    if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    const words = fullText.split(/(\s+)/);
    let idx = 0;
    const step = Math.max(1, Math.ceil(words.length / 42));
    setStreamText((prev) => ({ ...prev, [msgId]: '' }));
    streamTimerRef.current = window.setInterval(() => {
      idx += step;
      if (idx >= words.length) {
        if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
        setStreamText((prev) => {
          const next = { ...prev };
          delete next[msgId];
          return next;
        });
        setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, streaming: false } : m)));
        return;
      }
      setStreamText((prev) => ({ ...prev, [msgId]: words.slice(0, idx).join('') }));
    }, 28);
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (streamTimerRef.current) {
      window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    setThinking(false);
    setMessages((prev) => prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
  };

  const sendQuestion = async (raw: string) => {
    const clean = raw.trim();
    if (!clean || thinking) return;
    haptics.tap();

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
      at: Date.now(),
    };

    const history: ChatTurn[] = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-10)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: m.role === 'user' ? m.text : m.report?.answer || m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setThinking(true);

    const ctl = new AbortController();
    abortRef.current = ctl;

    try {
      const report = await askHybridAI({
        question: clean,
        records,
        history,
        syncConfig,
        deepThink,
        signal: ctl.signal,
      });
      if (ctl.signal.aborted) return;

      const botId = `b_${Date.now()}`;
      if (report.engine) setActiveEngine(report.engine);

      const botMsg: ChatMessage = {
        id: botId,
        role: 'bot',
        text: report.answer,
        at: Date.now(),
        report,
        streaming: true,
      };
      setMessages((prev) => [...prev, botMsg]);
      setThinking(false);
      haptics.success();
      revealSmoothly(botId, report.answer);
    } catch {
      if (!ctl.signal.aborted) {
        setThinking(false);
        haptics.warning();
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const resetChat = () => {
    stopGeneration();
    haptics.tap();
    setMessages([makeWelcomeMessage(records.length)]);
    setExpandedThoughts(new Set());
    setInput('');
  };

  return (
    <LayoutShell
      title="BMEPAP Research AI"
      subtitle="Gemini-স্টাইল কথোপকথন, Deep Thinking, রিয়েল-টাইম ডাটা বিশ্লেষণ ও AI Engineering সহযোগী"
    >
      <div
        className="surface"
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: 'calc(100vh - 178px)',
          minHeight: 520,
          overflow: 'hidden',
        }}
      >
        {/* Chat Header */}
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            flexWrap: 'wrap',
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
              <div className="small" style={{ fontWeight: 700, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                BMEPAP AI
                <span className={`badge ${activeEngine === 'gemini-live' ? 'badge-primary' : 'badge-accent'}`} style={{ padding: '2px 7px', fontSize: '0.67rem' }}>
                  {activeEngine === 'gemini-live' ? '● Gemini Live' : 'Hybrid Reasoning'}
                </span>
              </div>
              <div className="xs muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                রিয়েল-টাইম ডাটা · AI Engineering · Neural Networks · Open Discussion
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className={`choice-pill ${deepThink ? 'active' : ''}`}
              style={{ padding: '6px 10px', fontSize: '0.74rem' }}
              onClick={() => {
                haptics.tap();
                setDeepThink((v) => !v);
              }}
              title="চালু থাকলে AI আরও গভীরভাবে ভেবে উত্তর দেয়"
            >
              <Brain size={13} /> Deep Think
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetChat}>
              <RotateCcw size={13} /> নতুন চ্যাট
            </button>
          </div>
        </div>

        {/* Scrollable Chat Thread */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <AnimatePresence initial={false}>
            {messages.map((m) => {
              const displayed = m.streaming && streamText[m.id] !== undefined ? streamText[m.id] : m.report?.answer || m.text;
              const thoughtOpen = expandedThoughts.has(m.id);

              return (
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
                    <span className="brand-emblem" style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, marginTop: 2 }}>
                      <Bot size={15} />
                    </span>
                  )}

                  <div style={{ maxWidth: m.role === 'user' ? '78%' : 'min(780px, 92%)', display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 12,
                          }}
                        >
                          {/* Collapsible Thinking Trace */}
                          {m.report.thoughtSummary && (
                            <div>
                              <button
                                type="button"
                                onClick={() => toggleThought(m.id)}
                                className="xs muted"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  padding: '4px 9px',
                                  borderRadius: 999,
                                  background: 'var(--input-bg)',
                                  border: '1px solid var(--border)',
                                  cursor: 'pointer',
                                  fontWeight: 600,
                                }}
                              >
                                <Brain size={12} style={{ color: 'var(--primary)' }} />
                                চিন্তা প্রক্রিয়া
                                {m.report.elapsedMs ? ` · ${(m.report.elapsedMs / 1000).toFixed(1)}s` : ''}
                                {m.report.model ? ` · ${m.report.model}` : ''}
                                {thoughtOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                              </button>
                              <AnimatePresence>
                                {thoughtOpen && (
                                  <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    style={{ overflow: 'hidden' }}
                                  >
                                    <div
                                      className="xs muted"
                                      style={{
                                        marginTop: 6,
                                        padding: '9px 12px',
                                        borderLeft: '2px solid var(--primary)',
                                        background: 'var(--input-bg)',
                                        borderRadius: '0 8px 8px 0',
                                        lineHeight: 1.6,
                                      }}
                                    >
                                      {m.report.thoughtSummary}
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          )}

                          {/* Main Human-Like Response */}
                          <div className="small" style={{ lineHeight: 1.76, color: 'var(--text-2)' }}>
                            {renderFormattedText(displayed)}
                          </div>

                          {m.report.fallbackNote && !m.streaming && (
                            <div className="xs" style={{ color: 'var(--accent)', background: 'var(--accent-soft)', padding: '7px 10px', borderRadius: 8 }}>
                              {m.report.fallbackNote}
                            </div>
                          )}

                          {/* Highlights / Chart / Table appear smoothly once text finishes */}
                          {!m.streaming && m.report.highlights.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                              {m.report.highlights.map((h) => (
                                <div
                                  key={h.label}
                                  style={{
                                    background: 'var(--input-bg)',
                                    border: '1px solid var(--border)',
                                    borderRadius: 10,
                                    padding: '8px 12px',
                                    minWidth: 104,
                                  }}
                                >
                                  <div className="xs muted">{h.label}</div>
                                  <div className="mono" style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--accent)' }}>
                                    {h.value}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {!m.streaming && m.report.chart && m.report.chart.rows.length > 0 && (
                            <div style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 10px 6px' }}>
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

                          {!m.streaming && m.report.table && m.report.table.rows.length > 0 && (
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

                          {!m.streaming && m.report.suggestions.length > 0 && (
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
              );
            })}
          </AnimatePresence>

          {thinking && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="brand-emblem" style={{ width: 30, height: 30, borderRadius: '50%' }}>
                <Loader2 size={15} className="spin" />
              </span>
              <div className="surface-elev xs" style={{ padding: '10px 14px', borderRadius: '4px 16px 16px 16px', display: 'flex', alignItems: 'center', gap: 10, color: 'var(--primary)' }}>
                <span>{deepThink ? 'রিয়েল-টাইম ডাটা বিশ্লেষণ করে গভীরভাবে ভাবছি…' : 'চিন্তা করছি…'}</span>
                <button type="button" className="btn btn-danger btn-sm" style={{ padding: '3px 8px', fontSize: '0.72rem' }} onClick={stopGeneration}>
                  <Square size={10} /> থামাও
                </button>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Sticky Composer */}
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
            placeholder="যেকোনো প্রশ্ন করো — লাইভ ডাটা, বোর্ড তুলনা, Neural Network বা AI Engineering…"
            disabled={thinking}
          />
          <button type="submit" className="btn btn-primary" disabled={thinking || !input.trim()} style={{ flexShrink: 0 }}>
            <Send size={15} />
            <span className="ctrlk-label">পাঠান</span>
          </button>
        </form>
      </div>
    </LayoutShell>
  );
}
