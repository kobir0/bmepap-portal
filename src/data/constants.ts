import type { SerialRange, SkipRule, SurveyKind } from '../types';

export const DEFAULT_TEAM_TARGET = 800;

export const TEAM = ['Kobir', 'Alamin', 'Jahid', 'Mithun', 'Nur Jahan', 'Maiesha'] as const;
export type TeamMember = (typeof TEAM)[number];

export const fixMember = (v: unknown): string => {
  const s = String(v ?? '').trim();
  return s === 'Nuri' ? 'Nur Jahan' : s;
};

export const SERIAL_RANGES: Record<string, SerialRange> = {
  Alamin: { start: 1000, end: 1999 },
  Kobir: { start: 2000, end: 2999 },
  Jahid: { start: 3000, end: 3999 },
  Mithun: { start: 4000, end: 4999 },
  'Nur Jahan': { start: 5000, end: 5999 },
  Maiesha: { start: 6000, end: 6999 },
};

export const serialPrefixOf = (kind: SurveyKind) => (kind === 'student' ? 'S' : 'T');

export const formatSerialRange = (kind: SurveyKind, member: string): string => {
  const r = SERIAL_RANGES[fixMember(member)];
  if (!r) return '';
  const p = serialPrefixOf(kind);
  return `${p}-${r.start}–${p}-${r.end}`;
};

export const MULTI_SELECT_KEYS: Record<SurveyKind, string[]> = {
  student: ['s_q69', 's_q86'],
  teacher: ['t_prof_deg', 't_gh5'],
};

export const SKIP_RULES: SkipRule[] = [
  { trigger: 's_q6_status', when: (v) => v === 'পাস', hide: ['s_q6_fail_sub'] },
  { trigger: 's_q16', when: (v) => v === 'না', hide: ['s_q17'] },
  {
    trigger: 's_q74',
    when: (v) => v === 'কখনো না',
    hide: ['s_q75', 's_q76', 's_q77', 's_q78', 's_q79', 's_q80', 's_q81'],
  },
  { trigger: 's_q87', when: (v) => v === 'না', hide: ['s_q88'] },
  { trigger: 't_g12', when: (v) => v === 'না', hide: ['t_g12_sub'] },
  { trigger: 't_g13', when: (v) => v === 'না', hide: ['t_g14', 't_g15', 't_g16'] },
  { trigger: 't_t1', when: (v) => v === 'কখনো না', hide: ['t_t2', 't_t3', 't_t4'] },
];

export const THEMATIC_BUCKETS: Array<{ name: string; keys: string[] }> = [
  { name: 'শিক্ষক ও মানোন্নয়ন', keys: ['শিক্ষক', 'নিয়োগ', 'দক্ষ', 'প্রশিক্ষণ', 'বিষয়ভিত্তিক'] },
  { name: 'আর্থিক ও উপবৃত্তি', keys: ['উপবৃত্তি', 'আর্থিক', 'টাকা', 'খরচ', 'দরিদ্র', 'অসচ্ছল'] },
  { name: 'গাইড বই নির্ভরতা', keys: ['গাইড', 'নোট', 'মুখস্থ', 'পাঠ্যবই'] },
  { name: 'অবকাঠামো ও ল্যাব', keys: ['ল্যাব', 'বিজ্ঞানাগার', 'কম্পিউটার', 'লাইব্রেরি', 'শ্রেণিকক্ষ', 'বিদ্যুৎ'] },
  { name: 'AI ও প্রযুক্তি', keys: ['ai', 'এআই', 'চ্যাটজিপিটি', 'মোবাইল', 'ইন্টারনেট', 'মাল্টিমিডিয়া', 'ডিজিটাল'] },
  { name: 'অভিভাবক ও উপস্থিতি', keys: ['অভিভাবক', 'তদারকি', 'উপস্থিতি', 'সভা'] },
];

export const AVATAR_COLORS = ['#1f9a82', '#d4a259', '#3b8275', '#b86b4b', '#528098', '#8d7a47'];

export const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const toBnNum = (n: number | string) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
export const nfc = (s: unknown) => String(s ?? '').normalize('NFC');
export const normCode = (v: unknown) =>
  nfc(v)
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[\u2010-\u2015\u2212\u058A]/g, '-')
    .replace(/[<>&"'`]/g, '')
    .replace(/\s+/g, '')
    .toUpperCase();

export const parseNum = (v: unknown): number => {
  if (v === '' || v === null || v === undefined) return NaN;
  return Number(String(v).replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d))).trim() || NaN);
};

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
