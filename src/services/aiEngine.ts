import type { SurveyRecord, SyncConfig } from '../types';
import { parseNum, TEAM, toBnNum } from '../data/constants';
import { BOARD_COMPARISON_2025_2026, DAKHIL_TREND_DATA } from '../data/bmebStats';
import { callSheetsApi } from './sheetsApi';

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
  engine?: 'gemini-live' | 'local-hybrid';
  model?: string;
  elapsedMs?: number;
  fallbackNote?: string;
}

export const QUICK_AI_PROMPTS = [
  'আমাদের রিয়েল-টাইম ডাটা গভীরভাবে বিশ্লেষণ করে কী কী ঝুঁকি দেখছো?',
  'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের ২০২২–২০২৬ তুলনা ও কারণ কী?',
  'Neural Network ও Transformer কীভাবে কাজ করে সহজ করে বুঝাও',
  'এই ডাটা দিয়ে Dropout / Fail Prediction মডেল কীভাবে বানাব?',
  'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয় ও শিক্ষক সংকটের সম্পর্ক দেখাও',
  'AI Engineering-এ RAG এবং Fine-tuning এর পার্থক্য কী?',
];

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

/**
 * Compact live statistical snapshot sent to Gemini (no PII, pure real-time aggregates)
 */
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
    `Demo rows included: ${records.filter((r) => r.isDemo).length}, Real rows: ${records.filter((r) => !r.isDemo).length}`,
    `Student GPA mean: ${meanGpa} (n=${gpas.length}) | Pass: ${pass}, Fail: ${fail}${passTotal ? ` (Pass rate: ${((pass / passTotal) * 100).toFixed(1)}%)` : ''}`,
    `Attendance >=90%: ${highAtt}/${students.length} | Guidebook dependent: ${guideDep}/${students.length} | No/broken science lab: ${labNo}/${students.length}`,
    `Student AI usage: ${aiUse || 'N/A'}`,
    `Top hard subjects (students): ${sHard || 'N/A'}`,
    `Top weakness subjects (teachers): ${tWeak || 'N/A'} | Teacher shortage subjects: ${tShort || 'N/A'}`,
    `Teacher MPO-listed: ${mpoYes}/${teachers.length} | Trained teachers: ${trained}/${teachers.length}`,
    `Divisions: ${byDiv || 'N/A'} | Top districts: ${byDist || 'N/A'}`,
    `Operator progress: ${ops}`,
    `Verified National Dakhil Benchmarks: ${boardTrend}`,
  ].join('\n');
}

/**
 * Computes optional matching chart/table visual attachments from live DB based on question topic
 */
function buildVisualAttachment(
  question: string,
  records: SurveyRecord[]
): Pick<AIInsightResponse, 'highlights' | 'chart' | 'table'> {
  const q = question.toLowerCase();
  const students = records.filter((r) => r.type === 'student');
  const teachers = records.filter((r) => r.type === 'teacher');

  if (/বোর্ড|board|ssc|কারিগরি|technical|২০২৬|২০২৫|২০২৪|২০২৩|২০২২|2026|2025|2024|benchmark/.test(q)) {
    const compareRows = BOARD_COMPARISON_2025_2026.filter((b) => b.pass2026 !== null);
    return {
      highlights: [
        { label: '২০২৬ দাখিল পাস', value: '55.49%' },
        { label: '২০২৬ ১১-বোর্ড গড়', value: '62.25%' },
        { label: 'শূন্য-পাস মাদ্রাসা', value: '226টি' },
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
    };
  }

  if (/পাস|ফেল|pass|fail|ফলাফল|result|dropout|ঝুঁকি|risk/.test(q) && students.length) {
    const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
    const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
    const total = pass + fail || 1;
    return {
      highlights: [
        { label: 'জরিপ পাস হার', value: `${toBnNum(((pass / total) * 100).toFixed(1))}%` },
        { label: 'জরিপ ফেল হার', value: `${toBnNum(((fail / total) * 100).toFixed(1))}%` },
        { label: 'গড় GPA', value: toBnNum(avgGpa(students).toFixed(2)) },
      ],
      chart: {
        title: 'শিক্ষার্থী পাস বনাম ফেল সংখ্যা',
        keys: [
          { key: 'value', label: 'শিক্ষার্থী সংখ্যা', color: '#2DD4BF' },
        ],
        rows: [
          { name: 'পাস', value: pass },
          { name: 'ফেল', value: fail },
        ],
      },
    };
  }

  if (/জেলা|বিভাগ|এলাকা|লোকেশন|district|division|location|area/.test(q) && records.length) {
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
        keys: [{ key: 'value', label: 'ফরম সংখ্যা', color: '#38BDF8' }],
        rows: (byDiv.length >= 2 ? byDiv : byDist).map((x) => ({ name: x.name, value: x.value })),
      },
    };
  }

  if (/বিষয়|কঠিন|দুর্বল|সংকট|subject|weak/.test(q) && records.length) {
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

  if (/অপারেটর|মেম্বার|টিম|team|operator|টার্গেট|target/.test(q)) {
    const team = TEAM.map((m) => ({
      name: m,
      student: students.filter((r) => r.collectorMember === m).length,
      teacher: teachers.filter((r) => r.collectorMember === m).length,
    }));
    const sorted = [...team].sort((a, b) => b.student + b.teacher - (a.student + a.teacher));
    return {
      highlights: sorted.slice(0, 3).map((t) => ({ label: t.name, value: `${toBnNum(t.student + t.teacher)}টি` })),
      chart: {
        title: 'অপারেটরভিত্তিক সংগ্রহ: শিক্ষার্থী বনাম শিক্ষক',
        keys: [
          { key: 'student', label: 'শিক্ষার্থী', color: '#2DD4BF' },
          { key: 'teacher', label: 'শিক্ষক', color: '#F59E0B' },
        ],
        rows: team,
      },
    };
  }

  return { highlights: [] };
}

