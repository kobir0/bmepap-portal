import { useState, type ChangeEvent } from 'react';
import {
  CloudCog,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Layers,
  Lock,
  RefreshCw,
  UploadCloud,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import type { SurveyKind } from '../types';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { useSheetSync } from '../hooks/useSheetSync';
import {
  exportCombinedXLSX,
  exportJSONBackup,
  exportRecordsCSV,
  exportRecordsXLSX,
  parseExcelOrCSVFile,
} from '../services/exportService';
import { db, logAudit } from '../services/db';
import { canEditSyncCredentials, canExportOrImportData } from '../services/permissions';
import { toBnNum } from '../data/constants';

export function SyncHubPage() {
  const session = useAppStore((s) => s.session);
  const records = useAppStore((s) => s.records);
  const syncConfig = useAppStore((s) => s.syncConfig);
  const updateSyncConfig = useAppStore((s) => s.updateSyncConfig);
  const syncing = useAppStore((s) => s.syncing);
  const refreshRecords = useAppStore((s) => s.refreshRecords);
  const refreshAudit = useAppStore((s) => s.refreshAudit);
  const { isConfigured, testConnection, fullSync, pushBatchRecords, repairHeaders } = useSheetSync();

  const canEditSync = canEditSyncCredentials(session?.role);
  const canExport = canExportOrImportData(session?.role);
  const [url, setUrl] = useState(syncConfig.gsheetUrl);
  const [token, setToken] = useState(syncConfig.gsheetToken);
  const [showToken, setShowToken] = useState(false);
  const [importKind, setImportKind] = useState<SurveyKind>('student');
  const [excludeDemo, setExcludeDemo] = useState(true);
  const [importing, setImporting] = useState(false);

  const realRecords = records.filter((r) => !r.isDemo);
  const unsyncedRecords = realRecords.filter((r) => r.syncStatus !== 'synced');
  const syncedCount = realRecords.length - unsyncedRecords.length;

  const saveConnection = () => {
    if (!canEditSync) return toast.error('শুধুমাত্র Executive / Supervisor সংযোগ পরিবর্তন করতে পারবেন।');
    updateSyncConfig({ gsheetUrl: url.trim(), gsheetToken: token.trim() });
    toast.success('Google Sheet সংযোগ সেভ হয়েছে ✓');
  };

  const auditedExport = async (label: string, fn: () => void) => {
    if (!canExport) return toast.error('এক্সপোর্ট করার অনুমতি আপনার রোলে নেই।');
    fn();
    if (session) {
      await logAudit({ id: session.id, name: session.name, role: session.role }, 'DATA_EXPORT', `${label} এক্সপোর্ট (মোট ${records.length}টি রেকর্ড, excludeDemo=${excludeDemo})।`);
      await refreshAudit();
    }
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const res = await parseExcelOrCSVFile(file, importKind, records);
      if (res.records.length > 0) {
        await db.records.bulkPut(res.records);
        await refreshRecords();
        if (session) {
          await logAudit(
            { id: session.id, name: session.name, role: session.role },
            'EXCEL_IMPORT',
            `${file.name}: নতুন ${res.added}টি যোগ, ডুপ্লিকেট ${res.duplicates}টি, স্কিপড ${res.skipped}টি।`
          );
        }
        toast.success(`ইমপোর্ট সম্পন্ন: ${toBnNum(res.added)}টি নতুন ফরম যোগ হয়েছে (ডুপ্লিকেট ${toBnNum(res.duplicates)}, স্কিপ ${toBnNum(res.skipped)})।`);
        if (isConfigured) {
          await pushBatchRecords(res.records);
        }
      } else {
        toast.warning(`কোনো নতুন ফরম পাওয়া যায়নি (ডুপ্লিকেট ${toBnNum(res.duplicates)}, স্কিপ ${toBnNum(res.skipped)})।`);
      }
    } catch (err) {
      toast.error(`ইমপোর্ট ব্যর্থ: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <LayoutShell
      title="সিঙ্ক, Google Sheet ও Excel হাব"
      subtitle="রিয়েল-টাইম Google Sheets (Code.gs v6.2.0) সংযোগ ও সরাসরি Excel/CSV ইমপোর্ট-এক্সপোর্ট"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Live Sync Status KPI Strip */}
        <div className="grid-kpis">
          <div className="surface" style={{ padding: 18 }}>
            <div className="xs muted">Google Sheet সংযোগ</div>
            <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1.1rem', color: isConfigured ? 'var(--primary)' : 'var(--accent)' }}>
              <span className={`dot ${isConfigured ? 'dot-on' : 'dot-idle'}`} />
              {isConfigured ? 'সংযুক্ত ✓' : 'সংযুক্ত নয়'}
            </div>
            <div className="xs muted mono" style={{ marginTop: 4 }}>
              {syncConfig.lastVersion ? `Apps Script v${syncConfig.lastVersion}` : 'Code.gs v6.2.0 প্রস্তুত'}
            </div>
          </div>

          <div className="surface" style={{ padding: 18 }}>
            <div className="xs muted">শিটে সিঙ্কড ফরম</div>
            <div className="mono" style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--primary)', marginTop: 4 }}>
              {toBnNum(syncedCount)}
            </div>
            <div className="xs muted">মোট আসল ফরম: {toBnNum(realRecords.length)}</div>
          </div>

          <div className="surface" style={{ padding: 18 }}>
            <div className="xs muted">পুশ বাকি (পেন্ডিং)</div>
            <div className="mono" style={{ fontSize: '1.8rem', fontWeight: 700, color: unsyncedRecords.length ? 'var(--accent)' : 'var(--text)', marginTop: 4 }}>
              {toBnNum(unsyncedRecords.length)}
            </div>
            <div className="xs muted">{syncConfig.autoSync ? 'অটো-সিঙ্ক চালু (প্রতি ১০ সে.)' : 'অটো-সিঙ্ক বন্ধ'}</div>
          </div>

          <div className="surface" style={{ padding: 18 }}>
            <div className="xs muted">সর্বশেষ সিঙ্ক</div>
            <div className="mono" style={{ fontSize: '1rem', fontWeight: 700, marginTop: 10 }}>
              {syncConfig.lastSyncAt ? new Date(syncConfig.lastSyncAt).toLocaleTimeString('en-GB') : 'এখনো হয়নি'}
            </div>
            <div className="xs muted">{navigator.onLine ? 'ইন্টারনেট চালু' : 'অফলাইন মোড'}</div>
          </div>
        </div>

        {/* Google Sheet Direct Sync Control */}
        <div className="grid-2">
          <div className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 className="heading-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CloudCog size={18} style={{ color: 'var(--primary)' }} /> Google Sheets ডাইরেক্ট সংযোগ
            </h2>

            {canEditSync ? (
              <>
                <div>
                  <label className="field-label">Web App /exec URL (Executive / Supervisor)</label>
                  <input className="input mono" placeholder="https://script.google.com/macros/s/.../exec" value={url} onChange={(e) => setUrl(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">গোপন TOKEN (শুধু Executive / Supervisor)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input type={showToken ? 'text' : 'password'} className="input mono" placeholder="আপনার Apps Script TOKEN" value={token} onChange={(e) => setToken(e.target.value)} />
                    <button type="button" className="btn-icon" onClick={() => setShowToken((v) => !v)} aria-label="টোকেন দেখান/লুকান">
                      {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={saveConnection}>URL ও টোকেন সেভ</button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={syncing} onClick={testConnection}>সংযোগ টেস্ট</button>
                </div>
              </>
            ) : (
              <div className="surface-elev" style={{ padding: 14, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <Lock size={16} style={{ color: 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
                <div className="small muted">
                  Google Sheets URL, TOKEN ও Apps Script সেটিংস লক করা — শুধুমাত্র <strong>Executive / Supervisor</strong> পরিবর্তন করতে পারবেন।
                  {isConfigured
                    ? session?.role === 'admin'
                      ? ' সকল Admin-এর জন্য অটো-সিঙ্ক স্বয়ংক্রিয়ভাবে চালু আছে ✓।'
                      : ' সংযোগ চালু আছে — আপনি নিচের বাটন দিয়ে যেকোনো সময় সিঙ্ক করতে পারবেন।'
                    : ' সংযোগ এখনো সেট করা হয়নি; Executive / Supervisor-এর সাথে যোগাযোগ করুন।'}
                </div>
              </div>
            )}

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: canEditSync ? 'pointer' : 'not-allowed', fontSize: '0.86rem', opacity: canEditSync ? 1 : 0.78 }}>
              <input
                type="checkbox"
                checked={session?.role === 'admin' ? true : syncConfig.autoSync}
                disabled={!canEditSync}
                onChange={(e) => canEditSync && updateSyncConfig({ autoSync: e.target.checked })}
                style={{ accentColor: 'var(--primary)' }}
              />
              <span>
                {canEditSync
                  ? 'রিয়েল-টাইম অটো-সিঙ্ক চালু রাখুন (প্রতি ১০ সেকেন্ডে স্বয়ংক্রিয় পুশ/পুল)'
                  : 'রিয়েল-টাইম অটো-সিঙ্ক লকড (চালু রাখা হয়েছে)'}
              </span>
            </label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={syncing || !isConfigured} onClick={() => fullSync(false)}>
                <RefreshCw size={14} /> এখনই সিঙ্ক করুন
              </button>
              {unsyncedRecords.length > 0 && (
                <button type="button" className="btn btn-accent btn-sm" disabled={syncing || !isConfigured} onClick={() => pushBatchRecords(unsyncedRecords)}>
                  পেন্ডিং পুশ ({toBnNum(unsyncedRecords.length)})
                </button>
              )}
              {canEditSync && (
                <button type="button" className="btn btn-ghost btn-sm" disabled={syncing || !isConfigured} onClick={repairHeaders}>
                  <Wrench size={14} /> কলাম সিরিয়াল আপডেট
                </button>
              )}
            </div>
          </div>

          {/* Direct Excel / CSV Export & Backup */}
          <div className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 className="heading-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileSpreadsheet size={18} style={{ color: 'var(--accent)' }} /> Excel ও CSV ডাইরেক্ট এক্সপোর্ট
            </h2>
            {canExport ? (
              <>
                <p className="xs muted" style={{ margin: 0 }}>
                  সব ফর্ম Excel (`.xlsx`), সমন্বিত ৩-শিট Excel (Students + Teachers + Team Summary), UTF-8 বাংলা CSV এবং JSON ব্যাকআপ হিসেবে সরাসরি নামান। প্রতিটি এক্সপোর্ট অডিট লগে সেভ হবে।
                </p>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.84rem' }}>
                  <input type="checkbox" checked={excludeDemo} onChange={(e) => setExcludeDemo(e.target.checked)} style={{ accentColor: 'var(--primary)' }} />
                  <span>এক্সপোর্টে ডেমো ডাটা বাদ দিন (প্রস্তাবিত)</span>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => auditedExport('শিক্ষার্থী XLSX', () => exportRecordsXLSX('student', records, excludeDemo))}>
                    <Download size={14} /> শিক্ষার্থী .xlsx
                  </button>
                  <button type="button" className="btn btn-accent btn-sm" onClick={() => auditedExport('শিক্ষক XLSX', () => exportRecordsXLSX('teacher', records, excludeDemo))}>
                    <Download size={14} /> শিক্ষক .xlsx
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => auditedExport('সমন্বিত XLSX', () => exportCombinedXLSX(records, excludeDemo))}>
                    <Layers size={14} /> সমন্বিত Excel
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => auditedExport('শিক্ষার্থী CSV', () => exportRecordsCSV('student', records, excludeDemo))}>
                    <Download size={14} /> শিক্ষার্থী CSV
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => auditedExport('শিক্ষক CSV', () => exportRecordsCSV('teacher', records, excludeDemo))}>
                    <Download size={14} /> শিক্ষক CSV
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => auditedExport('JSON ব্যাকআপ', () => exportJSONBackup(records))}>
                    <Download size={14} /> JSON ব্যাকআপ
                  </button>
                </div>
              </>
            ) : (
              <div className="surface-elev" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 10 }}>
                <Lock size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <span className="small muted">বাল্ক ডাটা এক্সপোর্ট ও ইমপোর্ট শুধু <strong>Admin / Supervisor / Executive</strong> করতে পারবেন।</span>
              </div>
            )}
          </div>
        </div>

        {/* Excel / CSV Direct Bulk Import */}
        {canExport && (
          <div className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <h2 className="heading-sm">সরাসরি Excel / CSV বাল্ক ইমপোর্ট</h2>
                <p className="xs muted" style={{ margin: '4px 0 0' }}>
                  পুরোনো বা নতুন `.xlsx`, `.xls`, `.csv` ফাইল আপলোড করলে বাংলা/ইংরেজি কলাম অটো-ম্যাচ হয়ে ডাটাবেজে (ও Google Sheet সংযুক্ত থাকলে সরাসরি শিটে) জমা হবে।
                </p>
              </div>
              <div className="choice-grid">
                <button type="button" className={`choice-pill ${importKind === 'student' ? 'active' : ''}`} onClick={() => setImportKind('student')}>ডিফল্ট: শিক্ষার্থী</button>
                <button type="button" className={`choice-pill ${importKind === 'teacher' ? 'active' : ''}`} onClick={() => setImportKind('teacher')}>ডিফল্ট: শিক্ষক</button>
              </div>
            </div>

            <label className="surface-elev" style={{ padding: 28, borderStyle: 'dashed', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center' }}>
              <UploadCloud size={28} style={{ color: 'var(--primary)' }} />
              <strong>{importing ? 'ফাইল পড়া ও ইমপোর্ট হচ্ছে…' : 'এখানে ক্লিক করে Excel (.xlsx) বা CSV ফাইল নির্বাচন করুন'}</strong>
              <span className="xs muted">ডুপ্লিকেট ফরম স্বয়ংক্রিয়ভাবে বাদ পড়বে · স্কিপ-লজিক অটো-ক্লিন হবে</span>
              <input type="file" accept=".xlsx,.xls,.csv" hidden disabled={importing} onChange={handleImport} />
            </label>
          </div>
        )}
      </div>
    </LayoutShell>
  );
}
