import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckSquare, Loader2, RefreshCw, Square, UploadCloud, X, Zap } from 'lucide-react';
import type { SurveyKind } from '../types';
import { useScanAutoFill, type ScanMode } from '../hooks/useScanAutoFill';
import { haptics } from '../services/haptics';

export function ScanModal({
  open,
  kind,
  onClose,
  onApply,
}: {
  open: boolean;
  kind: SurveyKind;
  onClose: () => void;
  onApply: (patch: Record<string, unknown>) => void;
}) {
  const { scanning, stage, error, results, meta, runScan, cancelScan, updateResultValue, clearResults } = useScanAutoFill();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [scanMode, setScanMode] = useState<ScanMode>('fast');
  const [lastFiles, setLastFiles] = useState<File[]>([]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const arr = Array.from(files);
    setLastFiles(arr);
    setSelected(new Set());
    await runScan(kind, arr, scanMode);
  };

  const toggleAll = () => {
    haptics.tap();
    if (selected.size === 0 || selected.size === results.length) {
      setSelected(new Set(['__none__']));
    } else {
      setSelected(new Set(results.map((r) => r.key)));
    }
  };

  const applySelected = () => {
    const patch: Record<string, unknown> = {};
    for (const r of results) {
      const isOn = selected.size === 0 ? true : selected.has(r.key);
      if (isOn) patch[r.key] = r.value;
    }
    haptics.success();
    onApply(patch);
    clearResults();
    setSelected(new Set());
    onClose();
  };

  const activeCount = selected.size === 0 ? results.length : results.filter((r) => selected.has(r.key)).length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="overlay-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            if (scanning) cancelScan();
            onClose();
          }}
        >
          <motion.div
            className="surface"
            style={{
              width: 'min(660px, 100%)',
              maxHeight: '88vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              background: 'var(--surface-solid)',
              border: '1px solid var(--border-strong)',
            }}
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <div className="label-caps">Fast AI AutoFill &amp; Editor</div>
                <h3 className="heading-sm">PDF বা ছবি স্ক্যান, এডিট ও ফরম পূরণ</h3>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => {
                  if (scanning) cancelScan();
                  onClose();
                }}
                aria-label="বন্ধ করুন"
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Mode Toggle */}
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div className="choice-grid">
                  <button
                    type="button"
                    disabled={scanning}
                    className={`choice-pill ${scanMode === 'fast' ? 'active' : ''}`}
                    style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                    onClick={() => {
                      haptics.tap();
                      setScanMode('fast');
                    }}
                  >
                    <Zap size={13} /> দ্রুত (1280px)
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    className={`choice-pill ${scanMode === 'accurate' ? 'active' : ''}`}
                    style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                    onClick={() => {
                      haptics.tap();
                      setScanMode('accurate');
                    }}
                  >
                    হাই-অ্যাকিউরেসি (1600px)
                  </button>
                </div>
                {lastFiles.length > 0 && !scanning && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => runScan(kind, lastFiles, scanMode, true)}
                  >
                    <RefreshCw size={13} /> পুনরায় স্ক্যান
                  </button>
                )}
              </div>

              <label
                className="surface-elev"
                style={{
                  padding: 22,
                  borderStyle: 'dashed',
                  cursor: scanning ? 'not-allowed' : 'pointer',
                  opacity: scanning ? 0.65 : 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  textAlign: 'center',
                }}
              >
                <UploadCloud size={28} style={{ color: 'var(--primary)' }} />
                <strong>ছবি বা PDF ফাইল নির্বাচন করুন</strong>
                <span className="xs muted">প্যারালাল কম্প্রেশন, ইনস্ট্যান্ট ক্যাশ ও ইনলাইন এডিট সহ · লকড সিরিয়াল নম্বর নিরাপদ</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  hidden
                  disabled={scanning}
                  onChange={(e) => {
                    handleFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>

              {scanning && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 14 }} className="surface-elev">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Loader2 size={18} className="spin" style={{ color: 'var(--primary)', flexShrink: 0 }} />
                    <span className="small">{stage || 'AI ফরম পড়ছে ও উত্তর ম্যাপিং করছে…'}</span>
                  </div>
                  <button type="button" className="btn btn-danger btn-sm" onClick={cancelScan}>
                    বাতিল
                  </button>
                </div>
              )}

              {error && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="badge badge-danger" style={{ padding: 12, borderRadius: 10, width: '100%' }}>{error}</div>
                </div>
              )}

              {results.length > 0 && (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div className="xs" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                      {results.length}টি ঘর পড়া গেছে
                      {meta?.cached ? ' (ইনস্ট্যান্ট ক্যাশ ⚡)' : meta?.elapsedMs ? ` (${(meta.elapsedMs / 1000).toFixed(1)}s)` : ''}
                      {meta?.model ? ` · ${meta.model}` : ''}
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={toggleAll}>
                      {activeCount === results.length ? <><Square size={13} /> সব বাতিল</> : <><CheckSquare size={13} /> সব বাছাই</>}
                    </button>
                  </div>

                  <div className="xs muted">
                    প্রয়োজনে যেকোনো মান নিচে সরাসরি এডিট করে তারপর <strong>ফরমে বসান</strong>-এ ক্লিক করুন:
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto', paddingRight: 6 }}>
                    {results.map((r) => {
                      const isOn = selected.size === 0 || selected.has(r.key);
                      const valStr = Array.isArray(r.value) ? r.value.join(', ') : String(r.value ?? '');
                      return (
                        <div key={r.key} className="surface-elev" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1 }}>
                              <input
                                type="checkbox"
                                checked={isOn}
                                onChange={() => {
                                  setSelected((prev) => {
                                    const next = prev.size === 0 ? new Set(results.map((x) => x.key)) : new Set(prev);
                                    next.delete('__none__');
                                    if (next.has(r.key)) next.delete(r.key);
                                    else next.add(r.key);
                                    return next.size === 0 ? new Set(['__none__']) : next;
                                  });
                                }}
                              />
                              <span className="small" style={{ fontWeight: 600 }}>{r.label}</span>
                            </label>
                            {r.confidence === 'low' && <span className="badge badge-accent">যাচাই করুন</span>}
                          </div>
                          <input
                            type="text"
                            className="input"
                            style={{ padding: '6px 10px', fontSize: '0.84rem' }}
                            value={valStr}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (Array.isArray(r.value)) {
                                updateResultValue(r.key, raw.split(',').map((s) => s.trim()).filter(Boolean));
                              } else {
                                updateResultValue(r.key, raw);
                              }
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <button type="button" className="btn btn-primary" disabled={activeCount === 0} onClick={applySelected}>
                    বাছাই করা ({activeCount}টি) ঘর ফরমে বসান
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
