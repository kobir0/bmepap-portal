export interface YearlyPassPoint {
  year: string;
  madrasah: number;
  allBoards: number;
  technical: number;
  madrasahGpa5: number;
  madrasahFail: number;
}

export interface BoardComparisonPoint {
  board: string;
  pass2024: number | null;
  pass2025: number;
  pass2026: number | null;
  isMadrasah?: boolean;
}

export interface ResearchArticle {
  id: string;
  category: string;
  readTime: string;
  title: string;
  excerpt: string;
  body: string[];
  keyTakeaways: string[];
}

/**
 * Verified public examination statistics published by Bangladesh Education Boards
 * and cited in The Daily Star, Prothom Alo, The Business Standard, Dhaka Tribune, and Daily Sun.
 */
export const DAKHIL_TREND_DATA: YearlyPassPoint[] = [
  {
    year: '2022',
    madrasah: 82.22,
    allBoards: 87.44,
    technical: 89.55,
    madrasahGpa5: 15457,
    madrasahFail: 17.78,
  },
  {
    year: '2023',
    madrasah: 74.70,
    allBoards: 80.39,
    technical: 86.35,
    madrasahGpa5: 6213,
    madrasahFail: 25.30,
  },
  {
    year: '2024',
    madrasah: 79.66,
    allBoards: 83.04,
    technical: 81.38,
    madrasahGpa5: 14206,
    madrasahFail: 20.34,
  },
  {
    year: '2025',
    madrasah: 68.09,
    allBoards: 68.45,
    technical: 73.63,
    madrasahGpa5: 9066,
    madrasahFail: 31.91,
  },
  {
    year: '2026',
    madrasah: 55.49,
    allBoards: 62.25,
    technical: 58.20,
    madrasahGpa5: 6716,
    madrasahFail: 44.51,
  },
];

export const BOARD_COMPARISON_2025_2026: BoardComparisonPoint[] = [
  { board: 'Madrasah (BMEB)', pass2024: 79.66, pass2025: 68.09, pass2026: 55.49, isMadrasah: true },
  { board: 'Technical (BTEB)', pass2024: 81.38, pass2025: 73.63, pass2026: 58.20 },
  { board: 'Barishal', pass2024: 89.13, pass2025: 56.38, pass2026: 60.35 },
  { board: 'Rajshahi', pass2024: 89.25, pass2025: 77.63, pass2026: 63.67 },
  { board: 'Cumilla', pass2024: 79.23, pass2025: 63.60, pass2026: 65.42 },
  { board: 'Jashore', pass2024: 92.33, pass2025: 73.69, pass2026: 66.27 },
  { board: 'Dhaka', pass2024: 89.32, pass2025: 67.51, pass2026: 71.63 },
  { board: 'Mymensingh', pass2024: 84.97, pass2025: 58.22, pass2026: null },
  { board: 'Dinajpur', pass2024: 78.43, pass2025: 67.03, pass2026: null },
  { board: 'Sylhet', pass2024: 73.35, pass2025: 68.57, pass2026: null },
  { board: 'Chattogram', pass2024: 82.80, pass2025: 72.07, pass2026: null },
];

export const BMEB_KEY_HIGHLIGHTS = [
  { label: '2026 Dakhil Pass Rate', value: '55.49%', note: '23-year low (BMEB)' },
  { label: '2026 Failure Rate', value: '44.51%', note: 'Sharp climb from 17.78% (2022)' },
  { label: 'Zero-Pass Madrasahs', value: '226', note: 'Reported in 2026 Dakhil results' },
  { label: '2026 GPA-5 Achievers', value: '6,716', note: 'Down from 15,457 in 2022' },
];

export const RESEARCH_OBJECTIVES = [
  {
    title: 'Diagnose Root Causes',
    text: 'Quantify the relative weight of curriculum load, teacher shortages, rural infrastructure gaps, and socio-economic pressures behind Dakhil underperformance.',
  },
  {
    title: 'Compare Student & Teacher Views',
    text: 'Pair 108 student indicators with 141 teacher indicators from the same districts to uncover perception mismatches around classroom readiness and syllabus pressure.',
  },
  {
    title: 'Evaluate Technology & AI Habits',
    text: 'Document how smartphones, guide books, and generative AI tools affect study discipline, concept retention, and exam outcomes across urban and rural madrasahs.',
  },
  {
    title: 'Deliver Actionable Policy Briefs',
    text: 'Produce evidence-backed recommendations for Bangladesh Madrasah Education Board stakeholders, headteachers, and district education officers.',
  },
];

export const RESEARCH_METHODOLOGY = [
  {
    step: '01',
    title: 'Stratified Multi-District Sampling',
    text: 'Targets 800 balanced responses across Bangladesh’s 8 divisions and 64 districts covering urban, semi-urban, and rural Dakhil madrasahs.',
  },
  {
    step: '02',
    title: 'Dual Structured Instruments',
    text: 'Validated 92-question student questionnaire (108 structured fields) and comprehensive teacher instrument (141 structured fields) with conditional skip logic.',
  },
  {
    step: '03',
    title: 'Controlled Field Operations',
    text: 'Six field collectors operate under non-overlapping S/T serial ranges (1000–6999) with real-time presence tracking, offline drafts, and cloud sheet synchronization.',
  },
  {
    step: '04',
    title: 'Mixed-Methods Analysis',
    text: 'Combines descriptive statistics (mean, median, SD, IQR), cross-tabulations, 50 live dashboards, and thematic coding of open-ended written recommendations.',
  },
];

