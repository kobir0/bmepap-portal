import type { SurveyRecord } from '../types';
import { parseNum, TEAM, THEMATIC_BUCKETS, toBnNum } from '../data/constants';
import { BOARD_COMPARISON_2025_2026, DAKHIL_TREND_DATA } from '../data/bmebStats';

export interface AIChartSpec {
  title: string;
  keys: Array<{ key: string; label: string; color: string }>;
  rows: Array<Record<string, string | number>>;
}

export interface AITableSpec {
  headers: string[];
  rows: string[][];
}

export interface AIInsightResponse {
  answer: string;
  highlights: Array<{ label: string; value: string }>;
  chart?: AIChartSpec;
  table?: AITableSpec;
  suggestions: string[];
  outOfScope?: boolean;
}

export const QUICK_AI_PROMPTS = [
  'বর্তমান গবেষণার সম্পূর্ণ সারসংক্ষেপ দেখাও',
  'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
  'পাস ও ফেলের হার ও জেলাভিত্তিক অবস্থা কী?',
  'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী কী?',
  'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট বিশ্লেষণ করো',
  'কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?',
];

const OUT_OF_SCOPE_REPLY: AIInsightResponse = {
  answer:
    'দুঃখিত, আমি শুধুমাত্র BMEPAP (বাংলাদেশ দাখিল মাদ্রাসা শিক্ষা গবেষণা) প্রজেক্টের মধ্যেই সীমাবদ্ধ। এই প্রজেক্টের ডাটা, শিক্ষার্থী-শিক্ষক জরিপ, বিভাগ/জেলা/লোকেশন তুলনা, মাদ্রাসা বনাম অন্যান্য শিক্ষা বোর্ডের ফলাফল বা রিপোর্ট সংক্রান্ত যেকোনো প্রশ্ন করুন — আমি চার্ট ও বিশ্লেষণসহ উত্তর দেব।',
  highlights: [
    { label: 'সহায়তার ক্ষেত্র', value: 'BMEPAP জরিপ' },
    { label: 'বোর্ড তুলনা', value: '২০২২–২০২৬' },
    { label: 'ফিল্ড স্কোপ', value: '২৪৯টি ফিল্ড' },
  ],
  suggestions: [
    'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
    'পাস ও ফেলের হার কত?',
    'কোন জেলায় সবচেয়ে বেশি ফরম জমা হয়েছে?',
    'BMEPAP প্রজেক্ট সম্পর্কে বিস্তারিত বলো',
  ],
  outOfScope: true,
};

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

const OBVIOUS_OFF_TOPIC =
  /রান্না|রেসিপি|বিরিয়ানি|ভাত|ক্রিকেট|ফুটবল|খেলা|মেসি|রোনালদো|সিনেমা|মুভি|গান|মিউজিক|আবহাওয়া|বৃষ্টি হবে|weather|recipe|cook|cricket|football|movie|song|music|bitcoin|crypto|stock|শেয়ার বাজার|জোক|কৌতুক|joke|গল্প|love|প্রেম|রাজনীতি|নির্বাচন|politics|code in python|write a poem|কবিতা/i;

