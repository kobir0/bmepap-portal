# Excel / CSV to Application Field Mapping & Validation Report

**Audited Reference Dataset:** `BMEPAP_Student_2026-12-22-8ohdxr.csv` (6 data rows, 132 columns)  
**Target Codebase:** `BMEPAP v6.0.0` (`assets/app.js` `STUDENT_SCHEMA`, `TEACHER_SCHEMA`, `META_COLS`, `rowToRaw()`, `handleBulkImport()`)

## 1. Summary Matrix
| Metric | Reference CSV | Current App (v6.0.0) | Status |
|---|---|---|---|
| Student Schema Fields | — | 108 (`+15` `_other` text fields) | Audited |
| Student Export Columns | 132 | 134 (`+বিভাগ`, `+জেলা`) | **0 Missing** |
| Teacher Schema Fields | — | 141 (`+21` `_other` text fields) | Audited |
| Teacher Export Columns | — | 173 | **0 Duplicates** |
| Duplicate Headers | 0 | 0 (Student & Teacher) | **PASS** |
| Type / Option Mismatches in Sample CSV | 0 | 0 | **PASS** |

## 2. Metadata Field Mapping (`META_COLS` & `META_ALIASES` in `rowToRaw`)
| App Key | Primary Bangla Header | Supported Import Aliases | Added / Notes |
|---|---|---|---|
| `formNo` | `ফরম নম্বর` | `formno`, `form no`, `form_no`, `ফরম নং` | Required |
| `instCode` | `প্রতিষ্ঠান কোড` | `instcode`, `inst code`, `inst_code`, `institution code`, `madrasa code` | Required |
| `respCode` | `উত্তরদাতার কোড` | `respcode`, `resp code`, `resp_code`, `respondent code` | Required |
| `division` | `বিভাগ` | `division` | **Added v5.8+**; auto-inferred from `district` via `BDGeo.divisionOf()` on import |
| `district` | `জেলা` | `district` | **Added v5.8+**; searchable 64 districts |
| `date` | `তারিখ` | `date`, `entry date` | Defaults to `today()` if omitted |
| `collectorMember` | `ডাটা এন্ট্রি মেম্বার` | `মেম্বার`, `collectormember`, `collector member`, `member` | Maps to 6 `TEAM` members |
| `collectorName` | `সংগ্রহকারীর নাম` | `তথ্য সংগ্রহকারীর নাম`, `collectorname`, `collector name` | UI box removed from forms; **preserved** for backward compatibility |

## 3. Sample CSV Data Quality Observations
- Row 1 (`S-102`, `DM-01`) & Row 2 (`S2`, `DM-02`): `collectorMember = Alamin`, legacy `collectorName = Al amin` (inconsistent spacing in old data).
- Row 3 (`S-3`, `DM-03`) & Row 6 (`S-3`, `DM-05`): same `formNo` across two different institutions (valid under `formNo|instCode` composite key).
- Mixed `formNo` formatting (`S-102`, `S2`, `S10`, `S-3`, `S-4`). Recommended standard: `S-001` / `T-001`.

## 4. v6.0.0 Import Pipeline Improvements
1. **Unicode & Whitespace Normalization (`normHdr`):** Handles NFC vs NFD Bangla (`য়`/`ড়`/`ঢ়`), BOM (`\uFEFF`), and accidental leading/trailing spaces.
2. **English/Legacy Aliases:** Imports files even if metadata headers use English names.
3. **`_other` Suffix Variants:** Recognizes `' — অন্যান্য লেখা'`, `' - অন্যান্য লেখা'`, and `'_other'`.
4. **Auto-Division Inference:** Uses `BDGeo.divisionOf(district)` when importing legacy rows that contain `জেলা` without `বিভাগ`.
5. **Flexible Timestamp Parsing:** Supports `DD/MM/YYYY`, `DD-MM-YYYY`, and ISO timestamps.
6. **Transparent Summary Modal:** Reports exact `matchedCols` count and lists any `unmapped` extra columns instead of silently ignoring them.
