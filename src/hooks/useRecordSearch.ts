import { useMemo } from 'react';
import type { SurveyRecord } from '../types';
import { nfc } from '../data/constants';
import { BD_ALL_DISTRICTS } from '../data/bdGeo';

const SKIP_KEYS = new Set(['id', 'type', 'isDemo', '_upd', 'passwordHash', 'passwordSalt']);
const DISTRICT_EN_MAP = new Map(BD_ALL_DISTRICTS.map((d) => [d.name, d.en.toLowerCase()]));

function flattenValue(v: unknown, out: string[]): void {
  if (v === null || v === undefined || v === '') return;
  if (Array.isArray(v)) {
    for (const x of v) flattenValue(x, out);
    return;
  }
  if (typeof v === 'object') {
    for (const val of Object.values(v as Record<string, unknown>)) flattenValue(val, out);
    return;
  }
  out.push(nfc(v));
}

const hayCache = new WeakMap<SurveyRecord, string>();

export function buildRecordHaystack(rec: SurveyRecord): string {
  const cached = hayCache.get(rec);
  if (cached !== undefined) return cached;
  const parts: string[] = [];
  for (const [k, v] of Object.entries(rec)) {
    if (SKIP_KEYS.has(k)) continue;
    flattenValue(v, parts);
  }
  if (rec.district) {
    const en = DISTRICT_EN_MAP.get(rec.district);
    if (en) parts.push(en);
  }
  if (rec.division) {
    const enDiv = DISTRICT_EN_MAP.get(rec.division);
    if (enDiv) parts.push(enDiv);
  }
  const joined = parts.join(' ').toLowerCase();
  hayCache.set(rec, joined);
  return joined;
}

export function useRecordSearch(records: SurveyRecord[], query: string) {
  const tokens = useMemo(
    () =>
      nfc(query)
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query]
  );

  const filtered = useMemo(() => {
    if (!tokens.length) return records;
    return records.filter((rec) => {
      const hay = buildRecordHaystack(rec);
      return tokens.every((t) => hay.includes(t));
    });
  }, [records, tokens]);

  return { filtered, isSearching: tokens.length > 0, count: filtered.length };
}
