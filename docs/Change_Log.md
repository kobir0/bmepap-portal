# BMEPAP Change Log

## v6.0.0 (2026-12-22) — Full Audit, Presence v2, Redesign & Delivery Suite
- **Presence System v2 (`apps-script/Code.gs` & `assets/sync.js`):**
  - Fixed `LockService` contention race (returns `presenceOk: false` instead of wiping online list).
  - Added server-side deduped `activity` event log (`join` on `0→1`, `leave` on `1→0`, capped at 25 events).
  - Added `active` vs `idle` detection (120s inactivity threshold) and amber `নিষ্ক্রিয়` dot.
  - Added `prevUser` cleanup when switching profiles + `recentSelfNames` guard against fake self-toasts.
  - Added `absentStreak` smoothing (2 misses) to suppress flaky-network false offline alerts.
  - Added offline/local multi-tab `BroadcastChannel` presence (`লোকাল: N`) when Sheets sync is off.
  - Raised `PRESENCE_TTL_MS` from `45s` → `55s` and `PRESENCE_CACHE_SEC` to `600s`.
  - Fixed mobile presence popover `z-index` (`125`) and increased list height (`290px`) to show all 6 members + `Supervisor`.
- **Excel / CSV Import Validation (`assets/app.js`):**
  - Upgraded `rowToRaw()` with NFC/`য়`/`ড়`/`ঢ়`/whitespace header normalization, English metadata aliases, `_other` variants, flexible timestamp parsing, `BDGeo.divisionOf()` auto-inference, and `unmapped` column reporting inside `showImportSummary()`.
- **Default Charts & Reports:**
  - Verified all 34 original v5.6 charts intact (0 missing).
  - Added `cb-div` (Division Distribution) and `cb-mem` (Team Contribution) bar charts to Both Dashboard.
- **Executive SaaS UI/UX Redesign (`index.html`):**
  - Redesigned Dark (Obsidian-Slate + Emerald) & Light (Crisp Ivory + Deep Teal) themes.
  - Removed noisy violet sidebar tint; added refined table row hover states, cleaner footer (`v6.0`), `.env.example`, and bumped `sw.js` to `bmepap-v6.0.0`.
- **Final Deliverables:** `User_Guide.pdf` (with 14 real high-DPI screenshots), `Installation_Guide.pdf`, `Video_Tutorial.mp4` (1080p), `Updated_Project.zip`, `Documentation/*.md`.

## v5.9.0 (2026-12-22)
- Fixed mobile navbar overlap (`2-row` fixed header on `< 640px`, icon-only demo toggle `<= 520px`, compact presence pill).
- Replaced omitted `tailwind.css` utility classes with explicit CSS grids (`.dash-filter-both`, `.dash-filter-wide`, `.exp-filter-grid`, `.rec-filters`, `.form-actions-bar`).
- Added `Supervisor` option in User Selection popup.
- Added `উভয়` (Both comparative) mode to Question-by-Question Explorer.
- Added 2.5s Welcome splash overlay with `Get Started →`.

## v5.8.0 (2026-12-22)
- Fixed desktop left sidebar & top navbar positioning.
- Added zero-dep `assets/bd-geo.js` (8 divisions, 64 districts, cascading searchable combobox).
- Fixed `.stepper-track` horizontal scroll reset on tabs 5–10.
- Removed redundant `তথ্য সংগ্রহকারীর নাম` UI box inside forms/batch (kept default popup option + `META_COLS` compatibility).
- Added refresh view/step persistence (`LS_UI_STATE` + URL hash).
- Fixed desktop Google Sheet URL/Token input layout + added `Students`/`Teachers` tab guidance.
- Expanded Dashboard charts (`12→22` Student, `12→18` Teacher) and built Question-by-Question Explorer.

## v5.7.0 (2026-12-22)
- Set centralized `DEFAULT_TEAM_TARGET = 800` (with one-time `650→800` migration).
- Added 6-user persistent selection popup (`তথ্য সংগ্রহকারী` default).
- Added initial `CacheService` presence & join/leave notifications.
- Fixed real-time Google Sheets push (`সাবমিট ও সিঙ্ক করুন` default, same-batch `appendIdx` fix, `flush()`, `compareTs()`, `MAX_JSON_CELL`, write stats, Workspace URL regex).
- Optimized PDF/Image AutoFill (updated Gemini models, single-pass PDF read, `1600px / 0.74` shrink, compact spec, cache, progress UI).
