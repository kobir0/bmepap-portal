import type { SurveyRecord, SyncConfig } from '../types';
import { parseNum, TEAM, THEMATIC_BUCKETS, toBnNum } from '../data/constants';
import { BOARD_COMPARISON_2025_2026, DAKHIL_TREND_DATA } from '../data/bmebStats';
import { callSheetsApi } from './sheetsApi';
import { buildSliceSummary, isClearlyOffTopic, normalizeQuery, runCompositionalQuery } from './queryEngine';
import { looksProjectRelated, matchConversationalOrKnowledge } from '../data/projectKnowledge';

export interface AIChartSpec {
  title: string;
  keys: Array<{ key: string; label: string; color: string }>;
  rows: Array<Record<string, string | number>>;
}

export interface AITableSpec {
  headers: string[];
  rows: string[][];
}

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AIInsightResponse {
  answer: string;
  thoughtSummary?: string;
  highlights: Array<{ label: string; value: string }>;
  chart?: AIChartSpec;
  table?: AITableSpec;
  suggestions: string[];
  engine?: 'gemini-live' | 'local-semantic';
  model?: string;
  elapsedMs?: number;
  outOfScope?: boolean;
  fallbackNote?: string;
}

export const QUICK_AI_PROMPTS = [
  'আমাদের লাইভ ডাটার সারসংক্ষেপ ও ঝুঁকি দেখাও',
  'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা',
  'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী?',
  'কোন জেলা ও বিভাগে বেশি ফরম জমা হয়েছে?',
  'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট',
  'কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?',
];

type IntentId =
  | 'greeting'
  | 'thanks'
  | 'followup'
  | 'project_info'
  | 'sync_export'
  | 'board_compare'
  | 'pass_fail'
  | 'location'
  | 'subjects'
  | 'teacher_infra'
  | 'operators'
  | 'thematic'
  | 'mobile_ai_guide'
  | 'overview';

// Lightweight semantic synonym bank (Bangla + Banglish + English + common typos)
const INTENT_KEYWORDS: Record<Exclude<IntentId, 'followup' | 'greeting' | 'thanks'>, string[]> = {
  project_info: [
    'bmepap', 'project', 'প্রজেক্ট', 'গবেষণা', 'research', 'methodology', 'পদ্ধতি', 'objective', 'উদ্দেশ্য',
    'kivabe', 'কীভাবে', 'help', 'হেল্প', 'role', 'রোল', 'executive', 'admin', 'supervisor', 'visitor', 'password', 'পাসওয়ার্ড', 'feature', 'ফিচার',
  ],
  sync_export: [
    'sync', 'সিঙ্ক', 'সিংক', 'gsheet', 'google sheet', 'গুগল শিট', 'sheet', 'apps script', 'code.gs',
    'excel', 'এক্সেল', 'xlsx', 'csv', 'json', 'download', 'ডাউনলোড', 'export', 'এক্সপোর্ট', 'import', 'ইমপোর্ট', 'scan', 'স্ক্যান', 'pdf', 'autofill', 'রিসেট', 'reset', 'dm-',
  ],
  board_compare: [
    'board', 'বোর্ড', 'borde', 'ssc', 'technical', 'কারিগরি', 'madrasah board', 'মাদ্রাসা বোর্ড', 'দাখিল', 'dakhil',
    '2022', '2023', '2024', '2025', '2026', '২০২২', '২০২৩', '২০২৪', '২০২৫', '২০২৬', 'তুলনা', 'tulona', 'compare', 'national', 'জাতীয়', 'zero pass', 'শূন্য পাস',
  ],
  pass_fail: [
    'pass', 'পাস', 'pash', 'fail', 'ফেল', 'feil', 'ফলাফল', 'result', 'folafol', 'gpa', 'জিপিএ', 'exam score', 'রেজাল্ট', 'পাসের হার', 'ফেলের হার', 'পরীক্ষা', 'porikkha',
  ],
  location: [
    'district', 'জেলা', 'jila', 'zila', 'division', 'বিভাগ', 'bivag', 'location', 'লোকেশন', 'area', 'এলাকা', 'elaka',
    'গ্রাম', 'gram', 'শহর', 'sohor', 'rural', 'urban', 'চর', 'হাওর', 'ঢাকা', 'dhaka', 'রাজশাহী', 'rajshahi',
    'যশোর', 'jashore', 'কুমিল্লা', 'cumilla', 'বরিশাল', 'barishal', 'চট্টগ্রাম', 'chattogram', 'সিলেট', 'sylhet', 'দিনাজপুর', 'dinajpur', 'ময়মনসিংহ', 'mymensingh',
  ],
  subjects: [
    'subject', 'বিষয়', 'bishoy', 'bisoy', 'hard', 'কঠিন', 'kothin', 'weak', 'দুর্বল', 'durbol', 'shortage', 'সংকট', 'sonkot',
    'math', 'গণিত', 'gonit', 'english', 'ইংরেজি', 'ingreji', 'arabic', 'আরবি', 'arbi', 'ict', 'আইসিটি', 'science', 'বিজ্ঞান', 'biggan', 'পদার্থ', 'রসায়ন',
  ],
  teacher_infra: [
    'teacher', 'শিক্ষক', 'shikkhok', 'tichar', 'mpo', 'এমপিও', 'training', 'প্রশিক্ষণ', 'proshikkhon',
    'satisfaction', 'সন্তুষ্টি', 'sontushti', 'salary', 'বেতন', 'lab', 'ল্যাব', 'বিজ্ঞানাগার', 'কম্পিউটার', 'লাইব্রেরি', 'library', 'অবকাঠামো', 'infrastructure', 'multimedia', 'মাল্টিমিডিয়া',
  ],
  operators: [
    'operator', 'অপারেটর', 'oparetor', 'member', 'মেম্বার', 'team', 'টিম', 'alamin', 'আলামিন', 'kobir', 'কবির',
    'jahid', 'জাহিদ', 'mithun', 'মিঠুন', 'nur jahan', 'নূর', 'maiesha', 'মায়শা', 'target', 'টার্গেট', 'লক্ষ্য', 'serial', 'সিরিয়াল', 'range', 'রেঞ্জ', 'অগ্রগতি', 'progress',
  ],
  thematic: [
    'thematic', 'থিমেটিক', 'মতামত', 'motamot', 'পরামর্শ', 'poramorsho', 'feedback', 'লিখিত', 'written', 'suggestion', 'theme', 'থিম', 'উপবৃত্তি', 'stipend',
  ],
  mobile_ai_guide: [
    'mobile', 'মোবাইল', 'phone', 'ফোন', 'smartphone', 'ai usage', 'ai ব্যবহার', 'এআই ব্যবহার', 'chatgpt',
    'guide', 'গাইড', 'নোট', 'note', 'attendance', 'উপস্থিতি', 'uposthiti', 'income', 'আয়', 'ay', 'parent', 'অভিভাবক', 'ovivabok', 'বাবা', 'মা',
  ],
  overview: [
    'overview', 'summary', 'সারসংক্ষেপ', 'sarsongkhep', 'report', 'রিপোর্ট', 'analysis', 'বিশ্লেষণ', 'bishleshon',
    'data', 'ডাটা', 'তথ্য', 'tottho', 'record', 'রেকর্ড', 'rekord', 'form', 'ফরম', 'total', 'মোট', 'mot', 'koyta', 'কয়টা', 'risk', 'ঝুঁকি', 'jhuki', ' অবস্থা', 'status',
  ],
};