const IN_SCOPE_HINTS =
  /bmepap|মাদ্রাসা|দাখিল|বোর্ড|board|ssc|technical|কারিগরি|ঢাকা|রাজশাহী|যশোর|কুমিল্লা|বরিশাল|চট্টগ্রাম|সিলেট|দিনাজপুর|ময়মনসিংহ|বিভাগ|জেলা|এলাকা|লোকেশন|শহর|গ্রাম|চর|হাওর|district|division|location|area|শিক্ষার্থী|শিক্ষক|student|teacher|ফরম|form|ডাটা|তথ্য|রেকর্ড|data|record|সারসংক্ষেপ|রিপোর্ট|summary|report|overview|পাস|ফেল|pass|fail|gpa|জিপিএ|ফলাফল|result|বিষয়|কঠিন|দুর্বল|সংকট|subject|weak|math|গণিত|ইংরেজি|english|আরবি|ai|এআই|মোবাইল|phone|mobile|গাইড|guide|নোট|note|উপস্থিতি|attendance|আয়|income|অভিভাবক|বাবা|মা|শিক্ষা|parent|ল্যাব|lab|কম্পিউটার|লাইব্রেরি|বিজ্ঞানাগার|অবকাঠামো|infrastructure|mpo|এমপিও|প্রশিক্ষণ|training|সন্তুষ্টি|satisfaction|বেতন|salary|অপারেটর|মেম্বার|টিম|team|operator|alamin|kobir|jahid|mithun|nur jahan|maiesha|টার্গেট|লক্ষ্য|target|সিরিয়াল|serial|সিঙ্ক|sync|এক্সপোর্ট|export|excel|csv|json|থিমেটিক|মতামত|পরামর্শ|theme|feedback|প্রজেক্ট|project|গবেষণা|research|পদ্ধতি|methodology|উদ্দেশ্য|objective|হেল্প|help|কীভাবে|how/i;

