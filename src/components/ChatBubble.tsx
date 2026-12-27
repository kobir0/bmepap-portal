import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Loader2, Maximize2, MessageSquareText, Send, Sparkles, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { askHybridAI, type AIInsightResponse, type ChatTurn } from '../services/aiEngine';
import { haptics } from '../services/haptics';

interface MiniMsg {
  id: string;
  role: 'user' | 'bot';
  text: string;
  report?: AIInsightResponse;
}

export function ChatBubble() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const records = useAppStore((s) => s.records);
  const syncConfig = useAppStore((s) => s.syncConfig);
  const role = useAppStore((s) => s.session?.role);
  const userName = useAppStore((s) => s.session?.operatorKey || s.session?.name || '');

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState<MiniMsg[]>(() => [
    {
      id: 'init',
      role: 'bot',
      text: 'হ্যালো! BMEPAP ডাটা, বোর্ড তুলনা বা প্রজেক্টের যেকোনো প্রশ্ন করতে পারো।',
      report: {
        answer: '',
        highlights: [],
        suggestions: ['তুমি কি কি করতে পারো?', '৯ম শ্রেণির ফেল কত?'],
      },
    },
  ]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking, open]);

  if (pathname === '/app/ai-studio' || !role || role === 'visitor') return null;

  const send = async (q: string) => {
    const clean = q.trim();
    if (!clean || thinking) return;
    haptics.tap();
    const history: ChatTurn[] = messages
      .filter((m) => m.id !== 'init')
      .slice(-10)
      .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }));

    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: clean }]);
    setInput('');
    setThinking(true);
    try {
      const report = await askHybridAI({
        question: clean,
        records,
        history,
        syncConfig,
        deepThink: false,
        userName,
        userRole: role,
      });
      setMessages((prev) => [...prev, { id: `b_${Date.now()}`, role: 'bot', text: report.answer, report }]);
      if (report.outOfScope) haptics.warning();
      else haptics.notify();
    } finally {
      setThinking(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  return (
    <div className="floating-chat-anchor">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="surface floating-chat-panel"
          >
            <div
              style={{
                padding: '11px 14px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                background: 'var(--surface-solid)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="brand-emblem" style={{ width: 28, height: 28, borderRadius: 8 }}>
                  <Bot size={14} />
                </span>
                <div>
                  <div className="xs" style={{ fontWeight: 700 }}>Ask BMEPAP AI</div>
                  <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>Gemini Hybrid · Live Data</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn-icon"
                  style={{ width: 30, height: 30 }}
                  title="ফুল স্ক্রিনে খুলুন"
                  aria-label="ফুল স্ক্রিনে খুলুন"
                  onClick={() => {
                    haptics.tap();
                    setOpen(false);
                    navigate('/app/ai-studio');
                  }}
                >
                  <Maximize2 size={13} />
                </button>
                <button type="button" className="btn-icon" style={{ width: 30, height: 30 }} aria-label="চ্যাট বন্ধ করুন" onClick={() => setOpen(false)}>
                  <X size={14} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {messages.map((m) => (
                <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: m.role === 'user' ? 'flex-end' : 'flex-start', gap: 6 }}>
                  <div
                    style={{
                      maxWidth: '92%',
                      padding: '8px 11px',
                      borderRadius: m.role === 'user' ? '12px 12px 3px 12px' : '3px 12px 12px 12px',
                      fontSize: '0.8rem',
                      lineHeight: 1.58,
                      whiteSpace: 'pre-line',
                      background: m.role === 'user' ? 'var(--act-bg)' : 'var(--surface-2)',
                      color: m.role === 'user' ? '#FFFFFF' : 'var(--text)',
                      border: m.role === 'user' ? '0' : '1px solid var(--border)',
                    }}
                  >
                    {m.text.replace(/\*\*/g, '')}
                    {m.role === 'bot' && m.report && m.report.highlights.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                        {m.report.highlights.slice(0, 3).map((h) => (
                          <span key={h.label} className="badge badge-accent" style={{ fontSize: '0.67rem' }}>
                            {h.label}: {h.value}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {m.role === 'bot' && m.report && m.report.suggestions.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {m.report.suggestions.slice(0, 2).map((sg) => (
                        <button key={sg} type="button" className="choice-pill" style={{ padding: '4px 8px', fontSize: '0.67rem' }} onClick={() => send(sg)}>
                          <Sparkles size={10} style={{ color: 'var(--accent)' }} /> {sg}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {thinking && (
                <div className="xs muted" style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 4 }}>
                  <Loader2 size={12} className="spin" /> চিন্তা করছি…
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form onSubmit={onSubmit} style={{ padding: 10, borderTop: '1px solid var(--border)', display: 'flex', gap: 6, background: 'var(--surface-solid)' }}>
              <input className="input" style={{ padding: '7px 10px', fontSize: '0.8rem' }} placeholder="যেকোনো প্রশ্ন লিখুন…" value={input} onChange={(e) => setInput(e.target.value)} disabled={thinking} />
              <button type="submit" className="btn btn-primary btn-sm" aria-label="পাঠান" disabled={thinking || !input.trim()}>
                <Send size={13} />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        whileTap={{ scale: 0.94 }}
        className="btn btn-primary floating-chat-trigger"
        onClick={() => {
          haptics.tap();
          setOpen((v) => !v);
        }}
        aria-label="Ask BMEPAP AI"
      >
        {open ? <X size={17} /> : <MessageSquareText size={17} />}
        <span>{open ? 'বন্ধ' : 'Ask BMEPAP AI'}</span>
      </motion.button>
    </div>
  );
}
