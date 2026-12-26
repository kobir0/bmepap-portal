import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Check, Lock, RotateCcw, Save, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { FormField, SurveyKind, SurveyRecord } from '../types';
import { LayoutShell } from '../components/LayoutShell';
import { ScanModal } from '../components/ScanModal';
import { STUDENT_SCHEMA, TEACHER_SCHEMA } from '../data/schemas';
import { BD_DIVISIONS, districtsOf, divisionOf } from '../data/bdGeo';
import { formatSerialRange, TEAM, todayISO } from '../data/constants';
import { useAppStore } from '../store/useAppStore';
import { useSerialRange } from '../hooks/useSerialRange';
import { clearHiddenValues, useSkipLogic } from '../hooks/useSkipLogic';
import { useSheetSync } from '../hooks/useSheetSync';
import { generateId } from '../services/crypto';
import { db } from '../services/db';
import { haptics } from '../services/haptics';

export function SurveyFormPage({ kind }: { kind: SurveyKind }) {
  const schema = kind === 'student' ? STUDENT_SCHEMA : TEACHER_SCHEMA;
  const session = useAppStore((s) => s.session);
  const records = useAppStore((s) => s.records);
  const saveRecord = useAppStore((s) => s.saveRecord);
  const canEditRecord = useAppStore((s) => s.canEditRecord);
  const { pushRecord, isConfigured } = useSheetSync();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editId = params.get('edit');

  const editingRecord = useMemo(
    () => (editId ? records.find((r) => r.id === editId && r.type === kind) || null : null),
    [editId, records, kind]
  );

  const defaultMember = session?.operatorKey && (TEAM as readonly string[]).includes(session.operatorKey) ? session.operatorKey : TEAM[1];
  const draftKey = `${kind}|${session?.id || 'anon'}`;

  const makeFreshValues = (member: string): Record<string, unknown> => ({
    collectorMember: member,
    instCode: 'DM-',
    date: todayISO(),
  });

  const [values, setValues] = useState<Record<string, unknown>>(() =>
    editingRecord ? { ...editingRecord } : makeFreshValues(defaultMember)
  );
  const [stepId, setStepId] = useState(schema[0].id);
  const [scanOpen, setScanOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftReady, setDraftReady] = useState(Boolean(editingRecord));

  // Guard permission on edit & load saved draft for new forms
  useEffect(() => {
    let active = true;
    if (editingRecord) {
      if (!canEditRecord(editingRecord)) {
        toast.error('এই রেকর্ডটি এডিট করার অনুমতি আপনার নেই।');
        navigate('/app/records');
      }
      return;
    }
    db.drafts.get(draftKey).then((d) => {
      if (!active) return;
      if (d?.data) {
        const savedInst = String(d.data.instCode ?? '').trim();
        setValues({
          ...makeFreshValues(defaultMember),
          ...d.data,
          instCode: savedInst || 'DM-',
        });
      }
      setDraftReady(true);
    });
    return () => { active = false; };
  }, [editingRecord, draftKey, defaultMember, canEditRecord, navigate]);

  // Persist draft automatically only AFTER initial draft load completes
  useEffect(() => {
    if (editingRecord || !draftReady) return;
    const t = setTimeout(() => {
      db.drafts.put({ key: draftKey, data: values, updatedAt: new Date().toISOString() }).catch(() => {});
    }, 280);
    return () => clearTimeout(t);
  }, [values, draftKey, editingRecord, draftReady]);

  const activeMember = String(values.collectorMember || '');
  const { nextSerial, rangeLabel, allocateSerial, isExhausted } = useSerialRange(kind, activeMember);
  const { hiddenKeys, applyChange } = useSkipLogic(values);

  const serialDisplay = editingRecord ? editingRecord.formNo : nextSerial;
  const curIdx = Math.max(0, schema.findIndex((s) => s.id === stepId));
  const curSec = schema[curIdx];
  const districtOptions = useMemo(() => districtsOf(String(values.division || '')), [values.division]);

  const resetForm = async (memberOverride?: string, notify = false) => {
    await db.drafts.delete(draftKey);
    setValues(makeFreshValues(memberOverride || defaultMember));
    setStepId(schema[0].id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (notify) {
      haptics.warning();
      toast.info('ফরম রিসেট হয়েছে (প্রতিষ্ঠান কোড: DM-)');
    }
  };

  const setField = (key: string, val: unknown) => {
    if (key === 'formNo') return; // Strictly read-only auto-serial!
    setValues((prev) => {
      let next = applyChange(prev, key, val);
      if (key === 'division' && prev.district && divisionOf(String(prev.district)) !== String(val)) {
        next = { ...next, district: '' };
      }
      return next;
    });
  };

  const toggleMulti = (key: string, opt: string, max?: number) => {
    setValues((prev) => {
      const cur = Array.isArray(prev[key]) ? [...(prev[key] as string[])] : prev[key] ? [String(prev[key])] : [];
      const exists = cur.includes(opt);
      if (!exists && max && cur.length >= max) {
        toast.warning(`সর্বোচ্চ ${max}টি নির্বাচন করা যাবে।`);
        return prev;
      }
      const nextArr = exists ? cur.filter((x) => x !== opt) : [...cur, opt];
      return applyChange(prev, key, nextArr);
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!activeMember) { haptics.warning(); return toast.error('প্রথমে ডাটা এন্ট্রি অপারেটর নির্বাচন করুন।'); }
    const normInst = String(values.instCode || '').trim().toUpperCase();
    if (!normInst || normInst === 'DM-' || normInst === 'DM') {
      haptics.warning();
      return toast.error('প্রতিষ্ঠান কোড সম্পূর্ণ লিখুন (যেমন: DM-101)।');
    }
    const consentKey = kind === 'student' ? 's_consent' : 't_consent';
    if (values[consentKey] !== 'হ্যাঁ') { haptics.warning(); return toast.error('অংশগ্রহণে সম্মতি "হ্যাঁ" নির্বাচন করুন।'); }
    if (!editingRecord && isExhausted) { haptics.danger(); return toast.error(`${activeMember}-এর সিরিয়াল রেঞ্জ শেষ হয়ে গেছে।`); }

    setSaving(true);
    try {
      const { cleaned } = clearHiddenValues(values);
      const finalSerial = editingRecord ? editingRecord.formNo : await allocateSerial();
      if (!finalSerial) { haptics.danger(); return toast.error('সিরিয়াল নম্বর তৈরি করা যায়নি।'); }
      const rec: SurveyRecord = {
        ...cleaned,
        id: editingRecord ? editingRecord.id : generateId(kind === 'student' ? 'st' : 'tc'),
        type: kind,
        formNo: finalSerial,
        instCode: normInst,
        collectorMember: activeMember,
        isDemo: editingRecord ? Boolean(editingRecord.isDemo) : false,
        syncStatus: isConfigured ? 'pending' : 'local',
        _ts: editingRecord?._ts || new Date().toISOString(),
      };
      const saved = await saveRecord(rec, !editingRecord);
      haptics.success();
      if (isConfigured) await pushRecord(saved, !editingRecord);
      else toast.success(`${kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'} ফরম (${saved.formNo}) সংরক্ষিত হয়েছে ✓`);

      if (editingRecord) {
        navigate('/app/records');
        return;
      }
      // Automatically invoke the exact Reset function after new submission (keeps DM- default)
      await resetForm(activeMember, false);
    } finally {
      setSaving(false);
    }
  };

  const renderField = (f: FormField) => {
    const val = values[f.k];
    const otherVal = String(values[`${f.k}_other`] || '');
    const showOther = f.other && ((Array.isArray(val) && val.includes('অন্যান্য')) || val === 'অন্যান্য');
    return (
      <div key={f.k} data-field={f.k} className="surface-elev" style={{ padding: 14 }}>
        <label className="field-label">{f.l}</label>
        {f.hint && <div className="xs" style={{ color: 'var(--accent)', marginBottom: 8 }}>{f.hint}</div>}

        {f.t === 'radio' && f.o && (
          <div className="choice-grid">
            {f.o.map((opt) => (
              <button key={opt} type="button" className={`choice-pill ${val === opt ? 'active' : ''}`} onClick={() => setField(f.k, opt)}>
                {val === opt && <Check size={13} />} {opt}
              </button>
            ))}
          </div>
        )}

        {f.t === 'checkbox' && f.o && (
          <div className="choice-grid">
            {f.o.map((opt) => {
              const checked = Array.isArray(val) ? val.includes(opt) : val === opt;
              return (
                <button key={opt} type="button" className={`choice-pill ${checked ? 'active' : ''}`} onClick={() => toggleMulti(f.k, opt, f.max)}>
                  <input type="checkbox" checked={checked} readOnly style={{ accentColor: 'var(--primary)' }} />
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {f.t === 'select' && f.o && (
          <select className="select" value={String(val || '')} onChange={(e) => setField(f.k, e.target.value)}>
            <option value="">নির্বাচন করুন</option>
            {f.o.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
          </select>
        )}

        {f.t === 'number' && (
          <input type="number" step={f.step || 'any'} min={f.min} max={f.max} className="input mono" value={String(val ?? '')} onChange={(e) => setField(f.k, e.target.value)} />
        )}

        {f.t === 'text' && (
          <input type="text" className="input" value={String(val ?? '')} placeholder={f.placeholder || ''} onChange={(e) => setField(f.k, e.target.value)} />
        )}

        {f.t === 'textarea' && (
          <textarea rows={3} className="textarea" value={String(val ?? '')} onChange={(e) => setField(f.k, e.target.value)} />
        )}

        {showOther && (
          <input type="text" className="input" style={{ marginTop: 8 }} placeholder="অন্যান্য উল্লেখ করুন…" value={otherVal} onChange={(e) => setField(`${f.k}_other`, e.target.value)} />
        )}
      </div>
    );
  };

  const ratioS = Number(values.t_ny1_students);
  const ratioT = Number(values.t_ny1_teachers);

  return (
    <LayoutShell
      title={kind === 'student' ? 'শিক্ষার্থী তথ্য সংগ্রহ ফরম (৯২ প্রশ্ন)' : 'শিক্ষক তথ্য সংগ্রহ ফরম (পূর্ণাঙ্গ)'}
      subtitle={editingRecord ? `সম্পাদনা মোড: ${editingRecord.formNo}` : 'অটো-সিরিয়াল লকড • খসড়া অটো-সেভ'}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="surface" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
            <div style={{ flex: '1 1 260px', maxWidth: 360 }}>
              <label className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <UserCheck size={14} style={{ color: 'var(--primary)' }} /> ডাটা এন্ট্রি অপারেটর (প্রোফাইল থেকে অটো)
              </label>
              {(session?.role === 'executive' || session?.role === 'supervisor' || session?.role === 'admin') && !editingRecord ? (
                <select
                  className="select"
                  value={activeMember}
                  onChange={(e) => {
                    haptics.tap();
                    setField('collectorMember', e.target.value);
                  }}
                >
                  {TEAM.map((m) => (
                    <option key={m} value={m}>{m} ({formatSerialRange(kind, m)})</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  readOnly
                  tabIndex={-1}
                  className="input"
                  value={activeMember || session?.name || ''}
                  aria-label="ডাটা এন্ট্রি অপারেটর"
                />
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-accent btn-sm" onClick={() => { haptics.tap(); setScanOpen(true); }}>
                <Camera size={14} /> AI স্ক্যান
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => resetForm(activeMember, true)}>
                <RotateCcw size={14} /> রিসেট
              </button>
            </div>
          </div>

          <div className="grid-5-track">
            <div>
              <label className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                ফরম নম্বর (অটো) <span className="badge badge-primary"><Lock size={10} /> লকড</span>
              </label>
              <input id="auto-serial-input" readOnly tabIndex={-1} className="input mono" value={serialDisplay} />
              <div className="xs muted mono" style={{ marginTop: 4 }}>{rangeLabel ? `রেঞ্জ: ${rangeLabel}` : ''}</div>
            </div>
            <div>
              <label className="field-label">প্রতিষ্ঠান কোড *</label>
              <input className="input mono" value={String(values.instCode || '')} onChange={(e) => setField('instCode', e.target.value)} placeholder="DM-101" />
            </div>
            <div>
              <label className="field-label">বিভাগ</label>
              <select className="select" value={String(values.division || '')} onChange={(e) => setField('division', e.target.value)}>
                <option value="">নির্বাচন করুন</option>
                {BD_DIVISIONS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">জেলা</label>
              <select className="select" value={String(values.district || '')} onChange={(e) => setField('district', e.target.value)}>
                <option value="">নির্বাচন করুন</option>
                {districtOptions.map((d) => <option key={d.name} value={d.name}>{d.name} ({d.en})</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">তারিখ</label>
              <input type="date" className="input" value={String(values.date || '')} onChange={(e) => setField('date', e.target.value)} />
            </div>
          </div>
        </div>

        <div className="surface" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong className="small">{curSec.title}</strong>
            <span className="xs mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>{curIdx + 1} / {schema.length}</span>
          </div>
          <div className="progress-track" style={{ marginBottom: 14 }}>
            <div className="progress-fill" style={{ width: `${((curIdx + 1) / schema.length) * 100}%`, transition: 'width 260ms ease' }} />
          </div>
          <div className="stepper-track">
            {schema.map((s, i) => (
              <button key={s.id} type="button" className={`step-chip ${s.id === curSec.id ? 'active' : ''}`} onClick={() => setStepId(s.id)}>
                <span className="mono">{i + 1}</span>
                <span>{s.title}</span>
              </button>
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={curSec.id}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            {curSec.fields.filter((f) => !hiddenKeys.has(f.k)).map(renderField)}
            {kind === 'teacher' && ratioS > 0 && ratioT > 0 && curSec.fields.some((f) => f.ratioBadge) && (
              <div className="badge badge-primary mono" style={{ alignSelf: 'flex-start', padding: '8px 14px' }}>
                শিক্ষক-শিক্ষার্থী অনুপাত = {(ratioS / ratioT).toFixed(1)} : 1
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="surface" style={{ padding: 14, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" disabled={curIdx === 0} onClick={() => setStepId(schema[Math.max(0, curIdx - 1)].id)}>পূর্ববর্তী</button>
            <button type="button" className="btn btn-ghost" disabled={curIdx === schema.length - 1} onClick={() => setStepId(schema[Math.min(schema.length - 1, curIdx + 1)].id)}>পরবর্তী</button>
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={16} /> {saving ? 'সংরক্ষণ হচ্ছে…' : editingRecord ? 'আপডেট সংরক্ষণ' : 'সাবমিট ও সংরক্ষণ'}
          </button>
        </div>
      </form>

      <ScanModal
        open={scanOpen}
        kind={kind}
        onClose={() => setScanOpen(false)}
        onApply={(patch) => {
          setValues((prev) => clearHiddenValues({ ...prev, ...patch }).cleaned);
          toast.success(`${Object.keys(patch).length}টি ঘর ফরমে বসানো হয়েছে!`);
        }}
      />
    </LayoutShell>
  );
}