export function askLocalAI(question: string, records: SurveyRecord[]): AIInsightResponse {
  const raw = question.trim();
  const q = raw.toLowerCase();

  const students = records.filter((r) => r.type === 'student');
  const teachers = records.filter((r) => r.type === 'teacher');

  // Greeting
  if (/^(hi|hello|hey|salam|assalam|হাই|হ্যালো|সালাম|আসসালাম|কেমন আছো|কি অবস্থা)\b/i.test(q) && q.length < 36) {
    return {
      answer: `আসসালামু আলাইকুম! আমি BMEPAP Research Assistant। বর্তমানে আপনার ডাটাবেজে মোট ${toBnNum(records.length)}টি ফরম আছে (শিক্ষার্থী ${toBnNum(students.length)}, শিক্ষক ${toBnNum(teachers.length)})। ফলাফল, জেলা/বিভাগ, মাদ্রাসা বনাম অন্যান্য বোর্ডের তুলনা বা প্রজেক্টের যেকোনো বিশ্লেষণ জানতে প্রশ্ন করুন।`,
      highlights: [
        { label: 'মোট ফরম', value: toBnNum(records.length) },
        { label: 'শিক্ষার্থী', value: toBnNum(students.length) },
        { label: 'শিক্ষক', value: toBnNum(teachers.length) },
      ],
      suggestions: [
        'বর্তমান গবেষণার সম্পূর্ণ সারসংক্ষেপ দেখাও',
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
        'পাস ও ফেলের হার কত?',
        'কোন জেলায় সবচেয়ে বেশি ফরম জমা হয়েছে?',
      ],
    };
  }

  // Strict Project-Scope Guardrail
  if (!raw || OBVIOUS_OFF_TOPIC.test(q) || !IN_SCOPE_HINTS.test(q)) {
    return OUT_OF_SCOPE_REPLY;
  }

  // 1. Project info / guide / methodology
  if (/প্রজেক্ট|project|গবেষণা সম্পর্কে|পদ্ধতি|methodology|উদ্দেশ্য|objective|bmepap কি|কীভাবে কাজ|help|হেল্প/.test(q)) {
    return {
      answer:
        'BMEPAP (Bangladesh Madrasah Education Board Poor Academic Performance Research) হলো দাখিল মাদ্রাসার শিক্ষার্থীদের ফলাফল অবনতির কারণ নির্ণয়ের একটি জাতীয় গবেষণা পোর্টাল। এতে ৮ বিভাগ ও ৬৪ জেলার লক্ষ্যমাত্রা ৮০০ ফরম, শিক্ষার্থীর ১০৮টি ফিল্ড (৯২ প্রশ্ন), শিক্ষকের ১৪১টি ফিল্ড, ৬ জন অপারেটরের আলাদা সিরিয়াল রেঞ্জ (S/T 1000–6999), ৫০টি বার চার্ট, ক্রস-ট্যাব, থিমেটিক কোডিং, Google Sheets অটো-সিঙ্ক ও Excel/CSV/JSON এক্সপোর্ট যুক্ত আছে।',
      highlights: [
        { label: 'মোট প্রশ্ন ফিল্ড', value: '২৪৯টি' },
        { label: 'ডিফল্ট টার্গেট', value: '৮০০ ফরম' },
        { label: 'ডিফল্ট বার চার্ট', value: '৫০টি' },
      ],
      table: {
        headers: ['অপারেটর', 'S-সিরিয়াল রেঞ্জ', 'T-সিরিয়াল রেঞ্জ'],
        rows: [
          ['Alamin', 'S-1000–S-1999', 'T-1000–T-1999'],
          ['Kobir', 'S-2000–S-2999', 'T-2000–T-2999'],
          ['Jahid', 'S-3000–S-3999', 'T-3000–T-3999'],
          ['Mithun', 'S-4000–S-4999', 'T-4000–T-4999'],
          ['Nur Jahan', 'S-5000–S-5999', 'T-5000–T-5999'],
          ['Maiesha', 'S-6000–S-6999', 'T-6000–T-6999'],
        ],
      },
      suggestions: [
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
        'বর্তমান গবেষণার সম্পূর্ণ সারসংক্ষেপ দেখাও',
        'কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?',
        'থিমেটিক মতামত বিশ্লেষণ দেখাও',
      ],
    };
  }

  // 2. Madrasah Board vs Other Boards (2022–2026 verified stats)
  if (/বোর্ড|board|ssc|কারিগরি|technical|২০২৬|২০২৫|২০২৪|২০২৩|২০২২|2026|2025|2024|অন্যান্য বোর্ড|বোর্ডের তুলনা|ঢাকা.*মাদ্রাসা|মাদ্রাসা.*অন্যান্য/.test(q)) {
    const compareRows = BOARD_COMPARISON_2025_2026.filter((b) => b.pass2026 !== null);
    return {
      answer:
        'বাংলাদেশ শিক্ষা বোর্ডের প্রকাশিত ফলাফল অনুযায়ী ২০২২ সালে দাখিল পাসের হার ছিল ৮২.২২%, যা ২০২৬ সালে কমে ৫৫.৪৯%-এ নেমে এসেছে (২৩ বছরের সর্বনিম্ন, −২৬.৭৩ পয়েন্ট পতন)। ২০২৬ সালে ১১টি বোর্ডের গড় পাসের হার ছিল ৬২.২৫%, কারিগরি বোর্ডে ৫৮.২০%, এবং ঢাকা বোর্ডে ৭১.৬৩%।',
      highlights: [
        { label: '২০২৬ দাখিল পাস', value: '55.49%' },
        { label: '২০২৬ ১১-বোর্ড গড়', value: '62.25%' },
        { label: '২০২৬ শূন্য-পাস মাদ্রাসা', value: '226টি' },
      ],
      chart: {
        title: '২০২৪–২০২৬ বোর্ডভিত্তিক পাসের হার তুলনা (%)',
        keys: [
          { key: '2024', label: '২০২৪ (%)', color: '#38BDF8' },
          { key: '2025', label: '২০২৫ (%)', color: '#2DD4BF' },
          { key: '2026', label: '২০২৬ (%)', color: '#F59E0B' },
        ],
        rows: compareRows.map((b) => ({
          name: b.board.replace(' (BMEB)', '').replace(' (BTEB)', ''),
          '2024': b.pass2024 ?? 0,
          '2025': b.pass2025,
          '2026': b.pass2026 ?? 0,
        })),
      },
      table: {
        headers: ['সাল', 'মাদ্রাসা (দাখিল)', '১১-বোর্ড গড়', 'কারিগরি', 'দাখিল GPA-5'],
        rows: DAKHIL_TREND_DATA.map((d) => [
          d.year,
          `${d.madrasah.toFixed(2)}%`,
          `${d.allBoards.toFixed(2)}%`,
          `${d.technical.toFixed(2)}%`,
          d.madrasahGpa5.toLocaleString('en-US'),
        ]),
      },
      suggestions: [
        'আমাদের জরিপে পাস ও ফেলের হার কত?',
        'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী কী?',
        'কোন জেলায় সবচেয়ে বেশি ফরম জমা হয়েছে?',
        'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট বিশ্লেষণ করো',
      ],
    };
  }

  // 3. Pass / Fail Analysis
  if (/পাস|ফেল|pass|fail|ফলাফল|result/.test(q)) {
    const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
    const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
    const total = pass + fail || 1;
    const passPct = ((pass / total) * 100).toFixed(1);
    const failPct = ((fail / total) * 100).toFixed(1);
    return {
      answer: `আমাদের লাইভ জরিপে ${toBnNum(pass + fail)} জন শিক্ষার্থীর ফলাফলের ভিত্তিতে পাসের হার ${toBnNum(passPct)}% (${toBnNum(pass)} জন) এবং ফেলের হার ${toBnNum(failPct)}% (${toBnNum(fail)} জন)। তুলনামূলকভাবে ২০২৬ সালে জাতীয় দাখিল পাসের হার ছিল ৫৫.৪৯%।`,
      highlights: [
        { label: 'জরিপ পাস হার', value: `${toBnNum(passPct)}%` },
        { label: 'জরিপ ফেল হার', value: `${toBnNum(failPct)}%` },
        { label: 'গড় GPA', value: toBnNum(avgGpa(students).toFixed(2)) },
      ],
      chart: {
        title: 'শিক্ষার্থী পাস বনাম ফেল সংখ্যা',
        keys: [{ key: 'value', label: 'শিক্ষার্থী সংখ্যা', color: '#2DD4BF' }],
        rows: [
          { name: 'পাস', value: pass },
          { name: 'ফেল', value: fail },
        ],
      },
      suggestions: [
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
        'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী কী?',
        'উপস্থিতি ও মোবাইল ব্যবহারের সাথে GPA তুলনা',
        'জেলাভিত্তিক ফরমের সংখ্যা দেখাও',
      ],
    };
  }

  // 4. Division / District / Area location comparison
  if (/জেলা|বিভাগ|এলাকা|লোকেশন|শহর|গ্রাম|চর|হাওর|district|division|location|area|ঢাকা|রাজশাহী|যশোর|কুমিল্লা|বরিশাল|চট্টগ্রাম|সিলেট|দিনাজপুর|ময়মনসিংহ/.test(q)) {
    const byDiv = countBy(records, 'division');
    const byDist = countBy(records, 'district').slice(0, 8);
    const byArea = countBy(students, 's_q5');
    const divRows = byDiv.map((d) => {
      const ds = students.filter((r) => r.division === d.name);
      const dt = teachers.filter((r) => r.division === d.name);
      return [d.name, toBnNum(ds.length), toBnNum(dt.length), toBnNum(avgGpa(ds).toFixed(2))];
    });
    return {
      answer: byDist.length
        ? `মোট ${toBnNum(records.length)}টি রেকর্ডের মধ্যে সবচেয়ে বেশি ডাটা এসেছে "${byDist[0].name}" জেলা (${toBnNum(byDist[0].value)}টি) ও "${byDiv[0]?.name || '—'}" বিভাগ (${toBnNum(byDiv[0]?.value || 0)}টি) থেকে।`
        : 'এখনো কোনো জেলা বা বিভাগভিত্তিক ডাটা জমা পড়েনি।',
      highlights: [
        { label: 'শীর্ষ জেলা', value: byDist[0]?.name || '—' },
        { label: 'শীর্ষ বিভাগ', value: byDiv[0]?.name || '—' },
        { label: 'মোট জেলা কভার্ড', value: toBnNum(new Set(records.map((r) => r.district).filter(Boolean)).size) },
      ],
      chart: {
        title: byDiv.length >= 2 ? 'বিভাগভিত্তিক মোট ফরম সংখ্যা' : 'জেলাভিত্তিক মোট ফরম সংখ্যা',
        keys: [{ key: 'value', label: 'ফরম সংখ্যা', color: '#38BDF8' }],
        rows: (byDiv.length >= 2 ? byDiv : byDist).map((x) => ({ name: x.name, value: x.value })),
      },
      table: divRows.length
        ? { headers: ['বিভাগ', 'শিক্ষার্থী', 'শিক্ষক', 'গড় GPA'], rows: divRows }
        : byArea.length
          ? { headers: ['এলাকা', 'শিক্ষার্থী সংখ্যা'], rows: byArea.map((a) => [a.name, toBnNum(a.value)]) }
          : undefined,
      suggestions: [
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
        'পাস ও ফেলের হার কত?',
        'কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?',
        'শিক্ষার্থীদের গড় GPA ও AI ব্যবহারের অবস্থা কী?',
      ],
    };
  }

  // 5. Hard subjects / teacher weakness / shortage
  if (/বিষয়|কঠিন|দুর্বল|সংকট|subject|weak|math|গণিত|ইংরেজি|english|আরবি/.test(q)) {
    const sHard = countBy(students, 's_q23').slice(0, 8);
    const tWeak = countBy(teachers, 't_gh1').slice(0, 8);
    const tShort = countBy(teachers, 't_g10').slice(0, 8);
    const allNames = [...new Set([...sHard.map((x) => x.name), ...tWeak.map((x) => x.name)])].slice(0, 8);
    return {
      answer: sHard.length
        ? `শিক্ষার্থীদের কাছে সবচেয়ে কঠিন বিষয় হলো "${sHard[0].name}" (${toBnNum(sHard[0].value)} জন)। শিক্ষকদের চোখে দুর্বলতার শীর্ষে: "${tWeak[0]?.name || '—'}" এবং শিক্ষক সংকটের শীর্ষে: "${tShort[0]?.name || '—'}"।`
        : 'বিষয়ভিত্তিক ডাটা এখনো পাওয়া যায়নি।',
      highlights: [
        { label: 'সবচেয়ে কঠিন (শিক্ষার্থী)', value: sHard[0]?.name || '—' },
        { label: 'দুর্বল বিষয় (শিক্ষক)', value: tWeak[0]?.name || '—' },
        { label: 'শিক্ষক সংকট', value: tShort[0]?.name || '—' },
      ],
      chart: {
        title: 'বিষয়ভিত্তিক কঠিনতা বনাম শিক্ষক দুর্বলতা (সংখ্যা)',
        keys: [
          { key: 'student', label: 'শিক্ষার্থী কঠিন', color: '#FB7185' },
          { key: 'teacher', label: 'শিক্ষক দুর্বলতা', color: '#F59E0B' },
        ],
        rows: allNames.map((n) => ({
          name: n,
          student: sHard.find((x) => x.name === n)?.value || 0,
          teacher: tWeak.find((x) => x.name === n)?.value || 0,
        })),
      },
      suggestions: [
        'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট বিশ্লেষণ করো',
        'পাস ও ফেলের হার কত?',
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
        'থিমেটিক মতামত বিশ্লেষণ দেখাও',
      ],
    };
  }

  // 6. Teacher MPO, training, satisfaction & labs
  if (/শিক্ষক|সন্তুষ্টি|mpo|এমপিও|প্রশিক্ষণ|training|ল্যাব|lab|অবকাঠামো|বিজ্ঞানাগার|কম্পিউটার|লাইব্রেরি|teacher/.test(q)) {
    const sat = countBy(teachers, 't_g21');
    const mpoYes = teachers.filter((r) => r.t_g1 === 'হ্যাঁ').length;
    const trained = teachers.filter((r) => r.t_g13 === 'হ্যাঁ').length;
    const labNo = students.filter((r) => r.s_q60_sci === 'না' || r.s_q60_sci === 'এই সুবিধা নেই').length;
    return {
      answer: `মোট ${toBnNum(teachers.length)} জন শিক্ষকের মধ্যে ${toBnNum(mpoYes)} জন MPO-ভুক্ত ও ${toBnNum(trained)} জন প্রশিক্ষণপ্রাপ্ত। পেশাগত সন্তুষ্টিতে শীর্ষে "${sat[0]?.name || '—'}"। বিজ্ঞানাগার নেই বা অকার্যকর এমন শিক্ষার্থী ${toBnNum(labNo)} জন।`,
      highlights: [
        { label: 'MPO-ভুক্ত শিক্ষক', value: `${toBnNum(mpoYes)} / ${toBnNum(teachers.length)}` },
        { label: 'প্রশিক্ষণপ্রাপ্ত', value: toBnNum(trained) },
        { label: 'বিজ্ঞানাগার সংকট', value: `${toBnNum(labNo)} জন` },
      ],
      chart: {
        title: 'শিক্ষক পেশাগত সন্তুষ্টির চিত্র',
        keys: [{ key: 'value', label: 'শিক্ষক সংখ্যা', color: '#F59E0B' }],
        rows: sat.map((x) => ({ name: x.name, value: x.value })),
      },
      suggestions: [
        'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী কী?',
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
        'থিমেটিক মতামত বিশ্লেষণ দেখাও',
        'কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?',
      ],
    };
  }

  // 7. Team / operators / target
  if (/অপারেটর|মেম্বার|টিম|team|operator|alamin|kobir|jahid|mithun|nur jahan|maiesha|টার্গেট|লক্ষ্য|target|সিরিয়াল|serial/.test(q)) {
    const team = TEAM.map((m) => ({
      name: m,
      student: students.filter((r) => r.collectorMember === m).length,
      teacher: teachers.filter((r) => r.collectorMember === m).length,
    }));
    const sorted = [...team].sort((a, b) => b.student + b.teacher - (a.student + a.teacher));
    return {
      answer: `মোট লক্ষ্যমাত্রা ৮০০-এর বিপরীতে এ পর্যন্ত ${toBnNum(records.length)}টি ফরম (${toBnNum(((records.length / 800) * 100).toFixed(1))}%) সংগৃহীত হয়েছে। শীর্ষ সংগ্রাহক "${sorted[0]?.name}" (${toBnNum(sorted[0].student + sorted[0].teacher)}টি)।`,
      highlights: sorted.slice(0, 3).map((t) => ({ label: t.name, value: `${toBnNum(t.student + t.teacher)}টি` })),
      chart: {
        title: 'অপারেটরভিত্তিক সংগ্রহ: শিক্ষার্থী বনাম শিক্ষক',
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
      suggestions: [
        'বর্তমান গবেষণার সম্পূর্ণ সারসংক্ষেপ দেখাও',
        'কোন জেলায় সবচেয়ে বেশি ফরম জমা হয়েছে?',
        'পাস ও ফেলের হার কত?',
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
      ],
    };
  }

  // 8. Thematic / open-ended feedback
  if (/থিমেটিক|মতামত|পরামর্শ|theme|feedback/.test(q)) {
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
      answer: `মোট ${toBnNum(textItems.length)}টি লিখিত মতামত/পরামর্শ বিশ্লেষণ করে সবচেয়ে বেশি আলোচিত থিম পাওয়া গেছে "${rows[0]?.name || '—'}" (${toBnNum(rows[0]?.value || 0)} বার)।`,
      highlights: rows.slice(0, 3).map((x) => ({ label: x.name, value: `${toBnNum(x.value)}টি` })),
      chart: {
        title: 'লিখিত মতামতের থিমভিত্তিক বণ্টন',
        keys: [{ key: 'value', label: 'উল্লেখ সংখ্যা', color: '#2DD4BF' }],
        rows,
      },
      suggestions: [
        'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট বিশ্লেষণ করো',
        'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী কী?',
        'পাস ও ফেলের হার কত?',
        'BMEPAP প্রজেক্ট সম্পর্কে বিস্তারিত বলো',
      ],
    };
  }

  // 9. Mobile, AI usage, Guidebook, Attendance, Income & Overall Overview
  const avg = avgGpa(students);
  const aiUsers = countBy(students, 's_q74');
  const aiActive = students.filter((r) => r.s_q74 && r.s_q74 !== 'কখনো না').length;
  const guideDep = students.filter((r) => r.s_q18 === 'খুব বেশি' || r.s_q18 === 'মোটামুটি').length;
  const highAtt = students.filter((r) => r.s_q19 === '৯০% বা তার বেশি').length;
  const mobByGpa = countBy(students, 's_q14').map((x) => ({
    name: x.name.replace(' ব্যবহার করি না', ' নেই').replace(' থেকে ', '–'),
    value: avgGpa(students.filter((r) => r.s_q14 === x.name)),
  }));

  if (/মোবাইল|mobile|phone|উপস্থিতি|attendance|গাইড|guide|আয়|income|অভিভাবক|বাবা|মা/.test(q)) {
    return {
      answer: `জরিপ অনুযায়ী ${toBnNum(guideDep)} জন শিক্ষার্থী (${students.length ? toBnNum(((guideDep / students.length) * 100).toFixed(1)) : '০'}%) গাইড/নোট বইয়ের ওপর বেশি বা মোটামুটি নির্ভরশীল এবং ${toBnNum(highAtt)} জনের উপস্থিতি ৯০% বা তার বেশি। নিচে মোবাইল ব্যবহার অনুযায়ী গড় GPA তুলনা দেখানো হলো।`,
      highlights: [
        { label: 'গড় GPA', value: toBnNum(avg.toFixed(2)) },
        { label: 'গাইড বই নির্ভর', value: toBnNum(guideDep) },
        { label: '৯০%+ উপস্থিতি', value: toBnNum(highAtt) },
      ],
      chart: {
        title: 'মোবাইল ব্যবহার সময় বনাম গড় GPA',
        keys: [{ key: 'value', label: 'গড় GPA', color: '#F59E0B' }],
        rows: mobByGpa,
      },
      suggestions: [
        'শিক্ষার্থীদের গড় GPA ও AI ব্যবহারের অবস্থা কী?',
        'পাস ও ফেলের হার কত?',
        'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী কী?',
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
      ],
    };
  }

  return {
    answer: `বর্তমান ডাটাবেজে মোট ${toBnNum(records.length)}টি ফরম রয়েছে (শিক্ষার্থী: ${toBnNum(students.length)}, শিক্ষক: ${toBnNum(teachers.length)})। শিক্ষার্থীদের গড় GPA ${toBnNum(avg.toFixed(2))}, AI ব্যবহারকারী ${toBnNum(aiActive)} জন (${students.length ? toBnNum(((aiActive / students.length) * 100).toFixed(1)) : '০'}%) এবং গাইড বই নির্ভরশীল ${toBnNum(guideDep)} জন।`,
    highlights: [
      { label: 'মোট ফরম', value: toBnNum(records.length) },
      { label: 'গড় GPA', value: toBnNum(avg.toFixed(2)) },
      { label: 'AI ব্যবহারকারী', value: toBnNum(aiActive) },
    ],
    chart: {
      title: 'শিক্ষার্থীদের AI ব্যবহারের হার',
      keys: [{ key: 'value', label: 'শিক্ষার্থী সংখ্যা', color: '#2DD4BF' }],
      rows: aiUsers.map((x) => ({ name: x.name, value: x.value })),
    },
    suggestions: [
      'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা দেখাও',
      'পাস ও ফেলের হার কত?',
      'কোন জেলায় সবচেয়ে বেশি ফরম জমা হয়েছে?',
      'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট বিশ্লেষণ করো',
    ],
  };
}
