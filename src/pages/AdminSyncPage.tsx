import { useState } from 'react';
import { CloudCog, Download, Eye, EyeOff, RefreshCw, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { LayoutShell } from '../components/LayoutShell';
import { useAppStore } from '../store/useAppStore';
import { useSheetSync } from '../hooks/useSheetSync';
import { exportJSONBackup } from '../services/exportService';

export function AdminSyncPage() {
  const syncConfig = useAppStore((s) => s.syncConfig);
  const updateSyncConfig = useAppStore((s) => s.updateSyncConfig);
  const syncing = useAppStore((s) => s.syncing);
  const records = useAppStore((s) => s.records);
  const { testConnection, fullSync, repairHeaders } = useSheetSync();

  const [url, setUrl] = useState(syncConfig.gsheetUrl);
  const [token, setToken] = useState(syncConfig.gsheetToken);
  const [showToken, setShowToken] = useState(false);

  const save = () => {
    updateSyncConfig({ gsheetUrl: url.trim(), gsheetToken: token.trim() });
    toast.success('গোপন Sync কনফিগারেশন সংরক্ষিত হয়েছে ✓');
  };

  return (
    <LayoutShell title="Sync & Secret ভল্ট (Admin Only)" subtitle="Google Apps Script Code.gs v6.2.0 সংযোগ, গোপন TOKEN এবং ব্যাকআপ">
      <div className="grid-2">
        <div className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="heading-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CloudCog size={17} style={{ color: 'var(--accent)' }} /> Google Apps Script সংযোগ
          </h2>
          <div>
            <label className="field-label">Web App /exec URL</label>
            <input className="input mono" placeholder="https://script.google.com/macros/s/.../exec" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <div>
            <label className="field-label">গোপন TOKEN (শুধু Admin দেখেন)</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type={showToken ? 'text' : 'password'} className="input mono" placeholder="আপনার Apps Script TOKEN" value={token} onChange={(e) => setToken(e.target.value)} />
              <button type="button" className="btn-icon" onClick={() => setShowToken((v) => !v)} aria-label="টোকেন দেখান/লুকান">
                {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="btn btn-primary" onClick={save}>সংযোগ সেভ করুন</button>
            <button type="button" className="btn btn-ghost" disabled={syncing} onClick={testConnection}>সংযোগ টেস্ট</button>
          </div>
        </div>

        <div className="surface" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="heading-sm">রিয়েল-টাইম অ্যাকশন ও ব্যাকআপ</h2>
          <div className="surface-elev xs mono" style={{ padding: 12 }}>
            <div>শেষ ভার্সন: {syncConfig.lastVersion ? `v${syncConfig.lastVersion}` : 'সংযুক্ত নয়'}</div>
            <div>শেষ সিঙ্ক: {syncConfig.lastSyncAt ? new Date(syncConfig.lastSyncAt).toLocaleString('en-GB') : '—'}</div>
            <div>ডাটাবেজ রেকর্ড: {records.length}টি</div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" disabled={syncing} onClick={() => fullSync(false)}>
              <RefreshCw size={14} /> পূর্ণাঙ্গ সিঙ্ক
            </button>
            <button type="button" className="btn btn-accent btn-sm" disabled={syncing} onClick={repairHeaders}>
              <Wrench size={14} /> কলাম সিরিয়াল আপডেট
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => exportJSONBackup(records)}>
              <Download size={14} /> JSON ব্যাকআপ
            </button>
          </div>
        </div>
      </div>
    </LayoutShell>
  );
}
