import { useMemo, useState, type ChangeEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { AlertTriangle, ArrowUpDown, Download, Eye, Layers, Pencil, RefreshCw, Search, Trash2, UploadCloud, X } from 'lucide-react';
import { toast } from 'sonner';
import type { SurveyKind, SurveyRecord } from '../types';
import { LayoutShell } from '../components/LayoutShell';
import { RecordDetailDrawer } from '../components/RecordDetailDrawer';
import { useAppStore } from '../store/useAppStore';
import { useRecordSearch } from '../hooks/useRecordSearch';
import { useSheetSync } from '../hooks/useSheetSync';
import {
  exportCombinedXLSX,
  exportJSONBackup,
  exportRecordsCSV,
  exportRecordsXLSX,
  parseExcelOrCSVFile,
} from '../services/exportService';
import { db, logAudit } from '../services/db';
import { canExportOrImportData } from '../services/permissions';
import { TEAM, toBnNum } from '../data/constants';
import { haptics } from '../services/haptics';

export function RecordsPage() {
  const session = useAppStore((s) => s.session);
  const records = useAppStore((s) => s.records);
  const deleteRecord = useAppStore((s) => s.deleteRecord);
  const canEditRecord = useAppStore((s) => s.canEditRecord);
  const refreshRecords = useAppStore((s) => s.refreshRecords);
  const refreshAudit = useAppStore((s) => s.refreshAudit);
  const syncing = useAppStore((s) => s.syncing);
  const canExport = canExportOrImportData(session?.role);
  const { isConfigured, fullSync, pushBatchRecords, deleteRemoteRecord } = useSheetSync();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [tab, setTab] = useState<SurveyKind>('student');
  const [query, setQuery] = useState(params.get('q') || '');
  const [memberFilter, setMemberFilter] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [selected, setSelected] = useState<SurveyRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SurveyRecord | null>(null);
  const [importing, setImporting] = useState(false);

  const safeExport = async (format: 'xlsx' | 'csv' | 'combined' | 'json') => {
    if (!canExport) {
      toast.error('ডাটা এক্সপোর্ট করার অনুমতি আপনার রোলে নেই।');
      return;
    }
    const realTab = records.filter((r) => r.type === tab && !r.isDemo);
    const realAll = records.filter((r) => !r.isDemo);
    const excludeDemo = format === 'combined' || format === 'json' ? realAll.length > 0 : realTab.length > 0;
    if (!excludeDemo) {
      toast.info('কোনো আসল রেকর্ড নেই — ডেমো ডাটা সহ এক্সপোর্ট করা হচ্ছে।');
    }
    if (format === 'xlsx') exportRecordsXLSX(tab, records, excludeDemo);
    else if (format === 'csv') exportRecordsCSV(tab, records, excludeDemo);
    else if (format === 'json') exportJSONBackup(excludeDemo ? realAll : records);
    else exportCombinedXLSX(records, excludeDemo);
    if (session) {
      await logAudit({ id: session.id, name: session.name, role: session.role }, 'DATA_EXPORT', `${format.toUpperCase()} এক্সপোর্ট (${tab}, excludeDemo=${excludeDemo})।`);
      await refreshAudit();
    }
    haptics.success();
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const res = await parseExcelOrCSVFile(file, tab, records);
      if (res.records.length) {
        await db.records.bulkPut(res.records);
        await refreshRecords();
        if (session) await logAudit({ id: session.id, name: session.name, role: session.role }, 'EXCEL_IMPORT', `${file.name}: ${res.added}টি যোগ।`);
        toast.success(`ইমপোর্ট সম্পন্ন: ${toBnNum(res.added)}টি নতুন ফরম যোগ হয়েছে।`);
        if (isConfigured) await pushBatchRecords(res.records);
      } else {
        toast.warning(`কোনো নতুন ফরম নেই (ডুপ্লিকেট ${toBnNum(res.duplicates)}, স্কিপ ${toBnNum(res.skipped)})।`);
      }
    } catch (err) {
      toast.error(`ইমপোর্ট ব্যর্থ: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setImporting(false);
    }
  };

  const tabRecords = useMemo(
    () =>
      records.filter((r) => {
        if (r.type !== tab) return false;
        if (memberFilter && r.collectorMember !== memberFilter) return false;
        return true;
      }),
    [records, tab, memberFilter]
  );

  const { filtered, isSearching } = useRecordSearch(tabRecords, query);

  const columns = useMemo<ColumnDef<SurveyRecord>[]>(
    () => [
      {
        accessorKey: 'formNo',
        header: 'সিরিয়াল নং',
        cell: (info) => <strong className="mono" style={{ color: 'var(--primary)' }}>{String(info.getValue() || '')}</strong>,
      },
      {
        accessorKey: 'instCode',
        header: 'প্রতিষ্ঠান',
        cell: (info) => <span className="mono">{String(info.getValue() || '—')}</span>,
      },
      {
        accessorKey: 'district',
        header: 'জেলা / বিভাগ',
        cell: ({ row }) => {
          const d = row.original.district || '';
          const v = row.original.division || '';
          return <span>{d ? `${d}${v ? ` (${v})` : ''}` : v || '—'}</span>;
        },
      },
      {
        accessorKey: 'collectorMember',
        header: 'অপারেটর',
        cell: (info) => <span className="badge">{String(info.getValue() || '—')}</span>,
      },
      {
        id: 'metric1',
        header: tab === 'student' ? 'GPA' : 'লিঙ্গ',
        accessorFn: (r) => (tab === 'student' ? String(r.s_q6_gpa || '—') : String(r.t_gender || '—')),
      },
      {
        id: 'metric2',
        header: tab === 'student' ? 'ফলাফল' : 'সন্তুষ্টি',
        accessorFn: (r) => (tab === 'student' ? String(r.s_q6_status || '—') : String(r.t_g21 || '—')),
      },
      {
        id: 'status',
        header: 'স্ট্যাটাস',
        accessorFn: (r) => (r.isDemo ? 'demo' : r.syncStatus || 'local'),
        cell: ({ row }) => {
          const r = row.original;
          const label = r.isDemo ? 'ডেমো' : r.syncStatus === 'synced' ? 'সিঙ্কড' : 'লোকাল';
          return <span className={`badge ${r.syncStatus === 'synced' ? 'badge-primary' : r.isDemo ? 'badge-accent' : ''}`}>{label}</span>;
        },
      },
      {
        id: 'actions',
        header: 'অ্যাকশন',
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          const allowed = canEditRecord(r);
          return (
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn-icon" onClick={() => setSelected(r)} title="দেখুন" aria-label="বিস্তারিত দেখুন">
                <Eye size={14} />
              </button>
              {allowed && (
                <>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => navigate(`/app/forms/${r.type}?edit=${encodeURIComponent(r.id)}`)}
                    title="এডিট"
                    aria-label="এডিট"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ color: 'var(--danger)' }}
                    onClick={() => {
                      haptics.warning();
                      setDeleteTarget(r);
                    }}
                    title="মুছুন"
                    aria-label="মুছুন"
                  >
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [tab, canEditRecord, navigate]
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
  });

  return (
    <LayoutShell
      title="ডাটা টেবিল ও রিয়েল-টাইম সার্চ হাব"
      subtitle="TanStack Table · সম্পূর্ণ রোয়ের সব কলামসহ তাৎক্ষণিক কেস-ইনসেন্সিটিভ সার্চ"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="surface" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <div className="search-wrap">
              <Search size={16} className="search-icon" />
              <input
                id="hub-search"
                className="input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="যেকোনো কিওয়ার্ড লিখুন (নাম, সিরিয়াল, জেলা, মোবাইল, উত্তর)…"
              />
              {query && (
                <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="সার্চ ক্লিয়ার">
                  <X size={15} />
                </button>
              )}
            </div>

            <select className="select" style={{ width: 170 }} value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)}>
              <option value="">সকল অপারেটর</option>
              {TEAM.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>

            {canExport && (
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => safeExport('xlsx')}>
                  <Download size={14} /> Excel (.xlsx)
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => safeExport('combined')}>
                  <Layers size={14} /> সমন্বিত Excel
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => safeExport('csv')}>
                  <Download size={14} /> CSV
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => safeExport('json')}>
                  <Download size={14} /> JSON
                </button>
                <label className="btn btn-accent btn-sm" style={{ cursor: 'pointer' }}>
                  <UploadCloud size={14} /> {importing ? 'ইমপোর্ট হচ্ছে…' : 'Excel ইমপোর্ট'}
                  <input type="file" accept=".xlsx,.xls,.csv" hidden disabled={importing} onChange={handleImport} />
                </label>
              </>
            )}
            <button type="button" className="btn btn-ghost btn-sm" disabled={syncing} onClick={() => (isConfigured ? fullSync(false) : navigate('/app/sync'))}>
              <RefreshCw size={14} /> {isConfigured ? 'সিঙ্ক' : 'Sheet সংযোগ'}
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div className="choice-grid">
              <button type="button" className={`choice-pill ${tab === 'student' ? 'active' : ''}`} onClick={() => setTab('student')}>
                শিক্ষার্থী ({records.filter((r) => r.type === 'student').length})
              </button>
              <button type="button" className={`choice-pill ${tab === 'teacher' ? 'active' : ''}`} onClick={() => setTab('teacher')}>
                শিক্ষক ({records.filter((r) => r.type === 'teacher').length})
              </button>
            </div>
            {isSearching && (
              <span className="badge badge-primary mono">সার্চ ফলাফল: {filtered.length}টি</span>
            )}
          </div>
        </div>

        <div className="surface" style={{ overflow: 'hidden' }}>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => (
                      <th
                        key={header.id}
                        style={{ cursor: header.column.getCanSort() ? 'pointer' : 'default' }}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {header.column.getCanSort() && <ArrowUpDown size={12} style={{ opacity: 0.55 }} />}
                        </span>
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.length ? (
                  table.getRowModel().rows.map((row) => (
                    <tr key={row.id}>
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                      ))}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={columns.length} style={{ padding: 48, textAlign: 'center' }}>
                      <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>No Results Found</div>
                      <div className="small muted" style={{ marginTop: 4 }}>
                        {isSearching ? `"${query}"-এর সাথে কোনো ফরম মেলেনি।` : 'এই তালিকায় এখনো কোনো ফরম নেই।'}
                      </div>
                      {isSearching && (
                        <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={() => setQuery('')}>
                          সার্চ ক্লিয়ার করুন
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="xs muted mono">
              মোট {filtered.length}টি · পাতা {table.getState().pagination.pageIndex + 1} / {Math.max(1, table.getPageCount())}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>আগে</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>পরে</button>
            </div>
          </div>
        </div>
      </div>

      <RecordDetailDrawer record={selected} onClose={() => setSelected(null)} />

      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            className="overlay-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDeleteTarget(null)}
          >
            <motion.div
              className="surface"
              style={{
                width: 'min(420px, 100%)',
                padding: 24,
                background: 'var(--surface-solid)',
                border: '1px solid var(--danger-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--danger)' }}>
                <AlertTriangle size={20} />
                <h3 className="heading-md">ফরম মুছে ফেলা নিশ্চিত করুন</h3>
              </div>
              <p className="small text-2" style={{ margin: 0, lineHeight: 1.6 }}>
                আপনি কি নিশ্চিত যে <strong className="mono">{deleteTarget.formNo}</strong> ({deleteTarget.type === 'student' ? 'শিক্ষার্থী' : 'শিক্ষক'}) রেকর্ডটি মুছে ফেলতে চান?
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleteTarget(null)}>বাতিল</button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    const target = deleteTarget;
                    setDeleteTarget(null);
                    await deleteRecord(target.id);
                    if (isConfigured && !target.isDemo) await deleteRemoteRecord(target);
                    haptics.success();
                    toast.info(`ফরম ${target.formNo} মুছে ফেলা হয়েছে।`);
                  }}
                >
                  হ্যাঁ, মুছুন
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutShell>
  );
}
