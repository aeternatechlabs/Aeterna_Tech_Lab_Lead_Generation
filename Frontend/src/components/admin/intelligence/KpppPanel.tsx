import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  Mail,
  Pause,
  Play,
  RefreshCw,
  Search,
  Settings2,
} from 'lucide-react';
import {
  kpppApi,
  type KpppCategory,
  type KpppStatusLabel,
  type KpppStatusResponse,
  type KpppTenderRecord,
} from '../../../services/kpppApi';
import { useCrm } from '../../../context/CrmContext';
import {
  LeadComposeEmailModal,
  type LeadComposeTarget,
} from './LeadComposeEmailModal';
import { PaginationBar } from '../../ui/PaginationBar';
import { useToast } from '../../ui/ToastContext';
import { Modal } from '../../ui/Modal';

function formatCurrencyInr(value?: number | null): string {
  if (value === undefined || value === null) return 'Not disclosed';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusBadgeClass(status: KpppStatusLabel): string {
  switch (status) {
    case 'Live':
      return 'bg-[#E5ECD9] text-[#39462D] border-[#9CAF88]';
    case 'Closing Soon':
      return 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/40';
    case 'Awarded':
      return 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]';
    case 'Closed':
    case 'Cancelled':
      return 'bg-[#FDECE9] text-[#B82D1B] border-[#E8412C]/40';
    default:
      return 'bg-[#F7F5EF] text-[#52584D] border-[#D8D2C2]';
  }
}

