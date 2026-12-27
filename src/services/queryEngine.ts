import type { FormField, SurveyRecord } from '../types';
import { BD_ALL_DISTRICTS, BD_DIVISIONS } from '../data/bdGeo';
import { BN_DIGITS, fixMember, parseNum, toBnNum } from '../data/constants';
import { flatFields } from '../data/schemas';
import type { AIChartSpec, AIInsightResponse, AITableSpec, ChatTurn } from './aiEngine';

export type GroupByDim =
  | 'class'
  | 'group'
  | 'gender'
  | 'area'
  | 'division'
  | 'district'
  | 'operator'
  | 'instCode'
  | 'type';

export type MetricId =
  | 'count'
  | 'fail'
  | 'pass'
  | 'pass_fail'
  | 'gpa'
  | 'subject'
  | 'field'
  | 'list'
  | 'subjects_overview';

export interface QueryFilters {
  recordType?: 'student' | 'teacher';
  classes: string[];
  groups: string[];
  gender?: 'male' | 'female' | 'other';
  areas: string[];
  divisions: string[];
  districts: string[];
  operators: string[];
  subjects: string[];
  instCode?: string;
  demoMode?: 'real' | 'demo';
  mpo?: 'হ্যাঁ' | 'না' | 'প্রক্রিয়াধীন';
  training?: 'হ্যাঁ' | 'না';
  labIssue?: boolean;
  compLabIssue?: boolean;
  libIssue?: boolean;
  guideDep?: boolean;
  aiActive?: 'yes' | 'no';
  statusFilter?: 'পাস' | 'ফেল';
  gpaMin?: number;
  gpaMax?: number;
  attendanceHigh?: boolean;
  attendanceLow?: boolean;
}

export interface ParsedQuery {
  raw: string;
  norm: string;
  filters: QueryFilters;
  metric: MetricId;
  groupBy?: GroupByDim;
  superlative?: 'max' | 'min';
  matchedField?: { field: FormField; kind: 'student' | 'teacher' };
  hasDataSignal: boolean;
  isFollowupDelta: boolean;
  explicitResetFilters: boolean;
}

const ALL_FIELDS: Array<{ field: FormField; kind: 'student' | 'teacher'; cleanLabel: string; normLabel: string }> = [
  ...flatFields('student').map((f) => ({
    field: f,
    kind: 'student' as const,
    cleanLabel: cleanFieldLabel(f.l),
    normLabel: normalizeQuery(cleanFieldLabel(f.l)),
  })),
  ...flatFields('teacher').map((f) => ({
    field: f,
    kind: 'teacher' as const,
    cleanLabel: cleanFieldLabel(f.l),
    normLabel: normalizeQuery(cleanFieldLabel(f.l)),
  })),
];

function cleanFieldLabel(label: string): string {
  return label
    .replace(/^[০-৯0-9]+(\([ক-হa-z]+\))?[.\s:-]+/i, '')
    .replace(/^[ক-হ]-?[০-৯0-9]*(\([ক-হ0-9]+\))?[.\s:-]+/i, '')
    .replace(/\*$/, '')
    .trim();
}