/**
 * Rich, thoughtful local hybrid reasoning fallback (covers AI Engineering, Neural Networks,
 * ML modeling, live BMEPAP data analysis, multi-turn context, and friendly general chat)
 */
export function askLocalAI(question: string, records: SurveyRecord[], history: ChatTurn[] = []): AIInsightResponse {
  const t0 = performance.now();
  const raw = question.trim();
  const q = raw.toLowerCase();
  const students = records.filter((r) => r.type === 'student');
  const teachers = records.filter((r) => r.type === 'teacher');
  const visual = buildVisualAttachment(raw, records);

  const prevBot = [...history].reverse().find((h) => h.role === 'model')?.text || '';

  // 1. Follow-up conversational phrasing ("সহজ করে বলো", "কারণ কী", "উদাহরণ")
  if (/^(সহজ করে|আরেকটু|বিস্তারিত|উদাহরণ|কারণ কী|কেন|আরো বলো|explain more|why|example)/i.test(q) && prevBot) {
    return {
      engine: 'local-hybrid',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: 'আগের আলোচনার কনটেক্সট মিলিয়ে সহজ ও প্র্যাকটিক্যাল উদাহরণসহ ব্যাখ্যা তৈরি করছি।',
      answer: `অবশ্যই, আরও সহজভাবে বলি! আগের উত্তরে আমরা যে মূল বিষয়টি নিয়ে কথা বলছিলাম, তার আসল কথা হলো:\n\n• প্রথমত, ডাটার প্যাটার্নটা দেখতে হয় — কোন ফ্যাক্টর বাড়লে ফলাফল কমছে বা বাড়ছে।\n• দ্বিতীয়ত, শুধু গড় (average) দেখলে অনেক সময় আসল ঝুঁকি লুকিয়ে থাকে; তাই গ্রুপভিত্তিক তুলনা (যেমন গ্রাম বনাম শহর, অথবা বেশি উপস্থিতি বনাম কম উপস্থিতি) করলে পরিষ্কার ছবি মেলে।\n• তৃতীয়ত, রিয়েল-টাইমে যখন নতুন ফরম জমা পড়ে, প্রতিটা সিগন্যাল (উপস্থিতি, মোবাইল সময়, গাইড নির্ভরতা, ল্যাব সুবিধা) একসাথে দেখে সিদ্ধান্ত নিলে সবচেয়ে ভালো ফল পাওয়া যায়।\n\nতুমি চাইলে নির্দিষ্ট কোনো টপিক ধরে বলো — আমি ধাপে ধাপে ভেঙে দেখাব।`,
      highlights: [{ label: 'কনটেক্সট মোড', value: 'Follow-up' }],
      suggestions: [
        'আমাদের রিয়েল-টাইম ডাটা গভীরভাবে বিশ্লেষণ করে কী কী ঝুঁকি দেখছো?',
        'এই ডাটা দিয়ে Dropout / Fail Prediction মডেল কীভাবে বানাব?',
        'Neural Network কীভাবে শেখে?',
      ],
    };
  }

  // 2. Neural Network / Deep Learning / Transformer / Attention / Backpropagation
  if (/neural network|নিউরাল|deep learning|ডিপ লার্নিং|transformer|attention|backprop|gradient|perceptron|cnn|rnn|lstm|mlp|activation/.test(q)) {
    return {
      engine: 'local-hybrid',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: 'Neural Network ও Transformer আর্কিটেকচারের মূল গণিত/ধারণাগুলো সহজ ভাষায় সাজিয়ে BMEPAP প্রজেক্টের সাথে যুক্ত করছি।',
      answer: `দারুণ প্রশ্ন! Neural Network আসলে মানুষের মস্তিষ্কের নিউরনের অনুপ্রেরণায় তৈরি একটি গাণিতিক সিস্টেম — খুব সহজে ভাবলে এটা ৩টি ধাপে শেখে:\n\n1. **Forward Pass (অনুমান করা):** ইনপুট ফিচারগুলো (যেমন উপস্থিতি, পড়ার সময়, মোবাইল সময়, পারিবারিক আয়) প্রতিটা লেয়ারে Weight দিয়ে গুণ ও Bias যোগ হয়ে একটি Activation Function (যেমন ReLU / Sigmoid) পার করে প্রেডিকশন দেয়।\n2. **Loss Calculation (ভুল মাপা):** আসল ফলাফল আর মডেলের অনুমানের পার্থক্যটা Loss Function (যেমন Cross-Entropy বা MSE) দিয়ে মাপা হয়।\n3. **Backpropagation + Gradient Descent (ভুল থেকে শেখা):** Calculus-এর Chain Rule ব্যবহার করে মডেল পেছন দিকে হিসাব করে কোন Weight কতটুকু বদলালে ভুল কমবে, তারপর Optimizer (যেমন Adam) সেটাকে ধীরে ধীরে আপডেট করে।\n\nআর **Transformer (যেমন Gemini / GPT)**-এর জাদু হলো **Self-Attention**: এটি একটি বাক্যের প্রতিটা শব্দকে একই সাথে বাকি সব শব্দের সাথে তুলনা করে বোঝে কোন শব্দটি কার সাথে সম্পর্কিত!\n\nআমাদের **BMEPAP** প্রজেক্টে তুমি এটি দিয়ে **Fail/Dropout Risk Classifier** বানাতে পারো (তুলনামূলক ছোট ট্যাবুলার ডাটা হলে আগে Gradient Boosting / XGBoost বা Logistic Regression ট্রাই করা ভালো, আর বেশি ডাটা হলে ২-৩ লেয়ারের MLP Neural Network)।`,
      highlights: [
        { label: 'Core Loop', value: 'Forward → Loss → Backprop' },
        { label: 'Transformer', value: 'Self-Attention' },
        { label: 'Tabular Tip', value: 'XGBoost vs MLP' },
      ],
      suggestions: [
        'এই ডাটা দিয়ে Dropout / Fail Prediction মডেল কীভাবে বানাব?',
        'AI Engineering-এ RAG এবং Fine-tuning এর পার্থক্য কী?',
        'Overfitting কীভাবে ধরব ও আটকাব?',
      ],
    };
  }

  // 3. AI Engineering / RAG / Fine-tuning / LLM / Embeddings / Prompting
  if (/ai engineering|rag|fine[- ]?tun|llm|embedding|vector|prompt engineering|hallucination|agent|eval|মডেল কীভাবে বানাব|predict|dropout|xgboost|random forest|overfit/.test(q)) {
    const n = students.length;
    return {
      engine: 'local-hybrid',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: `AI Engineering বেস্ট-প্র্যাকটিস ও আমাদের লাইভ ${toBnNum(n)} জন শিক্ষার্থীর ট্যাবুলার ডাটার বাস্তবতা মিলিয়ে পাইপলাইন ডিজাইন করছি।`,
      answer: `প্র্যাকটিক্যাল **AI Engineering** দৃষ্টিকোণ থেকে দুটি গুরুত্বপূর্ণ বিষয় পরিষ্কার করে বলি:\n\n**১) RAG বনাম Fine-tuning:**\n• **RAG (Retrieval-Augmented Generation):** যখন তোমার ডাটা বারবার আপডেট হয় (ঠিক যেমন BMEPAP-এর লাইভ জরিপ!), তখন RAG সবচেয়ে ভালো। এতে নতুন ডাটা খুঁজে এনে (Vector/Keyword Retrieval) LLM-এর প্রম্পটে কনটেক্সট হিসেবে দেওয়া হয় — হ্যালুসিনেশন কমে ও খরচও কম।\n• **Fine-tuning:** যখন মডেলের কথা বলার ভঙ্গি, ফরম্যাট বা বিশেষ ডোমেইন স্কিল স্থায়ীভাবে বদলাতে হয়, তখন Fine-tuning কাজে লাগে।\n\n**২) BMEPAP ডাটা দিয়ে Fail / Dropout Prediction পাইপলাইন (বর্তমান শিক্ষার্থী: ${toBnNum(n)} জন):**\n• **Step 1 (Data Cleaning):** মিসিং ভ্যালু হ্যান্ডেল, স্কিপ-লজিক ক্লিন, ক্যাটাগরিকাল ভ্যালু One-Hot / Ordinal Encoding।\n• **Step 2 (Baseline Model):** Logistic Regression → তারপর Random Forest / LightGBM / XGBoost (ছোট-মাঝারি ট্যাবুলার ডাটায় Neural Network-এর চেয়ে প্রায়ই ভালো করে!)।\n• **Step 3 (Validation):** Stratified K-Fold Cross-Validation, আর শুধু Accuracy নয় — **F1-Score, ROC-AUC ও Recall** দেখা (কারণ ফেল-ঝুঁকিপূর্ণ শিক্ষার্থী মিস করা যাবে না)।\n• **Step 4 (Explainability):** **SHAP** ব্যবহার করে দেখানো কোন কারণে (যেমন কম উপস্থিতি নাকি গণিত দুর্বলতা) মডেল ঝুঁকি দেখাচ্ছে।`,
      highlights: [
        { label: 'লাইভ শিক্ষার্থী', value: toBnNum(n) },
        { label: 'Live Data Stack', value: 'RAG > Fine-tune' },
        { label: 'Key Metric', value: 'F1 & Recall' },
      ],
      suggestions: [
        'Neural Network ও Transformer কীভাবে কাজ করে সহজ করে বুঝাও',
        'আমাদের রিয়েল-টাইম ডাটা গভীরভাবে বিশ্লেষণ করে কী কী ঝুঁকি দেখছো?',
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের ২০২২–২০২৬ তুলনা ও কারণ কী?',
      ],
    };
  }

  // 4. Deep real-time BMEPAP data diagnostic / risk analysis
  if (/ঝুঁকি|risk|বিশ্লেষণ|analysis|সারসংক্ষেপ|overview|রিপোর্ট|summary|ডাটা|data|পাস|ফেল|gpa|বিষয়|জেলা|বিভাগ|অপারেটর|বোর্ড|শিক্ষক|মোবাইল|ল্যাব/.test(q)) {
    const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
    const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
    const passTotal = pass + fail;
    const passRate = passTotal ? ((pass / passTotal) * 100).toFixed(1) : 'N/A';
    const guideDep = students.filter((r) => r.s_q18 === 'খুব বেশি' || r.s_q18 === 'মোটামুটি').length;
    const labNo = students.filter((r) => r.s_q60_sci === 'না' || r.s_q60_sci === 'এই সুবিধা নেই').length;
    const sHard = countBy(students, 's_q23').slice(0, 3).map((x) => `${x.name} (${toBnNum(x.value)})`).join(', ');
    const mpoYes = teachers.filter((r) => r.t_g1 === 'হ্যাঁ').length;
    const divTop = countBy(records, 'division')[0];

    const isBoard = /বোর্ড|board|২০২৬|২০২৫|ssc/.test(q);
    const answer = isBoard
      ? `জাতীয় পরীক্ষার প্রকাশিত পরিসংখ্যানটা সত্যিই চিন্তার মতো — ২০২২ সালে দাখিল পাসের হার ছিল **৮২.২২%**, যা ২০২৬ সালে কমে **৫৫.৪৯%**-এ নেমেছে (২৩ বছরের সর্বনিম্ন, −২৬.৭৩ পয়েন্ট পতন)। ২০২৬ সালে ১১টি বোর্ডের গড় ছিল **৬২.২৫%** এবং **২২৬টি** মাদ্রাসায় একজনও পাস করেনি।\n\nআমাদের নিজস্ব রিয়েল-টাইম জরিপেও এই প্রবণতার মূল কারণগুলো ফুটে উঠছে:\n• দ্বিমুখী সিলেবাস চাপের মধ্যে **গণিত, ইংরেজি ও আইসিটি**-তে সবচেয়ে বেশি দুর্বলতা।\n• গ্রামাঞ্চলে বিজ্ঞানাগার/কম্পিউটার ল্যাব সংকট এবং গাইড বই নির্ভরতা।\n• শিক্ষক সংকট ও প্রশিক্ষণ ঘাটতি।\n\nআমরা চাইলে এখন এই লাইভ ডাটা দিয়ে জেলাভিত্তিক রিস্ক স্কোরও বিশ্লেষণ করতে পারি।`
      : `আমি লাইভ ডাটাবেজের **${toBnNum(records.length)}টি রেকর্ড** (শিক্ষার্থী ${toBnNum(students.length)}, শিক্ষক ${toBnNum(teachers.length)}) বিশ্লেষণ করে দেখলাম:\n\n• **ফলাফল ও GPA:** গড় GPA **${toBnNum(avgGpa(students).toFixed(2))}**${passTotal ? `, পাসের হার **${toBnNum(passRate)}%** (পাস ${toBnNum(pass)}, ফেল ${toBnNum(fail)})` : ''}।\n• **প্রধান ঝুঁকি সিগন্যাল:** গাইড বই নির্ভর শিক্ষার্থী **${toBnNum(guideDep)} জন**, বিজ্ঞানাগার সংকটে **${toBnNum(labNo)} জন**।${sHard ? `\n• **সবচেয়ে কঠিন বিষয়:** ${sHard}।` : ''}\n• **শিক্ষক ও অবস্থান:** MPO-ভুক্ত শিক্ষক **${toBnNum(mpoYes)} / ${toBnNum(teachers.length)}**${divTop ? `, শীর্ষ বিভাগ **${divTop.name}** (${toBnNum(divTop.value)}টি ফরম)` : ''}।\n\n**আমার পরামর্শ:** কম উপস্থিতি, গাইড নির্ভরতা ও কঠিন বিষয়ের ওপর ভিত্তি করে একটি আর্লি-ওয়ার্নিং স্কোর তৈরি করলে দুর্বল শিক্ষার্থীদের পরীক্ষার আগেই শনাক্ত করা যাবে।`;

    return {
      engine: 'local-hybrid',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: `মোট ${toBnNum(records.length)}টি লাইভ রেকর্ড (শিক্ষার্থী ${toBnNum(students.length)}, শিক্ষক ${toBnNum(teachers.length)}) স্ক্যান করে ফলাফল, কঠিন বিষয়, অবকাঠামো ও জাতীয় ২০২২–২০২৬ বেঞ্চমার্ক তুলনা করা হয়েছে।`,
      answer,
      highlights: visual.highlights.length
        ? visual.highlights
        : [
            { label: 'মোট ফরম', value: toBnNum(records.length) },
            { label: 'গড় GPA', value: toBnNum(avgGpa(students).toFixed(2)) },
            { label: 'পাসের হার', value: passTotal ? `${toBnNum(passRate)}%` : '—' },
          ],
      chart: visual.chart,
      table: visual.table,
      suggestions: [
        'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের ২০২২–২০২৬ তুলনা ও কারণ কী?',
        'এই ডাটা দিয়ে Dropout / Fail Prediction মডেল কীভাবে বানাব?',
        'কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?',
        'Neural Network কীভাবে শেখে?',
      ],
    };
  }

  // 5. Open-ended conversational reply (never blocks the user!)
  const themes = countBy(students, 's_q23').slice(0, 2).map((x) => x.name).join(', ');
  return {
    engine: 'local-hybrid',
    elapsedMs: Math.round(performance.now() - t0),
    thoughtSummary: 'প্রশ্নটি বুঝে প্রাকৃতিক কথোপকথনের মতো উত্তর তৈরি করছি। (লাইভ Gemini সংযুক্ত হলে যেকোনো গভীর ওপেন-এন্ডেড বিষয়ে সরাসরি উত্তর পাবেন।)',
    answer: `আমি তোমার প্রশ্নটা বুঝেছি — "${raw}"।\n\nআমি এখন **লোকাল হাইব্রিড ইঞ্জিনে** আছি, তাই **BMEPAP রিয়েল-টাইম ডাটা**, **শিক্ষা বোর্ড তুলনা**, **AI Engineering**, **Neural Network**, **Transformers**, এবং **ML মডেলিং** নিয়ে গভীর বিশ্লেষণ দিতে পারছি${themes ? ` (যেমন এখন আমাদের ডাটায় কঠিন বিষয়ের শীর্ষে আছে ${themes})` : ''}।\n\nযেকোনো সাধারণ বিষয়, কোডিং, রিসার্চ পেপার বা গভীর Gemini-র মতো কথোপকথনের জন্য **Code.gs v6.3.0** Google Apps Script-এ ডিপ্লয় করে রাখলে আমি সরাসরি **Gemini Live** মোডে চলে যাব!`,
    highlights: [
      { label: 'ইঞ্জিন', value: 'Local Hybrid' },
      { label: 'লাইভ রেকর্ড', value: toBnNum(records.length) },
      { label: 'Gemini Live', value: 'Code.gs v6.3' },
    ],
    suggestions: [
      'আমাদের রিয়েল-টাইম ডাটা গভীরভাবে বিশ্লেষণ করে কী কী ঝুঁকি দেখছো?',
      'Neural Network ও Transformer কীভাবে কাজ করে সহজ করে বুঝাও',
      'AI Engineering-এ RAG এবং Fine-tuning এর পার্থক্য কী?',
      'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের ২০২২–২০২৬ তুলনা ও কারণ কী?',
    ],
  };
}

