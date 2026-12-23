import * as XLSX from 'xlsx';
import type { SurveyKind, SurveyRecord } from '../types';
import { flatFields } from '../data/schemas';
import { divisionOf } from '../data/bdGeo';
import { fixMember, nfc, normCode, parseNum, TEAM } from '../data/constants';
import { generateId } from './crypto';
import { clearHiddenValues } from '../hooks/useSkipLogic';

const META_COLS: Array<[string, keyof SurveyRecord]> = [
  ['ফরম নম্বর', 'formNo'],
  ['প্রতিষ্ঠান কোড', 'instCode'],
  ['বিভাগ', 'division'],
  ['জেলা', 'district'],
  ['তারিখ', 'date'],
  ['ডাটা এন্ট্রি মেম্বার', 'collectorMember'],
];

const META_ALIASES: Record<string, string[]> = {
  formNo: ['ফরম নম্বর', 'ফরম নং', 'সিরিয়াল নং', 'সিরিয়াল নম্বর', 'formno', 'form no', 'form_no', 'serial'],
  instCode: ['প্রতিষ্ঠান কোড', 'instcode', 'inst code', 'inst_code', 'institution code', 'madrasa code'],
  division: ['বিভাগ', 'division'],
  district: ['জেলা', 'district'],
  date: ['তারিখ', 'date', 'entry date'],
  collectorMember: ['ডাটা এন্ট্রি মেম্বার', 'মেম্বার', 'অপারেটর', 'collectormember', 'collector member', 'member'],
  collectorName: ['সংগ্রহকারীর নাম', 'তথ্য সংগ্রহকারীর নাম', 'collectorname', 'collector name'],
};