export function normalizeQuery(raw: string): string {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[“”"'`।?,!;()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export const OFF_TOPIC_REGEX =
  /\b(cricket|football|ipl|bpl|fifa|messi|ronaldo|movie|film|song|music|weather|rain|temperature|recipe|cook|cooking|biryani|bitcoin|crypto|stock|share market|joke|funny|politics|election|netflix|pubg|free fire|valorant|match score|premier league|world cup)\b|ক্রিকেট|ফুটবল|খেলা|মেসি|রোনালদো|সিনেমা|মুভি|গান|মিউজিক|আবহাওয়া|বৃষ্টি হবে|রান্না|রেসিপি|বিরিয়ানি|শেয়ার বাজার|কৌতুক|জোক|প্রেম|রাজনীতি|নির্বাচন/i;

export function isClearlyOffTopic(norm: string): boolean {
  return OFF_TOPIC_REGEX.test(norm) && !/bmepap|মাদ্রাসা|madrasah|দাখিল|dakhil|শিক্ষার্থী|শিক্ষক/.test(norm);
}

const OPERATOR_ALIASES: Array<{ key: string; patterns: RegExp }> = [
  { key: 'Alamin', patterns: /\balamin\b|\bal amin\b|আলামিন|আলমিন|আল আমিন|আল-আমিন/i },
  { key: 'Kobir', patterns: /\bkobir\b|\bkabir\b|কবির|কবীর/i },
  { key: 'Jahid', patterns: /\bjahid\b|\bzahed\b|জাহিদ|জায়েদ/i },
  { key: 'Mithun', patterns: /\bmithun\b|মিঠুন/i },
  { key: 'Nur Jahan', patterns: /\bnur\s*jahan\b|\bnuri\b|নূর\s*জাহান|নুরজাহান|নূরী|নুরি/i },
  { key: 'Maiesha', patterns: /\bmaiesha\b|\bmaysha\b|\bmaisha\b|মায়শা|মায়েশা|মাইশা/i },
];

const DIVISION_ALIASES: Array<{ name: string; patterns: RegExp }> = [
  { name: 'ঢাকা', patterns: /ঢাকা|\bdhaka\b/i },
  { name: 'চট্টগ্রাম', patterns: /চট্টগ্রাম|\bchattogram\b|\bchittagong\b|\bctg\b/i },
  { name: 'রাজশাহী', patterns: /রাজশাহী|\brajshahi\b/i },
  { name: 'খুলনা', patterns: /খুলনা|\bkhulna\b/i },
  { name: 'বরিশাল', patterns: /বরিশাল|\bbarishal\b|\bbarisal\b/i },
  { name: 'সিলেট', patterns: /সিলেট|\bsylhet\b/i },
  { name: 'রংপুর', patterns: /রংপুর|\brangpur\b/i },
  { name: 'ময়মনসিংহ', patterns: /ময়মনসিংহ|\bmymensingh\b/i },
];

const SUBJECT_ALIASES: Array<{ name: string; patterns: RegExp }> = [
  { name: 'উচ্চতর গণিত', patterns: /উচ্চতর\s*গণিত|\bhigher\s*math/i },
  { name: 'গণিত', patterns: /গণিত|অংক|অঙ্ক|\bmath\b|\bmathematics\b|\bgonit\b/i },
  { name: 'ইংরেজি', patterns: /ইংরেজি|ইংলিশ|\benglish\b|\bingreji\b/i },
  { name: 'বাংলা', patterns: /বাংলা\s*বিষয়|\bbangla\s*subject|বাংলায়|বাংলাতে/i },
  { name: 'পদার্থবিজ্ঞান', patterns: /পদার্থবিজ্ঞান|পদার্থ|\bphysics\b|\bpodartho\b/i },
  { name: 'রসায়ন', patterns: /রসায়ন|\bchemistry\b|\brosayon\b/i },
  { name: 'জীববিজ্ঞান', patterns: /জীববিজ্ঞান|বায়োলজি|\bbiology\b|\bjibobiggan\b/i },
  { name: 'আইসিটি', patterns: /আইসিটি|আই\.সি\.টি|\bict\b|\bcomputer\s*subject\b/i },
  { name: 'আরবি', patterns: /আরবি|\barabic\b|\barbi\b/i },
  { name: 'কুরআন মাজিদ ও তাজভিদ', patterns: /কুরআন|কোরআন|\bquran\b|\bquraan\b/i },
  { name: 'হাদিস', patterns: /হাদিস|\bhadith\b|\bhadis\b/i },
  { name: 'আকাইদ ও ফিকহ', patterns: /আকাইদ|ফিকহ|\baqaid\b|\bfiqh\b/i },
];

// Curated field aliases mapping natural Bangla/Banglish/English terms to exact 249-field keys
const FIELD_ALIASES: Array<{ key: string; kind: 'student' | 'teacher'; patterns: RegExp }> = [
  { key: 's_q34', kind: 'student', patterns: /মাসিক\s*আয়|পারিবারিক\s*আয়|পরিবারের\s*আয়|\bincome\b|\bmonthly income\b|\bmasik ay\b/i },
  { key: 's_q30', kind: 'student', patterns: /বাবার\s*শিক্ষা|বাবার\s*যোগ্যতা|পিতার\s*শিক্ষা|\bfather.?s?\s*edu|\bbabar shikkha/i },
  { key: 's_q31', kind: 'student', patterns: /মায়ের\s*শিক্ষা|মায়ের\s*যোগ্যতা|\bmother.?s?\s*edu|\bmayer shikkha/i },
  { key: 's_q19', kind: 'student', patterns: /উপস্থিতি|\battendance\b|\buposthiti\b/i },
  { key: 's_q18', kind: 'student', patterns: /গাইড|নোট\s*বই|\bguide\s*book\b|\bguide\b|\bnote book\b/i },
  { key: 's_q14', kind: 'student', patterns: /মোবাইল\s*ব্যবহার|ডিভাইস\s*ব্যবহার|ফোন\s*ব্যবহার|কত\s*ঘণ্টা\s*মোবাইল|\bmobile\s*use|\bmobile\s*usage|\bscreen time\b/i },
  { key: 's_q15', kind: 'student', patterns: /মোবাইলে\s*কী|tiktok|টিকটক|facebook|ফেসবুক|গেমস|\bmobile activity/i },
  { key: 's_q12', kind: 'student', patterns: /পড়াশোনার\s*সময়|দৈনিক\s*পড়াশোনা|বাসায়\s*পড়ে|কত\s*ঘণ্টা\s*পড়|\bstudy\s*hour|\bstudy\s*time/i },
  { key: 's_q16', kind: 'student', patterns: /প্রাইভেট|টিউশনি|কোচিং|\bprivate\b|\bcoaching\b|\btuition\b/i },
  { key: 's_q2', kind: 'student', patterns: /শিক্ষার্থীর\s*বয়স|গড়\s*বয়স|বয়স\s*কত|\bstudent age\b|\bage\b|বয়স/i },
  { key: 's_q20', kind: 'student', patterns: /অনুপস্থিতির\s*কারণ|ক্লাসে\s*না\s*আসার|\babsent reason/i },
  { key: 's_q23', kind: 'student', patterns: /কঠিন\s*বিষয়|\bhard subject|\bdifficult subject|\bkothin bishoy/i },
  { key: 's_q24', kind: 'student', patterns: /কেন\s*কঠিন|কঠিন\s*লাগার\s*কারণ|দুর্বলতার\s*কারণ/i },
  { key: 's_q28', kind: 'student', patterns: /কোন\s*ধরনের\s*প্রশ্ন|প্রশ্নে\s*সমস্যা|সৃজনশীল|mcq|বহুনির্বাচনি/i },
  { key: 's_q38', kind: 'student', patterns: /অভিভাবক.*খোঁজ|অভিভাবক.*সচেতন|অভিভাবক.*তদারকি|\bguardian\b|\bparent.?s?\s*care/i },
  { key: 's_q60_sci', kind: 'student', patterns: /বিজ্ঞানাগার|\bscience\s*lab\b|\bsci lab\b/i },
  { key: 's_q60_comp', kind: 'student', patterns: /কম্পিউটার\s*ল্যাব|\bcomputer\s*lab\b|\bcomp lab\b/i },
  { key: 's_q60_lib', kind: 'student', patterns: /লাইব্রেরি|পাঠাগার|\blibrary\b/i },
  { key: 's_q62', kind: 'student', patterns: /দক্ষ\s*শিক্ষক\s*নেই|শিক্ষক\s*নেই\s*কোন/i },
  { key: 's_q63', kind: 'student', patterns: /পাঠ্যভার|যৌথ\s*পাঠ্য|\bcurriculum\s*load/i },
  { key: 's_q64', kind: 'student', patterns: /সিলেবাস|\bsyllabus\b/i },
  { key: 's_q65', kind: 'student', patterns: /শ্রেণিকক্ষ|\bclassroom\b/i },
  { key: 's_q67', kind: 'student', patterns: /শৌচাগার|টয়লেট|\btoilet\b|\bwashroom\b/i },
  { key: 's_q68', kind: 'student', patterns: /বিদ্যুৎ|\belectricity\b|\bpower\b/i },
  { key: 's_q71', kind: 'student', patterns: /শ্রেণিতে\s*মোট\s*শিক্ষার্থী|ক্লাস\s*সাইজ|\bclass\s*size/i },
  { key: 's_q72', kind: 'student', patterns: /শিক্ষক.*অনুপাত|শিক্ষকের\s*সংখ্যা\s*পর্যাপ্ত|\bratio\b/i },
  { key: 's_q74', kind: 'student', patterns: /ai\s*ব্যবহার|এআই\s*ব্যবহার|chatgpt|চ্যাটজিপিটি|\bai\s*usage\b/i },
  { key: 's_q75', kind: 'student', patterns: /ai.*কী\s*কাজে|কেন\s*ai\s*ব্যবহার/i },
  { key: 's_q81', kind: 'student', patterns: /ai.*সমস্যা|ai.*বাধা|\bai\s*barrier/i },
  { key: 's_q86', kind: 'student', patterns: /ভবিষ্যৎ\s*লক্ষ্য|ভবিষ্যতে\s*কী|দাখিলের\s*পর|\bfuture\s*goal/i },
  { key: 's_q88', kind: 'student', patterns: /ঝরে\s*পড়া|ড্রপআউট|বাল্যবিবাহ|\bdropout\b/i },
  { key: 't_edu', kind: 'teacher', patterns: /শিক্ষকের\s*শিক্ষাগত|শিক্ষকের\s*যোগ্যতা|\bteacher\s*edu/i },
  { key: 't_exp', kind: 'teacher', patterns: /অভিজ্ঞতা|\bexperience\b/i },
  { key: 't_prof_deg', kind: 'teacher', patterns: /পেশাগত\s*ডিগ্রি|বিএড|এমএড|\bbed\b|\bmed\b/i },
  { key: 't_recruit', kind: 'teacher', patterns: /নিয়োগ|এনটিআরসিএ|\bntrca\b|\brecruit/i },
  { key: 't_g1', kind: 'teacher', patterns: /\bmpo\b|এমপিও/i },
  { key: 't_g2', kind: 'teacher', patterns: /বেতন|ভাতা|\bsalary\b|\bpayment\b/i },
  { key: 't_g10', kind: 'teacher', patterns: /শিক্ষক\s*সংকট|\bteacher\s*shortage\b|\bshortage\b/i },
  { key: 't_g12', kind: 'teacher', patterns: /অন্য\s*পেশা|অতিরিক্ত\s*কাজ|\bother\s*job\b/i },
  { key: 't_g13', kind: 'teacher', patterns: /প্রশিক্ষণ\s*পেয়েছেন|প্রশিক্ষণপ্রাপ্ত|ট্রেনিং|\btraining\b|\btrained\b/i },
  { key: 't_g14', kind: 'teacher', patterns: /কী\s*প্রশিক্ষণ|কোন\s*প্রশিক্ষণ/i },
  { key: 't_g21', kind: 'teacher', patterns: /সন্তুষ্টি|সন্তুষ্ট|\bsatisfaction\b|\bsatisfied\b/i },
  { key: 't_gh1', kind: 'teacher', patterns: /শিক্ষার্থীরা\s*কোন\s*বিষয়ে.*দুর্বল|শিক্ষকের\s*মতে\s*দুর্বল/i },
  { key: 't_gh5', kind: 'teacher', patterns: /শিক্ষকের\s*মতে.*প্রশ্ন|ঘ-?5|ঘ5/i },
  { key: 't_ch13', kind: 'teacher', patterns: /শিক্ষকের\s*মতে.*ঝরে\s*পড়া/i },
  { key: 't_ny2', kind: 'teacher', patterns: /কাজের\s*চাপ|\bworkload\b/i },
  { key: 't_t1', kind: 'teacher', patterns: /শিক্ষক.*ai\s*ব্যবহার|শিক্ষক.*এআই/i },
  { key: 't_th1', kind: 'teacher', patterns: /ফলাফল\s*খারাপের\s*প্রধান\s*কারণ|শিক্ষকের\s*মতে\s*কারণ/i },
];

function extractFilters(norm: string): QueryFilters {
  const f: QueryFilters = {
    classes: [],
    groups: [],
    areas: [],
    divisions: [],
    districts: [],
    operators: [],
    subjects: [],
  };

  // Record type
  const mentionsStudent = /শিক্ষার্থী|ছাত্র|ছাত্রী|\bstudents?\b|\bshikkharthi|\bchatr[oi]\b|\bboy|\bgirl|ছেলে|মেয়ে|\bclass\s*(?:9|10|11|12)\b|9ম|10ম|নবম|দশম|একাদশ|দ্বাদশ/.test(norm);
  const mentionsTeacher = /শিক্ষক|শিক্ষিকা|\bteachers?\b|\bshikkhok|\btichar/.test(norm);
  if (mentionsStudent && !mentionsTeacher) f.recordType = 'student';
  else if (mentionsTeacher && !mentionsStudent) f.recordType = 'teacher';

  // Classes (handles Bangla/English digits, words, class/grade)
  if (/9ম|নবম|\bclass\s*9\b|\bgrade\s*9\b|\b9th\b|\bnine\b|9\s*শ্রেণি|শ্রেণি\s*9|\bnobom\b/.test(norm)) f.classes.push('৯ম');
  if (/10ম|দশম|\bclass\s*10\b|\bgrade\s*10\b|\b10th\b|\bten\b|10\s*শ্রেণি|শ্রেণি\s*10|\bdoshom\b/.test(norm)) f.classes.push('১০ম');
  if (/একাদশ|11শ|11তম|\bclass\s*11\b|\bgrade\s*11\b|\b11th\b|\beleven\b|11\s*শ্রেণি|শ্রেণি\s*11|\bekadosh\b/.test(norm)) f.classes.push('একাদশ');
  if (/দ্বাদশ|12শ|12তম|\bclass\s*12\b|\bgrade\s*12\b|\b12th\b|\btwelve\b|12\s*শ্রেণি|শ্রেণি\s*12|\bdwadosh\b/.test(norm)) f.classes.push('দ্বাদশ');

  // Groups (be careful not to confuse "বিজ্ঞান বিভাগ" with "বিজ্ঞানাগার", "জীববিজ্ঞান", or "পদার্থবিজ্ঞান")
  const normNoSciWords = norm.replace(/বিজ্ঞানাগার|জীববিজ্ঞান|পদার্থবিজ্ঞান/g, ' ');
  if (/বিজ্ঞান(?:ের)?\s*(?:বিভাগ|গ্রুপ|শাখা)|বিজ্ঞানের|(?:\s|^)বিজ্ঞান(?:\s|$)|\bscience\s*(?:group|dept|department|stream)?\b|\bbiggan\b/.test(normNoSciWords)) {
    f.groups.push('বিজ্ঞান');
  }
  if (/মানবিক|\barts\b|\bhumanities\b|\bmanobik\b/.test(norm)) f.groups.push('মানবিক');
  if (/ব্যবসায়|ব্যবসা\s*শিক্ষা|\bcommerce\b|\bbusiness\b|\bbebsay/.test(norm)) f.groups.push('ব্যবসায় শিক্ষা');

  // Gender (avoid triggering female/male when comparing both e.g. "ছেলে বনাম মেয়ে" or "লিঙ্গ অনুযায়ী")
  const isGenderCompare = /ছেলে\s*(বনাম|ও|vs|and)\s*মেয়ে|মেয়ে\s*(বনাম|ও|vs|and)\s*ছেলে|পুরুষ\s*(বনাম|ও|vs)\s*নারী|লিঙ্গ\s*(অনুযায়ী|ভিত্তিক|তুলনা)|\bby gender\b|\bgender wise\b|\bmale vs female\b|\bboys vs girls\b/.test(norm);
  if (!isGenderCompare) {
    const hasFemale = /মেয়ে|ছাত্রী|নারী|মহিলা|শিক্ষিকা|\bgirls?\b|\bfemale\b|\bmeye|\bnari\b|\bchatri\b/.test(norm);
    const hasMale = /ছেলে|পুরুষ|\bboys?\b|\bmale\b|\bchele|\bpurush\b|(?:^|\s)ছাত্র(?:ের|দের|\s|$)|\bchatro\b/.test(norm);
    if (hasFemale && !hasMale) f.gender = 'female';
    else if (hasMale && !hasFemale) f.gender = 'male';
  }

  // Area
  const isAreaCompare = /গ্রাম\s*(বনাম|ও|vs)\s*শহর|শহর\s*(বনাম|ও|vs)\s*গ্রাম|এলাকা\s*(অনুযায়ী|ভিত্তিক)|\bby area\b|\barea wise\b/.test(norm);
  if (!isAreaCompare) {
    if (/হাওর|পাহাড়ি|\bhaor\b|\bhill/.test(norm)) f.areas.push('হাওর বা পাহাড়ি অঞ্চল');
    if (/চর\s*অঞ্চল|\bchar\s*area\b/.test(norm)) f.areas.push('চর অঞ্চল');
    if (/উপজেলা|\bupazila\b/.test(norm)) f.areas.push('উপজেলা');
    if (/গ্রাম|গ্রামীণ|মফস্বল|\brural\b|\bvillage\b|\bgram/.test(norm)) f.areas.push('গ্রাম');
    if (/শহর|শহুরে|নগর|\burban\b|\bcity\b|\bsohor/.test(norm)) f.areas.push('শহর');
  }

  // Divisions & Districts
  const wantsDistrictExplicit = /জেলা|\bdistrict\b|\bjila\b|\bzila\b/.test(norm);
  const wantsDivisionExplicit = /বিভাগ|\bdivision\b|\bbivag\b/.test(norm);

  const matchedDivs = new Set<string>();
  for (const div of DIVISION_ALIASES) {
    if (div.patterns.test(norm)) matchedDivs.add(div.name);
  }
  const matchedDists = new Set<string>();
  for (const d of BD_ALL_DISTRICTS) {
    const enParts = d.en.toLowerCase().split(/\s+/).filter((p) => p.length >= 3);
    const hitBn = norm.includes(d.name);
    const hitEn = enParts.some((p) => new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(norm));
    if (hitBn || hitEn) matchedDists.add(d.name);
  }

  if (wantsDistrictExplicit && matchedDists.size > 0) {
    f.districts = [...matchedDists];
  } else if (wantsDivisionExplicit && matchedDivs.size > 0) {
    f.divisions = [...matchedDivs];
  } else if (matchedDivs.size > 0) {
    f.divisions = [...matchedDivs];
    // Include any non-division-named districts explicitly mentioned too
    for (const dn of matchedDists) {
      if (!BD_DIVISIONS.includes(dn)) f.districts.push(dn);
    }
  } else if (matchedDists.size > 0) {
    f.districts = [...matchedDists];
  }

  // Operators
  for (const op of OPERATOR_ALIASES) {
    if (op.patterns.test(norm)) f.operators.push(op.key);
  }

  // Subjects (check longer names first; prevent double-counting গণিত inside উচ্চতর গণিত)
  let subjText = norm;
  for (const subj of SUBJECT_ALIASES) {
    if (subj.patterns.test(subjText)) {
      f.subjects.push(subj.name);
      subjText = subjText.replace(subj.patterns, ' ');
    }
  }

  // InstCode e.g., DM-101
  const instMatch = norm.match(/\bdm\s*[- ]\s*(\d{2,6})\b/i) || norm.match(/\bdm(\d{2,6})\b/i);
  if (instMatch) f.instCode = `DM-${instMatch[1]}`;

  // Demo vs Real
  if (/ডেমো\s*ছাড়া|আসল\s*রেকর্ড|রিয়েল\s*ডাটা|আসল\s*ডাটা|\bnon[- ]?demo\b|\bwithout demo\b|\breal data\b|\breal records\b|\bdemo chara\b/.test(norm)) {
    f.demoMode = 'real';
  } else if (/শুধু\s*ডেমো|\bonly demo\b|\bdemo only\b/.test(norm)) {
    f.demoMode = 'demo';
  }

  // MPO / Training / Lab / Guide / AI filters (only when used as qualifiers)
  if (/নন[- ]?এমপিও|নন[- ]?mpo|\bnon[- ]?mpo\b|mpo\s*(না|নেই|নয়)|এমপিও\s*(না|নেই|নয়)/.test(norm)) {
    f.mpo = 'না';
  } else if (/এমপিও\s*ভুক্ত|এমপিওভুক্ত|\bmpo\s*(yes|teacher|ভুক্ত|আছে|কত|কয়জন|শিক্ষক)/.test(norm)) {
    f.mpo = 'হ্যাঁ';
  }

  if (/প্রশিক্ষণ\s*(নেই|বিহীন|ছাড়া|পায়নি)|\buntrained\b|\bno training\b|\bwithout training\b/.test(norm)) {
    f.training = 'না';
  } else if (/প্রশিক্ষণপ্রাপ্ত|প্রশিক্ষণ\s*পেয়েছে|\btrained\b/.test(norm)) {
    f.training = 'হ্যাঁ';
  }

  if (/বিজ্ঞানাগার\s*(নেই|না\s*থাকা|ছাড়া|অকার্যকর|নাই|সংকট)|ল্যাব\s*(নেই|না\s*থাকা|ছাড়া|নাই)|\bno\s*(science\s*)?lab\b|\bwithout\s*(science\s*)?lab\b/.test(norm)) {
    f.labIssue = true;
  }
  if (/কম্পিউটার\s*ল্যাব\s*(নেই|না\s*থাকা|ছাড়া|নাই)|\bno\s*computer\s*lab\b/.test(norm)) {
    f.compLabIssue = true;
  }
  if (/লাইব্রেরি\s*(নেই|না\s*থাকা|ছাড়া|নাই)|\bno\s*library\b/.test(norm)) {
    f.libIssue = true;
  }
  if (/গাইড\s*(বই)?\s*নির্ভর|নোট\s*(বই)?\s*নির্ভর|\bguide\s*dependent/.test(norm)) {
    f.guideDep = true;
  }
  if (/ai\s*(ব্যবহার\s*করে\s*না|ছাড়া|নাই)|এআই\s*ব্যবহার\s*করে\s*না/.test(norm)) {
    f.aiActive = 'no';
  } else if (/ai\s*ব্যবহারকারী|ai\s*ব্যবহার\s*করে|এআই\s*ব্যবহারকারী/.test(norm)) {
    f.aiActive = 'yes';
  }

  // Attendance qualifiers
  if (/90%\s*(এর\s*বেশি|বা\s*তার\s*বেশি)?\s*উপস্থিতি|নিয়মিত\s*উপস্থিত/.test(norm)) f.attendanceHigh = true;
  if (/50%\s*এর\s*কম\s*উপস্থিতি|কম\s*উপস্থিত/.test(norm)) f.attendanceLow = true;

  // GPA thresholds (e.g. "GPA 4 এর উপরে", "জিপিএ 3.5+", "GPA 3 এর নিচে")
  const gpaAbove = norm.match(/(?:gpa|জিপিএ)\s*(\d+(?:\.\d+)?)\s*(?:\+|এর\s*উপর|উপরে|বা\s*বেশি|above|or\s*more)/i);
  if (gpaAbove) f.gpaMin = Number(gpaAbove[1]);
  const gpaBelow = norm.match(/(?:gpa|জিপিএ)\s*(\d+(?:\.\d+)?)\s*(?:এর\s*নিচ|নিচে|কম|below|less)/i);
  if (gpaBelow) f.gpaMax = Number(gpaBelow[1]);
  if (/gpa\s*[- ]?5|জিপিএ\s*[- ]?5|এ\s*প্লাস|\ba\+\b/.test(norm)) f.gpaMin = 5;

  // Exclusive pass/fail status filter ONLY when qualifying another metric (e.g., "ফেল করা শিক্ষার্থীদের কঠিন বিষয়")
  const asksOtherMetric = /কঠিন\s*বিষয়|বয়স|আয়|গাইড|ল্যাব|উপস্থিতি|তালিকা|লিস্ট|কে\s*কে|কারা|কেন|\bwhy\b|\bsubject|\bincome|\bage\b|\blist\b/.test(norm);
  if (asksOtherMetric) {
    if (/(ফেল\s*করা|যারা\s*ফেল|ফেলদের|ফেল\s*শিক্ষার্থী|ফেল\s*ছাত্র|ফেল\s*ফরম|failed\s+student)/.test(norm)) f.statusFilter = 'ফেল';
    else if (/(পাস\s*করা|যারা\s*পাস|পাসদের|পাস\s*শিক্ষার্থী|পাস\s*ছাত্র|পাস\s*ফরম|passed\s+student)/.test(norm)) f.statusFilter = 'পাস';
  }

  // Infer record type from student-only or teacher-only filters
  if (!f.recordType) {
    if (f.classes.length || f.groups.length || f.labIssue || f.compLabIssue || f.libIssue || f.guideDep || f.statusFilter || f.gpaMin !== undefined || f.gpaMax !== undefined || f.attendanceHigh || f.attendanceLow) {
      f.recordType = 'student';
    } else if (f.mpo || f.training) {
      f.recordType = 'teacher';
    }
  }

  return f;
}

function detectGroupBy(norm: string): GroupByDim | undefined {
  if (/কোন\s*শ্রেণি|শ্রেণি\s*(অনুযায়ী|ভিত্তিক|ওয়ারি|তুলনা)|প্রতিটি\s*শ্রেণি|\bby\s*class\b|\bclass\s*wise\b|\bwhich\s*class\b/.test(norm)) return 'class';
  if (/কোন\s*(বিভাগ|গ্রুপ)\s*.*(বেশি|কম|ভালো|খারাপ|ফেল|পাস|gpa)|গ্রুপ\s*(অনুযায়ী|ভিত্তিক|তুলনা)|বিভাগ\s*ও\s*গ্রুপ|বিজ্ঞান\s*(বনাম|vs)\s*মানবিক|\bby\s*group\b|\bgroup\s*wise\b/.test(norm)) return 'group';
  if (/ছেলে\s*(বনাম|ও|vs|and)\s*মেয়ে|মেয়ে\s*(বনাম|ও|vs|and)\s*ছেলে|পুরুষ\s*(বনাম|ও|vs)\s*নারী|লিঙ্গ\s*(অনুযায়ী|ভিত্তিক|তুলনা)|\bby\s*gender\b|\bgender\s*wise\b|\bmale\s*vs\s*female\b|\bboys\s*vs\s*girls\b/.test(norm)) return 'gender';
  if (/কোন\s*এলাকা|এলাকা\s*(অনুযায়ী|ভিত্তিক|তুলনা)|গ্রাম\s*(বনাম|ও|vs)\s*শহর|শহর\s*(বনাম|ও|vs)\s*গ্রাম|\bby\s*area\b|\barea\s*wise\b|\brural\s*vs\s*urban\b/.test(norm)) return 'area';
  if (/কোন\s*জেলা|জেলা\s*(অনুযায়ী|ভিত্তিক|তুলনা|ওয়ারি)|\bby\s*district\b|\bdistrict\s*wise\b|\bwhich\s*district\b/.test(norm)) return 'district';
  if (/কোন\s*বিভাগ|বিভাগ\s*(অনুযায়ী|ভিত্তিক|তুলনা|ওয়ারি)|\bby\s*division\b|\bdivision\s*wise\b|\bwhich\s*division\b/.test(norm)) return 'division';
  if (/কোন\s*অপারেটর|অপারেটর\s*(অনুযায়ী|ভিত্তিক|তুলনা|অগ্রগতি)|সবার\s*ফরম|\bby\s*operator\b|\boperator\s*wise\b|\bwhich\s*operator\b/.test(norm)) return 'operator';
  if (/কোন\s*(প্রতিষ্ঠান|মাদ্রাসা)|প্রতিষ্ঠান\s*(অনুযায়ী|ভিত্তিক|তুলনা)|\bby\s*inst|\bby\s*madrasah\b/.test(norm)) return 'instCode';
  return undefined;
}

function findMatchingField(norm: string): { field: FormField; kind: 'student' | 'teacher' } | undefined {
  // 1) Curated high-precision alias bank first
  for (const a of FIELD_ALIASES) {
    if (a.patterns.test(norm)) {
      const hit = ALL_FIELDS.find((x) => x.field.k === a.key && x.kind === a.kind);
      if (hit) return { field: hit.field, kind: hit.kind };
    }
  }
  // 2) Generic token-overlap match across ALL 249 schema labels
  const stop = new Set(['কত', 'কতজন', 'কয়টা', 'কয়টি', 'কী', 'কি', 'কোন', 'আছে', 'নেই', 'হয়', 'করে', 'এর', 'ও', 'এবং', 'the', 'is', 'in', 'of', 'how', 'many', 'what', 'show', 'data', 'ফরম', 'শিক্ষার্থী', 'শিক্ষক', 'শ্রেণির', 'বিভাগের', 'জেলার', 'মোট', 'দাও', 'দেখাও', 'বলো', 'হলো']);
  const tokens = norm.split(/\s+/).filter((t) => t.length >= 3 && !stop.has(t));
  if (!tokens.length) return undefined;

  let best: { field: FormField; kind: 'student' | 'teacher'; score: number } | undefined;
  for (const entry of ALL_FIELDS) {
    if (entry.field.t === 'textarea' || entry.field.k.endsWith('_consent')) continue;
    let score = 0;
    for (const tok of tokens) {
      if (entry.normLabel.includes(tok)) score += tok.length >= 5 ? 3 : 2;
    }
    if (score >= 4 && (!best || score > best.score)) {
      best = { field: entry.field, kind: entry.kind, score };
    }
  }
  return best ? { field: best.field, kind: best.kind } : undefined;
}

function hasAnyFilter(f: QueryFilters): boolean {
  return Boolean(
    f.recordType ||
      f.classes.length ||
      f.groups.length ||
      f.gender ||
      f.areas.length ||
      f.divisions.length ||
      f.districts.length ||
      f.operators.length ||
      f.subjects.length ||
      f.instCode ||
      f.demoMode ||
      f.mpo ||
      f.training ||
      f.labIssue ||
      f.compLabIssue ||
      f.libIssue ||
      f.guideDep ||
      f.aiActive ||
      f.statusFilter ||
      f.gpaMin !== undefined ||
      f.gpaMax !== undefined ||
      f.attendanceHigh ||
      f.attendanceLow
  );
}

export function parseQuery(raw: string): ParsedQuery {
  const norm = normalizeQuery(raw);
  const filters = extractFilters(norm);
  const groupBy = detectGroupBy(norm);
  const superlative: 'max' | 'min' | undefined = /সবচেয়ে\s*কম|সর্বনিম্ন|সবথেকে\s*কম|\blowest\b|\bleast\b|\bmin\b|\bminimum\b|\bworst\b/.test(norm)
    ? 'min'
    : /সবচেয়ে\s*বেশি|সর্বোচ্চ|সবথেকে\s*বেশি|শীর্ষ|টপ|\bhighest\b|\bmost\b|\bmax\b|\btop\b|\bbest\b/.test(norm)
      ? 'max'
      : undefined;

  const asksFail = /ফেল|\bfail|\bfeil\b|\bfailed\b/.test(norm);
  const asksPass = /পাস|\bpass|\bpash\b|\bpassed\b/.test(norm);
  const asksGpa = /\bgpa\b|জিপিএ|গড়\s*নম্বর|ফলাফল|রেজাল্ট|\bresult\b|\bfolafol\b/.test(norm);
  const asksList = /তালিকা|লিস্ট|\blist\b|কে\s*কে|কারা\s*কারা|রেকর্ডগুলো\s*দেখাও|\bshow\s*records\b/.test(norm);
  const asksCount = /(কতজন|কত\s*জন|কয়জন|কয়টা|কয়টি|কতটি|কতগুলো|কতগুলা|সংখ্যা|মোট\s*কত|কত(?:\s|$)|\bcount\b|\bhow\s*many\b|\bnumber\s*of\b|\btotal\b|\bkoyta\b|\bkoyti\b|\bkoyjon\b|\bkotojon\b|\bkotogulo\b|\bkotogula\b|\bkoto\s*(?:ti|ta|jon)?\b)/i.test(norm);

  const matchedField = findMatchingField(norm);

  const hasQualifiedStatusFilter = Boolean(filters.mpo || filters.training || filters.labIssue || filters.compLabIssue || filters.libIssue || filters.guideDep || filters.aiActive);
  let metric: MetricId = 'count';
  if (asksList) {
    metric = 'list';
  } else if (filters.subjects.length > 0 && (asksFail || asksPass || asksCount || /কঠিন|দুর্বল|সংকট|নেই|শিক্ষক/.test(norm))) {
    metric = 'subject';
  } else if (asksFail && asksPass) {
    metric = 'pass_fail';
  } else if (asksFail && !filters.statusFilter) {
    metric = 'fail';
  } else if (asksPass && !filters.statusFilter) {
    metric = 'pass';
  } else if (asksGpa) {
    metric = 'gpa';
  } else if (hasQualifiedStatusFilter && asksCount && !groupBy) {
    metric = 'count';
  } else if (matchedField && !/(কতজন|কয়টি|কয়টা|koyti|koyta|koyjon|kotojon)\s*(শিক্ষার্থী|শিক্ষক|ফরম|student|teacher|form|data)/i.test(norm)) {
    // Prefer dynamic field distribution when user asks about a specific survey variable (e.g., income, guide book, attendance, MPO, satisfaction)
    metric = 'field';
  } else if (/কঠিন\s*বিষয়|দুর্বল\s*বিষয়|বিষয়\s*সংকট/.test(norm)) {
    metric = 'subjects_overview';
  } else if (asksCount || groupBy || hasAnyFilter(filters)) {
    metric = 'count';
  }

  const explicitResetFilters = /সব\s*ডাটা|সব\s*রেকর্ড|সকল\s*ডাটা|মোট\s*সারসংক্ষেপ|\ball\s*data\b|\boverall\b/.test(norm);
  const isFollowupDelta =
    norm.length <= 42 &&
    (/^(আর|এবং|তাদের|ওদের|এদের|তার\s*মধ্যে|এর\s*মধ্যে|সেখানে|সেগুলোর|সেক্ষেত্রে|\band\b|\bwhat about\b|\bhow about\b|\bfor\b)/.test(norm) ||
      (hasAnyFilter(filters) && !asksCount && !asksFail && !asksPass && !asksGpa && !matchedField));

  const hasDataSignal = Boolean(
    hasAnyFilter(filters) || groupBy || matchedField || asksFail || asksPass || asksGpa || asksList || asksCount
  );

  return { raw, norm, filters, metric, groupBy, superlative, matchedField, hasDataSignal, isFollowupDelta, explicitResetFilters };
}

function mergeFollowup(curr: ParsedQuery, history: ChatTurn[]): ParsedQuery {
  if (!curr.isFollowupDelta || curr.explicitResetFilters) return curr;
  const lastUser = [...history].reverse().find((h) => h.role === 'user')?.text;
  if (!lastUser) return curr;
  const prev = parseQuery(lastUser);
  if (!prev.hasDataSignal) return curr;

  const mf: QueryFilters = {
    recordType: curr.filters.recordType ?? prev.filters.recordType,
    classes: curr.filters.classes.length ? curr.filters.classes : prev.filters.classes,
    groups: curr.filters.groups.length ? curr.filters.groups : prev.filters.groups,
    gender: curr.filters.gender ?? prev.filters.gender,
    areas: curr.filters.areas.length ? curr.filters.areas : prev.filters.areas,
    divisions: curr.filters.divisions.length ? curr.filters.divisions : prev.filters.divisions,
    districts: curr.filters.districts.length ? curr.filters.districts : prev.filters.districts,
    operators: curr.filters.operators.length ? curr.filters.operators : prev.filters.operators,
    subjects: curr.filters.subjects.length ? curr.filters.subjects : prev.filters.subjects,
    instCode: curr.filters.instCode ?? prev.filters.instCode,
    demoMode: curr.filters.demoMode ?? prev.filters.demoMode,
    mpo: curr.filters.mpo ?? prev.filters.mpo,
    training: curr.filters.training ?? prev.filters.training,
    labIssue: curr.filters.labIssue ?? prev.filters.labIssue,
    compLabIssue: curr.filters.compLabIssue ?? prev.filters.compLabIssue,
    libIssue: curr.filters.libIssue ?? prev.filters.libIssue,
    guideDep: curr.filters.guideDep ?? prev.filters.guideDep,
    aiActive: curr.filters.aiActive ?? prev.filters.aiActive,
    statusFilter: curr.filters.statusFilter ?? prev.filters.statusFilter,
    gpaMin: curr.filters.gpaMin ?? prev.filters.gpaMin,
    gpaMax: curr.filters.gpaMax ?? prev.filters.gpaMax,
    attendanceHigh: curr.filters.attendanceHigh ?? prev.filters.attendanceHigh,
    attendanceLow: curr.filters.attendanceLow ?? prev.filters.attendanceLow,
  };

  // If user switched question type (e.g. "আর ১০ম শ্রেণির?" after "৯ম শ্রেণির ফেল কত?"), inherit prev.metric
  const keepPrevMetric = curr.metric === 'count' && prev.metric !== 'count';
  return {
    ...curr,
    filters: mf,
    metric: keepPrevMetric ? prev.metric : curr.metric,
    groupBy: curr.groupBy ?? prev.groupBy,
    matchedField: curr.matchedField ?? (keepPrevMetric ? prev.matchedField : undefined),
  };
}

export function applyFilters(records: SurveyRecord[], f: QueryFilters, opts?: { skipSubject?: boolean; skipField?: { key: string } }): SurveyRecord[] {
  return records.filter((r) => {
    if (f.recordType && r.type !== f.recordType) return false;
    if (f.demoMode === 'real' && r.isDemo) return false;
    if (f.demoMode === 'demo' && !r.isDemo) return false;
    if (f.instCode && String(r.instCode || '').toUpperCase() !== f.instCode) return false;
    if (f.divisions.length && !f.divisions.includes(String(r.division || ''))) return false;
    if (f.districts.length && !f.districts.includes(String(r.district || ''))) return false;
    if (f.operators.length && !f.operators.includes(fixMember(r.collectorMember))) return false;

    if (f.classes.length && (r.type !== 'student' || !f.classes.includes(String(r.s_q3 || '')))) return false;
    if (f.groups.length && (r.type !== 'student' || !f.groups.includes(String(r.s_q4 || '')))) return false;
    if (f.areas.length && (r.type !== 'student' || !f.areas.includes(String(r.s_q5 || '')))) return false;

    if (f.gender) {
      if (r.type === 'student') {
        const g = String(r.s_q1 || '');
        if (f.gender === 'male' && g !== 'ছেলে') return false;
        if (f.gender === 'female' && g !== 'মেয়ে') return false;
      } else {
        const g = String(r.t_gender || '');
        if (f.gender === 'male' && g !== 'পুরুষ') return false;
        if (f.gender === 'female' && g !== 'নারী') return false;
      }
    }

    if (f.mpo && opts?.skipField?.key !== 't_g1') {
      if (r.type !== 'teacher' || String(r.t_g1 || '') !== f.mpo) return false;
    }
    if (f.training && opts?.skipField?.key !== 't_g13') {
      if (r.type !== 'teacher' || String(r.t_g13 || '') !== f.training) return false;
    }
    if (f.labIssue && opts?.skipField?.key !== 's_q60_sci') {
      if (r.type !== 'student' || !['না', 'এই সুবিধা নেই'].includes(String(r.s_q60_sci || ''))) return false;
    }
    if (f.compLabIssue && opts?.skipField?.key !== 's_q60_comp') {
      if (r.type !== 'student' || !['না', 'এই সুবিধা নেই'].includes(String(r.s_q60_comp || ''))) return false;
    }
    if (f.libIssue && opts?.skipField?.key !== 's_q60_lib') {
      if (r.type !== 'student' || !['না', 'এই সুবিধা নেই'].includes(String(r.s_q60_lib || ''))) return false;
    }
    if (f.guideDep && opts?.skipField?.key !== 's_q18') {
      if (r.type !== 'student' || !['খুব বেশি', 'মোটামুটি'].includes(String(r.s_q18 || ''))) return false;
    }
    if (f.aiActive && opts?.skipField?.key !== 's_q74' && opts?.skipField?.key !== 't_t1') {
      const v = r.type === 'student' ? String(r.s_q74 || '') : String(r.t_t1 || '');
      if (f.aiActive === 'yes' && (!v || v === 'কখনো না')) return false;
      if (f.aiActive === 'no' && v !== 'কখনো না') return false;
    }
    if (f.attendanceHigh && (r.type !== 'student' || String(r.s_q19 || '') !== '৯০% বা তার বেশি')) return false;
    if (f.attendanceLow && (r.type !== 'student' || String(r.s_q19 || '') !== '৫০%-এর কম')) return false;

    if (f.statusFilter && (r.type !== 'student' || String(r.s_q6_status || '') !== f.statusFilter)) return false;

    if (f.gpaMin !== undefined || f.gpaMax !== undefined) {
      if (r.type !== 'student') return false;
      const g = parseNum(r.s_q6_gpa);
      if (!Number.isFinite(g)) return false;
      if (f.gpaMin !== undefined && g < f.gpaMin) return false;
      if (f.gpaMax !== undefined && g > f.gpaMax) return false;
    }

    if (!opts?.skipSubject && f.subjects.length) {
      // Only enforce subject filter when we're NOT on the dedicated subject metric
      const hay = [r.s_q6_fail_sub, r.s_q23, r.s_q62, r.t_gh1, r.t_g10]
        .flatMap((v) => (Array.isArray(v) ? v : v ? [v] : []))
        .map((v) => String(v));
      if (!f.subjects.some((s) => hay.some((h) => h.includes(s)))) return false;
    }

    return true;
  });
}

export function describeFilters(f: QueryFilters): string[] {
  const tags: string[] = [];
  if (f.demoMode === 'real') tags.push('আসল রেকর্ড (ডেমো ছাড়া)');
  if (f.demoMode === 'demo') tags.push('শুধু ডেমো');
  if (f.recordType === 'student') tags.push('শিক্ষার্থী');
  if (f.recordType === 'teacher') tags.push('শিক্ষক');
  if (f.classes.length) tags.push(`${f.classes.join(', ')} শ্রেণি`);
  if (f.groups.length) tags.push(`${f.groups.join(', ')} বিভাগ`);
  if (f.gender === 'male') tags.push(f.recordType === 'teacher' ? 'পুরুষ' : 'ছেলে');
  if (f.gender === 'female') tags.push(f.recordType === 'teacher' ? 'নারী' : 'মেয়ে');
  if (f.areas.length) tags.push(f.areas.join(', '));
  if (f.divisions.length) tags.push(`${f.divisions.join(', ')} বিভাগ (ভৌগোলিক)`);
  if (f.districts.length) tags.push(`${f.districts.join(', ')} জেলা`);
  if (f.operators.length) tags.push(`অপারেটর: ${f.operators.join(', ')}`);
  if (f.instCode) tags.push(`প্রতিষ্ঠান: ${f.instCode}`);
  if (f.mpo === 'হ্যাঁ') tags.push('MPO-ভুক্ত');
  if (f.mpo === 'না') tags.push('নন-MPO');
  if (f.training === 'হ্যাঁ') tags.push('প্রশিক্ষণপ্রাপ্ত');
  if (f.training === 'না') tags.push('প্রশিক্ষণবিহীন');
  if (f.labIssue) tags.push('বিজ্ঞানাগার সংকট');
  if (f.compLabIssue) tags.push('কম্পিউটার ল্যাব সংকট');
  if (f.libIssue) tags.push('লাইব্রেরি সংকট');
  if (f.guideDep) tags.push('গাইড বই নির্ভর');
  if (f.aiActive === 'yes') tags.push('AI ব্যবহারকারী');
  if (f.aiActive === 'no') tags.push('AI ব্যবহার করে না');
  if (f.attendanceHigh) tags.push('৯০%+ উপস্থিতি');
  if (f.attendanceLow) tags.push('৫০%-এর কম উপস্থিতি');
  if (f.statusFilter) tags.push(`${f.statusFilter} করা`);
  if (f.gpaMin !== undefined) tags.push(`GPA ≥ ${toBnNum(f.gpaMin)}`);
  if (f.gpaMax !== undefined) tags.push(`GPA ≤ ${toBnNum(f.gpaMax)}`);
  if (f.subjects.length) tags.push(`বিষয়: ${f.subjects.join(', ')}`);
  return tags;
}

function countByKey(arr: SurveyRecord[], key: string): Array<{ name: string; value: number }> {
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

function gpaStats(arr: SurveyRecord[]) {
  const gs = arr
    .filter((r) => r.type === 'student')
    .map((r) => parseNum(r.s_q6_gpa))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 5)
    .sort((a, b) => a - b);
  if (!gs.length) return { count: 0, mean: 0, median: 0, min: 0, max: 0, gpa5: 0, gpa4Plus: 0, passGpas: 0 };
  const sum = gs.reduce((a, b) => a + b, 0);
  const mid = Math.floor(gs.length / 2);
  const median = gs.length % 2 ? gs[mid] : (gs[mid - 1] + gs[mid]) / 2;
  return {
    count: gs.length,
    mean: Number((sum / gs.length).toFixed(2)),
    median: Number(median.toFixed(2)),
    min: gs[0],
    max: gs[gs.length - 1],
    gpa5: gs.filter((g) => g >= 5).length,
    gpa4Plus: gs.filter((g) => g >= 4).length,
    passGpas: gs.filter((g) => g > 0).length,
  };
}

function pct(part: number, total: number): string {
  if (!total) return '0%';
  return `${toBnNum(((part / total) * 100).toFixed(1))}%`;
}

function groupKeyValue(r: SurveyRecord, dim: GroupByDim): string {
  if (dim === 'class') return String(r.s_q3 || '').trim();
  if (dim === 'group') return String(r.s_q4 || '').trim();
  if (dim === 'gender') return r.type === 'student' ? String(r.s_q1 || '').trim() : String(r.t_gender || '').trim();
  if (dim === 'area') return String(r.s_q5 || '').trim();
  if (dim === 'division') return String(r.division || '').trim();
  if (dim === 'district') return String(r.district || '').trim();
  if (dim === 'operator') return fixMember(r.collectorMember);
  if (dim === 'instCode') return String(r.instCode || '').trim();
  return r.type === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক';
}

const DIM_LABELS: Record<GroupByDim, string> = {
  class: 'শ্রেণি',
  group: 'গ্রুপ/বিভাগ',
  gender: 'লিঙ্গ',
  area: 'এলাকা',
  division: 'বিভাগ',
  district: 'জেলা',
  operator: 'অপারেটর',
  instCode: 'প্রতিষ্ঠান',
  type: 'ফরম ধরন',
};

function makeSuggestions(p: ParsedQuery): string[] {
  if (p.metric === 'fail' || p.metric === 'pass' || p.metric === 'pass_fail') {
    return ['কোন শ্রেণিতে ফেল সবচেয়ে বেশি?', 'গণিতে ফেল কয়জন?', 'দশম শ্রেণির গড় GPA কত?'];
  }
  if (p.metric === 'gpa') {
    return ['কোন শ্রেণিতে গড় GPA সবচেয়ে বেশি?', 'বিজ্ঞান বনাম মানবিকের গড় GPA', 'GPA 4 এর উপরে কতজন?'];
  }
  if (p.metric === 'subject') {
    return ['শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী?', 'কোন শ্রেণিতে ফেল সবচেয়ে বেশি?', 'ইংরেজিতে শিক্ষক সংকট কতজন?'];
  }
  return ['৯ম শ্রেণির ফেল কত?', 'কোন জেলায় সবচেয়ে বেশি ফরম?', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'];
}

export function runCompositionalQuery(
  rawQuestion: string,
  allRecords: SurveyRecord[],
  history: ChatTurn[] = []
): AIInsightResponse | null {
  const parsed0 = parseQuery(rawQuestion);
  const parsed = mergeFollowup(parsed0, history);
  if (!parsed.hasDataSignal) return null;

  const t0 = performance.now();
  const isFieldMetric = parsed.metric === 'field' && Boolean(parsed.matchedField);
  const skipSubject = parsed.metric === 'subject';
  const skipKey = isFieldMetric && parsed.matchedField ? parsed.matchedField.field.k : undefined;
  const filtered = applyFilters(allRecords, parsed.filters, {
    skipSubject,
    skipField: skipKey ? { key: skipKey } : undefined,
  });

  const displayFilters: QueryFilters = skipKey
    ? {
        ...parsed.filters,
        mpo: skipKey === 't_g1' ? undefined : parsed.filters.mpo,
        training: skipKey === 't_g13' ? undefined : parsed.filters.training,
        labIssue: skipKey === 's_q60_sci' ? undefined : parsed.filters.labIssue,
        compLabIssue: skipKey === 's_q60_comp' ? undefined : parsed.filters.compLabIssue,
        libIssue: skipKey === 's_q60_lib' ? undefined : parsed.filters.libIssue,
        guideDep: skipKey === 's_q18' ? undefined : parsed.filters.guideDep,
        aiActive: skipKey === 's_q74' || skipKey === 't_t1' ? undefined : parsed.filters.aiActive,
      }
    : parsed.filters;
  const filterTags = describeFilters(displayFilters);
  const scopeLabel = filterTags.length ? filterTags.join(' · ') : 'সকল লাইভ রেকর্ড';
  const students = filtered.filter((r) => r.type === 'student');
  const teachers = filtered.filter((r) => r.type === 'teacher');

  const thoughtLines = [
    `শনাক্তকৃত ফিল্টার: ${scopeLabel}`,
    `ম্যাচ করা রেকর্ড: ${toBnNum(filtered.length)}টি (শিক্ষার্থী ${toBnNum(students.length)}, শিক্ষক ${toBnNum(teachers.length)}) / মোট ${toBnNum(allRecords.length)}`,
    `হিসাবের ধরন: ${parsed.metric}${parsed.groupBy ? ` (গ্রুপ: ${DIM_LABELS[parsed.groupBy]})` : ''}`,
  ];

  // Empty-database or zero-match honest response
  if (!allRecords.length) {
    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: thoughtLines.join('\n'),
      answer: 'ডাটাবেজে এখনো কোনো রেকর্ড জমা পড়েনি। প্রথমে ড্যাশবোর্ড থেকে **ডাটা লোড** অথবা নতুন ফরম এন্ট্রি করলে আমি সঙ্গে সঙ্গে নির্ভুল হিসাব করে দেখাব!',
      highlights: [{ label: 'মোট ফরম', value: '০টি' }],
      suggestions: ['মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা', 'BMEPAP প্রজেক্ট সম্পর্কে বলো'],
    };
  }

  // 1) GROUP-BY COMPARISON (e.g., "কোন শ্রেণিতে ফেল সবচেয়ে বেশি?", "কোন জেলায় সবচেয়ে বেশি ফরম?", "ছেলে বনাম মেয়ে")
  if (parsed.groupBy) {
    const dim = parsed.groupBy;
    const basePool =
      dim === 'class' || dim === 'group' || dim === 'area' || parsed.metric === 'fail' || parsed.metric === 'pass' || parsed.metric === 'pass_fail' || parsed.metric === 'gpa'
        ? students
        : filtered;

    const buckets = new Map<string, SurveyRecord[]>();
    for (const r of basePool) {
      const k = groupKeyValue(r, dim);
      if (!k) continue;
      const list = buckets.get(k) || [];
      list.push(r);
      buckets.set(k, list);
    }

    const orderClass = ['৯ম', '১০ম', 'একাদশ', 'দ্বাদশ'];
    const entries = [...buckets.entries()].map(([name, rows]) => {
      const sRows = rows.filter((r) => r.type === 'student');
      const pass = sRows.filter((r) => r.s_q6_status === 'পাস').length;
      const fail = sRows.filter((r) => r.s_q6_status === 'ফেল').length;
      const pf = pass + fail;
      const failPct = pf ? Number(((fail / pf) * 100).toFixed(1)) : 0;
      const passPct = pf ? Number(((pass / pf) * 100).toFixed(1)) : 0;
      const gs = gpaStats(sRows);
      return {
        name,
        total: rows.length,
        student: sRows.length,
        teacher: rows.length - sRows.length,
        pass,
        fail,
        failPct,
        passPct,
        meanGpa: gs.mean,
      };
    });

    if (!entries.length) {
      return {
        engine: 'local-semantic',
        elapsedMs: Math.round(performance.now() - t0),
        thoughtSummary: thoughtLines.join('\n'),
        answer: `**${scopeLabel}** ফিল্টারে ${DIM_LABELS[dim]}ভিত্তিক কোনো রেকর্ড পাওয়া যায়নি।`,
        highlights: [{ label: 'ম্যাচ', value: '০টি' }],
        suggestions: makeSuggestions(parsed),
      };
    }

    const metricKey: 'fail' | 'pass' | 'meanGpa' | 'total' =
      parsed.metric === 'fail' ? 'fail' : parsed.metric === 'pass' ? 'pass' : parsed.metric === 'gpa' ? 'meanGpa' : 'total';

    const sorted = [...entries].sort((a, b) =>
      parsed.superlative === 'min' ? a[metricKey] - b[metricKey] : b[metricKey] - a[metricKey]
    );
    const chartRows =
      dim === 'class' && !parsed.superlative
        ? [...entries].sort((a, b) => orderClass.indexOf(a.name) - orderClass.indexOf(b.name))
        : sorted.slice(0, 12);

    const winner = sorted[0];
    const leadWord = parsed.superlative === 'min' ? 'সর্বনিম্ন' : 'সর্বোচ্চ';
    let answer = '';
    let chart: AIChartSpec;
    let table: AITableSpec;
    let highlights: Array<{ label: string; value: string }>;

    if (metricKey === 'fail') {
      answer = `**${scopeLabel}** ডাটায় ${DIM_LABELS[dim]}ভিত্তিক বিশ্লেষণে ${leadWord} ফেল দেখা গেছে **${winner.name}**-এ — মোট **${toBnNum(winner.total)} জনের** মধ্যে **${toBnNum(winner.fail)} জন ফেল** (**${toBnNum(winner.failPct)}%**)।`;
      highlights = sorted.slice(0, 3).map((x) => ({ label: x.name, value: `${toBnNum(x.fail)} জন (${toBnNum(x.failPct)}%)` }));
      chart = {
        title: `${DIM_LABELS[dim]}ভিত্তিক পাস বনাম ফেল`,
        keys: [
          { key: 'pass', label: 'পাস', color: '#2DD4BF' },
          { key: 'fail', label: 'ফেল', color: '#FB7185' },
        ],
        rows: chartRows.map((x) => ({ name: x.name, pass: x.pass, fail: x.fail })),
      };
      table = {
        headers: [DIM_LABELS[dim], 'শিক্ষার্থী', 'পাস', 'ফেল', 'ফেলের হার'],
        rows: sorted.slice(0, 10).map((x) => [x.name, toBnNum(x.total), toBnNum(x.pass), toBnNum(x.fail), `${toBnNum(x.failPct)}%`]),
      };
    } else if (metricKey === 'pass') {
      answer = `**${scopeLabel}** ডাটায় ${DIM_LABELS[dim]}ভিত্তিক বিশ্লেষণে ${leadWord} পাস দেখা গেছে **${winner.name}**-এ — **${toBnNum(winner.pass)} জন পাস** (**${toBnNum(winner.passPct)}%**, গড় GPA **${toBnNum(winner.meanGpa.toFixed(2))}**)।`;
      highlights = sorted.slice(0, 3).map((x) => ({ label: x.name, value: `${toBnNum(x.passPct)}%` }));
      chart = {
        title: `${DIM_LABELS[dim]}ভিত্তিক পাসের হার (%)`,
        keys: [{ key: 'value', label: 'পাসের হার %', color: '#2DD4BF' }],
        rows: chartRows.map((x) => ({ name: x.name, value: x.passPct })),
      };
      table = {
        headers: [DIM_LABELS[dim], 'শিক্ষার্থী', 'পাস', 'ফেল', 'পাসের হার'],
        rows: sorted.slice(0, 10).map((x) => [x.name, toBnNum(x.total), toBnNum(x.pass), toBnNum(x.fail), `${toBnNum(x.passPct)}%`]),
      };
    } else if (metricKey === 'meanGpa') {
      answer = `**${scopeLabel}** ডাটায় ${DIM_LABELS[dim]}ভিত্তিক গড় GPA-তে ${leadWord} **${winner.name}** (**${toBnNum(winner.meanGpa.toFixed(2))}**, n=${toBnNum(winner.student)})।`;
      highlights = sorted.slice(0, 3).map((x) => ({ label: x.name, value: toBnNum(x.meanGpa.toFixed(2)) }));
      chart = {
        title: `${DIM_LABELS[dim]}ভিত্তিক গড় GPA`,
        keys: [{ key: 'value', label: 'গড় GPA', color: '#F59E0B' }],
        rows: chartRows.map((x) => ({ name: x.name, value: x.meanGpa })),
      };
      table = {
        headers: [DIM_LABELS[dim], 'শিক্ষার্থী', 'গড় GPA', 'পাসের হার'],
        rows: sorted.slice(0, 10).map((x) => [x.name, toBnNum(x.student), toBnNum(x.meanGpa.toFixed(2)), `${toBnNum(x.passPct)}%`]),
      };
    } else {
      answer = `**${scopeLabel}** ডাটায় ${DIM_LABELS[dim]}ভিত্তিক ${leadWord} রেকর্ড রয়েছে **${winner.name}**-এ — মোট **${toBnNum(winner.total)}টি** (${pct(winner.total, basePool.length)})।`;
      highlights = sorted.slice(0, 3).map((x) => ({ label: x.name, value: `${toBnNum(x.total)}টি` }));
      chart = {
        title: `${DIM_LABELS[dim]}ভিত্তিক রেকর্ড সংখ্যা`,
        keys:
          dim === 'operator'
            ? [
                { key: 'student', label: 'শিক্ষার্থী', color: '#2DD4BF' },
                { key: 'teacher', label: 'শিক্ষক', color: '#F59E0B' },
              ]
            : [{ key: 'value', label: 'রেকর্ড', color: '#38BDF8' }],
        rows:
          dim === 'operator'
            ? chartRows.map((x) => ({ name: x.name, student: x.student, teacher: x.teacher }))
            : chartRows.map((x) => ({ name: x.name, value: x.total })),
      };
      table = {
        headers: [DIM_LABELS[dim], 'মোট', 'অংশ (%)'],
        rows: sorted.slice(0, 12).map((x) => [x.name, toBnNum(x.total), pct(x.total, basePool.length)]),
      };
    }

    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: thoughtLines.join('\n'),
      answer,
      highlights,
      chart,
      table,
      suggestions: makeSuggestions(parsed),
    };
  }

  // 2) SPECIFIC SUBJECT ANALYSIS (e.g., "গণিতে ফেল কয়জন?", "ইংরেজিতে শিক্ষক সংকট কতজন?")
  if (parsed.metric === 'subject' && parsed.filters.subjects.length) {
    const subj = parsed.filters.subjects[0];
    const failMatch = students.filter((r) => String(r.s_q6_fail_sub || '').includes(subj)).length;
    const hardMatch = students.filter((r) => Array.isArray(r.s_q23) && r.s_q23.some((x) => String(x).includes(subj))).length;
    const noSkilledT = students.filter((r) => Array.isArray(r.s_q62) && r.s_q62.some((x) => String(x).includes(subj))).length;
    const tWeak = teachers.filter((r) => Array.isArray(r.t_gh1) && r.t_gh1.some((x) => String(x).includes(subj))).length;
    const tShort = teachers.filter((r) => Array.isArray(r.t_g10) && r.t_g10.some((x) => String(x).includes(subj))).length;

    const filterNoSubj = filterTags.filter((t) => !t.startsWith('বিষয়:'));
    const scopeText = filterNoSubj.length ? `**${filterNoSubj.join(' · ')}** পরিসরে ` : '';

    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: thoughtLines.join('\n'),
      answer: `${scopeText}**${subj}** বিষয়ের নির্ভুল লাইভ হিসাব:\n\n• **ফেল করা শিক্ষার্থী:** **${toBnNum(failMatch)} জন** (মোট ${toBnNum(students.length)} জনের ${pct(failMatch, students.length)})\n• **কঠিন মনে করে:** **${toBnNum(hardMatch)} জন** শিক্ষার্থী (${pct(hardMatch, students.length)})\n• **দক্ষ শিক্ষক নেই বলে জানিয়েছে:** **${toBnNum(noSkilledT)} জন** শিক্ষার্থী\n• **শিক্ষকদের মতে দুর্বল / সংকট:** দুর্বল **${toBnNum(tWeak)} জন**, শিক্ষক সংকট **${toBnNum(tShort)} জন**`,
      highlights: [
        { label: `${subj} ফেল`, value: `${toBnNum(failMatch)} জন` },
        { label: 'কঠিন বলেছে', value: `${toBnNum(hardMatch)} জন` },
        { label: 'শিক্ষক সংকট', value: `${toBnNum(tShort)} জন` },
      ],
      chart: {
        title: `${subj} বিষয়ভিত্তিক সূচক`,
        keys: [{ key: 'value', label: 'সংখ্যা', color: '#FB7185' }],
        rows: [
          { name: 'ফেল', value: failMatch },
          { name: 'কঠিন', value: hardMatch },
          { name: 'শিক্ষক নেই (শি.)', value: noSkilledT },
          { name: 'দুর্বল (শিক্ষক)', value: tWeak },
          { name: 'সংকট (শিক্ষক)', value: tShort },
        ],
      },
      suggestions: ['শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী?', 'কোন শ্রেণিতে ফেল সবচেয়ে বেশি?', 'ইংরেজিতে ফেল কয়জন?'],
    };
  }

  // Zero filtered rows check for all remaining metrics
  if (!filtered.length) {
    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: thoughtLines.join('\n'),
      answer: `**${scopeLabel}** শর্তের সাথে মিলে এমন কোনো রেকর্ড বর্তমান **${toBnNum(allRecords.length)}টি** ডাটার মধ্যে নেই (**০টি**)।\n\nফিল্টার একটু শিথিল করে (যেমন: শুধু শ্রেণি বা শুধু বিভাগ দিয়ে) আবার জিজ্ঞেস করে দেখতে পারো।`,
      highlights: [{ label: 'ম্যাচ করা রেকর্ড', value: '০টি' }],
      suggestions: ['৯ম শ্রেণির শিক্ষার্থী কতজন?', 'কোন জেলায় সবচেয়ে বেশি ফরম?', 'সব ডাটার সারসংক্ষেপ দাও'],
    };
  }

  // 3) FAIL / PASS / PASS-FAIL (STRICTLY on the filtered subset!)
  if (parsed.metric === 'fail' || parsed.metric === 'pass' || parsed.metric === 'pass_fail') {
    const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
    const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
    const pfTotal = pass + fail;
    const gs = gpaStats(students);
    const failSubs = countByKey(
      students.filter((r) => r.s_q6_status === 'ফেল'),
      's_q6_fail_sub'
    ).slice(0, 4);

    if (!pfTotal) {
      return {
        engine: 'local-semantic',
        elapsedMs: Math.round(performance.now() - t0),
        thoughtSummary: thoughtLines.join('\n'),
        answer: `**${scopeLabel}** শর্তে **${toBnNum(filtered.length)}টি** রেকর্ড আছে, তবে এতে শিক্ষার্থীর পাস/ফেল ফলাফল পাওয়া যায়নি।`,
        highlights: [{ label: 'মোট রেকর্ড', value: `${toBnNum(filtered.length)}টি` }],
        suggestions: makeSuggestions(parsed),
      };
    }

    const failLine = failSubs.length
      ? `\n\n• **ফেল করা শীর্ষ বিষয়:** ${failSubs.map((s) => `${s.name} (${toBnNum(s.value)} জন)`).join(', ')}`
      : '';

    const headline =
      parsed.metric === 'fail'
        ? `**${scopeLabel}**-এর মোট **${toBnNum(pfTotal)} জন** শিক্ষার্থীর মধ্যে **ফেল করেছে ${toBnNum(fail)} জন** (**${pct(fail, pfTotal)}**)। পাস করেছে **${toBnNum(pass)} জন** (${pct(pass, pfTotal)}) এবং গড় GPA **${toBnNum(gs.mean.toFixed(2))}**।${failLine}`
        : parsed.metric === 'pass'
          ? `**${scopeLabel}**-এর মোট **${toBnNum(pfTotal)} জন** শিক্ষার্থীর মধ্যে **পাস করেছে ${toBnNum(pass)} জন** (**${pct(pass, pfTotal)}**)। ফেল করেছে **${toBnNum(fail)} জন** (${pct(fail, pfTotal)}) এবং গড় GPA **${toBnNum(gs.mean.toFixed(2))}**।`
          : `**${scopeLabel}**-এর ফলাফল বিশ্লেষণ (মোট **${toBnNum(pfTotal)} জন**):\n\n• **পাস:** **${toBnNum(pass)} জন** (${pct(pass, pfTotal)})\n• **ফেল:** **${toBnNum(fail)} জন** (${pct(fail, pfTotal)})\n• **গড় GPA:** **${toBnNum(gs.mean.toFixed(2))}**${failLine}`;

    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: thoughtLines.join('\n'),
      answer: headline,
      highlights: [
        { label: 'মোট শিক্ষার্থী', value: `${toBnNum(pfTotal)} জন` },
        { label: 'ফেল', value: `${toBnNum(fail)} জন (${pct(fail, pfTotal)})` },
        { label: 'পাস', value: `${toBnNum(pass)} জন (${pct(pass, pfTotal)})` },
        { label: 'গড় GPA', value: toBnNum(gs.mean.toFixed(2)) },
      ],
      chart: {
        title: `${scopeLabel} — পাস বনাম ফেল`,
        keys: [
          { key: 'pass', label: 'পাস', color: '#2DD4BF' },
          { key: 'fail', label: 'ফেল', color: '#FB7185' },
        ],
        rows: [{ name: filterTags.slice(0, 2).join(' ') || 'মোট', pass, fail }],
      },
      suggestions: makeSuggestions(parsed),
    };
  }

  // 4) GPA STATISTICS
  if (parsed.metric === 'gpa') {
    const gs = gpaStats(students);
    if (!gs.count) {
      return {
        engine: 'local-semantic',
        elapsedMs: Math.round(performance.now() - t0),
        thoughtSummary: thoughtLines.join('\n'),
        answer: `**${scopeLabel}** পরিসরে কোনো শিক্ষার্থীর GPA তথ্য পাওয়া যায়নি।`,
        highlights: [{ label: 'ম্যাচ', value: `${toBnNum(filtered.length)}টি` }],
        suggestions: makeSuggestions(parsed),
      };
    }

    const bins = [
      { name: '0 (ফেল)', value: students.filter((r) => parseNum(r.s_q6_gpa) === 0).length },
      { name: '2.0–2.99', value: students.filter((r) => { const g = parseNum(r.s_q6_gpa); return g >= 2 && g < 3; }).length },
      { name: '3.0–3.99', value: students.filter((r) => { const g = parseNum(r.s_q6_gpa); return g >= 3 && g < 4; }).length },
      { name: '4.0–4.99', value: students.filter((r) => { const g = parseNum(r.s_q6_gpa); return g >= 4 && g < 5; }).length },
      { name: '5.00 (A+)', value: students.filter((r) => parseNum(r.s_q6_gpa) === 5).length },
    ];

    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: thoughtLines.join('\n'),
      answer: `**${scopeLabel}** পরিসরের **${toBnNum(gs.count)} জন** শিক্ষার্থীর GPA বিশ্লেষণ:\n\n• **গড় GPA:** **${toBnNum(gs.mean.toFixed(2))}** | **মধ্যমা (Median):** **${toBnNum(gs.median.toFixed(2))}**\n• **সর্বোচ্চ:** **${toBnNum(gs.max.toFixed(2))}** | **সর্বনিম্ন:** **${toBnNum(gs.min.toFixed(2))}**\n• **GPA 4.0+:** **${toBnNum(gs.gpa4Plus)} জন** (${pct(gs.gpa4Plus, gs.count)}) | **GPA 5.0:** **${toBnNum(gs.gpa5)} জন**`,
      highlights: [
        { label: 'গড় GPA', value: toBnNum(gs.mean.toFixed(2)) },
        { label: 'মধ্যমা', value: toBnNum(gs.median.toFixed(2)) },
        { label: 'GPA 4.0+', value: `${toBnNum(gs.gpa4Plus)} জন` },
        { label: 'শিক্ষার্থী', value: `${toBnNum(gs.count)} জন` },
      ],
      chart: {
        title: `${scopeLabel} — GPA বণ্টন`,
        keys: [{ key: 'value', label: 'শিক্ষার্থী', color: '#F59E0B' }],
        rows: bins,
      },
      suggestions: makeSuggestions(parsed),
    };
  }

  // 5) DYNAMIC 249-FIELD BREAKDOWN (answers ANY question in Student or Teacher schema!)
  if (parsed.metric === 'field' && parsed.matchedField) {
    const { field, kind } = parsed.matchedField;
    const pool = kind === 'student' ? students : teachers;
    const label = cleanFieldLabel(field.l);

    if (!pool.length) {
      return {
        engine: 'local-semantic',
        elapsedMs: Math.round(performance.now() - t0),
        thoughtSummary: thoughtLines.join('\n'),
        answer: `**${label}** ফিল্ডটি **${kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'}** ফরমের — কিন্তু বর্তমান ফিল্টারে (${scopeLabel}) কোনো ${kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'} রেকর্ড নেই।`,
        highlights: [],
        suggestions: makeSuggestions(parsed),
      };
    }

    if (field.t === 'number') {
      const nums = pool.map((r) => parseNum(r[field.k])).filter((n) => Number.isFinite(n));
      if (!nums.length) {
        return {
          engine: 'local-semantic',
          elapsedMs: Math.round(performance.now() - t0),
          thoughtSummary: thoughtLines.join('\n'),
          answer: `**${scopeLabel}** পরিসরে **${label}** ফিল্ডে কোনো সংখ্যাগত তথ্য নেই।`,
          highlights: [],
          suggestions: makeSuggestions(parsed),
        };
      }
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      return {
        engine: 'local-semantic',
        elapsedMs: Math.round(performance.now() - t0),
        thoughtSummary: thoughtLines.join('\n'),
        answer: `**${scopeLabel}** পরিসরে **${label}** (মোট ${toBnNum(nums.length)} জন):\n\n• **গড়:** **${toBnNum(mean.toFixed(2))}**\n• **সর্বোচ্চ:** **${toBnNum(Math.max(...nums))}** | **সর্বনিম্ন:** **${toBnNum(Math.min(...nums))}**`,
        highlights: [
          { label: 'গড়', value: toBnNum(mean.toFixed(2)) },
          { label: 'সর্বোচ্চ', value: toBnNum(Math.max(...nums)) },
          { label: 'সর্বনিম্ন', value: toBnNum(Math.min(...nums)) },
        ],
        suggestions: makeSuggestions(parsed),
      };
    }

    const dist = countByKey(pool, field.k);
    const totalAnswered = pool.filter((r) => {
      const v = r[field.k];
      return Array.isArray(v) ? v.length > 0 : Boolean(v && String(v).trim());
    }).length;

    if (!dist.length) {
      return {
        engine: 'local-semantic',
        elapsedMs: Math.round(performance.now() - t0),
        thoughtSummary: thoughtLines.join('\n'),
        answer: `**${scopeLabel}** পরিসরে **${label}** প্রশ্নের কোনো উত্তর এখনো জমা পড়েনি।`,
        highlights: [{ label: 'উত্তরদাতা', value: '০ জন' }],
        suggestions: makeSuggestions(parsed),
      };
    }

    const top = dist[0];
    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: thoughtLines.join('\n'),
      answer: `**${scopeLabel}** পরিসরে **${label}** বিশ্লেষণ (উত্তরদাতা: **${toBnNum(totalAnswered)} জন**):\n\n• শীর্ষ উত্তর: **${top.name}** — **${toBnNum(top.value)} জন** (${pct(top.value, totalAnswered)})\n${dist.slice(1, 5).map((d) => `• ${d.name}: **${toBnNum(d.value)} জন** (${pct(d.value, totalAnswered)})`).join('\n')}`,
      highlights: dist.slice(0, 3).map((d) => ({ label: d.name.slice(0, 18), value: `${toBnNum(d.value)} (${pct(d.value, totalAnswered)})` })),
      chart: {
        title: `${label} (${scopeLabel})`,
        keys: [{ key: 'value', label: 'উত্তরদাতা', color: '#2DD4BF' }],
        rows: dist.slice(0, 8).map((d) => ({ name: d.name.slice(0, 18), value: d.value })),
      },
      table: {
        headers: ['উত্তর', 'সংখ্যা', 'শতাংশ'],
        rows: dist.slice(0, 12).map((d) => [d.name, toBnNum(d.value), pct(d.value, totalAnswered)]),
      },
      suggestions: makeSuggestions(parsed),
    };
  }

  // 6) RECORD LIST TABLE
  if (parsed.metric === 'list') {
    const limMatch = parsed.norm.match(/(?:1ম|প্রথম|top|first|show)\s*(\d{1,2})\s*(?:টা|টি|জন|row|record)?/i);
    const lim = limMatch ? Math.min(25, Math.max(1, Number(limMatch[1]))) : 12;
    const sample = filtered.slice(0, lim);
    return {
      engine: 'local-semantic',
      elapsedMs: Math.round(performance.now() - t0),
      thoughtSummary: thoughtLines.join('\n'),
      answer: `**${scopeLabel}** শর্তে মোট **${toBnNum(filtered.length)}টি** রেকর্ড পাওয়া গেছে। নিচে প্রথম **${toBnNum(sample.length)}টি** দেখানো হলো।`,
      highlights: [
        { label: 'মোট ম্যাচ', value: `${toBnNum(filtered.length)}টি` },
        { label: 'শিক্ষার্থী', value: `${toBnNum(students.length)}টি` },
        { label: 'শিক্ষক', value: `${toBnNum(teachers.length)}টি` },
      ],
      table: {
        headers: ['ফরম নং', 'প্রতিষ্ঠান', 'জেলা', 'শ্রেণি/ধরন', 'ফলাফল/GPA'],
        rows: sample.map((r) => [
          String(r.formNo || '—'),
          String(r.instCode || '—'),
          String(r.district || '—'),
          r.type === 'student' ? String(r.s_q3 || 'শিক্ষার্থী') : 'শিক্ষক',
          r.type === 'student' ? `${String(r.s_q6_status || '—')} (${r.s_q6_gpa ?? '—'})` : String(r.t_g1 || '—'),
        ]),
      },
      suggestions: makeSuggestions(parsed),
    };
  }

  // 7) EXACT COUNT & BREAKDOWN (human-centric Bengali phrasing!)
  const gs = gpaStats(students);
  const pass = students.filter((r) => r.s_q6_status === 'পাস').length;
  const fail = students.filter((r) => r.s_q6_status === 'ফেল').length;
  const pfTotal = pass + fail;
  const allStudentsCount = allRecords.filter((r) => r.type === 'student').length;
  const allTeachersCount = allRecords.filter((r) => r.type === 'teacher').length;
  const denom = parsed.filters.recordType === 'student' ? allStudentsCount : parsed.filters.recordType === 'teacher' ? allTeachersCount : allRecords.length;
  const isUnfilteredTypeTotal =
    (parsed.filters.recordType === 'student' && students.length === allStudentsCount && filterTags.length <= 1) ||
    (parsed.filters.recordType === 'teacher' && teachers.length === allTeachersCount && filterTags.length <= 1) ||
    (!parsed.filters.recordType && filtered.length === allRecords.length && filterTags.length === 0);

  let breakdownChart: AIChartSpec | undefined;
  if (!parsed.filters.groups.length && students.length >= 2) {
    const byGrp = countByKey(students, 's_q4');
    if (byGrp.length >= 2) {
      breakdownChart = {
        title: `${scopeLabel} — গ্রুপভিত্তিক বণ্টন`,
        keys: [{ key: 'value', label: 'শিক্ষার্থী', color: '#2DD4BF' }],
        rows: byGrp.map((x) => ({ name: x.name, value: x.value })),
      };
    }
  } else if (students.length > 0 && !parsed.filters.classes.length) {
    const byCls = countByKey(students, 's_q3');
    if (byCls.length >= 2) {
      breakdownChart = {
        title: `${scopeLabel} — শ্রেণিভিত্তিক বণ্টন`,
        keys: [{ key: 'value', label: 'শিক্ষার্থী', color: '#38BDF8' }],
        rows: byCls.map((x) => ({ name: x.name, value: x.value })),
      };
    }
  }
  if (!breakdownChart && filtered.length >= 2) {
    const byDiv = countByKey(filtered, 'division').slice(0, 8);
    if (byDiv.length >= 2) {
      breakdownChart = {
        title: `${scopeLabel} — বিভাগভিত্তিক বণ্টন`,
        keys: [{ key: 'value', label: 'ফরম', color: '#38BDF8' }],
        rows: byDiv.map((x) => ({ name: x.name, value: x.value })),
      };
    }
  }

  const lines: string[] = [];
  if (parsed.filters.recordType === 'student') {
    if (isUnfilteredTypeTotal) {
      lines.push(`আমাদের ডাটাবেজে এখন মোট **${toBnNum(students.length)} জন শিক্ষার্থীর** তথ্য রয়েছে (মোট **${toBnNum(allRecords.length)}টি** রেকর্ডের **${pct(students.length, allRecords.length)}**)।`);
    } else {
      lines.push(`**${scopeLabel}** মিলিয়ে এখন মোট **${toBnNum(students.length)} জন** শিক্ষার্থী রয়েছে (সকল শিক্ষার্থীর **${pct(students.length, denom)}**)।`);
    }
    if (pfTotal) {
      lines.push(`\n• এর মধ্যে **পাস করেছে ${toBnNum(pass)} জন** (${pct(pass, pfTotal)}) আর **ফেল করেছে ${toBnNum(fail)} জন** (${pct(fail, pfTotal)})।\n• **গড় GPA:** **${toBnNum(gs.mean.toFixed(2))}**।`);
    }
  } else if (parsed.filters.recordType === 'teacher') {
    const mpoYes = teachers.filter((r) => r.t_g1 === 'হ্যাঁ').length;
    const trained = teachers.filter((r) => r.t_g13 === 'হ্যাঁ').length;
    if (isUnfilteredTypeTotal) {
      lines.push(`আমাদের ডাটাবেজে এখন মোট **${toBnNum(teachers.length)} জন শিক্ষকের** তথ্য রয়েছে (মোট **${toBnNum(allRecords.length)}টি** রেকর্ডের **${pct(teachers.length, allRecords.length)}**)।`);
    } else {
      lines.push(`**${scopeLabel}** মিলিয়ে এখন মোট **${toBnNum(teachers.length)} জন** শিক্ষক রয়েছে (সকল শিক্ষকের **${pct(teachers.length, denom)}**)।`);
    }
    lines.push(`\n• এর মধ্যে **MPO-ভুক্ত ${toBnNum(mpoYes)} জন** এবং **প্রশিক্ষণপ্রাপ্ত ${toBnNum(trained)} জন**।`);
  } else {
    if (isUnfilteredTypeTotal) {
      lines.push(`আমাদের ডাটাবেজে এখন মোট **${toBnNum(filtered.length)}টি ফরম** জমা আছে।`);
    } else {
      lines.push(`**${scopeLabel}** শর্তে মোট **${toBnNum(filtered.length)}টি** ফরম পাওয়া গেছে (সকল রেকর্ডের **${pct(filtered.length, denom)}**)।`);
    }
    lines.push(`\n• **শিক্ষার্থী:** **${toBnNum(students.length)} জন** | **শিক্ষক:** **${toBnNum(teachers.length)} জন**`);
    if (pfTotal) lines.push(`• **গড় GPA:** **${toBnNum(gs.mean.toFixed(2))}** | **পাস:** ${toBnNum(pass)} জন | **ফেল:** ${toBnNum(fail)} জন`);
  }

  return {
    engine: 'local-semantic',
    elapsedMs: Math.round(performance.now() - t0),
    thoughtSummary: thoughtLines.join('\n'),
    answer: lines.join('\n'),
    highlights: [
      { label: parsed.filters.recordType === 'student' ? 'শিক্ষার্থী' : parsed.filters.recordType === 'teacher' ? 'শিক্ষক' : 'মোট রেকর্ড', value: `${toBnNum(filtered.length)}${parsed.filters.recordType ? ' জন' : 'টি'}` },
      ...(parsed.filters.recordType !== 'teacher' && pfTotal
        ? [
            { label: 'পাস / ফেল', value: `${toBnNum(pass)} / ${toBnNum(fail)}` },
            { label: 'গড় GPA', value: toBnNum(gs.mean.toFixed(2)) },
          ]
        : [{ label: 'শিক্ষক', value: `${toBnNum(teachers.length)} জন` }]),
      {
        label: isUnfilteredTypeTotal ? 'মোট ডাটার অংশ' : 'ফিল্টারের অংশ',
        value: isUnfilteredTypeTotal ? pct(filtered.length, allRecords.length) : pct(filtered.length, denom),
      },
    ],
    chart: breakdownChart,
    suggestions: makeSuggestions(parsed),
  };
}

