import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowUp, Brain, ChevronDown, ChevronUp, Loader2, Sparkles, Square, SquarePen } from 'lucide-react';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { askHybridAI, QUICK_AI_PROMPTS, type AIInsightResponse, type ChatTurn } from '../services/aiEngine';
import { haptics } from '../services/haptics';

interface ChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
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
    const parts = line.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
    const rendered = parts.map((p, idx) => {
      if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
        return (
          <strong key={idx} style={{ color: 'var(--text)', fontWeight: 700 }}>
            {p.slice(2, -2)}
          </strong>
        );
      }
      if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
        return (
          <em key={idx} style={{ color: 'var(--text)', fontStyle: 'italic' }}>
            {p.slice(1, -1)}
          </em>
        );
      }
      if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
        return (
          <code
            key={idx}
            className="mono"
            style={{
              fontSize: '0.84em',
              padding: '1px 5px',
              borderRadius: 5,
              background: 'var(--surface-2)',
              color: 'var(--primary)',
            }}
          >
            {p.slice(1, -1)}
          </code>
        );
      }
      return <span key={idx}>{p}</span>;
    });
    return (
      <span key={i} style={{ display: 'block', minHeight: line.trim() ? undefined : 10 }}>
        {rendered}
      </span>
    );
  });
}