function normHdr(s: unknown): string {
  return nfc(s)
    .replace(/\u09df/g, '\u09af\u09bc')
    .replace(/\u09dc/g, '\u09a1\u09bc')
    .replace(/\u09dd/g, '\u09a2\u09bc')
    .replace(/^\uFEFF/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function safeCell(v: unknown): unknown {
  if (typeof v === 'string' && /^[=+@\t\r]/.test(v)) return `'${v}`;
  return v;
}

function toExportRows(kind: SurveyKind, records: SurveyRecord[]): Array<Record<string, unknown>> {
  const fields = flatFields(kind);
  return records.map((r) => {
    const row: Record<string, unknown> = {
      'ফরমের ধরন': kind === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক',
      'ডেমো?': r.isDemo ? 'হ্যাঁ' : 'না',
      'এন্ট্রির সময়': r._ts ? new Date(r._ts).toLocaleString('en-GB') : '',
    };
    for (const [lbl, key] of META_COLS) row[lbl] = safeCell(r[key] ?? '');
    for (const f of fields) {
      const v = r[f.k];
      row[f.l] = Array.isArray(v) ? v.join(', ') : safeCell(v ?? '');
      if (f.other) row[`${f.l} — অন্যান্য লেখা`] = safeCell(r[`${f.k}_other`] ?? '');
    }
    return row;
  });
}

function stamp() {
  return new Date().toISOString().slice(0, 10);
}

export function exportRecordsXLSX(kind: SurveyKind, records: SurveyRecord[], excludeDemo = true) {
  const src = records.filter((r) => r.type === kind && (!excludeDemo || !r.isDemo));
  const ws = XLSX.utils.json_to_sheet(toExportRows(kind, src));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, kind === 'student' ? 'Students' : 'Teachers');
  XLSX.writeFile(wb, `BMEPAP_${kind === 'student' ? 'Student' : 'Teacher'}_${stamp()}.xlsx`);
}

export function exportCombinedXLSX(records: SurveyRecord[], excludeDemo = true) {
  const students = records.filter((r) => r.type === 'student' && (!excludeDemo || !r.isDemo));
  const teachers = records.filter((r) => r.type === 'teacher' && (!excludeDemo || !r.isDemo));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(toExportRows('student', students)), 'Students');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(toExportRows('teacher', teachers)), 'Teachers');

  // Team summary sheet
  const teamRows = TEAM.map((m) => ({
    'অপারেটর': m,
    'শিক্ষার্থী': students.filter((r) => r.collectorMember === m).length,
    'শিক্ষক': teachers.filter((r) => r.collectorMember === m).length,
    'মোট': [...students, ...teachers].filter((r) => r.collectorMember === m).length,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(teamRows), 'Team_Summary');
  XLSX.writeFile(wb, `BMEPAP_Combined_${stamp()}.xlsx`);
}

export function exportRecordsCSV(kind: SurveyKind, records: SurveyRecord[], excludeDemo = true) {
  const src = records.filter((r) => r.type === kind && (!excludeDemo || !r.isDemo));
  const ws = XLSX.utils.json_to_sheet(toExportRows(kind, src));
  const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BMEPAP_${kind === 'student' ? 'Student' : 'Teacher'}_${stamp()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function exportJSONBackup(records: SurveyRecord[]) {
  const blob = new Blob(
    [JSON.stringify({ version: '2.1-react', exportedAt: new Date().toISOString(), records }, null, 2)],
    { type: 'application/json' }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BMEPAP_Backup_${stamp()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function splitMulti(str: string, opts: string[]): string[] {
  let rest = nfc(str);
  const hits: string[] = [];
  for (const o of [...opts].sort((a, b) => b.length - a.length)) {
    if (rest.includes(o)) {
      hits.push(o);
      rest = rest.split(o).join('|');
    }
  }
  return opts.filter((o) => hits.includes(o));
}

export interface ImportSummary {
  added: number;
  duplicates: number;
  skipped: number;
  records: SurveyRecord[];
}

export async function parseExcelOrCSVFile(
  file: File,
  fallbackKind: SurveyKind,
  existingRecords: SurveyRecord[]
): Promise<ImportSummary> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const seen = new Set(existingRecords.filter((r) => !r.isDemo).map((r) => `${r.type}|${normCode(r.formNo)}|${normCode(r.instCode)}`));
  const parsed: SurveyRecord[] = [];
  let duplicates = 0;
  let skipped = 0;

  for (const sheetName of wb.SheetNames) {
    const lowerSheet = sheetName.toLowerCase();
    if (lowerSheet.includes('summary') || lowerSheet.includes('তথ্য')) continue;
    const sheetKind: SurveyKind = lowerSheet.includes('teach') || lowerSheet.includes('শিক্ষক') ? 'teacher' : lowerSheet.includes('stud') || lowerSheet.includes('শিক্ষার্থী') ? 'student' : fallbackKind;
    const fields = flatFields(sheetKind);
    const labelToField = new Map(fields.map((f) => [normHdr(f.l), f]));
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], { defval: '' });

    for (const row of rows) {
      const byNorm = new Map<string, unknown>();
      for (const [k, v] of Object.entries(row)) byNorm.set(normHdr(k), v);

      const typeCell = nfc(byNorm.get(normHdr('ফরমের ধরন')) || '').trim();
      const rowKind: SurveyKind = typeCell.includes('শিক্ষক') ? 'teacher' : typeCell.includes('শিক্ষার্থী') ? 'student' : sheetKind;
      const rowFields = rowKind === sheetKind ? fields : flatFields(rowKind);
      const rowLabelMap = rowKind === sheetKind ? labelToField : new Map(rowFields.map((f) => [normHdr(f.l), f]));

      const rec: Record<string, unknown> = {
        id: generateId(rowKind === 'student' ? 'st' : 'tc'),
        type: rowKind,
        isDemo: false,
        syncStatus: 'local',
        _ts: new Date().toISOString(),
      };

      for (const [key, aliases] of Object.entries(META_ALIASES)) {
        for (const al of aliases) {
          if (byNorm.has(normHdr(al))) {
            const val = byNorm.get(normHdr(al));
            if (val !== '' && val !== null && val !== undefined) rec[key] = nfc(val).trim();
            break;
          }
        }
      }

      const formNo = normCode(rec.formNo);
      const instCode = normCode(rec.instCode);
      if (!formNo || !instCode) {
        skipped++;
        continue;
      }
      rec.formNo = formNo;
      rec.instCode = instCode;
      if (rec.collectorMember) rec.collectorMember = fixMember(rec.collectorMember);
      if (rec.district && !rec.division) rec.division = divisionOf(String(rec.district));

      const dup = `${rowKind}|${formNo}|${instCode}`;
      if (seen.has(dup)) {
        duplicates++;
        continue;
      }
      seen.add(dup);

      // Map all question columns (supports both Bengali labels and raw field keys!)
      for (const [nh, rawVal] of byNorm.entries()) {
        if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
        const otherSuffix = normHdr(' — অন্যান্য লেখা');
        if (nh.endsWith(otherSuffix)) {
          const base = rowLabelMap.get(nh.slice(0, -otherSuffix.length).trim());
          if (base) rec[`${base.k}_other`] = nfc(rawVal).trim();
          continue;
        }
        const f = rowLabelMap.get(nh) || rowFields.find((x) => x.k.toLowerCase() === nh);
        if (!f) continue;
        if (f.t === 'checkbox' && f.o) {
          const vals = splitMulti(String(rawVal), f.o);
          if (vals.length) rec[f.k] = vals;
        } else if (f.t === 'number') {
          const n = parseNum(rawVal);
          if (!Number.isNaN(n)) rec[f.k] = String(n);
        } else {
          rec[f.k] = nfc(rawVal).trim();
        }
      }

      const { cleaned } = clearHiddenValues(rec);
      parsed.push(cleaned as SurveyRecord);
    }
  }

  return { added: parsed.length, duplicates, skipped, records: parsed };
}
