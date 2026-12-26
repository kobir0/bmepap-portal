import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Maximize2, MessageSquareText, Send, Sparkles, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { askLocalAI, QUICK_AI_PROMPTS, type AIInsightResponse } from '../services/aiEngine';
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
  const role = useAppStore((s) => s.session?.role);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<MiniMsg[]>(() => [
    {
      id: 'init',
      role: 'bot',
      text: 'আসসালামু আলাইকুম! BMEPAP ডাটা, বোর্ড তুলনা বা রিপোর্ট নিয়ে কিছু জানতে প্রশ্ন করুন।',
      report: {
        answer: '',
        highlights: [],
        suggestions: QUICK_AI_PROMPTS.slice(0, 3),
      },
    },
  ]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  // Hide on full chatbot page or for visitor role
  if (pathname === '/app/ai-studio' || !role || role === 'visitor') return null;

  const send = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    haptics.tap();
    const report = askLocalAI(clean, records);
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', text: clean },
      { id: `b_${Date.now() + 1}`, role: 'bot', text: report.answer, report },
    ]);
    setInput('');
    if (report.outOfScope) haptics.warning();
    else haptics.success();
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
            {/* Header */}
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
                  <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>Research Assistant</div>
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
                <button
                  type="button"
                  className="btn-icon"
                  style={{ width: 30, height: 30 }}
                  aria-label="চ্যাট বন্ধ করুন"
                  onClick={() => setOpen(false)}
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {messages.map((m) => (
                <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: m.role === 'user' ? 'flex-end' : 'flex-start', gap: 6 }}>
                  <div
                    style={{
                      maxWidth: '90%',
                      padding: '8px 11px',
                      borderRadius: m.role === 'user' ? '12px 12px 3px 12px' : '3px 12px 12px 12px',
                      fontSize: '0.8rem',
                      lineHeight: 1.55,
                      background: m.role === 'user' ? 'var(--act-bg)' : 'var(--surface-2)',
                      color: m.role === 'user' ? '#FFFFFF' : 'var(--text)',
                      border: m.role === 'user' ? '0' : '1px solid var(--border)',
                    }}
                  >
                    {m.text}
                    {m.role === 'bot' && m.report && m.report.highlights.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                        {m.report.highlights.slice(0, 3).map((h) => (
                          <span key={h.label} className="badge badge-accent" style={{ fontSize: '0.68rem' }}>
                            {h.label}: {h.value}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {m.role === 'bot' && m.report && m.report.suggestions.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {m.report.suggestions.slice(0, 3).map((sg) => (
                        <button
                          key={sg}
                          type="button"
                          className="choice-pill"
                          style={{ padding: '4px 8px', fontSize: '0.68rem' }}
                          onClick={() => send(sg)}
                        >
                          <Sparkles size={10} style={{ color: 'var(--accent)' }} /> {sg}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div ref={endRef} />
            </div>

            {/* Input */}
            <form onSubmit={onSubmit} style={{ padding: 10, borderTop: '1px solid var(--border)', display: 'flex', gap: 6, background: 'var(--surface-solid)' }}>
              <input
                className="input"
                style={{ padding: '7px 10px', fontSize: '0.8rem' }}
                placeholder="প্রশ্ন লিখুন…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm" aria-label="পাঠান" disabled={!input.trim()}>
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
