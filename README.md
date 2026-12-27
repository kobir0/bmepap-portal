# BMEPAP

**Bangladesh Madrasah Education Board Poor Academic Performance Research**

**Live Portals:**
- Netlify: [https://bmepap.netlify.app](https://bmepap.netlify.app)
- GitHub Pages: [https://kobir0.github.io/bmepap/](https://kobir0.github.io/bmepap/)

A modern, offline-first research data collection and analytics platform built with **React 19**, **TypeScript**, **Vite**, **Dexie (IndexedDB)**, **Zustand**, **Recharts**, **Framer Motion**, and **Google Apps Script**.

---

## Key Features

- **Research Landing Page (`/`)** — English editorial introduction covering BMEPAP background, objectives, methodology, interactive research blog briefings, and verified **2022–2026 Dakhil vs. Bangladesh Education Boards** pass/fail comparison charts (compiled from official releases reported by *The Daily Star*, *Prothom Alo*, *The Business Standard*, *Dhaka Tribune*, and *Daily Sun*).
- **Minimal Sign-In & Refined 5-Tier RBAC (`/auth/signin`, `/auth/signup`)** — Client-side salted **PBKDF2-SHA256** authentication via Web Crypto API with **login brute-force lockout** (`5` failed attempts → `15`-minute lock), **30-minute idle auto-logout**, and strict role separation:
  - **`Visitor`** *(default for all new sign-ups)* — Basic read-only anonymous overview only (zero personal data, names, emails, form IDs, or institution codes).
  - **`Operator`** — Enter/edit own forms and explore workspace analytics (bulk export/import, Admin panel, and sync credentials locked).
  - **`Admin`** — Forms, records, Excel/CSV/JSON export & import, Dashboard, Admin Overview, Audit Log & Danger Zone (cannot manage user access or edit Apps Script credentials).
  - **`Executive` & `Supervisor`** — Full access across the entire platform, including `/admin/users` (RBAC management) and Apps Script sync configuration.
- **249-Field Structured Surveys** — Full Student (`108` fields / 92 questions) and Teacher (`141` fields) questionnaires with automatic draft persistence, default `DM-` institution code, post-submit auto-reset, real-time conditional skip-and-clear rules (`৬ক = পাস → ৬খ`, `গ-১২ = না → গ-১২(ক)`), and multi-select support (`s_q69`, `s_q86`, `t_prof_deg`, `t_gh5`).
- **Auto-Locked Serial Ranges (`S/T 1000–6999`)** — Non-overlapping per-operator serial ranges (`Alamin`, `Kobir`, `Jahid`, `Mithun`, `Nur Jahan`, `Maiesha`) with auto-filled operator attribution derived directly from the logged-in profile.
- **50 Default Dashboard Charts (`/app/dashboard`)** — `10` Combined + `22` Student + `18` Teacher interactive Recharts visualizations, 6 KPIs, 8 dynamic filters, target progress tracking (default `800`), and a context-aware **`নতুন ফরম`** selector.
- **Question Analytics, Cross-Tab & Descriptive Stats** — Explore every survey field (`/app/analytics`), build Row × Column cross-tabulations, and view descriptive metrics (`N`, Mean, Median, Min, Max, `SD (n−1)`, `Q1`, `Q3`, `IQR`) at `/app/crosstab`.
- **Thematic Coding (`/app/thematic`)** — Open-ended written response analysis across student and teacher textarea fields with keyword buckets, custom theme creation, search, and frequency chart.
- **BMEPAP AI Studio & Floating Chat (`/app/ai-studio`)** — Clean Gemini-style conversational UI in the Obsidian-Teal & Amber theme, strictly scoped to BMEPAP. Combines a **compositional 249-field live query engine** (`src/services/queryEngine.ts`) for exact filtered answers, charts, tables, and multi-turn follow-ups (class, group, gender, area, 8 divisions, 64 districts, subjects, operators, MPO, labs, guide dependency, GPA bands) with optional **Gemini Live** (`Code.gs v6.5.0`), floating `Ask BMEPAP AI` quick bubble, and dynamic follow-up suggestion chips.
- **Fast AI PDF / Image AutoFill & Editor** — Parallel image compression (`Promise.all`), **Fast (`1280px`)** and **High-Accuracy (`1600px`)** modes, instant repeat-file caching, `AbortController` cancellation, `18.5MB` preflight guard, and **inline field editing** before applying extracted answers to the form.
- **Google Sheets Real-Time Sync & Excel Hub (`/app/sync`)** — Direct integration with **Google Apps Script `Code.gs v6.5.0`** (auto-sync forced ON for Admins; URL/token locked to **Executive & Supervisor**), plus bulk `.xlsx` / `.csv` import, combined multi-sheet export, and JSON download/backup with **`DATA_EXPORT`** audit logging.
- **Team Tracker, Presence & Alerts (`/app/team`)** — Clean 6-member progress cards, stacked Student vs. Teacher comparison chart, online presence popover with deduplicated Join/Leave activity logs, top-center toast notifications, mobile haptic vibration feedback, and toggleable Web Audio UI sound effects.
- **Security Hardening (`/admin/overview`, `/app/profile`)** — Separate hashed Delete Password for Admin Danger Zone, immutable Audit Log (including `DATA_EXPORT`), per-user **`Clear Cache & Reset`**, hardened `netlify.toml` headers (`X-Frame-Options`, HSTS, `Permissions-Policy`, CSP), and Apps Script `v6.5.0` hardening (`API_TOKEN` in Script Properties, constant-time compare, `CacheService` rate limiter, optional `ADMIN_DELETE_TOKEN`).
- **Design & Mobile Polish** — Obsidian-Teal & Amber glassmorphic theme (`Obsidian Glass` Dark / `Sunlit Parchment` Light), solid opaque sticky navbar, responsive 2-row mobile header, mobile AI composer clearance above the floating Netlify badge, sleek dark chat scrollbar, offline `Hind Siliguri` & `JetBrains Mono` fonts, and Netlify badge footer clearance.

---

## Project Structure

```text
.
├── apps-script/
│   └── Code.gs              # Google Apps Script backend (v6.5.0) for sync, security hardening, Gemini scan & chat
├── public/
│   ├── _redirects           # Netlify SPA fallback routing
│   ├── fonts/               # Local offline Hind Siliguri & JetBrains Mono fonts
│   └── fonts.css
├── src/
│   ├── components/          # LayoutShell, ChatBubble, ScanModal, CommandPalette, ProtectedRoute, ScrollReveal
│   ├── data/                # schemas.ts (249 fields), bmebStats.ts, bdGeo.ts, constants.ts
│   ├── hooks/               # useIdleLogout, useScanAutoFill, useSheetSync, usePresence, useSerialRange, useSkipLogic
│   ├── pages/               # Landing, Auth, Dashboard, Analytics, CrossTab, Thematic, Forms, Records, Sync, AIStudio, Team, Profile, Admin
│   ├── services/            # db.ts, crypto.ts, permissions.ts, authSecurity.ts, sheetsApi.ts, exportService.ts, queryEngine.ts, aiEngine.ts, sound.ts, haptics.ts
│   ├── store/               # Zustand app store
│   └── styles/index.css     # Complete design system & responsive rules
├── index.html
├── netlify.toml             # Netlify build, redirects, security headers & immutable asset caching
├── vite.config.ts           # Configurable VITE_BASE for Netlify (/) and GitHub Pages (/bmepap/)
└── package.json
```

---

## Google Apps Script Location & Setup

The backend script file is located at:

**`apps-script/Code.gs`** *(version `6.5.0`)*

1. Open [script.google.com](https://script.google.com) and link a project to your Google Sheet.
2. Replace the default code with the contents of **`apps-script/Code.gs`**.
3. Set a strong secret **`TOKEN`** directly on line 29 of **`apps-script/Code.gs`**:
   ```js
   const TOKEN = 'YOUR-LONG-RANDOM-SECRET-TOKEN';
   ```
4. Under **Project Settings → Script Properties**, optionally add:
   - `GEMINI_API_KEY` *(powers both AI PDF/image AutoFill scanning and live Gemini AI conversational chat)*
   - `GEMINI_MODEL` *(optional model override)*
5. Click **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Copy the Web App `/exec` URL and open **`/app/sync`** inside BMEPAP to connect your **URL** and the exact same **TOKEN**.

---

## Local Development & Build

```bash
npm install
npm run dev      # Start local Vite development server
npm run build    # Type-check & build production bundle to dist/
npm run preview  # Preview built bundle locally
```

## Netlify Deployment

This repository includes `netlify.toml` configured for automatic deployments:

- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **SPA Redirects:** `/* -> /index.html (200)`
- **Caching:** Immutable 1-year `Cache-Control` for `/assets/*` and `/fonts/*`

---

> **Security Note:** Do not commit credentials, API keys, or admin/delete passwords to source control. Initial local credentials are managed securely via salted PBKDF2-SHA256 hashes in IndexedDB and should be rotated in production.

---

Developed by **@KOBIR**
