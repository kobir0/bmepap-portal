import type { PresenceActivity, PresenceEntry, SurveyRecord, SyncConfig } from '../types';
import { flatFields } from '../data/schemas';

export interface SheetsResponse {
  ok: boolean;
  version?: string;
  ver?: number;
  cursor?: number;
  students?: number;
  teachers?: number;
  changes?: Array<{ kind: 'student' | 'teacher'; id: string; sv: number; del?: boolean; rec?: SurveyRecord }>;
  more?: boolean;
  reset?: boolean;
  conflicts?: number;
  assignedSerials?: Record<string, string>;
  serialHwms?: Record<string, number>;
  online?: PresenceEntry[];
  activity?: PresenceActivity[];
  presenceOk?: boolean;
  report?: Record<string, { ok: boolean; rows?: number; columns?: number; reason?: string }>;
  stats?: { written?: number; updated?: number; deleted?: number; skipped?: number; unchanged?: number; errors?: string[] };
  answers?: Array<{ key: string; value: unknown; confidence: 'high' | 'low'; page?: number }>;
  pageCount?: number;
  model?: string;
  elapsedMs?: number;
  reply?: string;
  thoughtSummary?: string;
  inScope?: boolean;
  suggestions?: string[];
  error?: string;
}

let cachedLabelMaps: Record<'student' | 'teacher', Record<string, string>> | null = null;

export function buildLabelMaps(): Record<'student' | 'teacher', Record<string, string>> {
  if (cachedLabelMaps) return cachedLabelMaps;
  const meta: Record<string, string> = {
    formNo: 'ফরম নম্বর',
    instCode: 'প্রতিষ্ঠান কোড',
    division: 'বিভাগ',
    district: 'জেলা',
    date: 'তারিখ',
    collectorMember: 'ডাটা এন্ট্রি মেম্বার',
    collectorName: 'সংগ্রহকারীর নাম',
    _ts: 'এন্ট্রির সময়',
  };
  const out = {} as Record<'student' | 'teacher', Record<string, string>>;
  (['student', 'teacher'] as const).forEach((kind) => {
    const m: Record<string, string> = { ...meta };
    flatFields(kind).forEach((f) => {
      m[f.k] = f.l;
      if (f.other) m[`${f.k}_other`] = `${f.l} — অন্যান্য লেখা`;
    });
    out[kind] = m;
  });
  cachedLabelMaps = out;
  return out;
}

export async function callSheetsApi(
  cfg: Pick<SyncConfig, 'gsheetUrl' | 'gsheetToken'>,
  body: Record<string, unknown>,
  timeoutMs = 30000,
  externalSignal?: AbortSignal
): Promise<SheetsResponse> {
  if (!cfg.gsheetUrl || !cfg.gsheetToken) {
    throw new Error('Google Apps Script URL ও TOKEN সেট করা হয়নি');
  }
  const ctl = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => ctl.abort();
  if (externalSignal) {
    if (externalSignal.aborted) throw new Error('অনুরোধ বাতিল করা হয়েছে।');
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const to = setTimeout(() => {
    timedOut = true;
    ctl.abort();
  }, timeoutMs);
  try {
    const res = await fetch(cfg.gsheetUrl, {
      method: 'POST',
      redirect: 'follow',
      signal: ctl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: cfg.gsheetToken, ...body }),
    });
    const text = await res.text();
    let json: SheetsResponse;
    try {
      json = JSON.parse(text) as SheetsResponse;
    } catch {
      throw new Error('Google Apps Script থেকে সঠিক JSON উত্তর পাওয়া যায়নি। Deployment URL ও Permissions পরীক্ষা করুন।');
    }
    if (!json || !json.ok) {
      throw new Error(json?.error || 'সার্ভারের উত্তর ঠিক নেই');
    }
    return json;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(timedOut ? 'সার্ভার থেকে উত্তর আসতে দেরি হচ্ছে (Timeout)। আবার চেষ্টা করুন।' : 'স্ক্যান বাতিল করা হয়েছে।');
    }
    throw err;
  } finally {
    clearTimeout(to);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