export const RESEARCH_ARTICLES: ResearchArticle[] = [
  {
    id: 'curriculum-assessment-gap',
    category: 'Curriculum & Assessment',
    readTime: '4 min read',
    title: 'Why Dakhil Pass Rates Dropped to 55.49% in 2026',
    excerpt: 'Examining the 26.7 percentage-point slide since 2022 and why dual-track syllabus demands amplify failures in Mathematics and English.',
    body: [
      'Public examination records show a stark downward trajectory for the Bangladesh Madrasah Education Board (BMEB): Dakhil pass rates shifted from 82.22% in 2022 to 74.70% in 2023, rebounded briefly to 79.66% in 2024, fell sharply to 68.09% in 2025, and hit a 23-year low of 55.49% in 2026.',
      'Unlike general SSC streams, Dakhil learners simultaneously carry core religious studies (Quran, Hadith, Fiqh, Arabic literature) alongside general subjects including Mathematics, English, Science, and ICT. When assessment rigor tightens without matching classroom instructional time, students disproportionately falter on analytical and STEM papers.',
      'BMEPAP specifically tracks subject-level difficulty perceptions from both students and teachers so policy teams can separate syllabus overload from examination marking changes.',
    ],
    keyTakeaways: [
      '2026 Dakhil pass rate trailed the 11-board average (62.25%) by 6.76 percentage points.',
      '226 madrasahs recorded zero passing candidates in 2026.',
      'Dual-track study load makes Math, English, and ICT the highest-risk failure clusters.',
    ],
  },
  {
    id: 'rural-infrastructure-teacher-gap',
    category: 'Faculty & Infrastructure',
    readTime: '3 min read',
    title: 'Teacher Shortages, MPO Status & Lab Deficits in Rural Madrasahs',
    excerpt: 'How unfilled subject-specialist posts and absent science or computer labs shape exam readiness outside divisional hubs.',
    body: [
      'Many rural Dakhil institutions operate with high student-to-teacher ratios in English, Mathematics, and Science. Teachers frequently hold non-specialist assignments or supplement household income outside the madrasah.',
      'When science laboratories, functional computer rooms, and multimedia classrooms are missing or poorly maintained, learning shifts toward rote memorization and commercial guidebooks.',
      'Our teacher instrument (141 fields) captures MPO status, subject-wise training gaps, workload satisfaction, and infrastructure ratings so resource allocation can target the weakest institutions first.',
    ],
    keyTakeaways: [
      'Teacher training recency strongly correlates with classroom assessment confidence.',
      'Absent labs increase reliance on commercial guidebooks before public exams.',
      'Disaggregating rural vs. urban samples reveals hidden equity disparities.',
    ],
  },
  {
    id: 'socioeconomic-attendance',
    category: 'Socio-Economic Factors',
    readTime: '3 min read',
    title: 'Household Income, Parental Education & Attendance Erosion',
    excerpt: 'Tracing how financial stress, sibling caregiving, and seasonal work pull Dakhil candidates away from consistent exam preparation.',
    body: [
      'In 2025, 286,572 candidates sat for the Dakhil exams and 195,115 passed (68.09%), with female candidates outperforming male peers (70.47% vs. 65.83%). Yet behind aggregate averages lie major household differences.',
      'Lower family income often translates into erratic attendance, inability to afford private tutoring, limited home study space, and reduced access to nutritious meals during board preparation months.',
      'BMEPAP cross-tabulates attendance tiers, parental education levels, stipend sufficiency, and part-time work against student GPA to pinpoint high-impact retention interventions.',
    ],
    keyTakeaways: [
      'Attendance below 75% sharply elevates multi-subject failure risk.',
      'Targeted stipend adequacy and parent-teacher monitoring are frequently cited remedies.',
      'Female candidates outscored male candidates by 4.64 points in 2025 Dakhil results.',
    ],
  },
  {
    id: 'digital-ai-readiness',
    category: 'Technology & AI',
    readTime: '3 min read',
    title: 'Guidebooks, Smartphones & Emerging AI Habits Among Students',
    excerpt: 'Understanding whether mobile screens and generative AI tools help close conceptual gaps or deepen passive exam shortcuts.',
    body: [
      'Smartphone penetration has brought video lessons and AI assistants into rural bedrooms—even in madrasahs without computer labs. However, unstructured screen time can displace disciplined revision and problem-solving practice.',
      'BMEPAP includes dedicated modules in both student and teacher questionnaires measuring daily phone hours, guidebook dependency, and frequency of AI usage for homework and lesson planning.',
      'Comparing high-performing and struggling learners helps separate productive guided learning from distraction or over-reliance on automated answers.',
    ],
    keyTakeaways: [
      'Moderate structured study time outperforms unguided late-night smartphone usage.',
      'Both teachers and students need practical digital literacy frameworks, not blanket bans.',
      'Thematic coding captures open-ended classroom recommendations on responsible AI adoption.',
    ],
  },
];

export const DATA_SOURCES_NOTE =
  'Public board figures compiled from official Bangladesh Education Board result releases as reported by The Daily Star, Prothom Alo, The Business Standard, Dhaka Tribune, and Daily Sun (2022–2026). Note: 2026 regional figures reflect published board announcements available as of August 2026; Sylhet, Chattogram, Dinajpur, and Mymensingh 2026 breakdowns are marked N/A where unverified.';
