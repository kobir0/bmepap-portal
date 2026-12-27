import { toBnNum } from './constants';

export interface KnowledgeContext {
  total: number;
  students: number;
  teachers: number;
  demoCount: number;
  realCount: number;
  userName: string;
  userRole: string;
}

export interface KnowledgeHit {
  id: string;
  answer: string;
  thoughtSummary: string;
  suggestions: string[];
}

interface KnowledgeEntry {
  id: string;
  weight: number;
  patterns: RegExp[];
  thought: string;
  reply: (ctx: KnowledgeContext) => string;
  suggestions: string[];
}

function greetingPrefix(ctx: KnowledgeContext): string {
  return ctx.userName ? `${ctx.userName.split(' ')[0]}` : '';
}

export function matchConversationalOrKnowledge(norm: string, raw: string, ctx: KnowledgeContext): KnowledgeHit | null {
  const q = norm.trim();
  const nm = greetingPrefix(ctx);
  const hiName = nm ? ` ${nm}` : '';

  // 1) Natural greetings (Bangla Unicode safe — NO \b on Bengali!)
  const isGreeting =
    /^(hi+|he+y+|hello+|hlo|hy|yo|sup|salam|assalam\w*|slam|namaskar|adaab|good\s*(morning|afternoon|evening|night)|gm|ge|kemon\s*ach[eo]|kmn\s*ach[eo]|ki\s*khobor|ki\s*obostha|ki\s*cholche|হাই|হায়|হ্যা+লো|হেলো|হে|হেই|ওহে|সালাম|আসসালাম\w*|নমস্কার|আদাব|সুপ্রভাত|শুভ\s*(সকাল|দুপুর|বিকাল|সন্ধ্যা|রাত্রি)|কেমন\s*(আছো|আছেন|আছ)|কি\s*(খবর|অবস্থা|চলছে)|কী\s*(খবর|অবস্থা|চলছে))(?:\s|[!.?।,])*$/i.test(
      q
    ) ||
    (q.length <= 28 &&
      /(^|\s)(হাই|হায়|হ্যালো|হেলো|সালাম|আসসালামু|নমস্কার|কেমন আছো|কেমন আছেন|কি খবর|কী খবর|hi|hello|hey|salam|assalam)(\s|$|[!.?।,])/i.test(
        q
      ));

  if (isGreeting) {
    const dataLine = ctx.total
      ? `আমাদের লাইভ ডাটাবেজে এখন মোট **${toBnNum(ctx.total)}টি ফরম** আছে (${toBnNum(ctx.students)} শিক্ষার্থী, ${toBnNum(ctx.teachers)} শিক্ষক${ctx.demoCount ? ` — ডেমোসহ` : ''})।`
      : 'ডাটাবেজে এখনো কোনো ফরম নেই, তবে চাইলে প্রজেক্ট, ফরম, বোর্ড তুলনা বা ডেমো ডাটা নিয়ে যেকোনো কিছু জানতে পারো।';
    return {
      id: 'greeting',
      thoughtSummary: 'সাধারণ শুভেচ্ছা বুঝে উষ্ণভাবে স্বাগত জানিয়েছি এবং লাইভ ডাটার অবস্থা তুলে ধরেছি।',
      answer: `আসসালামু আলাইকুম${hiName}! ভালো আছি, তুমি কেমন আছো? 😊\n\n${dataLine} বলো, আজ কী জানতে বা বিশ্লেষণ করতে চাও?`,
      suggestions: ['তুমি কি কি করতে পারো?', 'আমাদের লাইভ ডাটার সারসংক্ষেপ দাও', '৯ম শ্রেণির ফেল কত?'],
    };
  }

  // 2) Wellbeing reply
  if (/^(আমি\s*)?(ভালো\s*আছি|আলহামদুলিল্লাহ|খুব\s*ভালো|মোটামুটি|alhamdulillah|i.?m\s*fine|bhalo\s*achi|valo\s*achi|ami\s*bhalo)/i.test(q) && q.length <= 40) {
    return {
      id: 'wellbeing',
      thoughtSummary: 'ব্যবহারকারীর কুশল বিনিময়ের স্বাভাবিক উত্তর দিয়েছি।',
      answer: `আলহামদুলিল্লাহ, শুনে খুব ভালো লাগলো${hiName}! চলো তাহলে কাজ শুরু করি — কোন শ্রেণি, বিভাগ, জেলা, শিক্ষক তথ্য বা প্রজেক্টের কোনো ফিচার নিয়ে জানতে চাও?`,
      suggestions: ['মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা', 'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী?', 'কোন জেলায় সবচেয়ে বেশি ফরম?'],
    };
  }

  // 3) Thanks / Acknowledgement
  if (
    /^(thanks|thank\s*you|tnx|thx|tysm|ধন্যবাদ|অনেক\s*ধন্যবাদ|থ্যাংকস|থ্যাংক\s*ইউ|জাজাকাল্লাহ|শাবাশ|দারুণ|অসাধারণ|সুন্দর|চমৎকার|ভালো\s*হয়েছে|খুব\s*ভালো\s*হয়েছে|ওকে|ঠিক\s*আছে|বুঝেছি|আচ্ছা|হুম|ok+|okay|cool|nice|great|awesome|good|got\s*it|super|wow|accha|bujhechi|joss|jos)(\s|[!.?।,])*$/i.test(
      q
    )
  ) {
    return {
      id: 'thanks',
      thoughtSummary: 'ধন্যবাদ বা সম্মতির আন্তরিক উত্তর দিয়েছি।',
      answer: 'সবসময় স্বাগতম! 😊 আরও কোনো প্রশ্ন, তুলনামূলক হিসাব বা বিশ্লেষণ লাগলে নিশ্চিন্তে লিখো।',
      suggestions: ['কোন শ্রেণিতে ফেল সবচেয়ে বেশি?', 'শিক্ষক সন্তুষ্টি, MPO ও ল্যাব সংকট', 'তুমি কি কি করতে পারো?'],
    };
  }

  // 4) Farewell
  if (/^(bye+|good\s*bye|see\s*you|allah\s*hafez|khoda\s*hafez|বাই|আল্লাহ\s*হাফেজ|খোদা\s*হাফেজ|বিদায়|পরে\s*কথা\s*হবে|রাখছি)(\s|[!.?।,])*$/i.test(q)) {
    return {
      id: 'farewell',
      thoughtSummary: 'বিদায়ী শুভেচ্ছা জানিয়েছি।',
      answer: 'আল্লাহ হাফেজ! ভালো থেকো — যেকোনো সময় ফিরে এসে BMEPAP নিয়ে কাজ শুরু করতে পারো।',
      suggestions: ['আমাদের লাইভ ডাটার সারসংক্ষেপ দাও', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    };
  }

  // 5) Rich Project Knowledge Bank (covers every realistic project question!)
  const entries: KnowledgeEntry[] = [
    {
      id: 'capabilities',
      weight: 10,
      patterns: [
        /তুমি\s*(কি|কী)\s*(কি|কী)?\s*করতে\s*পারো/,
        /তুমি\s*(কে|কি|কী|কোন)/,
        /তোমার\s*(নাম|কাজ|ক্ষমতা|ফিচার|পরিচয়)/,
        /(কিভাবে|কীভাবে)\s*(ব্যবহার|প্রশ্ন|কাজ|জিজ্ঞেস)\s*(করব|করবো|করতে)/,
        /আমার\s*(কি|কী)\s*(সাহায্য|হেল্প|করতে)/,
        /কী?\s*কী?\s*প্রশ্ন\s*করা\s*যাবে/,
        /(help|সাহায্য|হেল্প)/i,
        /tumi\s*(ke|ki\s*ki\s*korte|ki\s*korte|ki\s*paro)/i,
        /(what\s*can\s*you\s*do|who\s*are\s*you|how\s*can\s*you\s*help|how\s*do\s*you\s*work|how\s*to\s*use)/i,
      ],
      thought: 'নিজের পরিচয় ও BMEPAP-এর ভেতরে আমি কী কী সাহায্য করতে পারি তা সহজভাবে গুছিয়ে দিয়েছি।',
      reply: (c) =>
        `আমি **BMEPAP AI** — এই গবেষণা প্রজেক্টের জন্য তৈরি তোমার সহকারী! 😊 বাংলা, বাংলিশ বা ইংরেজি যেভাবেই লিখো, আমি সরাসরি আমাদের **${toBnNum(c.total)}টি লাইভ রেকর্ড** দেখে উত্তর দেব।\n\n• **যেকোনো ডাটা হিসাব ও তুলনা:** শ্রেণি, গ্রুপ, ছেলে/মেয়ে, গ্রাম/শহর, ৮ বিভাগ, ৬৪ জেলা, অপারেটর, MPO, ল্যাব, গাইড বই, উপস্থিতি বা GPA — যেকোনো ফিল্টার মিলিয়ে সঠিক সংখ্যা ও চার্ট।\n• **২৪৯টি প্রশ্ন ফিল্ড:** শিক্ষার্থী (৯২ প্রশ্ন / ১০৮ ফিল্ড) ও শিক্ষকের (১৪১ ফিল্ড) যেকোনো প্রশ্ন নিয়ে তাৎক্ষণিক বিশ্লেষণ।\n• **জাতীয় বোর্ড তুলনা:** ২০২২–২০২৬ দাখিল বনাম অন্যান্য ১১ বোর্ডের পাসের হার, GPA-5 ও ২২৬টি শূন্য-পাস মাদ্রাসার তথ্য।\n• **প্রজেক্ট গাইড:** ফরম এন্ট্রি, সিরিয়াল রেঞ্জ, স্কিপ রুল, AI স্ক্যান, Google Sheet সিঙ্ক, RBAC রোল ও সিকিউরিটি সেটআপ।\n\nযেমন লিখতে পারো: *"৯ম শ্রেণির ফেল কত?"*, *"১০ম শ্রেণির বিজ্ঞান বিভাগের মেয়েদের গড় GPA কত?"*, বা *"admin কি করতে পারে?"*।`,
      suggestions: ['আমাদের লাইভ ডাটার সারসংক্ষেপ দাও', 'এই ওয়েবসাইটে কী কী ফিচার আছে?', 'মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা'],
    },
    {
      id: 'developer',
      weight: 9,
      patterns: [
        /কে\s*(বানিয়েছে|তৈরি\s*করেছে|ডেভেলপ)/,
        /ডেভেলপার\s*কে/,
        /তৈরি\s*করেছে\s*কে/,
        /(who\s*(made|built|created|developed)|developer|creator|author\s*of)/i,
        /(ke\s*baniyeche|ke\s*toiri|developer\s*ke)/i,
      ],
      thought: 'প্রজেক্টের নির্মাতার তথ্য জানাচ্ছি।',
      reply: () =>
        `**BMEPAP** গবেষণা পোর্টালটি ডেভেলপ করেছেন **@KOBIR**। এটি বাংলাদেশ দাখিল মাদ্রাসা শিক্ষার ফলাফল অবনতি নিয়ে গবেষণার জন্য React 19, TypeScript, Dexie (IndexedDB), Recharts ও Google Apps Script দিয়ে তৈরি একটি অফলাইন-ফার্স্ট প্ল্যাটফর্ম।`,
      suggestions: ['এই ওয়েবসাইটে কী কী ফিচার আছে?', 'BMEPAP প্রজেক্টের উদ্দেশ্য কী?', 'রোল সিস্টেম কীভাবে কাজ করে?'],
    },
    {
      id: 'roles_rbac',
      weight: 9,
      patterns: [
        /(রোল|পারমিশন|অ্যাক্সেস|এক্সেস|কে\s*কী\s*করতে\s*পারে)/,
        /\b(rbac|roles?|permissions?|access\s*control)\b/i,
        /(admin|supervisor|executive|operator|visitor).*(কী|কি|কাজ|পারে|পারমিশন|অ্যাক্সেস|এক্সেস|role|can\s*do|access|kaj|ki)/i,
        /(কী|কি|কাজ|পারে).*(admin|supervisor|executive|operator|visitor)/i,
      ],
      thought: 'আপডেটেড ৫-স্তরের RBAC (Visitor, Operator, Admin, Supervisor, Executive) নিয়মগুলো পরিষ্কারভাবে সাজিয়েছি।',
      reply: () =>
        `এই প্রজেক্টে এখন **৫-স্তরের কঠোর RBAC** চালু আছে:\n\n• **Visitor (ডিফল্ট নতুন অ্যাকাউন্ট):** সাইন-আপ করলে সরাসরি Visitor হয় — শুধু নামবিহীন বেসিক পরিসংখ্যান দেখা যায়; কোনো ব্যক্তিগত নাম, ইমেইল, সিরিয়াল নং বা প্রতিষ্ঠান কোড দেখা যায় না।\n• **Operator:** নিজের ফরম পূরণ/এডিট ও ড্যাশবোর্ড/অ্যানালিটিক্স দেখা যায়; তবে **বাল্ক এক্সপোর্ট/ইমপোর্ট**, Admin প্যানেল ও সিঙ্ক ক্রেডেনশিয়াল লকড।\n• **Admin:** ফরম, রেকর্ড, **Excel/CSV/JSON এক্সপোর্ট-ইমপোর্ট**, Admin ওভারভিউ, অডিট লগ ও ডেঞ্জার জোন সবই পারে — শুধু **অন্যজনকে অ্যাক্সেস দেওয়া (\`/admin/users\`)** ও **Apps Script URL/TOKEN এডিট** করতে পারে না।\n• **Executive ও Supervisor (Full Access):** পুরো সিস্টেমে পূর্ণ অ্যাক্সেস — ইউজার রোল পরিবর্তন, অনুমোদন ও Apps Script সংযোগ এডিটসহ সবকিছু। *(Executive রোল অন্য কেউ ডাউনগ্রেড করতে পারে না।)*`,
      suggestions: ['সিকিউরিটি কী কী আছে?', 'Google Sheet সিঙ্ক কীভাবে কাজ করে?', 'নতুন অ্যাকাউন্ট খুললে কী হবে?'],
    },
    {
      id: 'security',
      weight: 9,
      patterns: [
        /(সিকিউরিটি|নিরাপত্তা|হ্যাক|লকআউট|লক\s*হয়ে|ভুল\s*পাসওয়ার্ড|অটো\s*লগআউট|ডিলিট\s*পাসওয়ার্ড|রেট\s*লিমিট)/,
        /\b(security|safe|secure|lockout|idle\s*logout|brute\s*force|pbkdf2|csp|hsts|rate\s*limit|api_token|admin_delete_token)\b/i,
        /(password|পাসওয়ার্ড).*(নিরাপদ|হ্যাশ|কীভাবে|বদলা|change|reset|lock|safe|ভুলে)/i,
      ],
      thought: 'ফ্রন্টএন্ড, নেটলিফাই হেডার ও Apps Script v6.5.0-এর সব সিকিউরিটি স্তর ব্যাখ্যা করেছি।',
      reply: () =>
        `নিরাপত্তার জন্য এখন বেশ কয়েকটি স্তর চালু আছে:\n\n• **পাসওয়ার্ড হ্যাশিং:** সব পাসওয়ার্ড সল্টেড **PBKDF2-SHA256** (১,২০,০০০ ইটারেশন) হ্যাশ হিসেবে থাকে — সোর্স কোড বা GitHub-এ কোনো প্লেইনটেক্সট পাসওয়ার্ড নেই।\n• **লগইন লকআউট:** টানা **৫ বার** ভুল পাসওয়ার্ড দিলে **১৫ মিনিট** লক হয়ে যায়।\n• **অটো-লগআউট:** ৩০ মিনিট নিষ্ক্রিয় থাকলে (২৮ মিনিটে সতর্কবার্তাসহ) অটো সাইন-আউট হয়।\n• **এক্সপোর্ট অডিট লগ:** প্রতিটি Excel/CSV/JSON ডাউনলোড **\`DATA_EXPORT\`** হিসেবে Audit Log-এ রেকর্ড হয়।\n• **Danger Zone ও হেডার:** আলাদা হ্যাশড **Delete Password**, আর \`netlify.toml\`-এ \`X-Frame-Options: DENY\`, HSTS, \`Permissions-Policy\` ও CSP হেডার।\n• **Apps Script v6.5.0:** Script Properties-এ \`API_TOKEN\` ও ঐচ্ছিক \`ADMIN_DELETE_TOKEN\`, constant-time যাচাই এবং \`CacheService\` রেট-লিমিট (AI: ২০/মি., সিঙ্ক: ৬০/মি.)।`,
      suggestions: ['রোল ও পারমিশন সিস্টেম বলো', 'Code.gs v6.5.0 কীভাবে আপডেট করব?', 'Clear Cache & Reset কী?'],
    },
    {
      id: 'gemini_live_info',
      weight: 9,
      patterns: [
        /(জেমিনি|gemini|লাইভ\s*ai|live\s*ai|local\s*ai|semantic\s*ai|deep\s*think|থিংক\s*বাটন)/i,
        /(api\s*key|gemini_api_key|কিভাবে\s*gemini|gemini\s*চালু|code\.gs\s*আপডেট)/i,
        /(কেন\s*ভুল|ভুল\s*উত্তর|সঠিক\s*উত্তর\s*দিচ্ছে\s*না|মানুষের\s*মতো)/,
      ],
      thought: 'Gemini Live বনাম Local Semantic AI কীভাবে কাজ করে এবং কীভাবে Gemini Live চালু করতে হয় তা স্পষ্টভাবে জানাচ্ছি।',
      reply: () =>
        `এই চ্যাটবটটি **হাইব্রিড**ভাবে কাজ করে:\n\n• **Local Semantic + Compositional Engine (এখন চালু):** ইন্টারনেট বা Gemini ছাড়াও ২৪৯টি ফিল্ড ও ১০,০০০+ ফিল্টার কম্বিনেশনে সরাসরি IndexedDB ডাটা থেকে নির্ভুল হিসাব, চার্ট ও টেবিল দেয়।\n• **Gemini Live (আরও স্বাভাবিক কথোপকথনের জন্য):** Google Sheet → **Extensions → Apps Script**-এ **\`apps-script/Code.gs\` (v6.5.0)** পেস্ট করে **Project Settings → Script Properties**-এ **\`GEMINI_API_KEY\`** যোগ করো, তারপর **Manage deployments → ✏️ → New version → Deploy** দাও (তাহলে \`/exec\` URL একই থাকবে)।\n• **সঠিকতা নিশ্চিত:** Gemini Live চালু থাকলেও আমরা আগে লোকাল ইঞ্জিনে আসল হিসাব করে সেটিই Gemini-কে দিই, যাতে কোনো সংখ্যা ভুল না হয়!`,
      suggestions: ['তুমি কি কি করতে পারো?', 'Google Sheet সিঙ্ক কীভাবে কাজ করে?', 'আমাদের লাইভ ডাটার সারসংক্ষেপ দাও'],
    },
    {
      id: 'pages_overview',
      weight: 8,
      patterns: [
        /(কোন\s*কোন\s*পেজ|ওয়েবসাইটে\s*কী\s*কী|সাইটে\s*কী\s*কী|মেনুতে\s*কী|সব\s*ফিচার|ফিচারগুলো|কি\s*কি\s*অপশন)/,
        /(all\s*features|what\s*features|which\s*pages|site\s*features|ei\s*website\s*e\s*ki|ki\s*ki\s*feature)/i,
      ],
      thought: 'পোর্টালের প্রতিটি পেজ ও মূল ফিচার এক নজরে সাজিয়ে দিচ্ছি।',
      reply: () =>
        `BMEPAP পোর্টালের মূল পেজ ও ফিচারগুলো:\n\n• **\`/\` Landing Page** — গবেষণার উদ্দেশ্য, পদ্ধতি, ব্লগ ও ২০২২–২০২৬ বোর্ড তুলনার চার্ট।\n• **\`/app/dashboard\`** — **৫০টি ডিফল্ট চার্ট** (১০ সমন্বিত + ২২ শিক্ষার্থী + ১৮ শিক্ষক), ৬টি KPI ও ৮টি ডাইনামিক ফিল্টার।\n• **\`/app/analytics\`, \`/app/crosstab\`, \`/app/thematic\`** — ২৪৯ ফিল্ডের প্রশ্নভিত্তিক বিশ্লেষণ, ক্রস-ট্যাব (Mean/SD/IQR) ও লিখিত মতামতের থিমেটিক কোডিং।\n• **\`/app/forms/student\` ও \`/app/forms/teacher\`** — অটো-সিরিয়াল, স্কিপ-লজিক, \`DM-\` ডিফল্ট কোড, ড্রাফট ও AI PDF/Image স্ক্যান AutoFill।\n• **\`/app/records\` ও \`/app/sync\`** — রিয়েল-টাইম সার্চ টেবিল, Google Sheet সিঙ্ক, Excel/CSV/JSON এক্সপোর্ট-ইমপোর্ট।\n• **\`/app/ai-studio\`, \`/app/team\`, \`/app/profile\`** — Gemini-স্টাইল AI চ্যাট, ৬ অপারেটরের টিম ও প্রেজেন্স ট্র্যাকার, থিম ও সাউন্ড সেটিংস।\n• **\`/admin/*\`** — Admin ওভারভিউ, Audit Log, Danger Zone ও (Executive/Supervisor-এর জন্য) ইউজার RBAC।`,
      suggestions: ['রোল ও পারমিশন সিস্টেম বলো', 'ফরম ও স্কিপ রুল কীভাবে কাজ করে?', 'AI স্ক্যান AutoFill কীভাবে কাজ করে?'],
    },
    {
      id: 'forms_survey',
      weight: 8,
      patterns: [
        /(কয়টা\s*প্রশ্ন|কতটি\s*প্রশ্ন|কতটি\s*ফিল্ড|২৪৯|249|১০৮|108|১৪১|141|৯২টি|92\s*question)/,
        /(স্কিপ\s*রুল|স্কিপ\s*লজিক|skip\s*logic|skip\s*rule|৬ক|৬খ|গ-১২|গ১২|ঘ৫|gh5|q86|86\s*নং|multi\s*select)/i,
        /(প্রতিষ্ঠান\s*কোড|instcode|dm-|অটো\s*রিসেট|auto\s*reset|ড্রাফট|draft|খসড়া)/i,
      ],
      thought: 'শিক্ষার্থী ও শিক্ষক প্রশ্নপত্রের ২৪৯ ফিল্ড, স্কিপ রুল, মাল্টি-সিলেক্ট ও অটো-রিসেট নিয়ম ব্যাখ্যা করেছি।',
      reply: () =>
        `ফরম ও প্রশ্নপত্রের গুরুত্বপূর্ণ নিয়মগুলো:\n\n• **মোট ২৪৯টি ফিল্ড:** শিক্ষার্থী ফরমে **১০৮টি ফিল্ড** (৯২টি প্রশ্ন) এবং শিক্ষক ফরমে **১৪১টি ফিল্ড**।\n• **স্কিপ ও অটো-ক্লিয়ার লজিক:** শিক্ষার্থী \`৬(ক)\` = **পাস** হলে \`৬(খ)\` লুকায় ও ক্লিয়ার হয়; শিক্ষক \`গ-১২\` = **না** হলে \`গ-১২(ক)\` লুকায় ও ক্লিয়ার হয়; \`s_q74\` / \`t_t1\` = **কখনো না** হলে সংশ্লিষ্ট AI প্রশ্নগুলো লুকায়।\n• **মাল্টি-সিলেক্ট (একাধিক উত্তর):** \`s_q69\`, \`s_q86\`, \`t_prof_deg\` ও শিক্ষক \`ঘ-৫\` (\`t_gh5\`) — একাধিক অপশন সিলেক্ট করে কমা-সেপারেটেডভাবে সংরক্ষিত হয়।\n• **স্মার্ট এন্ট্রি:** প্রতিষ্ঠান কোড ডিফল্ট **\`DM-\`** থাকে, লিখতে লিখতে অটো-ড্রাফট সেভ হয়, আর সাবমিট হলেই ফরম অটো-রিসেট হয়ে পরের সিরিয়াল নিয়ে নেয়।`,
      suggestions: ['সিরিয়াল নম্বর রেঞ্জগুলো কী?', 'AI PDF/ছবি স্ক্যান কীভাবে কাজ করে?', 'রোল ও পারমিশন সিস্টেম বলো'],
    },
    {
      id: 'serial_ranges',
      weight: 8,
      patterns: [
        /(সিরিয়াল|serial|রেঞ্জ|range|s-1000|t-1000|1000|2000|3000|4000|5000|6000|hwm|ডুপ্লিকেট)/i,
      ],
      thought: '৬ জন অপারেটরের আলাদা S/T সিরিয়াল রেঞ্জ ও LockService ডুপ্লিকেট-মুক্ত লজিক দেখাচ্ছি।',
      reply: () =>
        `৬ জন অপারেটরের জন্য আলাদা ১০০০-নম্বরের **রিড-অনলি অটো সিরিয়াল রেঞ্জ** নির্ধারণ করা আছে:\n\n• **Alamin:** \`S-1000–1999\` | \`T-1000–1999\`\n• **Kobir:** \`S-2000–2999\` | \`T-2000–2999\`\n• **Jahid:** \`S-3000–3999\` | \`T-3000–3999\`\n• **Mithun:** \`S-4000–4999\` | \`T-4000–4999\`\n• **Nur Jahan:** \`S-5000–5999\` | \`T-5000–5999\`\n• **Maiesha:** \`S-6000–6999\` | \`T-6000–6999\`\n\nGoogle Sheets-এ \`LockService\` ও হাই-ওয়াটার-মার্ক (HWM) থাকায় একসাথে একাধিক অপারেটর কাজ করলেও কোনো নম্বর ডুপ্লিকেট হয় না। \`উত্তরদাতার কোড\` ফিল্ডটি সম্পূর্ণ বাদ দেওয়া হয়েছে।`,
      suggestions: ['কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?', 'ফরম ও স্কিপ রুল কীভাবে কাজ করে?', 'Google Sheet সিঙ্ক কীভাবে কাজ করে?'],
    },
    {
      id: 'scan_autofill',
      weight: 8,
      patterns: [
        /(স্ক্যান|অটোফিল|autofill|ocr|pdf\s*scan|image\s*scan|ছবি\s*থেকে|ফটো\s*স্ক্যান|1280|1600|18\.5)/i,
      ],
      thought: 'AI PDF ও ছবি স্ক্যান AutoFill ফিচারের কার্যপ্রণালী ও টিপস জানাচ্ছি।',
      reply: () =>
        `**AI PDF / Image AutoFill** ব্যবহার করে কাগজের ফরম কয়েক সেকেন্ডে পূরণ করা যায়:\n\n• **২টি মোড:** **Fast (1280px)** দ্রুত কাজের জন্য এবং **High-Accuracy (1600px)** অস্পষ্ট/ছোট লেখার জন্য।\n• **গতি ও নিরাপত্তা:** সমান্তরাল ইমেজ কম্প্রেশন (\`Promise.all\`), একই ফাইলে ইনস্ট্যান্ট ক্যাশ, বাতিলের জন্য \`AbortController\` ও \`18.5MB\` সাইজ গার্ড।\n• **ইনলাইন এডিট:** ফরমে বসানোর আগেই প্রতিটি শনাক্তকৃত উত্তর রিভিউ ও এডিট করে নেওয়া যায়।\n• এটি চালু রাখতে Apps Script-এ **\`GEMINI_API_KEY\`** সেট থাকতে হবে।`,
      suggestions: ['Code.gs v6.5.0 কীভাবে আপডেট করব?', 'ফরম ও স্কিপ রুল কীভাবে কাজ করে?', 'কোন অপারেটর কতটি ফরম সংগ্রহ করেছেন?'],
    },
    {
      id: 'sync_gsheet',
      weight: 8,
      patterns: [
        /(সিঙ্ক|সিংক|sync|google\s*sheet|গুগল\s*শিট|gsheet|apps\s*script|code\.gs|অটো\s*সিঙ্ক|auto\s*sync|কলাম\s*সিরিয়াল)/i,
      ],
      thought: 'Google Sheets রিয়েল-টাইম সিঙ্ক ও Code.gs v6.5.0 সেটআপ গাইড দিচ্ছি।',
      reply: () =>
        `Google Sheets রিয়েল-টাইম সিঙ্ক (\`apps-script/Code.gs v6.5.0\`) যেভাবে কাজ করে:\n\n• **সংযোগ লক:** URL, TOKEN ও অটো-সিঙ্ক টগল শুধু **Executive / Supervisor** বদলাতে পারবেন; সকল Admin-এর জন্য প্রতি ১০ সেকেন্ডে অটো-সিঙ্ক চালু থাকে।\n• **নিরাপদ সিঙ্ক:** প্রতিটি রেকর্ডের নিজস্ব \`id\` ও ভার্সন \`_sv\` থাকায় ডুপ্লিকেট হয় না, আর ডিলিট \`_Tombstones\` দিয়ে অন্য ডিভাইসেও সিঙ্ক হয়।\n• **আপডেট পদ্ধতি:** Google Sheet → **Extensions → Apps Script**-এ \`Code.gs v6.5.0\` পেস্ট করে **Manage deployments → ✏️ → Version: New version → Deploy** দিন (URL বদলাবে না)।`,
      suggestions: ['Excel ও JSON এক্সপোর্ট কীভাবে করব?', 'সিকিউরিটি কী কী আছে?', 'রোল ও পারমিশন সিস্টেম বলো'],
    },
    {
      id: 'export_import',
      weight: 8,
      patterns: [
        /(এক্সপোর্ট|ইমপোর্ট|export|import|excel|xlsx|csv|json|ডাউনলোড|download|ব্যাকআপ|backup)/i,
      ],
      thought: 'Excel, CSV ও JSON এক্সপোর্ট-ইমপোর্ট এবং রোল-ভিত্তিক লক ব্যাখ্যা করেছি।',
      reply: () =>
        `ডাটা এক্সপোর্ট ও ইমপোর্ট করা যাবে \`/app/records\` অথবা \`/app/sync\` থেকে:\n\n• **এক্সপোর্ট ফরম্যাট:** আলাদা শিক্ষার্থী/শিক্ষক **.xlsx**, ৩-শিট **সমন্বিত Excel**, বাংলা UTF-8 **CSV**, এবং **JSON ব্যাকআপ**।\n• **কে পারবে:** শুধুমাত্র **Admin, Supervisor ও Executive** (Operator ও Visitor-এর জন্য লকড)। প্রতিটি এক্সপোর্ট **\`DATA_EXPORT\`** হিসেবে Audit Log-এ জমা হয়।\n• **বাল্ক ইমপোর্ট:** পুরোনো \`.xlsx\` / \`.xls\` / \`.csv\` আপলোড করলে ডুপ্লিকেট বাদ দিয়ে ও স্কিপ-লজিক ক্লিন করে ডাটাবেজ ও (সংযুক্ত থাকলে) Google Sheet-এ যোগ হয়।`,
      suggestions: ['Google Sheet সিঙ্ক কীভাবে কাজ করে?', 'রোল ও পারমিশন সিস্টেম বলো', 'ডেমো ডাটা কীভাবে কাজ করে?'],
    },
    {
      id: 'demo_data',
      weight: 8,
      patterns: [
        /(ডেমো\s*ডাটা|demo\s*data|ডেমো\s*লোড|ডেমো\s*মুছ|ডেমো\s*কী|ডেমো\s*কি|sample\s*data|নকল\s*ডাটা)/i,
      ],
      thought: 'ডেমো ডাটা লোড/রিমুভ এবং আসল ডাটার সাথে পার্থক্য জানাচ্ছি।',
      reply: (c) =>
        `উপরের মেনুর **ডেমো ডাটা** বাটনে ক্লিক করে এক ক্লিকে **১০০টি বাস্তবসম্মত নমুনা রেকর্ড (৮০ শিক্ষার্থী + ২০ শিক্ষক)** লোড বা মুছে ফেলা যায়।\n\n• **বর্তমান অবস্থা:** এখন ডাটাবেজে ডেমো **${toBnNum(c.demoCount)}টি** ও আসল রেকর্ড **${toBnNum(c.realCount)}টি** আছে।\n• **নিরাপদ:** ডেমো ডাটা কখনোই Google Sheet-এ পুশ হয় না এবং এক্সপোর্টে বাদ দেওয়ার অপশন আছে।`,
      suggestions: ['ডেমো ছাড়া আসল রেকর্ড কয়টা?', 'আমাদের লাইভ ডাটার সারসংক্ষেপ দাও', 'Excel ও JSON এক্সপোর্ট কীভাবে করব?'],
    },
    {
      id: 'dashboard_analytics',
      weight: 8,
      patterns: [
        /(৫০টি\s*চার্ট|50\s*chart|কয়টি\s*চার্ট|ড্যাশবোর্ড|ক্রস\s*ট্যাব|crosstab|থিমেটিক|thematic|প্রশ্নভিত্তিক|mean|median|sd|iqr)/i,
      ],
      thought: 'ড্যাশবোর্ড, প্রশ্নভিত্তিক বিশ্লেষণ, ক্রস-ট্যাব ও থিমেটিক কোডিং পেজগুলোর সারাংশ দিচ্ছি।',
      reply: () =>
        `BMEPAP-এ বিশ্লেষণের জন্য ৪টি আলাদা শক্তিশালী পেজ আছে:\n\n• **ড্যাশবোর্ড (\`/app/dashboard\`):** **৫০টি ডিফল্ট চার্ট** (১০ সমন্বিত + ২২ শিক্ষার্থী + ১৮ শিক্ষক), ৬টি KPI ও ৮টি ডাইনামিক ফিল্টার।\n• **প্রশ্নভিত্তিক বিশ্লেষণ (\`/app/analytics\`):** শিক্ষার্থী ও শিক্ষকের সব **২৪৯টি ফিল্ডের** আলাদা চার্ট ও পরিসংখ্যান।\n• **ক্রস-ট্যাব ও পরিসংখ্যান (\`/app/crosstab\`):** Row × Column তুলনা ও \`N, Mean, Median, Min, Max, SD (n−1), Q1, Q3, IQR\`।\n• **থিমেটিক কোডিং (\`/app/thematic\`):** ওপেন-এন্ডেড লিখিত মতামতগুলোকে থিম বাকেটে সাজিয়ে বিশ্লেষণ।`,
      suggestions: ['আমাদের লাইভ ডাটার সারসংক্ষেপ দাও', 'কোন শ্রেণিতে ফেল সবচেয়ে বেশি?', 'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী?'],
    },
    {
      id: 'cache_theme_sound',
      weight: 8,
      patterns: [
        /(ক্লিয়ার\s*ক্যাশ|clear\s*cache|ডার্ক\s*মোড|লাইট\s*মোড|dark\s*mode|light\s*mode|থিম|theme|সাউন্ড|sound|ভাইব্রেশন|vibration|অফলাইন|offline|নোটিফিকেশন)/i,
      ],
      thought: 'প্রোফাইল সেটিংস, থিম, সাউন্ড, ভাইব্রেশন ও অফলাইন সাপোর্ট সম্পর্কে জানাচ্ছি।',
      reply: () =>
        `ব্যবহারকারীর অভিজ্ঞতা ও সেটিংস:\n\n• **থিম:** **Obsidian Glass (ডার্ক)** ও **Sunlit Parchment (লাইট)** — যেকোনো সময় টপবারের সূর্য/চাঁদ আইকন থেকে বদলানো যায়।\n• **সাউন্ড ও ভাইব্রেশন:** ওপরের দিক থেকে টোস্ট নোটিফিকেশন আসে, সাথে হালকা গ্লাসি Web Audio সাউন্ড ও মোবাইলে হ্যাপটিক ভাইব্রেশন — \`/app/profile\` থেকে চালু/বন্ধ করা যায়।\n• **Clear Cache & Reset:** \`/app/profile\`-এ ক্লিক করে নিজের ব্রাউজারের ক্যাশ পরিষ্কার করে ফ্রেশ রিসেট নেওয়া যায়।\n• **অফলাইন সাপোর্ট:** IndexedDB (Dexie) ও লোকাল ফন্ট থাকায় ইন্টারনেট ছাড়াও ফরম এন্ট্রি ও বিশ্লেষণ চলে।`,
      suggestions: ['সিকিউরিটি কী কী আছে?', 'এই ওয়েবসাইটে কী কী ফিচার আছে?', 'লাইভ লিংক ও রিপোজিটরি কী?'],
    },
    {
      id: 'deployment_urls',
      weight: 8,
      patterns: [
        /(লাইভ\s*লিংক|ওয়েবসাইট\s*লিংক|live\s*link|netlify|github\s*pages|github|গিটহাব|নেটলিফাই|রিপো|repo|url)/i,
      ],
      thought: 'BMEPAP-এর লাইভ URL ও GitHub রিপোজিটরির তথ্য জানাচ্ছি।',
      reply: () =>
        `BMEPAP-এর অফিসিয়াল লাইভ লিংক ও রিপোজিটরি:\n\n• **Netlify (লাইভ):** https://bmepap.netlify.app\n• **GitHub Pages (লাইভ):** https://kobir0.github.io/bmepap/\n• **GitHub রিপোজিটরি:** https://github.com/kobir0/bmepap (\`main\` = সোর্স ও README, \`gh-pages\` = লাইভ বিল্ড)\n\nGitHub Pages বিল্ডটি সিক্রেট-মুক্ত রাখা হয়েছে — সিঙ্ক চালু করতে Executive/Supervisor অ্যাকাউন্ট দিয়ে \`/app/sync\` থেকে URL ও TOKEN বসালেই হবে।`,
      suggestions: ['সিকিউরিটি কী কী আছে?', 'Google Sheet সিঙ্ক কীভাবে কাজ করে?', 'কে বানিয়েছে এই প্রজেক্ট?'],
    },
    {
      id: 'research_methodology',
      weight: 8,
      patterns: [
        /(উদ্দেশ্য|পদ্ধতি|পটভূমি|কেন\s*করা|গবেষণা\s*সম্পর্কে|প্রজেক্ট\s*সম্পর্কে|bmepap\s*কী|bmepap\s*কি|methodology|objective|background|purpose|about\s*bmepap|research\s*about)/i,
        /(ফলাফল\s*কেন\s*খারাপ|দাখিল.*কেন\s*খারাপ|অবনতির\s*কারণ|খারাপ\s*ফলাফলের\s*কারণ|poor\s*performance)/i,
      ],
      thought: 'BMEPAP গবেষণার লক্ষ্য, পদ্ধতি ও দাখিল ফলাফল অবনতির মূল সম্ভাব্য কারণগুলো সাজিয়ে দিয়েছি।',
      reply: () =>
        `**BMEPAP (Bangladesh Madrasah Education Board Poor Academic Performance Research)**-এর মূল লক্ষ্য হলো সাম্প্রতিক বছরগুলোতে দাখিল মাদ্রাসা পরীক্ষার ফলাফল অবনতির প্রমাণভিত্তিক কারণ খুঁজে বের করা।\n\n• **পটভূমি:** ২০২২ সালে দাখিল পাসের হার ছিল **৮২.২২%**, যা ২০২৬ সালে নেমে এসেছে **৫৫.৪৯%**-এ (**−২৬.৭৩ পয়েন্ট** পতন, ২৩ বছরের সর্বনিম্ন) এবং **২২৬টি মাদ্রাসায়** কেউ পাস করেনি।\n• **গবেষণা পদ্ধতি:** **৮০০টি নমুনা** (শিক্ষার্থী + শিক্ষক), **২৪৯টি স্ট্রাকচার্ড ফিল্ড**, ৬ জন অপারেটরের তত্ত্বাবধানে মাল্টি-ডিভিশনাল জরিপ, ক্রস-ট্যাব (Mean/SD/IQR) ও থিমেটিক বিশ্লেষণ।\n• **মূল অনুসন্ধান ক্ষেত্র:** ইংরেজি/গণিত/বিজ্ঞান শিক্ষক সংকট, MPO ও প্রশিক্ষণ ঘাটতি, বিজ্ঞানাগার/কম্পিউটার ল্যাব অভাব, গাইড বই নির্ভরতা, উপস্থিতি, মোবাইল ব্যবহার, পারিবারিক আয় ও পাঠ্যভার।`,
      suggestions: ['মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা', 'উন্নতির জন্য কী কী সুপারিশ?', 'আমাদের লাইভ ডাটার সারসংক্ষেপ দাও'],
    },
    {
      id: 'recommendations',
      weight: 8,
      patterns: [
        /(সমাধান|করণীয়|সুপারিশ|উন্নতি|কীভাবে\s*ভালো|recommendation|solution|improve|policy|নীতিমালা)/i,
      ],
      thought: 'গবেষণার প্রেক্ষাপটে দাখিল মাদ্রাসা শিক্ষার মানোন্নয়নে বাস্তবমুখী সুপারিশগুলো সাজিয়েছি।',
      reply: () =>
        `দাখিল মাদ্রাসা শিক্ষার ফলাফল উন্নয়নে প্রধান করণীয় ও সুপারিশসমূহ:\n\n• **দক্ষ শিক্ষক ও প্রশিক্ষণ:** ইংরেজি, গণিত, বিজ্ঞান ও ICT-তে বিষয়ভিত্তিক দক্ষ শিক্ষক নিয়োগ এবং নিয়মিত প্রশিক্ষণ ও MPO সুবিধা নিশ্চিত করা।\n• **ল্যাব ও অবকাঠামো:** কার্যকর বিজ্ঞানাগার, কম্পিউটার ল্যাব, লাইব্রেরি ও নিরবচ্ছিন্ন বিদ্যুৎ ব্যবস্থা চালু করা।\n• **গাইড নির্ভরতা কমানো:** মুখস্থ বা নোট বইয়ের বদলে পাঠ্যবইভিত্তিক অনুশীলন ও দুর্বল শিক্ষার্থীদের জন্য রিমেডিয়াল ক্লাস।\n• **উপস্থিতি ও অভিভাবক সম্পৃক্ততা:** নিয়মিত অভিভাবক সভা, উপস্থিতি মনিটরিং এবং দরিদ্র শিক্ষার্থীদের উপবৃত্তি/আর্থিক সহায়তা বাড়ানো।\n• **সচেতন ডিজিটাল ও AI ব্যবহার:** শিক্ষার্থী-শিক্ষকদের নিরাপদ ও শিক্ষামূলক AI ব্যবহারের দিকনির্দেশনা দেওয়া।`,
      suggestions: ['মাদ্রাসা বোর্ড বনাম অন্যান্য বোর্ডের তুলনা', 'আমাদের লাইভ ডাটার সারসংক্ষেপ দাও', 'শিক্ষার্থীদের সবচেয়ে কঠিন বিষয়গুলো কী?'],
    },
  ];

  let best: { entry: KnowledgeEntry; score: number } | null = null;
  for (const entry of entries) {
    let score = 0;
    for (const pat of entry.patterns) {
      if (pat.test(q) || pat.test(raw)) score += entry.weight;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { entry, score };
    }
  }

  if (best) {
    return {
      id: best.entry.id,
      thoughtSummary: best.entry.thought,
      answer: best.entry.reply(ctx),
      suggestions: best.entry.suggestions,
    };
  }

  return null;
}

/**
 * Checks whether a question looks generally project/research/education-related
 * so we give a helpful, human-centric clarifying answer instead of a harsh rejection.
 */
export function looksProjectRelated(norm: string): boolean {
  return /(bmepap|মাদ্রাসা|দাখিল|আলিম|ফাজিল|কামিল|শিক্ষা|শিক্ষার্থী|শিক্ষক|পড়াশোনা|পরীক্ষা|ফলাফল|রেজাল্ট|বোর্ড|ডাটা|তথ্য|ফরম|প্রশ্ন|রিপোর্ট|চার্ট|গ্রাফ|বিশ্লেষণ|ওয়েবসাইট|পোর্টাল|অ্যাপ|সাইট|ফিচার|প্রজেক্ট|গবেষণা|সার্ভে|জরিপ|স্কুল|কলেজ|শ্রেণি|বিভাগ|জেলা|অপারেটর|এডমিন|সুপারভাইজার|এক্সিকিউটিভ|ভিজিটর|লগইন|সাইন|অ্যাকাউন্ট|পাসওয়ার্ড|সিঙ্ক|সিংক|এক্সেল|শিট|স্ক্যান|ডাউনলোড|আপলোড|ক্যাশ|থিম|সাউন্ড|বাজেট|উপবৃত্তি|অভিভাবক|বেতন|চাকরি|প্রশিক্ষণ|madrasah|dakhil|alim|board|education|student|teacher|school|data|form|chart|report|graph|analysis|survey|research|project|portal|website|app|feature|page|login|signin|signup|account|role|admin|supervisor|executive|operator|visitor|sync|sheet|excel|csv|json|scan|pdf|export|import|theme|sound|cache|delete|password|token|github|netlify|gemini|ai|gpa|pass|fail|subject|math|english|arabic|science|ict|lab|guide|mpo|mobile|attendance|income|dropout)/.test(
    norm
  );
}