/**
 * Rich slice summary injected into Gemini Live contextSnapshot (`Code.gs v6.4.0`)
 * so even cloud Gemini always sees exact class/group/gender/area numbers.
 */
export function buildSliceSummary(records: SurveyRecord[]): string {
  const students = records.filter((r) => r.type === 'student');
  const byClass = ['৯ম', '১০ম', 'একাদশ', 'দ্বাদশ']
    .map((c) => {
      const rs = students.filter((r) => r.s_q3 === c);
      const p = rs.filter((r) => r.s_q6_status === 'পাস').length;
      const fl = rs.filter((r) => r.s_q6_status === 'ফেল').length;
      const g = gpaStats(rs);
      return `${c}:n=${rs.length}(P:${p},F:${fl},GPA:${g.mean})`;
    })
    .join(' | ');
  const byGroup = ['বিজ্ঞান', 'মানবিক', 'ব্যবসায় শিক্ষা']
    .map((gr) => {
      const rs = students.filter((r) => r.s_q4 === gr);
      const fl = rs.filter((r) => r.s_q6_status === 'ফেল').length;
      return `${gr}:n=${rs.length}(F:${fl},GPA:${gpaStats(rs).mean})`;
    })
    .join(' | ');
  const byGender = ['ছেলে', 'মেয়ে']
    .map((gd) => {
      const rs = students.filter((r) => r.s_q1 === gd);
      const fl = rs.filter((r) => r.s_q6_status === 'ফেল').length;
      return `${gd}:n=${rs.length}(F:${fl},GPA:${gpaStats(rs).mean})`;
    })
    .join(' | ');
  const byArea = countByKey(students, 's_q5')
    .map((a) => `${a.name}:${a.value}`)
    .join(', ');
  return [
    `Class breakdown: ${byClass}`,
    `Group breakdown: ${byGroup}`,
    `Gender breakdown: ${byGender}`,
    `Area breakdown: ${byArea || 'N/A'}`,
  ].join('\n');
}
