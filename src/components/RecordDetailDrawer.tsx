import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import type { SurveyRecord } from '../types';
import { STUDENT_SCHEMA, TEACHER_SCHEMA } from '../data/schemas';
import { computeHiddenKeys } from '../hooks/useSkipLogic';

export function RecordDetailDrawer({
  record,
  onClose,
}: {
  record: SurveyRecord | null;
  onClose: () => void;
}) {
  const schema = record?.type === 'teacher' ? TEACHER_SCHEMA : STUDENT_SCHEMA;
  const hidden = record ? computeHiddenKeys(record) : new Set<string>();

  return (
    <AnimatePresence>
      {record && (
        <motion.div
          className="drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.aside
            className="drawer-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div className="label-caps">{record.type === 'student' ? 'শিক্ষার্থী রেকর্ড' : 'শিক্ষক রেকর্ড'}</div>
                <h2 className="heading-md mono">{record.formNo}</h2>
                <div className="xs muted">
                  প্রতিষ্ঠান: {record.instCode || '—'} · জেলা: {record.district || '—'} · অপারেটর: {record.collectorMember || '—'}
                </div>
              </div>
              <button type="button" className="btn-icon" onClick={onClose} aria-label="বন্ধ করুন">
                <X size={18} />
              </button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {schema.map((sec) => {
                const answered = sec.fields.filter((f) => {
                  if (hidden.has(f.k)) return false;
                  const v = record[f.k];
                  return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== '';
                });
                return (
                  <div key={sec.id} className="surface-elev" style={{ padding: 14 }}>
                    <div className="small" style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: 8 }}>
                      {sec.title}
                    </div>
                    {answered.length ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {answered.map((f) => {
                          const v = record[f.k];
                          const display = Array.isArray(v) ? v.join(', ') : String(v);
                          const other = record[`${f.k}_other`];
                          return (
                            <div key={f.k} className="small">
                              <span className="muted">{f.l}:</span>{' '}
                              <strong>{display}</strong>
                              {Boolean(other) && <span style={{ color: 'var(--accent)' }}> ({String(other)})</span>}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="xs muted">কোনো উত্তর নেই</div>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
