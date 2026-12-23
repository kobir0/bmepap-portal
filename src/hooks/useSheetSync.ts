import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import type { SurveyRecord } from '../types';
import { useAppStore } from '../store/useAppStore';
import { buildLabelMaps, callSheetsApi } from '../services/sheetsApi';
import { db, logAudit } from '../services/db';

let bgSyncRunning = false;

export function useSheetSync() {
  const syncConfig = useAppStore((s) => s.syncConfig);
  const updateSyncConfig = useAppStore((s) => s.updateSyncConfig);
  const mergeHwms = useAppStore((s) => s.mergeHwms);
  const setPresence = useAppStore((s) => s.setPresence);
  const setSyncing = useAppStore((s) => s.setSyncing);
  const refreshRecords = useAppStore((s) => s.refreshRecords);
  const session = useAppStore((s) => s.session);

  const isConfigured = Boolean(syncConfig.gsheetUrl && syncConfig.gsheetToken);

  const testConnection = useCallback(async () => {
    if (!isConfigured) {
      toast.warning('প্রথমে Google Apps Script /exec URL ও TOKEN দিন।');
      return null;
    }
    setSyncing(true);
    try {
      const r = await callSheetsApi(syncConfig, {
        action: 'ping',
        user: session?.operatorKey || session?.name || 'Admin',
        state: 'active',
      });
      if (r.serialHwms) await mergeHwms(r.serialHwms);
      if (r.online) setPresence(r.online, r.activity);
      updateSyncConfig({ lastVersion: r.version, lastSyncAt: Date.now() });
      toast.success(`সংযোগ সফল ✓ (শিটে শিক্ষার্থী ${r.students ?? 0}, শিক্ষক ${r.teachers ?? 0}, v${r.version ?? '?'})`);
      return r;
    } catch (e) {
      toast.error(`সংযোগ ব্যর্থ: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    } finally {
      setSyncing(false);
    }
  }, [isConfigured, syncConfig, session, mergeHwms, setPresence, updateSyncConfig, setSyncing]);

  const pushRecord = useCallback(
    async (rec: SurveyRecord, isNew: boolean) => {
      if (!isConfigured || rec.isDemo) return false;
      try {
        const r = await callSheetsApi(syncConfig, {
          action: 'sync',
          since: syncConfig.cursor || 0,
          labels: buildLabelMaps(),
          user: session?.operatorKey || session?.name || 'Operator',
          ops: [{ kind: rec.type, op: 'put', id: rec.id, rec, autoSerial: isNew }],
        });
        if (r.serialHwms) await mergeHwms(r.serialHwms);
        const assigned = r.assignedSerials?.[`${rec.type}|${rec.id}`];
        const nextRec: SurveyRecord = { ...rec, formNo: assigned || rec.formNo, syncStatus: 'synced' };
        await db.records.put(nextRec);
        await refreshRecords();
        updateSyncConfig({ cursor: r.cursor ?? syncConfig.cursor, lastSyncAt: Date.now(), lastVersion: r.version });
        if (assigned && assigned !== rec.formNo) {
          toast.warning(`ডুপ্লিকেট এড়াতে সার্ভার সিরিয়াল আপডেট: ${rec.formNo} → ${assigned}`);
        } else {
          toast.success(`Google Sheet-এ রিয়েল-টাইম পুশ সম্পন্ন ✓ (${nextRec.formNo})`);
        }
        return true;
      } catch (e) {
        toast.warning(`লোকাল সেভ সম্পন্ন (সিঙ্ক পেন্ডিং): ${e instanceof Error ? e.message : 'অফলাইন'}`);
        return false;
      }
    },
    [isConfigured, syncConfig, session, mergeHwms, refreshRecords, updateSyncConfig]
  );

  const pushBatchRecords = useCallback(
    async (recs: SurveyRecord[]) => {
      const real = recs.filter((r) => !r.isDemo);
      if (!isConfigured || !real.length) return { ok: false, count: 0 };
      setSyncing(true);
      try {
        const r = await callSheetsApi(syncConfig, {
          action: 'sync',
          since: syncConfig.cursor || 0,
          labels: buildLabelMaps(),
          user: session?.operatorKey || session?.name || 'Operator',
          ops: real.map((rec) => ({ kind: rec.type, op: 'put', id: rec.id, rec })),
        });
        const updated = real.map((rec) => ({
          ...rec,
          formNo: r.assignedSerials?.[`${rec.type}|${rec.id}`] || rec.formNo,
          syncStatus: 'synced' as const,
        }));
        await db.records.bulkPut(updated);
        if (r.serialHwms) await mergeHwms(r.serialHwms);
        await refreshRecords();
        updateSyncConfig({ cursor: r.cursor ?? syncConfig.cursor, lastSyncAt: Date.now(), lastVersion: r.version });
        toast.success(`${updated.length}টি ফরম সরাসরি Google Sheet-এ পাঠানো হয়েছে ✓`);
        return { ok: true, count: updated.length };
      } catch (e) {
        toast.error(`বাল্ক পুশ ব্যর্থ: ${e instanceof Error ? e.message : String(e)}`);
        return { ok: false, count: 0 };
      } finally {
        setSyncing(false);
      }
    },
    [isConfigured, syncConfig, session, mergeHwms, refreshRecords, updateSyncConfig, setSyncing]
  );

  const repairHeaders = useCallback(async () => {
    if (!isConfigured) {
      toast.warning('প্রথমে Google Apps Script /exec URL ও TOKEN সংযুক্ত করুন।');
      return null;
    }
    setSyncing(true);
    try {
      const r = await callSheetsApi(syncConfig, { action: 'repairHeaders', labels: buildLabelMaps() });
      if (r.serialHwms) await mergeHwms(r.serialHwms);
      updateSyncConfig({ lastVersion: r.version, lastSyncAt: Date.now() });
      if (session) {
        await logAudit(
          { id: session.id, name: session.name, role: session.role },
          'SHEET_REPAIR',
          'Google Sheet কলাম সিরিয়াল আপডেট সম্পন্ন।'
        );
      }
      toast.success('Google Sheet কলাম সিরিয়াল আপডেট ও স্কিপ-ক্লিনিং সম্পন্ন ✓');
      return r;
    } catch (e) {
      toast.error(`কলাম আপডেট ব্যর্থ: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    } finally {
      setSyncing(false);
    }
  }, [isConfigured, syncConfig, session, mergeHwms, updateSyncConfig, setSyncing]);

  const deleteRemoteRecord = useCallback(
    async (rec: SurveyRecord) => {
      if (!isConfigured || rec.isDemo) return false;
      try {
        const r = await callSheetsApi(syncConfig, {
          action: 'sync',
          since: syncConfig.cursor || 0,
          labels: buildLabelMaps(),
          user: session?.operatorKey || session?.name || 'Admin',
          ops: [{ kind: rec.type, op: 'del', id: rec.id }],
        });
        updateSyncConfig({ cursor: r.cursor ?? syncConfig.cursor, lastSyncAt: Date.now(), lastVersion: r.version });
        return true;
      } catch (e) {
        toast.warning(`লোকাল থেকে মুছে ফেলা হয়েছে, তবে শিটে সিঙ্ক বাকি: ${e instanceof Error ? e.message : 'অফলাইন'}`);
        return false;
      }
    },
    [isConfigured, syncConfig, session, updateSyncConfig]
  );

  const fullSync = useCallback(
    async (silent = false) => {
      if (!isConfigured || !navigator.onLine || bgSyncRunning) return;
      bgSyncRunning = true;
      if (!silent) setSyncing(true);
      try {
        const allLocal = await db.records.toArray();
        const unsynced = allLocal.filter((r) => !r.isDemo && r.syncStatus !== 'synced');
        const ops = silent
          ? unsynced.map((rec) => ({ kind: rec.type, op: 'put', id: rec.id, rec }))
          : allLocal.filter((r) => !r.isDemo).map((rec) => ({ kind: rec.type, op: 'put', id: rec.id, rec }));
        const r = await callSheetsApi(syncConfig, {
          action: 'sync',
          since: silent ? syncConfig.cursor || 0 : 0,
          labels: buildLabelMaps(),
          user: session?.operatorKey || session?.name || 'Admin',
          ops,
        });

        // Mark pushed records as synced only if they were NOT edited again while request was in flight
        if (ops.length) {
          const pushedIds = new Map(ops.map((o) => [o.id, o.rec]));
          const latestRows = await db.records.bulkGet([...pushedIds.keys()]);
          const puts: SurveyRecord[] = [];
          let i = 0;
          for (const [id, rec] of pushedIds.entries()) {
            const latest = latestRows[i++];
            if (!latest || latest._upd !== rec._upd) continue;
            const assigned = r.assignedSerials?.[`${rec.type}|${id}`];
            puts.push({ ...latest, formNo: assigned || latest.formNo, syncStatus: 'synced' });
          }
          if (puts.length) await db.records.bulkPut(puts);
        }

        // Apply remote changes
        if (r.changes?.length) {
          const puts: SurveyRecord[] = [];
          const dels: string[] = [];
          for (const c of r.changes) {
            if (c.del) dels.push(c.id);
            else if (c.rec) puts.push({ ...c.rec, id: c.id, type: c.kind, isDemo: false, syncStatus: 'synced' });
          }
          if (puts.length) await db.records.bulkPut(puts);
          if (dels.length) await db.records.bulkDelete(dels);
        }
        if (r.serialHwms) await mergeHwms(r.serialHwms);
        if (r.online) setPresence(r.online, r.activity);
        if (ops.length || r.changes?.length) await refreshRecords();
        updateSyncConfig({ cursor: r.cursor ?? syncConfig.cursor, lastSyncAt: Date.now(), lastVersion: r.version });
        if (!silent) {
          toast.success(`সিঙ্ক সম্পন্ন ✓ (পুশ: ${ops.length}টি, রিমোট পরিবর্তন: ${r.changes?.length ?? 0}টি)`);
        }
      } catch (e) {
        if (!silent) toast.error(`সিঙ্ক ব্যর্থ: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        bgSyncRunning = false;
        if (!silent) setSyncing(false);
      }
    },
    [isConfigured, syncConfig, session, mergeHwms, setPresence, refreshRecords, updateSyncConfig, setSyncing]
  );

  return { isConfigured, testConnection, pushRecord, pushBatchRecords, deleteRemoteRecord, repairHeaders, fullSync };
}

// Mount once inside LayoutShell so Google Sheets auto-syncs seamlessly in background like original app
export function useAutoSheetSync() {
  const { isConfigured, fullSync } = useSheetSync();
  const autoSync = useAppStore((s) => s.syncConfig.autoSync);
  const role = useAppStore((s) => s.session?.role);
  const effectiveAutoSync = role === 'admin' ? true : autoSync;
  const fullSyncRef = useRef(fullSync);

  useEffect(() => {
    fullSyncRef.current = fullSync;
  }, [fullSync]);

  useEffect(() => {
    if (!isConfigured || !effectiveAutoSync) return;
    fullSyncRef.current(true);
    const id = setInterval(() => {
      if (!document.hidden && navigator.onLine) fullSyncRef.current(true);
    }, 10000);
    const onOnline = () => fullSyncRef.current(true);
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', onOnline);
    };
  }, [isConfigured, effectiveAutoSync]);
}