export function KpppPanel() {
  const { admins } = useCrm();
  const { addToast } = useToast();
  const [composeTarget, setComposeTarget] = useState<LeadComposeTarget | null>(null);

  const [statusData, setStatusData] = useState<KpppStatusResponse | null>(null);
  const [items, setItems] = useState<KpppTenderRecord[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [enrichingId, setEnrichingId] = useState<string | null>(null);
  const [batchEnriching, setBatchEnriching] = useState(false);

  // Filters & sorting
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [department, setDepartment] = useState<string>('all');
  const [district, setDistrict] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [quickFilter, setQuickFilter] = useState<
    'all' | 'needs_website' | 'ready' | 'pending'
  >('all');
  const [assignedTo, setAssignedTo] = useState<string>('all');
  const [minValue, setMinValue] = useState('');
  const [maxValue, setMaxValue] = useState('');
  const [publishedFrom, setPublishedFrom] = useState('');
  const [closingTo, setClosingTo] = useState('');
  const [sortBy, setSortBy] = useState('publishedDate');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Detail & lead management drawer/modal
  const [selectedTender, setSelectedTender] = useState<KpppTenderRecord | null>(null);
  const [leadNotes, setLeadNotes] = useState('');
  const [leadAssignee, setLeadAssignee] = useState('');
  const [leadFollowUp, setLeadFollowUp] = useState('');
  const [leadStage, setLeadStage] =
    useState<KpppTenderRecord['salesStage']>('new');
  const [leadReview, setLeadReview] =
    useState<KpppTenderRecord['reviewStatus']>('pending');
  const [savingLead, setSavingLead] = useState(false);

  // Config / Schedule modal
  const [configOpen, setConfigOpen] = useState(false);
  const [newTendersMin, setNewTendersMin] = useState('30');
  const [deadlineMin, setDeadlineMin] = useState('60');
  const [statusMin, setStatusMin] = useState('360');
  const [dailyMin, setDailyMin] = useState('1440');
  const [weeklyMin, setWeeklyMin] = useState('10080');
  const [maxPagesPerSync, setMaxPagesPerSync] = useState('5');
  const [savingConfig, setSavingConfig] = useState(false);

  // Sync History modal
  const [historyOpen, setHistoryOpen] = useState(false);

  // CSV Import modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvSourceName, setCsvSourceName] = useState('KPPP Permitted CSV Import');
  const [csvPermission, setCsvPermission] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvResult, setCsvResult] = useState<{
    dryRun: boolean;
    totalRows: number;
    validRows: number;
    created: number;
    updated: number;
    duplicates: number;
    failed: number;
    preview: Array<Record<string, unknown>>;
    failedRows: Array<{
      rowNumber: number;
      reason: string;
      raw: Record<string, string>;
    }>;
  } | null>(null);

  const listParams = {
    q,
    category,
    department,
    district,
    status: statusFilter,
    quickFilter: quickFilter === 'all' ? undefined : quickFilter,
    assignedTo,
    minValue,
    maxValue,
    publishedFrom,
    closingTo,
    sortBy,
    sortOrder,
    page,
    pageSize: 15,
  };

  const loadAll = async (probe = false) => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, lRes] = await Promise.all([
        kpppApi.getStatus(probe),
        kpppApi.listTenders(listParams),
      ]);
      setStatusData(sRes);
      setItems(lRes.items);
      setTotal(lRes.pagination.total);
      setTotalPages(lRes.pagination.totalPages);
      setDepartments(lRes.facets.departments);
      setDistricts(lRes.facets.districts);

      if (sRes.config?.schedules) {
        setNewTendersMin(String(sRes.config.schedules.newTendersMinutes ?? 30));
        setDeadlineMin(String(sRes.config.schedules.deadlineChangesMinutes ?? 60));
        setStatusMin(String(sRes.config.schedules.statusChangesMinutes ?? 360));
        setDailyMin(String(sRes.config.schedules.historicalDailyMinutes ?? 1440));
        setWeeklyMin(
          String(sRes.config.schedules.reconciliationWeeklyMinutes ?? 10080)
        );
        setMaxPagesPerSync(String(sRes.config.maxPagesPerSync ?? 5));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load KPPP tenders.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll(false);
  }, [
    page,
    category,
    department,
    district,
    statusFilter,
    quickFilter,
    assignedTo,
    sortBy,
    sortOrder,
  ]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const res = await kpppApi.triggerSync({
        categories: ['Works', 'Goods', 'Services'],
        statuses: ['PUBLISHED'],
        maxPages: 2,
      });
      addToast({
        title: 'KPPP Sync Completed',
        description: res.counts
          ? `${res.counts.added} added, ${res.counts.updated} updated, ${res.counts.skipped} unchanged.`
          : res.reason || 'Sync completed.',
        variant: 'success',
      });
      await loadAll(true);
    } catch (err) {
      addToast({
        title: 'KPPP Sync Failed',
        description:
          err instanceof Error ? err.message : 'Unable to sync with KPPP.',
        variant: 'error',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleEnrichSingle = async (tender: KpppTenderRecord) => {
    setEnrichingId(tender._id);
    try {
      const res = await kpppApi.enrichContacts(tender._id);
      setItems((prev) =>
        prev.map((item) => (item._id === tender._id ? res.tender : item))
      );
      if (selectedTender?._id === tender._id) {
        setSelectedTender(res.tender);
      }
      addToast({
        title: res.found ? 'Contacts found' : 'No public contacts found',
        description: res.found
          ? [res.tender.contactEmail, res.tender.contactPhone]
              .filter(Boolean)
              .join(' · ')
          : `No published email or phone found for ${tender.department || 'this tender'}.`,
        variant: res.found ? 'success' : 'info',
      });
    } catch (err) {
      addToast({
        title: 'Contact lookup failed',
        description:
          err instanceof Error ? err.message : 'Unable to fetch department contacts.',
        variant: 'error',
      });
    } finally {
      setEnrichingId(null);
    }
  };

  const handleBatchEnrich = async () => {
    setBatchEnriching(true);
    try {
      const res = await kpppApi.enrichBatchContacts(10);
      addToast({
        title: 'Department contact lookup finished',
        description: `Checked ${res.processed} tenders; found contacts for ${res.enrichedCount}.`,
        variant: res.enrichedCount > 0 ? 'success' : 'info',
      });
      await loadAll(false);
    } catch (err) {
      addToast({
        title: 'Batch lookup failed',
        description:
          err instanceof Error ? err.message : 'Unable to enrich contacts.',
        variant: 'error',
      });
    } finally {
      setBatchEnriching(false);
    }
  };

  const handleTogglePause = async () => {
    if (!statusData?.config) return;
    const nextPaused = !statusData.config.paused;
    try {
      await kpppApi.updateConfig({ paused: nextPaused });
      addToast({
        title: nextPaused ? 'KPPP sync paused' : 'KPPP sync resumed',
        description: nextPaused
          ? 'Automatic scheduled polling is paused.'
          : 'Automatic scheduled polling is active.',
        variant: 'info',
      });
      await loadAll(false);
    } catch (err) {
      addToast({
        title: 'Failed to update status',
        description:
          err instanceof Error ? err.message : 'Could not update KPPP config.',
        variant: 'error',
      });
    }
  };

  const openDetails = (tender: KpppTenderRecord) => {
    setSelectedTender(tender);
    setLeadNotes(tender.internalNotes || '');
    setLeadAssignee(tender.assignedTo || '');
    setLeadFollowUp(tender.followUpDate ? tender.followUpDate.slice(0, 10) : '');
    setLeadStage(tender.salesStage || 'new');
    setLeadReview(tender.reviewStatus || 'pending');
  };

  const handleQuickAction = async (
    tender: KpppTenderRecord,
    patch: Parameters<typeof kpppApi.updateTenderLead>[1],
    toastTitle: string
  ) => {
    try {
      const res = await kpppApi.updateTenderLead(tender._id, patch);
      setItems((prev) =>
        prev.map((item) => (item._id === tender._id ? res.tender : item))
      );
      if (selectedTender?._id === tender._id) {
        setSelectedTender(res.tender);
      }
      addToast({
        title: toastTitle,
        description: tender.tenderReferenceNumber,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Action failed',
        description:
          err instanceof Error ? err.message : 'Unable to update tender.',
        variant: 'error',
      });
    }
  };

  const handleSaveDetailLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTender) return;
    setSavingLead(true);
    try {
      const res = await kpppApi.updateTenderLead(selectedTender._id, {
        internalNotes: leadNotes,
        assignedTo: leadAssignee || null,
        followUpDate: leadFollowUp || null,
        salesStage: leadStage,
        reviewStatus: leadReview,
      });
      setSelectedTender(res.tender);
      setItems((prev) =>
        prev.map((item) => (item._id === res.tender._id ? res.tender : item))
      );
      addToast({
        title: 'Lead details saved',
        description: res.tender.tenderReferenceNumber,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Save failed',
        description:
          err instanceof Error ? err.message : 'Unable to save lead details.',
        variant: 'error',
      });
    } finally {
      setSavingLead(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await kpppApi.updateConfig({
        maxPagesPerSync: Number(maxPagesPerSync) || 5,
        schedules: {
          newTendersMinutes: Number(newTendersMin) || 30,
          deadlineChangesMinutes: Number(deadlineMin) || 60,
          statusChangesMinutes: Number(statusMin) || 360,
          historicalDailyMinutes: Number(dailyMin) || 1440,
          reconciliationWeeklyMinutes: Number(weeklyMin) || 10080,
        },
      });
      addToast({
        title: 'Sync schedule updated',
        description: 'KPPP polling intervals saved.',
        variant: 'success',
      });
      setConfigOpen(false);
      await loadAll(false);
    } catch (err) {
      addToast({
        title: 'Update failed',
        description:
          err instanceof Error ? err.message : 'Unable to save KPPP schedule.',
        variant: 'error',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCsvAction = async (dryRun: boolean) => {
    setCsvBusy(true);
    try {
      const res = await kpppApi.importCsv({
        csvText,
        dryRun,
        sourceName: csvSourceName,
        permissionConfirmed: csvPermission,
      });
      setCsvResult(res);
      if (!dryRun) {
        addToast({
          title: 'KPPP CSV Imported',
          description: `${res.created} created, ${res.updated} updated, ${res.failed} failed.`,
          variant: 'success',
        });
        await loadAll(false);
      }
    } catch (err) {
      addToast({
        title: dryRun ? 'Preview failed' : 'Import failed',
        description:
          err instanceof Error ? err.message : 'Unable to process KPPP CSV.',
        variant: 'error',
      });
    } finally {
      setCsvBusy(false);
    }
  };

  const downloadFailedRowsCsv = () => {
    if (!csvResult?.failedRows.length) return;
    const lines = [
      'rowNumber,reason,tenderId,title',
      ...csvResult.failedRows.map(
        (f) =>
          `${f.rowNumber},"${f.reason.replace(/"/g, '""')}","${(f.raw.tenderId || '').replace(/"/g, '""')}","${(f.raw.title || '').replace(/"/g, '""')}"`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kppp-import-errors.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const metrics = statusData?.metrics;
  const cfg = statusData?.config;

  return (
    <div className="space-y-5 w-full">
      {/* Top Action & Connection Bar */}
      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-bold text-[#181A17]">
              Karnataka Public Procurement Portal (KPPP)
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                cfg?.paused
                  ? 'bg-[#F7F5EF] text-[#52584D] border-[#D8D2C2]'
                  : cfg?.connectionStatus === 'error'
                  ? 'bg-[#FDECE9] text-[#B82D1B] border-[#E8412C]/40'
                  : 'bg-[#E5ECD9] text-[#39462D] border-[#9CAF88]'
              }`}
            >
              {cfg?.paused
                ? 'Paused'
                : cfg?.connectionStatus === 'connected'
                ? 'Live Connected'
                : cfg?.connectionStatus === 'error'
                ? 'Sync Error'
                : 'Ready (Public API)'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#52584D]">
            <span>
              Last sync:{' '}
              <strong className="text-[#181A17]">
                {formatDateTime(cfg?.lastSuccessfulSyncAt)}
              </strong>
            </span>
            <span>
              Next scheduled:{' '}
              <strong className="text-[#181A17]">
                {cfg?.paused ? 'Paused' : formatDateTime(cfg?.nextScheduledSyncAt)}
              </strong>
            </span>
            {statusData?.connectivity?.totalWorksPublished !== undefined && (
              <span>
                KPPP Live Works:{' '}
                <strong className="text-[#39462D]">
                  {statusData.connectivity.totalWorksPublished.toLocaleString('en-IN')}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleManualSync()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing KPPP...' : 'Sync Now'}</span>
          </button>

          <button
            type="button"
            disabled={batchEnriching}
            onClick={() => void handleBatchEnrich()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#181A17] text-[#F7F5EF] hover:bg-[#39462D] disabled:opacity-60 transition-colors"
          >
            {batchEnriching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Mail className="w-3.5 h-3.5" />
            )}
            <span>{batchEnriching ? 'Finding Contacts...' : 'Find Contacts'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePause()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8]"
          >
            {cfg?.paused ? (
              <>
                <Play className="w-3.5 h-3.5 text-[#39462D]" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-[#E8412C]" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8]"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Schedule</span>
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8]"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Sync History</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCsvResult(null);
              setCsvOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#E5ECD9] border border-[#9CAF88] text-[#39462D] hover:bg-[#9CAF88] hover:text-[#181A17]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>

          <a
            href={kpppApi.getExportUrl(listParams)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      {/* KPPP Dashboard Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
        {[
          { label: 'Total', val: metrics?.total ?? 0 },
          { label: 'Live', val: metrics?.live ?? 0 },
          { label: 'New (24h)', val: metrics?.newLast24h ?? 0 },
          { label: 'Closing Soon', val: metrics?.closingSoon ?? 0 },
          { label: 'Closed', val: metrics?.closed ?? 0 },
          { label: 'Awarded', val: metrics?.awarded ?? 0 },
          { label: 'Cancelled', val: metrics?.cancelled ?? 0 },
          { label: 'Works', val: metrics?.worksCount ?? 0 },
          { label: 'Goods', val: metrics?.goodsCount ?? 0 },
          { label: 'Services', val: metrics?.servicesCount ?? 0 },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-3"
          >
            <p className="text-[11px] font-semibold text-[#52584D] truncate">
              {kpi.label}
            </p>
            <p className="font-display text-lg font-bold text-[#181A17] tabular-nums mt-0.5">
              {kpi.val}
            </p>
          </div>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              void loadAll(false);
            }}
            className="relative flex-1 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#52584D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by tender title, reference number, or department..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17] focus:outline-none focus:border-[#E8412C]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C]"
            >
              Search
            </button>
          </form>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
          >
            <option value="all">All Categories</option>
            {(['Works', 'Goods', 'Services'] as KpppCategory[]).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
          >
            <option value="all">All Statuses</option>
            {(['Live', 'Closing Soon', 'Closed', 'Awarded', 'Cancelled'] as KpppStatusLabel[]).map(
              (st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              )
            )}
          </select>

          <select
            aria-label="Sort tenders"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [sb, so] = e.target.value.split(':');
              setSortBy(sb);
              setSortOrder((so as 'asc' | 'desc') || 'desc');
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-[#181A17]"
          >
            <option value="publishedDate:desc">Published (Newest)</option>
            <option value="publishedDate:asc">Published (Oldest)</option>
            <option value="deadline:asc">Deadline (Soonest)</option>
            <option value="deadline:desc">Deadline (Latest)</option>
            <option value="tenderValue:desc">Value (High to Low)</option>
            <option value="tenderValue:asc">Value (Low to High)</option>
            <option value="score:desc">Lead Score (High to Low)</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            className="px-3 py-2 rounded-xl text-xs font-semibold border border-[#D8D2C2] bg-[#F7F5EF] text-[#181A17] hover:bg-[#EBE6D8]"
          >
            {showAdvancedFilters ? 'Less Filters' : 'More Filters'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'needs_website', label: 'Needs website' },
                { key: 'ready', label: 'Ready to contact' },
                { key: 'pending', label: 'Not yet researched' },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setQuickFilter(f.key);
                  setPage(1);
                }}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  quickFilter === f.key
                    ? 'bg-[#E5ECD9] text-[#39462D] font-semibold'
                    : 'text-[#52584D] hover:text-[#181A17]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {showAdvancedFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2 border-t border-[#D8D2C2]">
            <select
              aria-label="Filter by department"
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by district"
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
            >
              <option value="all">All Districts</option>
              {districts.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by assigned person"
              value={assignedTo}
              onChange={(e) => {
                setAssignedTo(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
            >
              <option value="all">All Assignees</option>
              <option value="unassigned">Unassigned</option>
              {admins.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <input
              type="number"
              value={minValue}
              onChange={(e) => setMinValue(e.target.value)}
              placeholder="Min Value (₹)"
              className="px-3 py-2 text-xs rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
            />
            <input
              type="date"
              aria-label="Published from"
              value={publishedFrom}
              onChange={(e) => setPublishedFrom(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
            />
            <div className="flex gap-2">
              <input
                type="date"
                aria-label="Closing before"
                value={closingTo}
                onChange={(e) => setClosingTo(e.target.value)}
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]"
              />
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  void loadAll(false);
                }}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#181A17] text-[#F7F5EF]"
              >
                Apply
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDECE9] border border-[#E8412C] p-4 flex items-center justify-between text-sm text-[#181A17]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#E8412C]" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAll(false)}
            className="px-3 py-1.5 rounded-lg bg-[#181A17] text-[#F7F5EF] text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Tender Table: Exact Name | Contact | Status | Score | Action */}
      <div className="rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2.5 text-sm text-[#52584D]">
            <Loader2 className="w-4 h-4 animate-spin text-[#E8412C]" />
            <span>Loading KPPP tenders...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="font-display text-lg font-bold text-[#181A17]">
              No KPPP tenders found
            </p>
            <p className="text-sm text-[#52584D]">
              Click <strong>Sync Now</strong> to retrieve live tenders from KPPP, or adjust your
              filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F5EF] border-b border-[#D8D2C2] text-xs font-bold text-[#52584D]">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8D2C2] text-sm">
                {items.map((t) => (
                  <tr
                    key={t._id}
                    className="hover:bg-[#F7F5EF]/60 transition-colors align-top"
                  >
                    {/* Name */}
                    <td className="py-3.5 px-4 max-w-md">
                      <button
                        type="button"
                        onClick={() => openDetails(t)}
                        className="font-semibold text-[#181A17] hover:text-[#E8412C] text-left line-clamp-2"
                      >
                        {t.title}
                      </button>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#52584D]">
                        <span className="font-mono">{t.tenderReferenceNumber}</span>
                        <span>· {t.tenderCategory}</span>
                        {t.tenderValue !== null && t.tenderValue !== undefined && (
                          <span>· {formatCurrencyInr(t.tenderValue)}</span>
                        )}
                      </div>
                    </td>

                    {/* Contact */}
                    <td className="py-3.5 px-4 text-xs text-[#52584D]">
                      <p className="font-medium text-[#181A17]">
                        {t.contactPerson || t.department || 'Not provided'}
                      </p>
                      <p className="mt-0.5">
                        Email:{' '}
                        {t.contactEmail ? (
                          <a
                            href={`mailto:${t.contactEmail}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-[#181A17] font-medium hover:underline"
                          >
                            {t.contactEmail}
                          </a>
                        ) : (
                          <span>Not provided</span>
                        )}
                      </p>
                      <p className="mt-0.5">
                        Phone:{' '}
                        <span className={t.contactPhone ? 'text-[#181A17] font-medium' : ''}>
                          {t.contactPhone || 'Not provided'}
                        </span>
                      </p>
                      {t.location && (
                        <p className="mt-0.5 text-[11px] truncate max-w-[220px]">
                          {t.location}
                        </p>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusBadgeClass(
                          t.statusLabel
                        )}`}
                      >
                        {t.statusLabel}
                      </span>
                      {t.submissionDeadline && (
                        <p className="text-[11px] text-[#52584D] mt-1">
                          Due: {t.submissionDeadline.slice(0, 10)}
                        </p>
                      )}
                    </td>

                    {/* Score */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-display font-bold text-[#181A17] tabular-nums">
                          {t.leadScore}
                        </span>
                        <span className="text-[11px] text-[#52584D]">/100</span>
                      </div>
                      <p className="text-[10px] text-[#52584D]">Lead Score</p>
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title={t.contactEmail ? `Send email to ${t.contactEmail}` : `Compose email for ${t.department || t.title}`}
                          onClick={() =>
                            setComposeTarget({
                              to: t.contactEmail || undefined,
                              contactName: t.contactPerson || undefined,
                              orgName: t.department || t.title,
                              bannerRegion: 'india',
                            })
                          }
                          className="p-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-[#181A17] hover:bg-[#E5ECD9]"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="View Details"
                          onClick={() => openDetails(t)}
                          className="p-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-[#181A17] hover:bg-[#EBE6D8]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Mark as Reviewed"
                          onClick={() =>
                            void handleQuickAction(
                              t,
                              { reviewStatus: 'reviewed' },
                              'Marked as Reviewed'
                            )
                          }
                          className={`p-2 rounded-lg border transition-colors ${
                            t.reviewStatus !== 'pending'
                              ? 'bg-[#E5ECD9] border-[#9CAF88] text-[#39462D]'
                              : 'bg-[#F7F5EF] border-[#D8D2C2] text-[#181A17] hover:bg-[#EBE6D8]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 bg-[#F7F5EF] border-t border-[#D8D2C2]">
          <PaginationBar
            page={page}
            totalPages={totalPages}
            total={total}
            onPageChange={setPage}
          />
        </div>
      </div>

      {/* Tender Details & Lead Management Modal */}
      <Modal
        open={Boolean(selectedTender)}
        onClose={() => setSelectedTender(null)}
        title={selectedTender?.title || 'Tender Details'}
        maxWidthClass="max-w-4xl"
      >
        {selectedTender && (
          <div className="space-y-5 max-h-[78vh] overflow-y-auto pr-1 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`px-2.5 py-0.5 rounded-full font-semibold border ${statusBadgeClass(
                  selectedTender.statusLabel
                )}`}
              >
                {selectedTender.statusLabel} (Source: {selectedTender.sourceStatus})
              </span>
              <span className="font-mono text-[#52584D]">
                {selectedTender.tenderReferenceNumber}
              </span>
              <span className="text-[#52584D]">
                · {selectedTender.tenderCategory}
              </span>
            </div>

            {selectedTender.description && (
              <div className="rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] p-4 text-xs text-[#181A17] leading-relaxed">
                {selectedTender.description}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-[#D8D2C2] p-4 space-y-1.5">
                <p className="font-bold text-[#39462D] mb-2">
                  Procurement &amp; Financial Details
                </p>
                <p>
                  <span className="text-[#52584D]">Department:</span>{' '}
                  <strong>{selectedTender.department || 'Not provided'}</strong>
                </p>
                <p>
                  <span className="text-[#52584D]">Location:</span>{' '}
                  {selectedTender.location || 'Not provided'}
                </p>
                <p>
                  <span className="text-[#52584D]">District / State:</span>{' '}
                  {selectedTender.district || '—'}, {selectedTender.state}
                </p>
                <p>
                  <span className="text-[#52584D]">Tender Value (ECV):</span>{' '}
                  <strong>{formatCurrencyInr(selectedTender.tenderValue)}</strong>
                </p>
                <p>
                  <span className="text-[#52584D]">EMD Amount:</span>{' '}
                  {formatCurrencyInr(selectedTender.emdAmount)}
                </p>
                <p>
                  <span className="text-[#52584D]">Contact:</span>{' '}
                  {selectedTender.contactPerson || 'Not provided'}{' '}
                  {selectedTender.contactEmail ? `· ${selectedTender.contactEmail}` : ''}{' '}
                  {selectedTender.contactPhone ? `· ${selectedTender.contactPhone}` : ''}
                </p>
              </div>

              <div className="rounded-xl border border-[#D8D2C2] p-4 space-y-1.5">
                <p className="font-bold text-[#39462D] mb-2">
                  Dates &amp; Source Provenance
                </p>
                <p>
                  <span className="text-[#52584D]">Published Date:</span>{' '}
                  {formatDateTime(selectedTender.publishedDate)}
                </p>
                <p>
                  <span className="text-[#52584D]">Submission Deadline:</span>{' '}
                  <strong>{formatDateTime(selectedTender.submissionDeadline)}</strong>
                </p>
                <p>
                  <span className="text-[#52584D]">Last Retrieved by Lead Funnel:</span>{' '}
                  {formatDateTime(selectedTender.lastSyncedAt)}
                </p>
                <p>
                  <span className="text-[#52584D]">Source Origin:</span>{' '}
                  {selectedTender.sourceName} ({selectedTender.importOrigin})
                </p>
                <div className="pt-2 border-t border-[#D8D2C2]">
                  <p className="font-bold text-[#181A17] mb-1">
                    Internal Opportunity Score: {selectedTender.leadScore}/100
                  </p>
                  <p className="text-[11px] text-[#52584D] mb-1.5">
                    Calculated by Lead Funnel (not an official KPPP rating):
                  </p>
                  <ul className="space-y-1 text-[11px]">
                    {(selectedTender.scoreBreakdown || []).map((f, idx) => (
                      <li key={idx} className="flex justify-between gap-2">
                        <span>
                          {f.factor}: <span className="text-[#52584D]">{f.reason}</span>
                        </span>
                        <span className="font-mono font-semibold">
                          {f.points}/{f.maxPoints}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Lead Funnel Management Form */}
            <form
              onSubmit={handleSaveDetailLead}
              className="rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-display text-sm font-bold text-[#181A17]">
                  Lead Funnel Workflow (Internal)
                </h4>
                <button
                  type="button"
                  disabled={enrichingId === selectedTender._id}
                  onClick={() => void handleEnrichSingle(selectedTender)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#E5ECD9] border border-[#9CAF88] text-[#39462D] disabled:opacity-50"
                >
                  {enrichingId === selectedTender._id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  <span>Get Department Contacts</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">Assign Team Member</label>
                  <select
                    value={leadAssignee}
                    onChange={(e) => setLeadAssignee(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  >
                    <option value="">Unassigned</option>
                    {admins.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">Sales Stage</label>
                  <select
                    value={leadStage}
                    onChange={(e) =>
                      setLeadStage(e.target.value as KpppTenderRecord['salesStage'])
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="qualified">Qualified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">Review Status</label>
                  <select
                    value={leadReview}
                    onChange={(e) =>
                      setLeadReview(e.target.value as KpppTenderRecord['reviewStatus'])
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                  >
                    <option value="pending">Pending</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="qualified">Qualified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">Follow-up Date</label>
                  <div className="relative">
                    <input
                      type="date"
                      value={leadFollowUp}
                      onChange={(e) => setLeadFollowUp(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                    />
                    <Calendar className="w-3.5 h-3.5 text-[#52584D] absolute right-2.5 top-2.5 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Internal Notes</label>
                <textarea
                  rows={3}
                  value={leadNotes}
                  onChange={(e) => setLeadNotes(e.target.value)}
                  placeholder="Add internal assessment notes (source KPPP fields remain unchanged)..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#FCFBF8] border border-[#D8D2C2]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingLead}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] disabled:opacity-60"
                >
                  {savingLead ? 'Saving...' : 'Save Lead Changes'}
                </button>
              </div>
            </form>

            {/* Activity History */}
            {(selectedTender.activityHistory?.length ?? 0) > 0 && (
              <div className="rounded-xl border border-[#D8D2C2] p-4 space-y-2 text-xs">
                <p className="font-bold text-[#181A17]">Activity &amp; Sync History</p>
                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                  {selectedTender.activityHistory!.map((act, idx) => (
                    <li key={idx} className="flex justify-between gap-2 text-[#52584D]">
                      <span>
                        <strong className="text-[#181A17]">{act.actorName}:</strong>{' '}
                        {act.note}
                      </span>
                      <span className="whitespace-nowrap">
                        {formatDateTime(act.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Schedule Configuration Modal */}
      <Modal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="KPPP Sync Schedule & Polling Settings"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveConfig} className="space-y-3 text-xs">
          <p className="text-[#52584D]">
            Configure polling intervals (in minutes) for KPPP automatic synchronization.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">New Tenders (min)</label>
              <input
                type="number"
                min={5}
                value={newTendersMin}
                onChange={(e) => setNewTendersMin(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Deadline Changes (min)</label>
              <input
                type="number"
                min={15}
                value={deadlineMin}
                onChange={(e) => setDeadlineMin(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Status Changes (min)</label>
              <input
                type="number"
                min={30}
                value={statusMin}
                onChange={(e) => setStatusMin(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Historical Daily (min)</label>
              <input
                type="number"
                min={60}
                value={dailyMin}
                onChange={(e) => setDailyMin(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Weekly Reconciliation (min)</label>
              <input
                type="number"
                min={1440}
                value={weeklyMin}
                onChange={(e) => setWeeklyMin(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Max Pages / Sync</label>
              <input
                type="number"
                min={1}
                max={100}
                value={maxPagesPerSync}
                onChange={(e) => setMaxPagesPerSync(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#D8D2C2]">
            <button
              type="button"
              onClick={() => setConfigOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#D8D2C2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingConfig}
              className="px-4 py-2 rounded-xl bg-[#E8412C] text-[#F7F5EF] font-semibold"
            >
              {savingConfig ? 'Saving...' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Sync History Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="KPPP Sync & Import History"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-2 max-h-[65vh] overflow-y-auto text-xs">
          {(statusData?.recentJobs || []).length === 0 ? (
            <p className="text-[#52584D]">No sync jobs recorded yet.</p>
          ) : (
            statusData!.recentJobs.map((job) => (
              <div
                key={job._id}
                className="rounded-xl border border-[#D8D2C2] bg-[#F7F5EF] p-3 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-[#181A17]">
                    {job.sourceCode.toUpperCase()} ({job.triggerType}) — {job.status}
                  </p>
                  <p className="text-[#52584D]">
                    Started: {formatDateTime(job.startedAt)}
                    {job.errorSummary ? ` · Error: ${job.errorSummary}` : ''}
                  </p>
                </div>
                {job.counts && (
                  <span className="font-mono text-[#39462D] whitespace-nowrap">
                    +{job.counts.added} / ~{job.counts.updated} / ={job.counts.skipped}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="KPPP CSV Fallback Import"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <p className="text-[#52584D]">
              Upload or paste KPPP tender CSV rows. Required columns: <code>tenderId</code>,{' '}
              <code>title</code>, <code>tenderCategory</code> (Works/Goods/Services).
            </p>
            <a
              href={kpppApi.getCsvTemplateUrl()}
              className="inline-flex items-center gap-1 font-semibold text-[#E8412C] hover:underline shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template CSV</span>
            </a>
          </div>

          <input
            type="text"
            value={csvSourceName}
            onChange={(e) => setCsvSourceName(e.target.value)}
            placeholder="Source provenance label"
            className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
          />

          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV content here..."
            className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] font-mono"
          />

          <label className="flex items-center gap-2 text-[#181A17]">
            <input
              type="checkbox"
              checked={csvPermission}
              onChange={(e) => setCsvPermission(e.target.checked)}
            />
            <span>I confirm Aeterna has permission to import this KPPP dataset.</span>
          </label>

          {csvResult && (
            <div className="rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] p-3 space-y-2">
              <p className="font-semibold text-[#181A17]">
                {csvResult.dryRun ? 'Preview' : 'Import Summary'}: {csvResult.totalRows} rows ·{' '}
                {csvResult.validRows} valid · {csvResult.created} created · {csvResult.updated}{' '}
                updated · {csvResult.duplicates} duplicates · {csvResult.failed} failed
              </p>
              {csvResult.failedRows.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-[#B82D1B]">
                    {csvResult.failedRows.length} row(s) failed validation.
                  </span>
                  <button
                    type="button"
                    onClick={downloadFailedRowsCsv}
                    className="font-semibold text-[#E8412C] hover:underline"
                  >
                    Download Error CSV
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#D8D2C2]">
            <button
              type="button"
              onClick={() => setCsvOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#D8D2C2]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={csvBusy || !csvText.trim() || !csvPermission}
              onClick={() => void handleCsvAction(true)}
              className="px-4 py-2 rounded-xl border border-[#D8D2C2] bg-[#F7F5EF] font-semibold disabled:opacity-50"
            >
              Preview CSV
            </button>
            <button
              type="button"
              disabled={csvBusy || !csvText.trim() || !csvPermission}
              onClick={() => void handleCsvAction(false)}
              className="px-4 py-2 rounded-xl bg-[#E8412C] text-[#F7F5EF] font-semibold disabled:opacity-50"
            >
              {csvBusy ? 'Importing...' : 'Import CSV'}
            </button>
          </div>
        </div>
      </Modal>
      <LeadComposeEmailModal
        target={composeTarget}
        onClose={() => setComposeTarget(null)}
      />
    </div>
  );
}
