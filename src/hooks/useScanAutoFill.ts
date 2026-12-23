import { useCallback, useRef, useState } from 'react';
import type { SurveyKind } from '../types';
import { flatFields } from '../data/schemas';
import { callSheetsApi } from '../services/sheetsApi';
import { useAppStore } from '../store/useAppStore';
import { haptics } from '../services/haptics';

export type ScanMode = 'fast' | 'accurate';

export interface ScanResultRow {
  key: string;
  label: string;
  value: unknown;
  confidence: 'high' | 'low';
  page?: number;
}

type SchemaPayloadItem = { k: string; l: string; t?: string; o?: string[] };

const MAX_TOTAL_B64 = 18_500_000;
const schemaCache = new Map<SurveyKind, SchemaPayloadItem[]>();
const scanResultCache = new Map<string, { rows: ScanResultRow[]; meta: { model?: string; elapsedMs?: number; cached?: boolean } }>();

function getFieldPayload(kind: SurveyKind): SchemaPayloadItem[] {
  const hit = schemaCache.get(kind);
  if (hit) return hit;
  const built: SchemaPayloadItem[] = [
    { k: 'instCode', l: 'প্রতিষ্ঠান কোড' },
    { k: 'date', l: 'তারিখ (YYYY-MM-DD)' },
    ...flatFields(kind).map((f) => ({
      k: f.k,
      l: f.l,
      ...(f.t !== 'text' ? { t: f.t } : {}),
      ...(f.o ? { o: f.o } : {}),
    })),
  ];
  schemaCache.set(kind, built);
  return built;
}

function buildFilesSignature(kind: SurveyKind, mode: ScanMode, files: File[]): string {
  const parts = files
    .map((f) => `${f.name}:${f.size}:${f.lastModified}:${f.type}`)
    .sort()
    .join('|');
  return `${kind}|${mode}|${parts}`;
}

async function compressImage(file: File, maxDim: number, quality: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`ছবি পড়া যায়নি: ${file.name}`));
      img.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    return canvas.toDataURL('image/jpeg', quality).split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function fileToBase64(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const chunks: string[] = [];
  for (let i = 0; i < buf.length; i += 0x8000) {
    chunks.push(String.fromCharCode(...buf.subarray(i, i + 0x8000)));
  }
  return btoa(chunks.join(''));
}

export function useScanAutoFill() {
  const syncConfig = useAppStore((s) => s.syncConfig);
  const [scanning, setScanning] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState<ScanResultRow[]>([]);
  const [meta, setMeta] = useState<{ model?: string; elapsedMs?: number; cached?: boolean } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  const cancelScan = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setScanning(false);
    setStage('');
  }, []);

  const runScan = useCallback(
    async (kind: SurveyKind, files: File[], mode: ScanMode = 'fast', bypassCache = false) => {
      if (inFlightRef.current || !files.length) return;
      setError('');
      setResults([]);
      setMeta(null);

      if (!syncConfig.gsheetUrl || !syncConfig.gsheetToken) {
        haptics.warning();
        setError('AI স্ক্যান ব্যবহার করতে "সিঙ্ক ও এক্সেল হাব" (/app/sync) থেকে Google Apps Script URL ও TOKEN সংযুক্ত করুন।');
        return;
      }

      const sig = buildFilesSignature(kind, mode, files);
      if (!bypassCache) {
        const cached = scanResultCache.get(sig);
        if (cached) {
          haptics.success();
          setResults(cached.rows);
          setMeta({ ...cached.meta, cached: true, elapsedMs: 0 });
          return;
        }
      }

      inFlightRef.current = true;
      const ctl = new AbortController();
      abortRef.current = ctl;
      setScanning(true);

      try {
        const maxDim = mode === 'fast' ? 1280 : 1600;
        const quality = mode === 'fast' ? 0.68 : 0.78;
        setStage(`${files.length}টি ফাইল অপ্টিমাইজ হচ্ছে (${maxDim}px)…`);

        const imageFiles = files.filter((f) => f.type.startsWith('image/'));
        const pdfFiles = files.filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));

        if (!imageFiles.length && !pdfFiles.length) {
          throw new Error('শুধুমাত্র ছবি (JPG/PNG/WebP) অথবা PDF ফাইল আপলোড করুন।');
        }

        // Parallel image compression + PDF encoding cuts preprocessing time dramatically
        const [images, pdfs] = await Promise.all([
          Promise.all(imageFiles.map((f) => compressImage(f, maxDim, quality))),
          Promise.all(pdfFiles.map((f) => fileToBase64(f))),
        ]);

        const totalB64 = images.reduce((a, b) => a + b.length, 0) + pdfs.reduce((a, b) => a + b.length, 0);
        if (totalB64 > MAX_TOTAL_B64) {
          throw new Error('ফাইলগুলোর মোট আকার ১৮.৫MB সীমার বেশি। কম পাতা দিন বা PDF ছোট (Compress) করুন।');
        }

        setStage(`Gemini AI (${mode === 'fast' ? 'দ্রুত' : 'হাই-অ্যাকিউরেসি'}) বিশ্লেষণ করছে…`);
        const fields = getFieldPayload(kind);
        const t0 = performance.now();
        const res = await callSheetsApi(
          syncConfig,
          { action: 'scan', kind, scanMode: mode, fields, images, pdfs },
          150000,
          ctl.signal
        );

        const labelMap = new Map(fields.map((f) => [f.k, f.l]));
        // Never allow scan to overwrite locked auto-serial (formNo) or removed respCode
        const rows = (res.answers || [])
          .filter((a) => a.key !== 'formNo' && a.key !== 'respCode')
          .map((a) => ({
            key: a.key,
            label: labelMap.get(a.key) || a.key,
            value: a.value,
            confidence: a.confidence,
            page: a.page,
          }));

        const finalMeta = {
          model: res.model,
          elapsedMs: res.elapsedMs || Math.round(performance.now() - t0),
          cached: false,
        };
        scanResultCache.set(sig, { rows, meta: finalMeta });
        setResults(rows);
        setMeta(finalMeta);
        haptics.success();
      } catch (e) {
        if (!ctl.signal.aborted) {
          haptics.warning();
          setError(e instanceof Error ? e.message : 'স্ক্যান ব্যর্থ হয়েছে।');
        }
      } finally {
        inFlightRef.current = false;
        abortRef.current = null;
        setScanning(false);
        setStage('');
      }
    },
    [syncConfig]
  );

  const updateResultValue = useCallback((key: string, nextValue: unknown) => {
    setResults((prev) => prev.map((r) => (r.key === key ? { ...r, value: nextValue } : r)));
  }, []);

  return {
    scanning,
    stage,
    error,
    results,
    meta,
    runScan,
    cancelScan,
    updateResultValue,
    clearResults: () => setResults([]),
  };
}
