import { useMemo, useState } from 'react';
import { Calculator, Table2 } from 'lucide-react';
import type { SurveyKind } from '../types';
import { LayoutShell } from '../components/LayoutShell';
import { flatFields } from '../data/schemas';
import { parseNum, toBnNum } from '../data/constants';
import { useAppStore } from '../store/useAppStore';
import { haptics } from '../services/haptics';

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  return sorted[base];
}

export function CrossTabPage() {
  const records = useAppStore((s) => s.records);
  const [kind, setKind] = useState<SurveyKind>('student');

  const fields = useMemo(() => flatFields(kind), [kind]);
  const catFields = useMemo(
    () => fields.filter((f) => f.t === 'radio' || f.t === 'select' || f.t === 'checkbox'),
    [fields]
  );
  const numFields = useMemo(() => fields.filter((f) => f.t === 'number'), [fields]);

  const defaultRow = kind === 'student' ? 's_q4' : 't_edu';
  const defaultCol = kind === 'student' ? 's_q6_status' : 't_g1';
  const [rowKey, setRowKey] = useState(defaultRow);
  const [colKey, setColKey] = useState(defaultCol);

  const activeRow = catFields.find((f) => f.k === rowKey) || catFields[0];
  const activeCol = catFields.find((f) => f.k === colKey) || catFields[1] || catFields[0];
  const src = useMemo(() => records.filter((r) => r.type === kind), [records, kind]);

  const matrix = useMemo(() => {
    if (!activeRow || !activeCol) return { rows: [], cols: [], cells: new Map<string, number>(), rowTotals: new Map<string, number>(), colTotals: new Map<string, number>(), grand: 0 };
    const rowSet = new Set<string>();
    const colSet = new Set<string>();
    const cells = new Map<string, number>();
    const rowTotals = new Map<string, number>();
    const colTotals = new Map<string, number>();
    let grand = 0;

    const toVals = (v: unknown): string[] => {
      if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
      const s = v == null ? '' : String(v).trim();
      return s ? [s] : [];
    };

    for (const r of src) {
      const rvs = toVals(r[activeRow.k]);
      const cvs = toVals(r[activeCol.k]);
      if (!rvs.length || !cvs.length) continue;
      for (const rv of rvs) {
        for (const cv of cvs) {
          rowSet.add(rv);
          colSet.add(cv);
          const ck = `${rv}|||${cv}`;
          cells.set(ck, (cells.get(ck) || 0) + 1);
          rowTotals.set(rv, (rowTotals.get(rv) || 0) + 1);
          colTotals.set(cv, (colTotals.get(cv) || 0) + 1);
          grand++;
        }
      }
    }

    return {
      rows: [...rowSet].slice(0, 20),
      cols: [...colSet].slice(0, 12),
      cells,
      rowTotals,
      colTotals,
      grand,
    };
  }, [src, activeRow, activeCol]);

  const descriptiveRows = useMemo(() => {
    return numFields.map((f) => {
      const vals = src
        .map((r) => parseNum(r[f.k]))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      const n = vals.length;
      if (!n) return { key: f.k, label: f.l, n: 0, mean: '—', median: '—', min: '—', max: '—', sd: '—', q1: '—', q3: '—', iqr: '—' };
      const mean = vals.reduce((a, b) => a + b, 0) / n;
      const variance = n > 1 ? vals.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (n - 1) : 0;
      const sd = Math.sqrt(variance);
      const q1 = quantile(vals, 0.25);
      const med = quantile(vals, 0.5);
      const q3 = quantile(vals, 0.75);
      return {
        key: f.k,
        label: f.l,
        n,
        mean: mean.toFixed(2),
        median: med.toFixed(2),
        min: vals[0].toFixed(2),
        max: vals[n - 1].toFixed(2),
        sd: sd.toFixed(2),
        q1: q1.toFixed(2),
        q3: q3.toFixed(2),
        iqr: (q3 - q1).toFixed(2),
      };
    });
  }, [numFields, src]);

  const switchKind = (next: SurveyKind) => {
    haptics.tap();
    setKind(next);
    setRowKey(next === 'student' ? 's_q4' : 't_edu');
    setColKey(next === 'student' ? 's_q6_status' : 't_g1');
  };

  return (
    <LayoutShell
      title="ক্রস-ট্যাব ও পরিসংখ্যান"
      subtitle="Row × Column ক্রস-ট্যাবুলেশন ও বর্ণনামূলক পরিসংখ্যান (N, গড়, মধ্যমা, SD, Q1, Q3, IQR)"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Selector */}
        <div className="surface" style={{ padding: 18, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <div className="choice-grid">
            <button type="button" className={`choice-pill ${kind === 'student' ? 'active' : ''}`} onClick={() => switchKind('student')}>
              শিক্ষার্থী
            </button>
            <button type="button" className={`choice-pill ${kind === 'teacher' ? 'active' : ''}`} onClick={() => switchKind('teacher')}>
              শিক্ষক
            </button>
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="xs muted" style={{ marginBottom: 4 }}>Row ভ্যারিয়েবল</div>
            <select className="select" value={activeRow?.k || ''} onChange={(e) => setRowKey(e.target.value)}>
              {catFields.map((f) => <option key={f.k} value={f.k}>{f.l}</option>)}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="xs muted" style={{ marginBottom: 4 }}>Column ভ্যারিয়েবল</div>
            <select className="select" value={activeCol?.k || ''} onChange={(e) => setColKey(e.target.value)}>
              {catFields.map((f) => <option key={f.k} value={f.k}>{f.l}</option>)}
            </select>
          </div>
        </div>

        {/* Cross-Tab Table */}
        <div className="surface" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h2 className="heading-sm" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Table2 size={16} style={{ color: 'var(--primary)' }} /> ক্রস-ট্যাবুলেশন ফলাফল
            </h2>
            <span className="badge badge-primary mono">N = {toBnNum(matrix.grand)}</span>
          </div>

          {matrix.rows.length && matrix.cols.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{activeRow?.l || 'Row'} \ {activeCol?.l || 'Col'}</th>
                    {matrix.cols.map((c) => <th key={c}>{c}</th>)}
                    <th>মোট</th>
                  </tr>
                </thead>
                <tbody>
                  {matrix.rows.map((rv) => {
                    const rt = matrix.rowTotals.get(rv) || 0;
                    return (
                      <tr key={rv}>
                        <td style={{ fontWeight: 700 }}>{rv}</td>
                        {matrix.cols.map((cv) => {
                          const count = matrix.cells.get(`${rv}|||${cv}`) || 0;
                          const pct = rt ? ((count / rt) * 100).toFixed(1) : '0.0';
                          return (
                            <td key={cv} className="mono">
                              <strong>{toBnNum(count)}</strong> <span className="xs muted">({pct}%)</span>
                            </td>
                          );
                        })}
                        <td className="mono" style={{ fontWeight: 700, color: 'var(--primary)' }}>{toBnNum(rt)}</td>
                      </tr>
                    );
                  })}
                  <tr style={{ background: 'var(--surface-2)' }}>
                    <td style={{ fontWeight: 700 }}>কলাম মোট</td>
                    {matrix.cols.map((cv) => (
                      <td key={cv} className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                        {toBnNum(matrix.colTotals.get(cv) || 0)}
                      </td>
                    ))}
                    <td className="mono" style={{ fontWeight: 700, color: 'var(--primary)' }}>{toBnNum(matrix.grand)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="muted small" style={{ padding: 36, textAlign: 'center' }}>
              নির্বাচিত ভ্যারিয়েবলগুলোতে এখনো পর্যাপ্ত ডাটা নেই।
            </div>
          )}
        </div>

        {/* Descriptive Statistics Table */}
        <div className="surface" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h2 className="heading-sm" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Calculator size={16} style={{ color: 'var(--accent)' }} /> বর্ণনামূলক পরিসংখ্যান (Descriptive Statistics)
            </h2>
            <span className="badge badge-accent mono">{toBnNum(descriptiveRows.length)}টি সংখ্যাভিত্তিক ফিল্ড</span>
          </div>

          {descriptiveRows.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ফিল্ড</th>
                    <th>N</th>
                    <th>গড় (Mean)</th>
                    <th>মধ্যমা (Median)</th>
                    <th>Min</th>
                    <th>Max</th>
                    <th>SD (n−1)</th>
                    <th>Q1</th>
                    <th>Q3</th>
                    <th>IQR</th>
                  </tr>
                </thead>
                <tbody>
                  {descriptiveRows.map((row) => (
                    <tr key={row.key}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{row.label}</div>
                        <div className="xs muted mono">{row.key}</div>
                      </td>
                      <td className="mono">{toBnNum(row.n)}</td>
                      <td className="mono" style={{ color: 'var(--primary)', fontWeight: 700 }}>{row.mean}</td>
                      <td className="mono">{row.median}</td>
                      <td className="mono">{row.min}</td>
                      <td className="mono">{row.max}</td>
                      <td className="mono">{row.sd}</td>
                      <td className="mono">{row.q1}</td>
                      <td className="mono">{row.q3}</td>
                      <td className="mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>{row.iqr}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="muted small" style={{ padding: 36, textAlign: 'center' }}>এই ফর্মে সংখ্যাভিত্তিক ফিল্ড নেই।</div>
          )}
        </div>
      </div>
    </LayoutShell>
  );
}