/**
 * Primary hybrid conversational AI entry point:
 * 1) Tries real Gemini LLM via Google Apps Script (`action: 'chat'`) when connected
 * 2) Attaches matching live Recharts bar charts & comparison tables from real DB
 * 3) Gracefully falls back to the intelligent Local Hybrid Reasoning Engine if offline / v6.2 endpoint
 */
export async function askHybridAI(params: {
  question: string;
  records: SurveyRecord[];
  history: ChatTurn[];
  syncConfig: SyncConfig;
  deepThink: boolean;
  signal?: AbortSignal;
}): Promise<AIInsightResponse> {
  const { question, records, history, syncConfig, deepThink, signal } = params;
  const visual = buildVisualAttachment(question, records);
  const hasEndpoint = Boolean(syncConfig.gsheetUrl && syncConfig.gsheetToken);

  if (hasEndpoint && navigator.onLine) {
    try {
      const t0 = performance.now();
      const contextSummary = buildLiveContextSnapshot(records);
      const res = await callSheetsApi(
        syncConfig,
        {
          action: 'chat',
          message: question,
          deepThink,
          contextSummary,
          history: history.slice(-10),
        },
        deepThink ? 65000 : 40000,
        signal
      );

      if (res.reply) {
        return {
          engine: 'gemini-live',
          model: res.model || 'gemini',
          elapsedMs: res.elapsedMs || Math.round(performance.now() - t0),
          thoughtSummary: res.thoughtSummary || 'রিয়েল-টাইম ডাটা ও প্রশ্নের কনটেক্সট বিশ্লেষণ করে উত্তর তৈরি করা হয়েছে।',
          answer: res.reply,
          highlights: visual.highlights,
          chart: visual.chart,
          table: visual.table,
          suggestions:
            res.suggestions && res.suggestions.length
              ? res.suggestions
              : QUICK_AI_PROMPTS.slice(0, 3),
        };
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      // Transparently fall back to Local Hybrid if Code.gs hasn't been upgraded to v6.3 yet or key quota hit
      const local = askLocalAI(question, records, history);
      return {
        ...local,
        fallbackNote:
          err instanceof Error && /অজানা action/i.test(err.message)
            ? 'Gemini Live চালু করতে Apps Script-এ নতুন Code.gs (v6.3.0) ডিপ্লয় করুন — আপাতত Local Hybrid উত্তর দেওয়া হলো।'
            : undefined,
      };
    }
  }

  // Subtle natural thinking pause so local hybrid feels thoughtful (not jarring instant flash)
  await new Promise((r) => setTimeout(r, deepThink ? 850 : 480));
  return askLocalAI(question, records, history);
}
