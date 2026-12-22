# BMEPAP v6.0.0 — Testing & Quality Assurance Report

**Date:** 2026-12-22  
**Environment:** Linux VM (Node.js v22, Python 3.12, Playwright Chromium, Headless Google Chrome, `ffmpeg 6.1.1`)

## 1. Automated Syntax & Regression Suite (`12/12 PASSED`)
- `node --check`: `assets/app.js`, `assets/sync.js`, `assets/scan.js`, `assets/bd-geo.js`, `sw.js` — **PASS (0 errors)**
- `vm.Script` parse: `apps-script/Code.gs` — **PASS (0 errors)**
- Regression suite (`test_bmepap.js`):
  1. `Code.gs` rejects invalid token — **PASS**
  2. `Code.gs` `ping` returns `version: '6.0.0'`, counts, and `activity` array — **PASS**
  3. `Code.gs` `sync` writes row, preserves Bangla headers, neutralizes formula injection, flushes — **PASS**
  4. `Code.gs` idempotent push reports `unchanged: 1` (no duplicate rows) — **PASS**
  5. `Code.gs` same-batch double `put` for brand-new `id` creates 1 row with latest data — **PASS**
  6. `Code.gs` conflict protection rejects stale `_upd` and returns newer sheet row — **PASS**
  7. `Code.gs` presence deduplicates tabs/devices, tracks `idle`/`active`, handles `prevUser` switch, logs deduped `join`/`leave` events, prunes > 55s stale sessions — **PASS**
  8. `Code.gs` Gemini scan routes `fast`/`accurate` models, retries HTTP 400 `thinkingConfig`, omits `thinkingConfig` for custom unknown models — **PASS**
  9. `sync.js` `formatPresenceSummary()` format compliance — **PASS**
  10. `app.js` constants (`DEFAULT_TEAM_TARGET = 800`, `DEFAULT_USER_LABEL = 'তথ্য সংগ্রহকারী'`, `SUPERVISOR_LABEL = 'Supervisor'`, 6 exact `TEAM` names, `explorerFields('both')`) & `scan.js` helpers — **PASS**
  11. `bd-geo.js` 8 divisions, 64 districts, cascading Rajshahi filter, Bangla & English alias search — **PASS**
  12. `app.js` `rowToRaw()` Unicode normalization, English aliases, `BDGeo` division inference, and unmapped column tracking — **PASS**

## 2. Live Multi-Viewport Browser QA (`http://localhost:4176`)
- **Desktop (`1280×720`):**
  - Welcome screen (`BMEPAP v6.0`) → `Get Started →` enabled after ~2.5s → dismissed cleanly — **PASS**
  - User Select modal (`তথ্য সংগ্রহকারী (ডিফল্ট)`, `Supervisor (তত্ত্বাবধায়ক)`, 6 team members) — **PASS**
  - Presence pill shows `লোকাল: 1` (offline/local mode); popover displays `লোকাল` tag, active dot, and clear local-mode tip — **PASS**
  - 100 demo records loaded; new `#cb-div` & `#cb-mem` charts rendered visibly (`432×290` canvases) — **PASS**
  - Dark (Obsidian-Emerald) & Light (Crisp Ivory-Teal) themes toggle cleanly — **PASS**
  - `explorer` (`উভয়` active), `student-form` (8 Divisions + searchable District), `team-tracker` (target `800`), `sync` (URL/Token grid) — **PASS**
  - Console errors: **0**
- **Tablet (`768×1024`):** `hScrolled: 0`, clean 2-row header & 2-col KPI grid — **PASS**
- **Mobile (`375×812`):** `hScrolled: 0`, fixed 2-row header (`360×94`, **0 overlaps**, 6px gaps), icon-only demo button, compact presence pill (`1`), full-width popover above transient toasts — **PASS**

## 3. Chart Restoration Audit (`bmepap-v5_6-0-scan-pdf-25vmbm.zip` vs `v6.0.0`)
- Original charts: **34** (`8` Both + `12` Student + `12` Teacher + Team Stack + Thematic)
- Missing in v6.0.0: **0**
- Current chart definitions: **55** (all 34 original + `10` Student + `6` Teacher + `cb-div` + `cb-mem` + `3` Explorer modes)

## 4. What Remains Unverified (External Credentials Required)
- **Live Google Sheets writes** to your production spreadsheet (`Students` / `Teachers` tabs) — requires deploying `apps-script/Code.gs` `v6.0.0` (`New version`) with your `TOKEN` and testing from your live URL.
- **Live cross-device Presence** between two separate phones/browsers — requires the deployed `Code.gs` `v6.0.0` endpoint.
- **Live Gemini API PDF/Image extraction latency** — requires your `GEMINI_API_KEY` in Apps Script Properties.