const OFF_TOPIC_BLOCK =
  /\b(cricket|football|ipl|bpl|fifa|messi|ronaldo|movie|song|music|weather|recipe|cook|biryani|bitcoin|crypto|stock|joke|politics|election|netflix|pubg|free fire|valorant|match score)\b|ক্রিকেট|ফুটবল|খেলা|মেসি|রোনালদো|সিনেমা|মুভি|গান|মিউজিক|আবহাওয়া|বৃষ্টি হবে|রান্না|রেসিপি|বিরিয়ানি|শেয়ার বাজার|কৌতুক|জোক|প্রেম|রাজনীতি|নির্বাচন/i;

function bigrams(str: string): Set<string> {
  const s = str.replace(/\s+/g, ' ').trim();
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}

function similarity(a: string, b: string): number {
  const ba = bigrams(a);
  const bb = bigrams(b);
  if (!ba.size || !bb.size) return 0;
  let inter = 0;
  for (const x of ba) if (bb.has(x)) inter++;
  return inter / Math.sqrt(ba.size * bb.size);
}

/**
 * Neural-style weighted semantic intent classifier (exact phrase + fuzzy bigram cosine similarity + strict off-topic guard)
 */
function classifyIntent(raw: string): { intent: IntentId | 'out_of_scope'; score: number } {
  const q = raw.toLowerCase().trim();
  if (!q) return { intent: 'out_of_scope', score: 0 };

  if (/^(hi|hello|hey|salam|assalam|হাই|হ্যালো|সালাম|আসসালাম|কেমন আছো|কি অবস্থা)\b/i.test(q) && q.length < 40) {
    return { intent: 'greeting', score: 1 };
  }
  if (/^(thanks|thank you|tnx|ধন্যবাদ|থ্যাংকস|শাবাশ|ভালো|nice|good|ok|ওকে|ঠিক আছে)\b/i.test(q) && q.length < 35) {
    return { intent: 'thanks', score: 1 };
  }

  // Hard negative scope guard: block unrelated topics unless explicitly referencing BMEPAP/Madrasah
  if (OFF_TOPIC_BLOCK.test(q) && !/bmepap|মাদ্রাসা|madrasah|দাখিল|dakhil/.test(q)) {
    return { intent: 'out_of_scope', score: 0 };
  }

  if (/^(সহজ করে|আরেকটু|বিস্তারিত|উদাহরণ|কারণ কী|কেন|আরো বলো|ওটা|সেটা|এটা|explain more|why|example|simple)/i.test(q) && q.length < 50) {
    return { intent: 'followup', score: 0.9 };
  }

  // Score every project intent using exact keyword boost + bigram cosine similarity
  const tokens = q.split(/[\s,?.!।]+/).filter((t) => t.length >= 2);
  let bestIntent: IntentId | 'out_of_scope' = 'out_of_scope';
  let bestScore = 0;

  (Object.keys(INTENT_KEYWORDS) as Array<keyof typeof INTENT_KEYWORDS>).forEach((intent) => {
    let score = 0;
    for (const kw of INTENT_KEYWORDS[intent]) {
      if (q.includes(kw)) {
        score += kw.length >= 4 ? 2.4 : 1.5;
      } else {
        for (const t of tokens) {
          if (t.length >= 3 && kw.length >= 3) {
            const sim = similarity(t, kw);
            if (sim >= 0.72) score += sim * 1.1;
          }
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIntent = intent;
    }
  });

  // Strict threshold so truly unrelated topics (weather, cricket, recipes, movies, coding homework) get politely declined
  if (bestScore < 1.35) return { intent: 'out_of_scope', score: bestScore };
  return { intent: bestIntent, score: bestScore };
}

function countBy(arr: SurveyRecord[], key: string): Array<{ name: string; value: number }> {
  const map = new Map<string, number>();
  for (const r of arr) {
    const v = r[key];
    if (Array.isArray(v)) {
      v.forEach((x) => {
        const s = String(x).trim();
        if (s) map.set(s, (map.get(s) || 0) + 1);
      });
    } else if (v !== undefined && v !== null && String(v).trim()) {
      const s = String(v).trim();
      map.set(s, (map.get(s) || 0) + 1);
    }
  }
  return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

function avgGpa(arr: SurveyRecord[]): number {
  const gs = arr.map((r) => parseNum(r.s_q6_gpa)).filter((n) => Number.isFinite(n) && n >= 0 && n <= 5);
  return gs.length ? Number((gs.reduce((a, b) => a + b, 0) / gs.length).toFixed(2)) : 0;
}

export function buildLiveContextSnapshot(records: SurveyRecord[]): string {
  const students = records.filter((r) => r.type === 'student');
  const teachers = records.filter((r) => r.type === 'teacher');
  const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
  const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
  const passTotal = pass + fail;
  const gpas = students.map((r) => parseNum(r.s_q6_gpa)).filter((n) => Number.isFinite(n) && n >= 0 && n <= 5);
  const meanGpa = gpas.length ? (gpas.reduce((a, b) => a + b, 0) / gpas.length).toFixed(2) : 'N/A';

  const sHard = countBy(students, 's_q23').slice(0, 6).map((x) => `${x.name}:${x.value}`).join(', ');
  const tWeak = countBy(teachers, 't_gh1').slice(0, 6).map((x) => `${x.name}:${x.value}`).join(', ');
  const tShort = countBy(teachers, 't_g10').slice(0, 6).map((x) => `${x.name}:${x.value}`).join(', ');
  const byDiv = countBy(records, 'division').map((x) => `${x.name}:${x.value}`).join(', ');
  const byDist = countBy(records, 'district').slice(0, 8).map((x) => `${x.name}:${x.value}`).join(', ');
  const aiUse = countBy(students, 's_q74').map((x) => `${x.name}:${x.value}`).join(', ');
  const guideDep = students.filter((r) => r.s_q18 === 'খুব বেশি' || r.s_q18 === 'মোটামুটি').length;
  const mpoYes = teachers.filter((r) => r.t_g1 === 'হ্যাঁ').length;
  const trained = teachers.filter((r) => r.t_g13 === 'হ্যাঁ').length;
  const labNo = students.filter((r) => r.s_q60_sci === 'না' || r.s_q60_sci === 'এই সুবিধা নেই').length;
  const highAtt = students.filter((r) => r.s_q19 === '৯০% বা তার বেশি').length;
  const ops = TEAM.map((m) => `${m}(S:${students.filter((r) => r.collectorMember === m).length},T:${teachers.filter((r) => r.collectorMember === m).length})`).join(', ');
  const boardTrend = DAKHIL_TREND_DATA.map((d) => `${d.year}: Madrasah=${d.madrasah}%, 11-Board=${d.allBoards}%, Tech=${d.technical}%, GPA5=${d.madrasahGpa5}`).join(' | ');

  return [
    `Total records: ${records.length} (Students: ${students.length}, Teachers: ${teachers.length}, Target: 800)`,
    `Demo rows: ${records.filter((r) => r.isDemo).length}, Real rows: ${records.filter((r) => !r.isDemo).length}`,
    `GPA mean: ${meanGpa} (n=${gpas.length}) | Pass: ${pass}, Fail: ${fail}${passTotal ? ` (${((pass / passTotal) * 100).toFixed(1)}% pass)` : ''}`,
    `Attendance >=90%: ${highAtt}/${students.length} | Guidebook dependent: ${guideDep}/${students.length} | Science lab issue: ${labNo}/${students.length}`,
    `AI usage (students): ${aiUse || 'N/A'}`,
    `Hard subjects (students): ${sHard || 'N/A'}`,
    `Teacher weakness subjects: ${tWeak || 'N/A'} | Shortage subjects: ${tShort || 'N/A'}`,
    `Teacher MPO: ${mpoYes}/${teachers.length} | Trained: ${trained}/${teachers.length}`,
    `Divisions: ${byDiv || 'N/A'} | Top districts: ${byDist || 'N/A'}`,
    `Operators: ${ops}`,
    buildSliceSummary(records),
    `Verified National Dakhil Results: ${boardTrend}`,
  ].join('\n');
}

function buildVisualForIntent(
  intent: IntentId,
  records: SurveyRecord[]
): Pick<AIInsightResponse, 'highlights' | 'chart' | 'table'> {
  const students = records.filter((r) => r.type === 'student');
  const teachers = records.filter((r) => r.type === 'teacher');

  if (intent === 'board_compare') {
    const compareRows = BOARD_COMPARISON_2025_2026.filter((b) => b.pass2026 !== null);
    return {
      highlights: [
        { label: '২০২৬ দাখিল পাস', value: '55.49%' },
        { label: '১১-বোর্ড গড়', value: '62.25%' },
        { label: 'শূন্য-পাস মাদ্রাসা', value: '226টি' },
      ],
      chart: {
        title: '২০২৪–২০২৬ বোর্ডভিত্তিক পাসের হার (%)',
        keys: [
          { key: '2024', label: '২০২৪', color: '#38BDF8' },
          { key: '2025', label: '২০২৫', color: '#2DD4BF' },
          { key: '2026', label: '২০২৬', color: '#F59E0B' },
        ],
        rows: compareRows.map((b) => ({
          name: b.board.replace(' (BMEB)', '').replace(' (BTEB)', ''),
          '2024': b.pass2024 ?? 0,
          '2025': b.pass2025,
          '2026': b.pass2026 ?? 0,
        })),
      },
      table: {
        headers: ['সাল', 'মাদ্রাসা', '১১-বোর্ড গড়', 'কারিগরি', 'GPA-5'],
        rows: DAKHIL_TREND_DATA.map((d) => [
          d.year,
          `${d.madrasah.toFixed(2)}%`,
          `${d.allBoards.toFixed(2)}%`,
          `${d.technical.toFixed(2)}%`,
          d.madrasahGpa5.toLocaleString('en-US'),
        ]),
      },
    };
  }

  if (intent === 'pass_fail' && students.length) {
    const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
    const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
    const total = pass + fail || 1;
    return {
      highlights: [
        { label: 'পাসের হার', value: `${toBnNum(((pass / total) * 100).toFixed(1))}%` },
        { label: 'ফেলের হার', value: `${toBnNum(((fail / total) * 100).toFixed(1))}%` },
        { label: 'গড় GPA', value: toBnNum(avgGpa(students).toFixed(2)) },
      ],
      chart: {
        title: 'শিক্ষার্থী পাস বনাম ফেল',
        keys: [{ key: 'value', label: 'সংখ্যা', color: '#2DD4BF' }],
        rows: [{ name: 'পাস', value: pass }, { name: 'ফেল', value: fail }],
      },
    };
  }

  if (intent === 'location' && records.length) {
    const byDiv = countBy(records, 'division');
    const byDist = countBy(records, 'district').slice(0, 8);
    return {
      highlights: [
        { label: 'শীর্ষ জেলা', value: byDist[0]?.name || '—' },
        { label: 'শীর্ষ বিভাগ', value: byDiv[0]?.name || '—' },
        { label: 'মোট ফরম', value: toBnNum(records.length) },
      ],
      chart: {
        title: byDiv.length >= 2 ? 'বিভাগভিত্তিক ফরম সংখ্যা' : 'জেলাভিত্তিক ফরম সংখ্যা',
        keys: [{ key: 'value', label: 'ফরম', color: '#38BDF8' }],
        rows: (byDiv.length >= 2 ? byDiv : byDist).map((x) => ({ name: x.name, value: x.value })),
      },
    };
  }

  if (intent === 'subjects' && records.length) {
    const sHard = countBy(students, 's_q23').slice(0, 8);
    const tWeak = countBy(teachers, 't_gh1').slice(0, 8);
    const names = [...new Set([...sHard.map((x) => x.name), ...tWeak.map((x) => x.name)])].slice(0, 8);
    return {
      highlights: [
        { label: 'কঠিন বিষয়', value: sHard[0]?.name || '—' },
        { label: 'শিক্ষক দুর্বলতা', value: tWeak[0]?.name || '—' },
      ],
      chart: {
        title: 'কঠিন বিষয় বনাম শিক্ষক দুর্বলতা',
        keys: [
          { key: 'student', label: 'শিক্ষার্থী', color: '#FB7185' },
          { key: 'teacher', label: 'শিক্ষক', color: '#F59E0B' },
        ],
        rows: names.map((n) => ({
          name: n,
          student: sHard.find((x) => x.name === n)?.value || 0,
          teacher: tWeak.find((x) => x.name === n)?.value || 0,
        })),
      },
    };
  }

  if (intent === 'operators') {
    const team = TEAM.map((m) => ({
      name: m,
      student: students.filter((r) => r.collectorMember === m).length,
      teacher: teachers.filter((r) => r.collectorMember === m).length,
    }));
    const sorted = [...team].sort((a, b) => b.student + b.teacher - (a.student + a.teacher));
    return {
      highlights: sorted.slice(0, 3).map((t) => ({ label: t.name, value: `${toBnNum(t.student + t.teacher)}টি` })),
      chart: {
        title: 'অপারেটরভিত্তিক সংগ্রহ',
        keys: [
          { key: 'student', label: 'শিক্ষার্থী', color: '#2DD4BF' },
          { key: 'teacher', label: 'শিক্ষক', color: '#F59E0B' },
        ],
        rows: team,
      },
      table: {
        headers: ['অপারেটর', 'শিক্ষার্থী', 'শিক্ষক', 'মোট'],
        rows: sorted.map((t) => [t.name, toBnNum(t.student), toBnNum(t.teacher), toBnNum(t.student + t.teacher)]),
      },
    };
  }

  if (intent === 'thematic') {
    const textItems: string[] = [];
    records.forEach((r) => {
      [r.s_q90, r.s_q92_1, r.t_dh_sug1, r.t_gh6].forEach((v) => {
        if (typeof v === 'string' && v.trim()) textItems.push(v.toLowerCase());
      });
    });
    const rows = THEMATIC_BUCKETS.map((b) => ({
      name: b.name,
      value: textItems.filter((txt) => b.keys.some((k) => txt.includes(k.toLowerCase()))).length,
    })).sort((a, b) => b.value - a.value);
    return {
      highlights: rows.slice(0, 3).map((x) => ({ label: x.name, value: `${toBnNum(x.value)}টি` })),
      chart: {
        title: 'লিখিত মতামতের থিমভিত্তিক সংখ্যা',
        keys: [{ key: 'value', label: 'উল্লেখ', color: '#2DD4BF' }],
        rows,
      },
    };
  }

  return { highlights: [] };
}

export function askLocalAI(
  question: string,
  records: SurveyRecord[],
  history: ChatTurn[] = [],
  meta?: { userName?: string; userRole?: string }
): AIInsightResponse {
  const t0 = performance.now();
  const norm = normalizeQuery(question);
  const students = records.filter((r) => r.type === 'student');
  const teachers = records.filter((r) => r.type === 'teacher');
  const demoCount = records.filter((r) => r.isDemo).length;
  const realCount = records.length - demoCount;

  if (!norm) {
    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      outOfScope: true,
      answer: 'কিছু একটা লিখে পাঠাও — আমি BMEPAP ডাটা, বোর্ড তুলনা বা প্রজেক্টের যেকোনো প্রশ্নের উত্তর দেব! 😊',
      highlights: [],
      suggestions: ['তুমি কি কি করতে পারো?', '৯ম শ্রেণির শিক্ষার্থী কতজন?', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    };
  }

  // Strict hard negative scope guard (only blocks clearly unrelated non-BMEPAP topics)
  if (isClearlyOffTopic(norm)) {
    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      outOfScope: true,
      thoughtSummary: 'প্রশ্নটি BMEPAP গবেষণা ও এর ফিচারের বাইরের হওয়ায় ভদ্রভাবে স্কোপ জানিয়ে দিলাম।',
      answer:
        'দুঃখিত, এই বিষয়টা আমার কাজের বাইরে — আমি মূলত **BMEPAP গবেষণা প্রজেক্টের** জন্যই তৈরি। 😊\n\nতুমি চাইলে আমাকে শিক্ষার্থী/শিক্ষক ডাটা, পাস-ফেল ও GPA, জেলা/বিভাগ তুলনা, মাদ্রাসা বনাম অন্যান্য বোর্ডের ফলাফল, ফরম/স্কিপ রুল, সিকিউরিটি, সিঙ্ক বা এক্সপোর্ট নিয়ে যেকোনো কিছু জিজ্ঞেস করতে পারো!',
      highlights: [],
      suggestions: ['তুমি কি কি করতে পারো?', '৯ম শ্রেণির ফেল কত?', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    };
  }

  // 1) Natural greetings, wellbeing, thanks, farewells, capabilities, roles, security, features, sync, scan, research, recommendations
  const knowledgeHit = matchConversationalOrKnowledge(norm, question, {
    total: records.length,
    students: students.length,
    teachers: teachers.length,
    demoCount,
    realCount,
    userName: meta?.userName || '',
    userRole: meta?.userRole || '',
  });
  if (knowledgeHit) {
    // Allow live-data specific queries that happened to mention "demo" / "gemini" alongside a clear count query
    const explicitDataCount = /(কতজন|কয়টা|কয়টি|কতটি|koyta|koyti|kotojon|koto)\s*(আসল|ডেমো|ফরম|রেকর্ড|শিক্ষার্থী|শিক্ষক|student|teacher|real|demo)/i.test(norm);
    if (!explicitDataCount || ['greeting', 'wellbeing', 'thanks', 'farewell', 'capabilities', 'developer'].includes(knowledgeHit.id)) {
      return {
        engine: 'local-semantic',
        elapsedMs: Math.round(performance.now() - t0),
        thoughtSummary: knowledgeHit.thoughtSummary,
        answer: knowledgeHit.answer,
        highlights: [],
        suggestions: knowledgeHit.suggestions,
      };
    }
  }

  // 2) High-level non-slice intents that deserve dedicated rich reports/charts
  const wantsBoardCompare = /(মাদ্রাসা|দাখিল|অন্যান্য|সব|১১)?\s*বোর্ড.*(তুলনা|বনাম|ফলাফল|পাস|ফেল)|\bboard\s*compar|\bdakhil\s*vs\b|২০২[২-৬].*বোর্ড|202[2-6].*board/.test(norm);
  const wantsCombinedTeacherInfra = /(সন্তুষ্টি.*mpo|mpo.*সন্তুষ্টি|mpo.*ল্যাব|সন্তুষ্টি.*ল্যাব|প্রশিক্ষণ.*ল্যাব)/.test(norm);
  const wantsFullOverview = /সারসংক্ষেপ|ঝুঁকি\s*দেখাও|\boverview\b|\bsummary\b/.test(norm) && !/শ্রেণি|জেলা|বিভাগ|মেয়ে|ছেলে|বিজ্ঞান|মানবিক|ব্যবসায়|গণিত|ইংরেজি|আরবি|কবির|আলামিন|জাহিদ|মিঠুন|নূর|মায়শা/.test(norm);
  const wantsThematic = /থিমেটিক|\bthematic\b|লিখিত\s*মতামত|মতামত\s*বিশ্লেষণ/.test(norm);

  if (!wantsBoardCompare && !wantsCombinedTeacherInfra && !wantsFullOverview && !wantsThematic) {
    // 3) Primary compositional slot-filling engine (10,000+ combinations x 249 schema fields!)
    const compResult = runCompositionalQuery(question, records, history);
    if (compResult) return compResult;
  }

  const cls = classifyIntent(question);
  let resolvedIntent: IntentId | 'out_of_scope' = wantsBoardCompare
    ? 'board_compare'
    : wantsCombinedTeacherInfra
      ? 'teacher_infra'
      : wantsFullOverview
        ? 'overview'
        : wantsThematic
          ? 'thematic'
          : cls.intent;

  // Multi-turn follow-up resolution
  if (resolvedIntent === 'followup') {
    const lastUser = [...history].reverse().find((h) => h.role === 'user')?.text || '';
    const prevComp = runCompositionalQuery(lastUser, records, []);
    if (prevComp) return { ...prevComp, thoughtSummary: `পূর্ববর্তী প্রশ্নের ধারাবাহিকতায় ("${lastUser}") বিস্তারিত হিসাব করেছি:\n${prevComp.thoughtSummary || ''}` };
    const prev = classifyIntent(lastUser);
    resolvedIntent = prev.intent !== 'out_of_scope' && prev.intent !== 'followup' ? prev.intent : 'overview';
  }

  // 4) Smart warm clarification if query looks project/education-related (NEVER harshly reject!)
  if (resolvedIntent === 'out_of_scope') {
    if (looksProjectRelated(norm)) {
      return {
        engine: 'local-semantic',
        elapsedMs: Math.round(performance.now() - t0),
        thoughtSummary: 'প্রশ্নটি BMEPAP প্রজেক্ট-সম্পর্কিত, তবে আরও নির্দিষ্ট করে বললে একদম সঠিক উত্তর দিতে পারব।',
        answer:
          `প্রশ্নটা আমি বুঝতে পেরেছি — এটি আমাদের BMEPAP প্রজেক্টের সাথেই সম্পর্কিত! তবে একটু নির্দিষ্ট করে বললে একদম সঠিক হিসাব বা ব্যাখ্যা দিতে পারব।\n\nএখন ডাটাবেজে মোট **${toBnNum(records.length)}টি ফরম** আছে (**${toBnNum(students.length)} শিক্ষার্থী**, **${toBnNum(teachers.length)} শিক্ষক**)। তুমি কি এর মধ্য থেকে কোনো নির্দিষ্ট **শ্রেণি/বিভাগ/জেলা/বিষয়** জানতে চাও, নাকি কোনো **ফিচার/রোল/সিকিউরিটি** সম্পর্কে?`,
        highlights: [
          { label: 'মোট ফরম', value: `${toBnNum(records.length)}টি` },
          { label: 'শিক্ষার্থী', value: `${toBnNum(students.length)} জন` },
          { label: 'শিক্ষক', value: `${toBnNum(teachers.length)} জন` },
        ],
        suggestions: ['আমাদের লাইভ ডাটার সারসংক্ষেপ দাও', 'এই ওয়েবসাইটে কী কী ফিচার আছে?', 'রোল ও পারমিশন সিস্টেম বলো'],
      };
    }

    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      outOfScope: true,
      thoughtSummary: 'প্রশ্নটি BMEPAP গবেষণা ও এর ফিচারের বাইরের হওয়ায় ভদ্রভাবে স্কোপ জানিয়ে দিলাম।',
      answer:
        'দুঃখিত, আমি মূলত **BMEPAP গবেষণা প্রজেক্টের** ভেতরের বিষয়গুলো নিয়েই সাহায্য করতে পারি — তাই এই প্রশ্নের সরাসরি উত্তর দিতে পারছি না। 😊\n\nতুমি আমাকে যেকোনো শিক্ষার্থী/শিক্ষক ডাটা, পাস-ফেল ও GPA, জেলা/বিভাগ তুলনা, মাদ্রাসা বনাম অন্যান্য বোর্ডের ফলাফল, সিকিউরিটি, রোল, সিঙ্ক বা এক্সপোর্ট নিয়ে জিজ্ঞেস করতে পারো!',
      highlights: [],
      suggestions: ['তুমি কি কি করতে পারো?', '৯ম শ্রেণির শিক্ষার্থী কতজন?', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    };
  }

  const visual = buildVisualForIntent(resolvedIntent, records);
  const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
  const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
  const passTotal = pass + fail;
  const passPct = passTotal ? ((pass / passTotal) * 100).toFixed(1) : '—';
  const guideDep = students.filter((r) => r.s_q18 === 'খুব বেশি' || r.s_q18 === 'মোটামুটি').length;
  const labNo = students.filter((r) => r.s_q60_sci === 'না' || r.s_q60_sci === 'এই সুবিধা নেই').length;
  const mpoYes = teachers.filter((r) => r.t_g1 === 'হ্যাঁ').length;
  const trained = teachers.filter((r) => r.t_g13 === 'হ্যাঁ').length;
  const sHardTop = countBy(students, 's_q23')[0];
  const divTop = countBy(records, 'division')[0];
  const distTop = countBy(records, 'district')[0];

  const responses: Record<string, { thought: string; answer: string; suggestions: string[] }> = {
    project_info: {
      thought: 'প্রজেক্টের আপডেটেড কাঠামো, ৫-স্তরের RBAC, সিরিয়াল রেঞ্জ ও ২৪৯টি প্রশ্ন ফিল্ডের তথ্য সাজিয়েছি।',
      answer: `**BMEPAP** হলো বাংলাদেশ দাখিল মাদ্রাসা শিক্ষার ফলাফল অবনতির কারণ নির্ণয়ের একটি পূর্ণাঙ্গ গবেষণা পোর্টাল।\n\n• **প্রশ্নপত্র:** শিক্ষার্থীর ১০৮টি ফিল্ড (৯২ প্রশ্ন) ও শিক্ষকের ১৪১টি ফিল্ড — মোট **২৪৯টি ফিল্ড**।\n• **লক্ষ্যমাত্রা ও টিম:** ৮০০ ফরম, ৬ জন অপারেটর (**S/T 1000–6999** অটো-সিরিয়াল লকড)।\n• **৫-স্তরের RBAC:** Visitor (ডিফল্ট, নামবিহীন), Operator, Admin (রোল/Apps Script লকড), **Executive ও Supervisor** (ফুল অ্যাক্সেস)।\n• **বিশ্লেষণ:** ৫০টি ডিফল্ট চার্ট, প্রশ্নভিত্তিক বিশ্লেষণ, ক্রস-ট্যাব (Mean/SD/IQR), থিমেটিক কোডিং ও **Gemini-স্টাইল AI Studio**।`,
      suggestions: ['রোল ও পারমিশন সিস্টেম বলো', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা', 'সিকিউরিটি কী কী আছে?'],
    },
    sync_export: {
      thought: 'Google Sheets v6.5.0 অটো-সিঙ্ক, Excel/CSV/JSON এক্সপোর্ট ও AI স্ক্যানের মূল নিয়মগুলো গুছিয়েছি।',
      answer: `ডাটা সিঙ্ক ও এক্সপোর্ট এখন আরও নিরাপদ ও সহজ:\n\n• **অটো-সিঙ্ক (\`Code.gs v6.5.0\`):** URL, TOKEN ও অটো-সিঙ্ক শুধু **Executive / Supervisor** বদলাতে পারবেন; সকল Admin-এর জন্য প্রতি ১০ সেকেন্ডে অটো-সিঙ্ক চালু থাকে।\n• **এক্সপোর্ট:** \`/app/records\` বা \`/app/sync\` থেকে Admin/Supervisor/Executive সরাসরি **Excel (.xlsx)**, **সমন্বিত Excel**, **CSV** ও **JSON** নামাতে পারেন (প্রতিটি ডাউনলোড \`DATA_EXPORT\` অডিট লগে থাকে)।\n• **ফরম এন্ট্রি:** প্রতিষ্ঠান কোডে ডিফল্ট \`DM-\` থাকে, আর সাবমিটের পর পুরো ফরম অটো-রিসেট হয়ে পরের সিরিয়াল নিয়ে নেয়।`,
      suggestions: ['Code.gs v6.5.0 কীভাবে আপডেট করব?', 'সিকিউরিটি কী কী আছে?', 'আমাদের লাইভ ডাটার সারসংক্ষেপ দাও'],
    },
    board_compare: {
      thought: '২০২২–২০২৬ সালের প্রকাশিত শিক্ষা বোর্ড রেজাল্টের সাথে মাদ্রাসা (দাখিল) বোর্ডের তুলনা করেছি।',
      answer: `প্রকাশিত জাতীয় ফলাফল অনুযায়ী ২০২২ সালে দাখিল পাসের হার ছিল **৮২.২২%**, যা ২০২৬ সালে কমে **৫৫.৪৯%**-এ নেমে এসেছে (**−২৬.৭৩ পয়েন্ট** পতন, ২৩ বছরের সর্বনিম্ন)।\n\n২০২৬ সালে ১১টি বোর্ডের গড় ছিল **৬২.২৫%**, কারিগরি **৫৮.২০%** এবং ঢাকা বোর্ড **৭১.৬৩%**। উদ্বেগের বিষয় হলো **২২৬টি মাদ্রাসায় একজনও পাস করেনি**।`,
      suggestions: ['আমাদের লাইভ জরিপে পাস ও ফেলের হার কত?', 'কোন শ্রেণিতে ফেল সবচেয়ে বেশি?', 'উন্নতির জন্য কী কী সুপারিশ?'],
    },
    pass_fail: {
      thought: `লাইভ ${toBnNum(students.length)} জন শিক্ষার্থীর ফলাফল ফিল্ড বিশ্লেষণ করেছি।`,
      answer: passTotal
        ? `আমাদের লাইভ জরিপে **${toBnNum(passTotal)} জন** শিক্ষার্থীর ফলাফল রয়েছে — এর মধ্যে **পাসের হার ${toBnNum(passPct)}%** (পাস ${toBnNum(pass)} জন, ফেল ${toBnNum(fail)} জন) এবং গড় GPA **${toBnNum(avgGpa(students).toFixed(2))}**।`
        : 'এখনো কোনো শিক্ষার্থীর পাস/ফেল ফলাফল জমা পড়েনি।',
      suggestions: ['৯ম শ্রেণির ফেল কত?', 'কোন শ্রেণিতে ফেল সবচেয়ে বেশি?', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    },
    location: {
      thought: 'বিভাগ ও জেলা অনুযায়ী লাইভ রেকর্ডের বণ্টন হিসাব করেছি।',
      answer: distTop
        ? `মোট **${toBnNum(records.length)}টি** রেকর্ডের মধ্যে সবচেয়ে বেশি তথ্য এসেছে **${distTop.name}** জেলা (${toBnNum(distTop.value)}টি) ও **${divTop?.name || '—'}** বিভাগ (${toBnNum(divTop?.value || 0)}টি) থেকে।`
        : 'এখনো জেলা/বিভাগভিত্তিক ডাটা জমা পড়েনি।',
      suggestions: ['কোন বিভাগে কতটি ফরম?', 'আমাদের লাইভ ডাটার সারসংক্ষেপ দাও', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    },
    subjects: {
      thought: 'শিক্ষার্থীর কঠিন বিষয় ও শিক্ষকের দুর্বলতা/সংকট ফিল্ডগুলো মিলিয়ে দেখেছি।',
      answer: sHardTop
        ? `শিক্ষার্থীদের কাছে সবচেয়ে কঠিন মনে হচ্ছে **${sHardTop.name}** (${toBnNum(sHardTop.value)} জন)। নিচে শিক্ষার্থী ও শিক্ষকের মতামতের সরাসরি তুলনা দেওয়া হলো।`
        : 'এখনো বিষয়ভিত্তিক কোনো উত্তর জমা পড়েনি।',
      suggestions: ['গণিতে ফেল কয়জন?', 'ইংরেজিতে শিক্ষক সংকট কতজন?', 'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট'],
    },
    teacher_infra: {
      thought: 'শিক্ষক MPO, প্রশিক্ষণ ও বিজ্ঞানাগার সুবিধার লাইভ সংখ্যা যাচাই করেছি।',
      answer: `আমাদের লাইভ ডাটায় **${toBnNum(teachers.length)} জন** শিক্ষকের মধ্যে **${toBnNum(mpoYes)} জন** MPO-ভুক্ত এবং **${toBnNum(trained)} জন** প্রশিক্ষণপ্রাপ্ত। শিক্ষার্থীর মধ্যে **${toBnNum(labNo)} জন** বিজ্ঞানাগার না থাকা বা অকার্যকর হওয়ার কথা জানিয়েছে।`,
      suggestions: ['MPO ভুক্ত শিক্ষক কতজন?', 'বিজ্ঞানাগার না থাকা শিক্ষার্থীর পাসের হার কত?', 'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী?'],
    },
    operators: {
      thought: '৬ জন অপারেটরের শিক্ষার্থী ও শিক্ষক ফরম সংখ্যা গণনা করে টার্গেট ৮০০-এর সাথে মিলিয়েছি।',
      answer: `মোট লক্ষ্যমাত্রা **৮০০**-এর বিপরীতে এখন পর্যন্ত **${toBnNum(records.length)}টি** ফরম (**${toBnNum(((records.length / 800) * 100).toFixed(1))}%**) সংগৃহীত হয়েছে। নিচে অপারেটরভিত্তিক তুলনা ও টেবিল দেওয়া হলো।`,
      suggestions: ['কবিরের কয়টি ফরম আছে?', 'আলামিনের শিক্ষক ফরম কয়টি?', 'সিরিয়াল নম্বর রেঞ্জগুলো কী?'],
    },
    thematic: {
      thought: 'সব লিখিত মতামত ও পরামর্শ স্ক্যান করে থিম অনুযায়ী গণনা করেছি।',
      answer: 'শিক্ষার্থী ও শিক্ষকদের ওপেন-এন্ডেড লিখিত মতামতগুলোকে থিম বাকেটে সাজিয়ে নিচে দেখানো হলো। আরও বিস্তারিত দেখতে `/app/thematic` পেজে যেতে পারো।',
      suggestions: ['উন্নতির জন্য কী কী সুপারিশ?', 'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    },
    mobile_ai_guide: {
      thought: 'মোবাইল ব্যবহার, গাইড বই নির্ভরতা ও AI ব্যবহারের হার বিশ্লেষণ করেছি।',
      answer: `জরিপে **${toBnNum(guideDep)} জন** শিক্ষার্থী গাইড/নোট বইয়ের ওপর নির্ভরশীল এবং গড় GPA **${toBnNum(avgGpa(students).toFixed(2))}**। AI ব্যবহারের হার ও উপস্থিতির সাথে GPA সম্পর্ক দেখতে ড্যাশবোর্ডে বিস্তারিত চার্ট রয়েছে।`,
      suggestions: ['গাইড বই নির্ভরতা কত?', '৯ম শ্রেণির শিক্ষার্থী কতজন?', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    },
    overview: {
      thought: `মোট ${toBnNum(records.length)}টি লাইভ রেকর্ড স্ক্যান করে ফলাফল, ঝুঁকি ও অবকাঠামোর সারসংক্ষেপ তৈরি করেছি।`,
      answer: `এখন আমাদের ডাটাবেজে মোট **${toBnNum(records.length)}টি** ফরম রয়েছে (**${toBnNum(students.length)} শিক্ষার্থী**, **${toBnNum(teachers.length)} শিক্ষক**)।\n\n• **গড় GPA:** **${toBnNum(avgGpa(students).toFixed(2))}**${passTotal ? ` | **পাসের হার:** **${toBnNum(passPct)}%**` : ''}\n• **মূল ঝুঁকি:** গাইড বই নির্ভর **${toBnNum(guideDep)} জন**, বিজ্ঞানাগার সংকট **${toBnNum(labNo)} জন**${sHardTop ? `, শীর্ষ কঠিন বিষয় **${sHardTop.name}**` : ''}।\n• **শিক্ষক অবস্থা:** MPO-ভুক্ত **${toBnNum(mpoYes)}/${toBnNum(teachers.length)}**, প্রশিক্ষণপ্রাপ্ত **${toBnNum(trained)}/${toBnNum(teachers.length)}**।`,
      suggestions: ['৯ম শ্রেণির ফেল কত?', 'কোন শ্রেণিতে ফেল সবচেয়ে বেশি?', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    },
  };

  const chosen = responses[resolvedIntent] || responses.overview;
  return {
    engine: 'local-semantic',
    elapsedMs: Math.round(performance.now() - t0),
    thoughtSummary: chosen.thought,
    answer: chosen.answer,
    highlights: visual.highlights,
    chart: visual.chart,
    table: visual.table,
    suggestions: chosen.suggestions,
  };
}

/**
 * Primary fast hybrid conversational engine:
 * 1) Computes exact live filtered numbers & charts via compositional queryEngine (zero hallucinations!)
 * 2) Calls Gemini backend (`Code.gs v6.5.0`, action:'chat') whenever connected for true natural conversation
 * 3) Falls back seamlessly to our upgraded human-centric knowledge + compositional engine when offline/local
 */
export async function askHybridAI(params: {
  question: string;
  records: SurveyRecord[];
  history: ChatTurn[];
  syncConfig: SyncConfig;
  deepThink: boolean;
  userName?: string;
  userRole?: string;
  signal?: AbortSignal;
}): Promise<AIInsightResponse> {
  const { question, records, history, syncConfig, deepThink, userName, userRole, signal } = params;
  const local = askLocalAI(question, records, history, { userName, userRole });

  const hasEndpoint = Boolean(syncConfig.gsheetUrl && syncConfig.gsheetToken);
  if (hasEndpoint && navigator.onLine) {
    try {
      const t0 = performance.now();
      // Only attach ground-truth data line when local engine actually computed live metrics (never inject refusal bias into Gemini!)
      const hasComputedData = !local.outOfScope && (local.highlights.length > 0 || Boolean(local.chart) || Boolean(local.table));
      const verifiedLine = hasComputedData
        ? `\n[EXACT COMPUTED ANSWER FOR THIS QUERY — PRESENT WARMLY, DO NOT CONTRADICT THESE NUMBERS]:\n${local.answer.replace(/\*\*/g, '')}${local.thoughtSummary ? `\n(${local.thoughtSummary})` : ''}`
        : '';
      const userLine = userName ? `\nActive User: ${userName}${userRole ? ` (${userRole})` : ''}` : '';

      const res = await callSheetsApi(
        syncConfig,
        {
          action: 'chat',
          message: question,
          deepThink,
          contextSummary: buildLiveContextSnapshot(records) + userLine + verifiedLine,
          history: history.slice(-14),
        },
        deepThink ? 55000 : 30000,
        signal
      );
      if (res.reply) {
        const inScope = res.inScope !== false;
        return {
          engine: 'gemini-live',
          model: res.model || 'gemini',
          elapsedMs: res.elapsedMs || Math.round(performance.now() - t0),
          thoughtSummary: res.thoughtSummary || local.thoughtSummary || undefined,
          outOfScope: !inScope,
          answer: res.reply,
          highlights: inScope ? local.highlights : [],
          chart: inScope ? local.chart : undefined,
          table: inScope ? local.table : undefined,
          suggestions: res.suggestions?.length ? res.suggestions : local.suggestions,
        };
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      const isOldScript = err instanceof Error && /অজানা action/i.test(err.message);
      return {
        ...local,
        fallbackNote:
          isOldScript && !local.outOfScope
            ? 'আরও স্বাভাবিক Gemini Live উত্তরের জন্য Apps Script-এ Code.gs v6.5.0 আপডেট করো।'
            : undefined,
      };
    }
  }

  await new Promise((r) => setTimeout(r, deepThink ? 380 : 180));
  return local;
}


