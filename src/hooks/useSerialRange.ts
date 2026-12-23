import { useCallback, useMemo } from 'react';
import type { SurveyKind } from '../types';
import { fixMember, formatSerialRange, normCode, SERIAL_RANGES, serialPrefixOf } from '../data/constants';
import { useAppStore } from '../store/useAppStore';

function parseSuffix(kind: SurveyKind, formNo: string): number {
  const p = serialPrefixOf(kind);
  const m = normCode(formNo).match(new RegExp(`^${p}-(\\d+)$`));
  return m ? Number(m[1]) : NaN;
}

export function useSerialRange(kind: SurveyKind, member: string) {
  const records = useAppStore((s) => s.records);
  const hwms = useAppStore((s) => s.hwms);
  const bumpHwm = useAppStore((s) => s.bumpHwm);

  const cleanMember = fixMember(member);
  const range = SERIAL_RANGES[cleanMember] || null;
  const rangeLabel = useMemo(() => formatSerialRange(kind, cleanMember), [kind, cleanMember]);

  const maxUsed = useMemo(() => {
    if (!range) return 0;
    let maxN = hwms[`${kind}|${cleanMember}`] || 0;
    for (const r of records) {
      if (r.type !== kind || r.isDemo) continue;
      const n = parseSuffix(kind, r.formNo);
      if (Number.isFinite(n) && n >= range.start && n <= range.end && n > maxN) maxN = n;
    }
    return maxN;
  }, [kind, cleanMember, range, hwms, records]);

  const usedCount = useMemo(() => {
    if (!range) return 0;
    return records.filter((r) => {
      if (r.type !== kind || r.isDemo) return false;
      const n = parseSuffix(kind, r.formNo);
      return Number.isFinite(n) && n >= range.start && n <= range.end;
    }).length;
  }, [kind, range, records]);

  const nextSerial = useMemo(() => {
    if (!range) return '';
    const next = maxUsed >= range.start ? maxUsed + 1 : range.start;
    return next <= range.end ? `${serialPrefixOf(kind)}-${next}` : '';
  }, [kind, range, maxUsed]);

  const allocateSerial = useCallback(async (): Promise<string> => {
    if (!range) return '';
    const used = new Set(
      records.filter((r) => r.type === kind && !r.isDemo).map((r) => normCode(r.formNo))
    );
    const p = serialPrefixOf(kind);
    let n = Math.max(range.start, maxUsed + 1);
    while (n <= range.end && used.has(`${p}-${n}`)) n++;
    if (n > range.end) return '';
    await bumpHwm(kind, cleanMember, n);
    return `${p}-${n}`;
  }, [kind, cleanMember, range, records, maxUsed, bumpHwm]);

  return {
    range,
    rangeLabel,
    maxUsed,
    usedCount,
    nextSerial,
    allocateSerial,
    isExhausted: Boolean(range && !nextSerial),
  };
}
