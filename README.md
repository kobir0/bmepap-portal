<div align="center">

# 🎓 BMEPAP Portal v6.0 — দাখিল মাদ্রাসা গবেষণা পোর্টাল

**অফলাইন-সক্ষম গবেষণা ডাটা সংগ্রহ, রিয়েল-টাইম Google Sheets সিঙ্ক, AI স্ক্যান AutoFill ও পূর্ণাঙ্গ পরিসংখ্যান বিশ্লেষণ প্ল্যাটফর্ম**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-bmepap.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://bmepap.vercel.app)
[![Android APK](https://img.shields.io/badge/Android%20APK-v6.0.3%20(3.4%20MB)-0D9488?style=for-the-badge&logo=android&logoColor=white)](https://bmepap.vercel.app/downloads/BMEPAP-v6.0.3.apk)
[![Version](https://img.shields.io/badge/Web%20Version-6.0.5-14B8A6?style=for-the-badge)](./docs/Change_Log.md)
[![PWA](https://img.shields.io/badge/PWA-Offline%20First-0D9488?style=for-the-badge&logo=pwa&logoColor=white)](./manifest.webmanifest)
[![Google Sheets](https://img.shields.io/badge/Sync-Google%20Sheets%20%2B%20Apps%20Script-F59E0B?style=for-the-badge&logo=googlesheets&logoColor=white)](./apps-script/Code.gs)

**[🌐 লাইভ অ্যাপ (Vercel)](https://bmepap.vercel.app)** · **[📱 Android APK ডাউনলোড](https://bmepap.vercel.app/downloads/BMEPAP-v6.0.3.apk)** · **[📘 User Guide (PDF)](./docs/User_Guide.pdf)** · **[⚙️ Installation Guide (PDF)](./docs/Installation_Guide.pdf)** · **[🎬 Video Tutorial (MP4)](./docs/Video_Tutorial.mp4)**

</div>

---

## 📌 এই প্রজেক্টটি কী?

**BMEPAP (Dakhil Madrasa Research Portal)** হলো বাংলাদেশের দাখিল মাদ্রাসা গবেষণা জরিপের জন্য নির্মিত একটি **জিরো-বিল্ড, অফলাইন-ফার্স্ট Progressive Web App (PWA)** এবং **নেটিভ Android অ্যাপ (`.apk`)**। মাঠ পর্যায়ে ৬ জন টিম সদস্য ও **Supervisor** মোবাইল, ট্যাবলেট বা ল্যাপটপ থেকে **শিক্ষার্থী (১০৮টি ফিল্ড / ১৩৪ কলাম)** ও **শিক্ষক (১৪১টি ফিল্ড / ১৭৩ কলাম)** ফরম পূরণ, পর্যবেক্ষণ ও বিশ্লেষণ করেন।

- **কোনো সার্ভার বা বিল্ড ধাপ নেই** — স্ট্যাটিক ফাইলগুলো **Vercel** বা **Netlify**-তে সরাসরি লাইভ হয় (`vercel.json`, `netlify.toml` ও `_headers` যুক্ত)।
- **ইন্টারনেট না থাকলেও কাজ থামে না** — ডাটা `IndexedDB` + `localStorage`-এ নিরাপদভাবে জমা থাকে এবং নেট ফিরলে স্বয়ংক্রিয়ভাবে Google Sheets-এর **`Students`** ও **`Teachers`** ট্যাবে সিঙ্ক হয়।
- **Android অ্যাপ (`.apk`):** ১০০% অফলাইন বান্ডল, ক্যামেরা/গ্যালারি/PDF চুজার ও সরাসরি `Downloads/BMEPAP/` ফোল্ডারে Excel/CSV/JSON এক্সপোর্ট ও শেয়ার সাপোর্ট।

---

## 🖼️ স্ক্রিনশট গ্যালারি (v6.0.0 — Executive SaaS Redesign)

### ড্যাশবোর্ড — Dark (Obsidian-Emerald) ও Light (Crisp Ivory-Teal)
| Dark Mode | Light Mode |
| :---: | :---: |
| ![BMEPAP Dark Dashboard](./docs/screenshots/dashboard-dark.png) | ![BMEPAP Light Dashboard](./docs/screenshots/dashboard-light.png) |

### প্রশ্নভিত্তিক বিশ্লেষণ (`উভয়`), বিভাগ–জেলা সার্চ ও Presence v2
| Explorer (`উভয়` তুলনামূলক) | ৮ বিভাগ ও ৬৪ জেলা (সার্চেবল) | Presence v2 ও কার্যকলাপ লগ |
| :---: | :---: | :---: |
| ![Explorer Both Mode](./docs/screenshots/explorer-both.png) | ![Student Form Cascading Geo](./docs/screenshots/student-form-geo.png) | ![Presence Popover](./docs/screenshots/presence-popover.png) |

### মোবাইল অভিজ্ঞতা (`375×812`) ও ওয়েলকাম স্ক্রিন
| ওয়েলকাম স্ক্রিন | মোবাইল ড্যাশবোর্ড | মোবাইল প্রেজেন্স |
| :---: | :---: | :---: |
| ![Welcome Screen](./docs/screenshots/welcome.png) | ![Mobile Dashboard](./docs/screenshots/mobile-dashboard.png) | ![Mobile Presence](./docs/screenshots/mobile-presence.png) |

---

## 🚀 দ্রুত ব্যবহার গাইড (৩ মিনিটে ডেমো ও প্রেজেন্টেশন)

1. **লাইভ লিংক খুলুন:** [https://bmepap.vercel.app](https://bmepap.vercel.app) *(অথবা বাম সাইডবার থেকে **`ফোনে অ্যাপ ইন্সটল করুন`** চেপে সরাসরি [Android APK](https://bmepap.vercel.app/downloads/BMEPAP-v6.0.3.apk) ডাউনলোড করুন)*
2. **প্রবেশ করুন:** ২.৫ সেকেন্ডের স্বাগতম বার্তা শেষে **`Get Started →`** বাটনে ক্লিক করুন।
3. **ব্যবহারকারী নির্বাচন করুন:** প্রথম ভিজিটে পপআপ থেকে নির্বাচন করুন —
   - ডিফল্ট: `তথ্য সংগ্রহকারী`
   - তত্ত্বাবধায়ক: **`Supervisor`** *(ব্যাচ সদস্য-লক খালি রাখে যাতে ভুল নামে এন্ট্রি না হয়)*
   - ৬ জন টিম সদস্য: `Kobir`, `Alamin`, `Jahid`, `Mithun`, `Nur Jahan`, `Maiesha`
4. **ডেমো ডাটা দেখে নিন (ঐচ্ছিক):** উপরের **`ডেমো ডাটা`** বাটনে চাপলে ৮০টি শিক্ষার্থী ও ২০টি শিক্ষক ডেমো ডাটা লোড হবে *(ডেমো ডাটা কখনো Google Sheet-এ যায় না; মুছতে **`মুছুন (100)`** চাপুন)*।
5. **ফরম এন্ট্রি ও বিশ্লেষণ:**
   - **শিক্ষার্থী ফরম** বা **শিক্ষক ফরম** খুলুন → বিভাগ ও জেলা (বাংলা/ইংরেজি সার্চসহ যেমন `bog` → `বগুড়া`) বেছে নিন অথবা **📷 ছবি / PDF স্ক্যান (AI AutoFill)** ব্যবহার করুন।
   - **`সাবমিট ও সিঙ্ক করুন`** চাপলেই ডাটা ফোনে সেভ হয়ে সঙ্গে সঙ্গে Google Sheet-এ চলে যায়।
   - **হোম / অ্যানালাইসিস** (৫০+ চার্ট), **প্রশ্নভিত্তিক বিশ্লেষণ (সব)** (`উভয়` তুলনামূলক / শিক্ষার্থী / শিক্ষক), **টিম ট্র্যাকার** (টার্গেট ৮০০), **ক্রস-ট্যাব (χ², p-value)**, **থিমেটিক কোডিং** এবং **Excel / CSV এক্সপোর্ট** ব্যবহার করুন।

---

## ✨ মূল ফিচারসমূহ (v6.0.0)

| ক্যাটেগরি | মূল সুবিধাসমূহ |
| :--- | :--- |
| **🎨 Executive SaaS UI/UX** | Obsidian-Emerald Dark, Crisp Ivory-Teal Light এবং উচ্চ-কনট্রাস্ট Monochrome (মোট ৪টি লুক)। মোবাইলে ২-সারি ওভারল্যাপ-মুক্ত ফিক্সড নেভবার (`320px+`), ডেস্কটপে ফিক্সড বাম সাইডবার ও এক-সারি হেডার। |
| **🟢 Presence v2 ও নোটিফিকেশন** | `LockService` কনটেনশন-সেফ `Code.gs v6.0.0` + `activity` লগ (`0→1` join ও `1→0` leave ডিডুপ্লিকেটেড), `active`/`idle` ডট (২ মিনিট নিষ্ক্রিয়তায় হলুদ), `prevUser` সুইচ ক্লিনআপ এবং অফলাইনে মাল্টি-ট্যাব `BroadcastChannel` সিঙ্ক। |
| **🗺️ ৮ বিভাগ ও ৬৪ জেলা** | জিরো-ডিপেন্ডেন্সি [`assets/bd-geo.js`](./assets/bd-geo.js) — ক্যাসকেডিং বিভাগ ড্রপডাউন + বাংলা ও ইংরেজি অ্যালিয়াস সার্চেবল জেলা কম্বোবক্স (`bog` → `বগুড়া`)। |
| **📊 ৫৫টি চার্ট ও এক্সপ্লোরার** | মূল `v5.6`-এর সব **৩৪টি চার্ট অক্ষত** + নতুন `বিভাগভিত্তিক রেকর্ড বিতরণ` (`cb-div`), `টিম সদস্যভিত্তিক সংগ্রহ` (`cb-mem`), ২২টি শিক্ষার্থী ও ১৮টি শিক্ষক চার্ট এবং সব প্রশ্নের জন্য **প্রশ্নভিত্তিক বিশ্লেষণ এক্সপ্লোরার** (`উভয়` / `শিক্ষার্থী` / `শিক্ষক`)। |
| **📑 আপগ্রেডেড Excel/CSV ইমপোর্ট** | `BMEPAP_Student_2026-12-22-8ohdxr.csv`-এর ১৩২ কলাম ১০০% যাচাইকৃত (০টি মিসিং)। ইউনিকোড (`য়/ড়/ঢ়`) নর্মালাইজেশন, ইংরেজি মেটা অ্যালিয়াস, জেলা থেকে বিভাগ অটো-ইনফার, `_other` সাপোর্ট ও অচেনা কলামের রিপোর্ট। |
| **📷 AI PDF ও ছবি AutoFill** | Gemini **দ্রুত** (`gemini-3.5-flash-lite`) ও **নির্ভুল** (`gemini-3.8-flash`) মোড, সিঙ্গেল-পাস PDF পড়া, `1600px/0.74` JPEG কম্প্রেশন, সেশন ক্যাশ, প্রগ্রেস বার, বাংলা নর্মালাইজেশন ও রিভিউ স্ক্রিন। |
| **☁️ Google Sheets রিয়েল-টাইম সিঙ্ক** | `"সাবমিট ও সিঙ্ক করুন"` ডিফল্ট অ্যাকশন, `appendIdx` সেম-ব্যাচ ফিক্স, `SpreadsheetApp.flush()`, `Date.parse()` কনফ্লিক্ট গার্ড, ফর্মুলা ইনজেকশন প্রতিরোধ, Workspace `/a/macros/.../exec` URL সাপোর্ট ও অফলাইন আউটবক্স রিট্রাই। |
| **🎯 টিম ট্র্যাকার (টার্গেট ৮০০)** | কেন্দ্রীয় `DEFAULT_TEAM_TARGET = 800`, ৬ সদস্যের র‍্যাংকিং, শতাংশ অংশ, সর্বশেষ এন্ট্রি সময় ও স্ট্যাকড বার চার্ট। |
| **💾 রিফ্রেশ পারসিস্টেন্স ও ব্যাকআপ** | রিফ্রেশ করলেও বর্তমান পেজ, ড্যাশবোর্ড স্কোপ ও ফরমের সক্রিয় ধাপ (`1–10`) ফিরে আসে; স্টেপ-ট্যাব স্ক্রল রিটেনশন, JSON ব্যাকআপ/রিস্টোর ও ৪-শিট সমন্বিত Excel (`.xlsx`)। |

---

## 📂 প্রজেক্ট কাঠামো

```text
bmepap-portal/
├── index.html                  # Executive SaaS UI, 2-row mobile navbar, Welcome, Explorer & modals
├── sw.js                       # Offline Service Worker (bmepap-v6.0.0)
├── manifest.webmanifest        # Installable PWA metadata
├── netlify.toml / _headers     # Hosting headers, cache rules & camera=(self)
├── .env.example                # Apps Script configuration template (no secrets)
├── apps-script/
│   └── Code.gs                 # Google Sheets sync, Presence v2 & Gemini scan API (v6.0.0)
├── assets/
│   ├── app.js                  # Forms, 55 charts, Explorer (Both/St/Tc), Excel import/export, BDGeo UI
│   ├── sync.js                 # Sync outbox engine, Presence v2 & BroadcastChannel
│   ├── scan.js                 # Optimized PDF/image compression & Bangla AutoFill mapping
│   ├── bd-geo.js               # 8 Divisions & 64 Districts with English search aliases
│   ├── icons.js / fonts.css    # Local icons & Hind Siliguri / JetBrains Mono fonts
│   ├── tailwind.css            # Prebuilt local utility styles
│   └── vendor/                 # Local Chart.js & lazy-loaded SheetJS
├── icons/                      # PWA app icons
└── docs/
    ├── User_Guide.pdf          # ১১-পৃষ্ঠার পূর্ণাঙ্গ ব্যবহারকারী ম্যানুয়াল
    ├── Installation_Guide.pdf  # ডিপ্লয়মেন্ট ও Apps Script সেটআপ গাইড
    ├── Video_Tutorial.mp4      # 1080p অফিশিয়াল ভিডিও টিউটোরিয়াল
    ├── Technical_Overview.md   # আর্কিটেকচার ও ডিজাইন সিস্টেম
    ├── Excel_Field_Mapping.md  # CSV/Excel ফিল্ড ম্যাপিং অডিট
    ├── Testing_Report.md       # রিগ্রেশন টেস্ট ও মাল্টি-ভিউপোর্ট QA রিপোর্ট
    ├── Change_Log.md           # সংস্করণ ভিত্তিক চেঞ্জলগ (v5.7 → v6.0.0)
    └── screenshots/            # লাইভ হাই-DPI স্ক্রিনশটসমূহ
```

---

## ⚙️ ডিপ্লয়মেন্ট সারসংক্ষেপ

1. **Google Apps Script (`apps-script/Code.gs` v6.0.0):**
   - Google Sheet → **Extensions → Apps Script**-এ `Code.gs` পেস্ট করুন এবং শক্তিশালী `TOKEN` বসান।
   - **Project Settings → Script Properties**-এ `GEMINI_API_KEY` দিন (`GEMINI_MODEL` খালি রাখুন)।
   - **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** করুন।
2. **Vercel / Netlify হোস্টিং:**
   - **Vercel (প্রধান):** এই রিপোজিটরিটি Vercel-এ ইম্পোর্ট করুন — [`vercel.json`](./vercel.json) নিজেই `outputDirectory: "."`, বিল্ড স্কিপ ও APK হেডার কনফিগার করে ([`https://bmepap.vercel.app`](https://bmepap.vercel.app))।
   - **Netlify (বিকল্প):** ফোল্ডার বা রিপোজিটরিটি Netlify-তে কানেক্ট / ড্র্যাগ-ড্রপ করুন (`publish directory: .`, কোনো build command লাগবে না; [`netlify.toml`](./netlify.toml) ও [`_headers`](./_headers) যুক্ত)।
   - **Android APK (ডাইরেক্ট ডাউনলোড):** সাইটের বাম সাইডবারে **`ফোনে অ্যাপ ইন্সটল করুন`** বাটনটি সরাসরি [`downloads/BMEPAP-v6.0.3.apk`](./downloads/BMEPAP-v6.0.3.apk) (`3.4 MB`) ডাউনলোড করে।
3. **পোর্টাল সংযোগ:**
   - পোর্টালের **সিঙ্ক ও ব্যাকআপ** পেজে `/exec` URL ও একই `TOKEN` বসিয়ে **URL সেভ ও সিঙ্ক চালু → সংযোগ টেস্ট** (`v6.0.0`) চাপুন।
   - ডাটা দেখতে Google Sheet-এর নিচের **`Students`** ও **`Teachers`** ট্যাবে ক্লিক করুন *(ডিফল্ট `Sheet1` খালি থাকে)*।

বিস্তারিত দেখুন: **[`docs/Installation_Guide.pdf`](./docs/Installation_Guide.pdf)** ও **[`docs/User_Guide.pdf`](./docs/User_Guide.pdf)**।

---

## 🔒 নিরাপত্তা ও সীমাবদ্ধতা নোট

- `TOKEN` ও `GEMINI_API_KEY` কখনোই পাবলিক রিপোজিটরিতে বা ফ্রন্টএন্ড কোডে রাখবেন না (দেখুন [`.env.example`](./.env.example))।
- ব্যবহারকারী নির্বাচন (`Local Storage`) শুধুমাত্র প্রোফাইল মনে রাখা ও এন্ট্রি ট্র্যাকিংয়ের জন্য — কোনো পাসওয়ার্ড/অথেনটিকেশন ব্যবস্থা নয়।
- Google Apps Script প্রেজেন্স ও সিঙ্ক প্রায়-রিয়েল-টাইম HTTPS পোলিং (~৬ সেকেন্ড), WebSocket নয়।
- `Students` ও `Teachers` শিটে হাতে এডিট/ডিলিট করবেন না; বিশ্লেষণের জন্য শিটটি কপি করে কাজ করুন।

---

<div align="center">

**Developed by `@KOBIR`** · BMEPAP Research Suite

</div>
