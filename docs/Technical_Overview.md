# BMEPAP v6.0.0 — Technical Overview & Design System

## 1. Architecture Summary
- **Frontend:** Static Zero-Build Offline-First PWA (`index.html`, `assets/app.js`, `assets/sync.js`, `assets/scan.js`, `assets/bd-geo.js`, `assets/icons.js`, `assets/tailwind.css`, `assets/fonts.css`, local `Chart.js` + lazy-loaded `SheetJS`).
- **Offline Storage:** `IndexedDB` (`DakhilResearchDB` v2) primary store + `localStorage` mirror/settings/batch/UI-state persistence + `Service Worker` (`sw.js`, `bmepap-v6.0.0`).
- **Backend API:** Google Apps Script Web App (`apps-script/Code.gs` `v6.0.0`) connected to Google Sheets (`Students`, `Teachers`, hidden `_Tombstones`).
- **Presence Engine:** `CacheService`-backed session store (`PRESENCE_KEY = 'bmepap_presence_v2'`, `PRESENCE_TTL_MS = 55000`, `PRESENCE_EVT_KEY = 'bmepap_presence_evts_v2'`), `LockService` race protection, multi-tab/multi-device deduplication, `active`/`idle` states, `prevUser` switch cleanup, plus offline local multi-tab sync via `BroadcastChannel` (`bmepap_presence_v2`).
- **AI Extraction:** Gemini API via Apps Script (`fast` = `gemini-3.5-flash-lite` / `minimal` thinking; `accurate` = `gemini-3.8-flash` / `low` thinking; fallback `gemini-3.6-flash`).

## 2. Executive SaaS Design System (v6.0.0)
| Token | Dark (Obsidian-Slate + Emerald) | Light (Crisp Ivory + Deep Teal) |
|---|---|---|
| Base Background | `#070C10 → #0D1820` | `#F3F6F7` |
| Sidebar Surface | `#091116` | `#FFFFFF` |
| Card Surface | `#0E181E` | `#FFFFFF` |
| Border | `rgba(148,197,200,0.14)` | `#DCE6E7` |
| Primary Accent | `#2DD4BF` / `#0D9488` | `#0F766E` / `#0D9488` |
| Secondary Accent | `#F59E0B` | `#B45309` |
| Primary Text | `#F1F7F6` | `#0F1F21` |
| Secondary Text | `#9CB4B6` | `#435B60` |
| Fonts | `Hind Siliguri` (Bengali/UI), `JetBrains Mono` (numbers/code) | Same |

- Also preserves high-contrast **Monochrome Dark** and **Monochrome Light** accessibility modes.
- Responsive breakpoints: Mobile (`320px–639px`, 2-row fixed navbar, icon-only demo toggle `<= 520px`), Tablet (`640px–1023px`), Desktop (`>= 1024px` fixed left sidebar `268px`, single-row header `>= 1180px`).

## 3. Security & Privacy Notes
- All secrets (`TOKEN`, `GEMINI_API_KEY`) live **only** in Google Apps Script — never in client-side source or `.env` files committed to hosting.
- `localStorage` user profile selection (`তথ্য সংগ্রহকারী`, `Supervisor`, or 6 team members) is for workflow convenience & attribution tracking, not authentication.
- Formula injection neutralization is enforced on both client CSV/Excel exports (`safeCell`) and server Google Sheet writes (`cell`).