export function AIStudioPage() {
  const records = useAppStore((s) => s.records);
  const syncConfig = useAppStore((s) => s.syncConfig);
  const sessionName = useAppStore((s) => s.session?.operatorKey || s.session?.name || '');
  const sessionRole = useAppStore((s) => s.session?.role || '');

  const [input, setInput] = useState('');
  const [deepThink, setDeepThink] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [activeEngine, setActiveEngine] = useState<'gemini-live' | 'local-semantic'>('local-semantic');
  const [expandedThoughts, setExpandedThoughts] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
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
    const step = Math.max(1, Math.ceil(words.length / 36));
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
    }, 24);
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

    const history: ChatTurn[] = messages.slice(-14).map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      text: m.role === 'user' ? m.text : m.report?.answer || m.text,
    }));

    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: clean }]);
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
        userName: sessionName,
        userRole: sessionRole,
        signal: ctl.signal,
      });
      if (ctl.signal.aborted) return;

      const botId = `b_${Date.now()}`;
      if (report.engine) setActiveEngine(report.engine);
      setMessages((prev) => [...prev, { id: botId, role: 'bot', text: report.answer, report, streaming: true }]);
      setThinking(false);
      if (report.outOfScope) haptics.warning();
      else haptics.notify();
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
    setMessages([]);
    setExpandedThoughts(new Set());
    setInput('');
  };

  const isEmpty = messages.length === 0;
  const firstName = sessionName.split(' ')[0] || '';

  return (
    <LayoutShell title="BMEPAP AI" subtitle="প্রজেক্ট-সীমাবদ্ধ Gemini-স্টাইল গবেষণা সহকারী">
      <div className="ai-studio-shell">
        {/* Minimal Gemini-Style Sub-Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px 10px' }}>
          <div
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            title={
              activeEngine === 'gemini-live'
                ? 'Gemini Live সক্রিয় — আসল ডাটাবেজ সংযুক্ত'
                : 'Local Semantic + Compositional AI সক্রিয় (Gemini Live চালু করতে Apps Script-এ Code.gs v6.5.0 ও GEMINI_API_KEY দিন)'
            }
          >
            <span
              className="dot"
              style={{ background: activeEngine === 'gemini-live' ? '#10B981' : 'var(--accent)', boxShadow: activeEngine === 'gemini-live' ? '0 0 8px #10B981' : 'none' }}
            />
            <span className="xs muted" style={{ fontWeight: 600 }}>
              {activeEngine === 'gemini-live' ? 'Gemini Live' : 'Local AI'} · {records.length} ফরম
            </span>
          </div>
          {!isEmpty && (
            <button type="button" className="btn btn-ghost btn-sm" style={{ borderRadius: 999, padding: '5px 12px' }} onClick={resetChat}>
              <SquarePen size={13} /> নতুন চ্যাট
            </button>
          )}
        </div>

        {/* Clean Canvas Stream */}
        <div className="ai-chat-scroll" style={{ flex: 1, overflowY: 'auto', padding: '8px 4px 20px', display: 'flex', flexDirection: 'column' }}>
          {isEmpty ? (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: 18,
                padding: '24px 8px',
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  background: 'var(--act-bg)',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: 'var(--act-shadow)',
                }}
              >
                <Sparkles size={22} />
              </div>

              <div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: 'clamp(1.55rem, 3.6vw, 2.25rem)',
                    fontWeight: 700,
                    lineHeight: 1.2,
                    background: 'var(--title-grad)',
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                  }}
                >
                  {firstName ? `হ্যালো ${firstName}, আমি BMEPAP AI` : 'হ্যালো, আমি BMEPAP AI'}
                </h2>
                <p className="small muted" style={{ margin: '8px 0 0', maxWidth: 480 }}>
                  লাইভ ডাটা, বোর্ড তুলনা, কঠিন বিষয় বা অপারেটর অগ্রগতি — মানুষের মতোই সহজ করে জিজ্ঞেস করো।
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, maxWidth: 660, marginTop: 6 }}>
                {QUICK_AI_PROMPTS.map((sg) => (
                  <button
                    key={sg}
                    type="button"
                    className="choice-pill"
                    style={{ borderRadius: 999, padding: '8px 14px', fontSize: '0.8rem', background: 'var(--surface)' }}
                    onClick={() => sendQuestion(sg)}
                  >
                    {sg}
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <AnimatePresence initial={false}>
                {messages.map((m) => {
                  const displayed = m.streaming && streamText[m.id] !== undefined ? streamText[m.id] : m.report?.answer || m.text;
                  const thoughtOpen = expandedThoughts.has(m.id);

                  return (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      style={{
                        display: 'flex',
                        justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start',
                        alignItems: 'flex-start',
                        gap: 12,
                      }}
                    >
                      {m.role === 'user' ? (
                        <div
                          style={{
                            maxWidth: '82%',
                            background: 'var(--surface-2)',
                            border: '1px solid var(--border)',
                            color: 'var(--text)',
                            padding: '10px 16px',
                            borderRadius: '20px 20px 6px 20px',
                            fontSize: '0.94rem',
                            lineHeight: 1.55,
                          }}
                        >
                          {m.text}
                        </div>
                      ) : (
                        <>
                          <span
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              background: 'var(--primary-soft)',
                              border: '1px solid var(--border-strong)',
                              color: 'var(--primary)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              marginTop: 2,
                            }}
                          >
                            <Sparkles size={14} />
                          </span>

                          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                            {/* Subtle Gemini-style expandable thinking toggle */}
                            {m.report?.thoughtSummary && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => toggleThought(m.id)}
                                  className="xs muted"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    background: 'transparent',
                                    border: 0,
                                    padding: '2px 0',
                                    cursor: 'pointer',
                                    fontWeight: 600,
                                  }}
                                >
                                  <Brain size={12} style={{ color: 'var(--primary)' }} />
                                  চিন্তা প্রক্রিয়া
                                  {m.report.elapsedMs && m.report.elapsedMs >= 100 ? ` · ${(m.report.elapsedMs / 1000).toFixed(1)}s` : ''}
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
                                          padding: '8px 12px',
                                          borderLeft: '2px solid var(--primary)',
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

                            {/* Unboxed clean AI prose directly on canvas (Gemini look!) */}
                            <div style={{ fontSize: '0.95rem', lineHeight: 1.78, color: 'var(--text-2)' }}>
                              {renderFormattedText(displayed)}
                            </div>

                            {m.report?.fallbackNote && !m.streaming && (
                              <div className="xs" style={{ color: 'var(--accent)', opacity: 0.9 }}>
                                {m.report.fallbackNote}
                              </div>
                            )}

                            {/* Clean inline KPI strip */}
                            {!m.streaming && m.report && m.report.highlights.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                {m.report.highlights.map((h) => (
                                  <div
                                    key={h.label}
                                    className="surface"
                                    style={{ padding: '8px 13px', borderRadius: 12, minWidth: 96 }}
                                  >
                                    <div className="xs muted">{h.label}</div>
                                    <div className="mono" style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '0.96rem' }}>{h.value}</div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Clean embedded chart */}
                            {!m.streaming && m.report?.chart && m.report.chart.rows.length > 0 && (
                              <div className="surface" style={{ padding: '14px 12px 8px', borderRadius: 16 }}>
                                <div className="xs" style={{ fontWeight: 700, marginBottom: 8, paddingLeft: 4, color: 'var(--text)' }}>
                                  {m.report.chart.title}
                                </div>
                                <div style={{ height: 225 }}>
                                  <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={m.report.chart.rows} margin={{ left: -14, right: 6, bottom: 20 }}>
                                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                                      <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} interval={0} angle={-16} textAnchor="end" />
                                      <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(45, 212, 191, 0.10)' }} />
                                      {m.report.chart.keys.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
                                      {m.report.chart.keys.map((s) => (
                                        <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[5, 5, 0, 0]} />
                                      ))}
                                    </BarChart>
                                  </ResponsiveContainer>
                                </div>
                              </div>
                            )}

                            {/* Clean compact table */}
                            {!m.streaming && m.report?.table && m.report.table.rows.length > 0 && (
                              <div className="surface table-scroll" style={{ borderRadius: 14, overflow: 'hidden' }}>
                                <table className="data-table" style={{ minWidth: 360, fontSize: '0.8rem' }}>
                                  <thead>
                                    <tr>
                                      {m.report.table.headers.map((h) => (
                                        <th key={h} style={{ padding: '8px 11px' }}>{h}</th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {m.report.table.rows.map((row, rIdx) => (
                                      <tr key={rIdx}>
                                        {row.map((cell, cIdx) => (
                                          <td key={cIdx} className={cIdx > 0 ? 'mono' : ''} style={{ padding: '7px 11px', fontWeight: cIdx === 0 ? 600 : 400 }}>
                                            {cell}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* Clean rounded follow-up suggestion pills */}
                            {!m.streaming && m.report && m.report.suggestions.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingTop: 2 }}>
                                {m.report.suggestions.map((sg) => (
                                  <button
                                    key={sg}
                                    type="button"
                                    className="choice-pill xs"
                                    style={{ borderRadius: 999, padding: '6px 12px', fontSize: '0.75rem' }}
                                    onClick={() => sendQuestion(sg)}
                                  >
                                    {sg}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {thinking && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: 'var(--primary-soft)',
                      color: 'var(--primary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Loader2 size={14} className="spin" />
                  </span>
                  <span className="xs muted">{deepThink ? 'গভীরভাবে বিশ্লেষণ করছি…' : 'একটু ভাবছি…'}</span>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Exact Gemini-Style Floating Pill Composer in BMEPAP Glass Theme */}
        <form
          onSubmit={handleSubmit}
          className="surface"
          style={{
            borderRadius: 28,
            padding: '8px 10px 8px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'var(--surface-solid)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <input
            style={{
              flex: 1,
              minWidth: 0,
              border: 0,
              outline: 'none',
              background: 'transparent',
              fontSize: '0.94rem',
              padding: '8px 0',
              color: 'var(--text)',
            }}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="যেকোনো প্রশ্ন লিখুন…"
            disabled={thinking}
          />
          <button
            type="button"
            title="Deep Think"
            onClick={() => {
              haptics.tap();
              setDeepThink((v) => !v);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '6px 10px',
              borderRadius: 999,
              border: `1px solid ${deepThink ? 'var(--primary)' : 'var(--border)'}`,
              background: deepThink ? 'var(--primary-soft)' : 'transparent',
              color: deepThink ? 'var(--primary)' : 'var(--text-muted)',
              fontSize: '0.73rem',
              fontWeight: 600,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <Brain size={14} />
            <span className="ctrlk-label">Think</span>
          </button>
          {thinking ? (
            <button
              type="button"
              onClick={stopGeneration}
              aria-label="থামাও"
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                border: 0,
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="পাঠান"
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                border: 0,
                background: input.trim() ? 'var(--act-bg)' : 'var(--surface-2)',
                color: input.trim() ? '#FFFFFF' : 'var(--text-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: input.trim() ? 'pointer' : 'not-allowed',
                flexShrink: 0,
                transition: 'background 180ms ease',
              }}
            >
              <ArrowUp size={18} />
            </button>
          )}
        </form>
      </div>
    </LayoutShell>
  );
}
