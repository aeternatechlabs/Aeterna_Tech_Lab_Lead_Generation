import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Loader2,
  Mail,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldBan,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  intelligenceApi,
  type AutomationStatusDto,
  type BusinessIntelRecord,
  type CollegeIntelRecord,
  type CompanyIntelRecord,
  type IntelEntityType,
  type QueueSummaryDto,
  type DiscoveryCandidateDto,
  type SearchDiscoveryResultDto,
  type SourceDto,
  type SourceFreshnessDto,
  type StateCoverageItemDto,
  type SuppressionDto,
  type SyncJobDto,
  type WorkerHealthDto,
} from '../../../services/intelligenceApi';
import { EmptyState } from '../../ui/EmptyState';
import { PaginationBar } from '../../ui/PaginationBar';
import { Modal } from '../../ui/Modal';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { useToast } from '../../ui/ToastContext';
import { LeadDetailModal } from './LeadDetailModal';
import { KpppPanel } from './KpppPanel';
import { CompaniesHousePanel } from './CompaniesHousePanel';
import { SamGovPanel } from './SamGovPanel';
import { ColoradoSosPanel } from './ColoradoSosPanel';
import { TenderbPanel } from './TenderbPanel';
import { ManualLeadsPanel } from './ManualLeadsPanel';
import {
  LeadComposeEmailModal,
  type LeadComposeTarget,
} from './LeadComposeEmailModal';

interface IntelligenceHubProps {
  mode?: 'leads' | 'reports' | 'admin';
}

type AdminSection = 'sources' | 'states' | 'jobs';

export function IntelligenceHub({ mode = 'leads' }: IntelligenceHubProps) {
  const { addToast } = useToast();
  const [composeTarget, setComposeTarget] = useState<LeadComposeTarget | null>(null);

  // Active sub-views
  const [entityTab, setEntityTab] = useState<IntelEntityType>('company');
  const [showKpppTab, setShowKpppTab] = useState(false);
  const [showCompaniesHouseTab, setShowCompaniesHouseTab] = useState(false);
  const [showSamGovTab, setShowSamGovTab] = useState(false);
  const [showColoradoSosTab, setShowColoradoSosTab] = useState(false);
  const [showTenderbTab, setShowTenderbTab] = useState(false);
  const [showManualTab, setShowManualTab] = useState(false);
  const [adminSection, setAdminSection] = useState<AdminSection>('sources');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Filters
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [quickFilter, setQuickFilter] = useState<
    'all' | 'needs_website' | 'ready' | 'pending'
  >('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  // Data slices
  const [companies, setCompanies] = useState<CompanyIntelRecord[]>([]);
  const [businesses, setBusinesses] = useState<BusinessIntelRecord[]>([]);
  const [colleges, setColleges] = useState<CollegeIntelRecord[]>([]);
  const [sources, setSources] = useState<SourceDto[]>([]);
  const [queues, setQueues] = useState<QueueSummaryDto[]>([]);
  const [jobHistory, setJobHistory] = useState<SyncJobDto[]>([]);
  const [analytics, setAnalytics] = useState<Awaited<
    ReturnType<typeof intelligenceApi.getAnalytics>
  > | null>(null);
  const [suppression, setSuppression] = useState<SuppressionDto[]>([]);
  const [workerHealth, setWorkerHealth] = useState<WorkerHealthDto | null>(null);
  const [automationStatus, setAutomationStatus] = useState<AutomationStatusDto | null>(null);
  const [freshness, setFreshness] = useState<SourceFreshnessDto | null>(null);
  const [statesCoverage, setStatesCoverage] = useState<StateCoverageItemDto[]>([]);
  const [statesWithDataCount, setStatesWithDataCount] = useState(0);

  const [showDiscovery, setShowDiscovery] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [discoveryQuery, setDiscoveryQuery] = useState('');
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryResult, setDiscoveryResult] = useState<SearchDiscoveryResultDto | null>(null);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [discoveryCandidates, setDiscoveryCandidates] = useState<DiscoveryCandidateDto[]>([]);
  const [candidateStatusFilter, setCandidateStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'imported'>('pending');
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [candidateActionId, setCandidateActionId] = useState<string | null>(null);
  const [candidateImportTypes, setCandidateImportTypes] = useState<Record<string, IntelEntityType>>({});
  const [candidateImportCategories, setCandidateImportCategories] = useState<Record<string, string>>({});
  const [candidateImportNames, setCandidateImportNames] = useState<Record<string, string>>({});

  const [togglingAuto, setTogglingAuto] = useState(false);
  const [refreshingMeta, setRefreshingMeta] = useState(false);
  const prevPendingRef = useRef(0);

  // Modals & Confirms
  const [leadTarget, setLeadTarget] = useState<{
    type: IntelEntityType;
    id: string;
  } | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvEntityType, setCsvEntityType] = useState<IntelEntityType>('college');
  const [csvSource, setCsvSource] = useState('aishe');
  const [csvText, setCsvText] = useState('');
  const [removeSupId, setRemoveSupId] = useState<string | null>(null);

  // Do-not-contact form
  const [supType, setSupType] = useState<'email' | 'phone' | 'domain' | 'entity'>('email');
  const [supValue, setSupValue] = useState('');
  const [supReason, setSupReason] = useState('');

  const refreshSystemStatus = async () => {
    try {
      const [wRes, qRes, aRes] = await Promise.all([
        intelligenceApi.getWorkerHealth(),
        intelligenceApi.getQueues(),
        intelligenceApi.getAutomationStatus().catch(() => null),
      ]);
      setWorkerHealth(wRes.worker);
      setQueues(qRes.queues);
      if (aRes) setAutomationStatus(aRes);
    } catch {
      // Ignore background poll error
    }
  };

  const loadDataRef = useRef<() => Promise<void>>(async () => undefined);

  const loadData = async () => {
    setLoading(true);
    setApiError(null);
    try {
      void refreshSystemStatus();

      if (mode === 'leads') {
        const enrichmentOutcome =
          quickFilter === 'ready'
            ? 'completed_with_contacts'
            : quickFilter === 'pending'
            ? 'pending'
            : undefined;
        const opportunity = quickFilter === 'needs_website' ? 'web_dev' : undefined;

        if (entityTab === 'company') {
          const [res, freshRes] = await Promise.all([
            intelligenceApi.getCompanies({
              q: query,
              state: stateFilter,
              enrichmentOutcome,
              opportunity,
              page,
              pageSize: 15,
            }),
            intelligenceApi.getSourceFreshness('data_gov_mca').catch(() => null),
          ]);
          setCompanies(res.items);
          setTotal(res.pagination.total);
          if (freshRes?.freshness) setFreshness(freshRes.freshness);
        } else if (entityTab === 'business') {
          const res = await intelligenceApi.getBusinesses({
            q: query,
            state: stateFilter,
            enrichmentOutcome,
            opportunity,
            page,
            pageSize: 15,
          });
          setBusinesses(res.items);
          setTotal(res.pagination.total);
        } else {
          const res = await intelligenceApi.getColleges({
            q: query,
            state: stateFilter,
            enrichmentOutcome,
            opportunity,
            page,
            pageSize: 15,
          });
          setColleges(res.items);
          setTotal(res.pagination.total);
        }
      } else if (mode === 'reports') {
        const [aRes, sRes] = await Promise.all([
          intelligenceApi.getAnalytics(false),
          intelligenceApi.getSuppression(),
        ]);
        setAnalytics(aRes);
        setSuppression(sRes.entries);
      } else if (mode === 'admin') {
        const [srcRes, freshRes, stRes, qRes, hRes] = await Promise.all([
          intelligenceApi.getSources(),
          intelligenceApi.getSourceFreshness('data_gov_mca').catch(() => null),
          intelligenceApi.getStatesCoverage(),
          intelligenceApi.getQueues(),
          intelligenceApi.getJobHistory(1),
        ]);
        setSources(srcRes.sources);
        if (freshRes?.freshness) setFreshness(freshRes.freshness);
        setStatesCoverage(stRes.states);
        setStatesWithDataCount(stRes.statesWithData);
        setQueues(qRes.queues);
        setJobHistory(hRes.jobs);
      }
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Unable to load records from the server.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDataRef.current = loadData;
  });

  useEffect(() => {
    void loadData();
  }, [mode, entityTab, page, quickFilter]);

  useEffect(() => {
    if (mode !== 'leads') return;
    void intelligenceApi
      .triggerLiveRefresh(stateFilter !== 'all' ? stateFilter : undefined)
      .then(() => {
        void refreshSystemStatus();
      })
      .catch(() => undefined);
  }, [mode]);

  const totalWaiting = queues.reduce((s, q) => s + (q.counts.waiting ?? 0), 0);
  const totalActive = queues.reduce((s, q) => s + (q.counts.active ?? 0), 0);
  const totalPendingJobs = totalWaiting + totalActive;

  useEffect(() => {
    if (prevPendingRef.current > 0 && totalPendingJobs === 0) {
      void loadDataRef.current();
    }
    prevPendingRef.current = totalPendingJobs;

    const intervalMs = totalPendingJobs > 0 || mode === 'admin' ? 4000 : 10000;
    const timer = window.setInterval(() => {
      void refreshSystemStatus();
      if (totalPendingJobs > 0 || (mode === 'admin' && adminSection === 'jobs')) {
        void loadDataRef.current();
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [mode, adminSection, totalPendingJobs]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void loadData();
  };

  const loadDiscoveryCandidates = async (
    status: 'pending' | 'approved' | 'rejected' | 'imported' = candidateStatusFilter
  ) => {
    setCandidateLoading(true);
    try {
      const result = await intelligenceApi.getDiscoveryCandidates(status);
      setDiscoveryCandidates(result.items);
    } catch (err) {
      addToast({ title: err instanceof Error ? err.message : 'Could not load saved candidates.', variant: 'error' });
    } finally {
      setCandidateLoading(false);
    }
  };

  const handleDiscoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discoveryQuery.trim()) return;
    setDiscoveryLoading(true);
    setDiscoveryError(null);
    setDiscoveryResult(null);
    try {
      const result = await intelligenceApi.discoverSearch({
        query: discoveryQuery.trim(),
      });
      setDiscoveryResult(result);
      await loadDiscoveryCandidates();
    } catch (err) {
      setDiscoveryError(
        err instanceof Error ? err.message : 'Search discovery failed. Please try again.'
      );
    } finally {
      setDiscoveryLoading(false);
    }
  };

  const handleReviewCandidate = async (id: string, status: 'approved' | 'rejected') => {
    setCandidateActionId(id);
    try {
      await intelligenceApi.reviewDiscoveryCandidate(id, status);
      addToast({ title: status === 'approved' ? 'Candidate approved.' : 'Candidate rejected.', variant: 'success' });
      await loadDiscoveryCandidates();
    } catch (err) {
      addToast({ title: err instanceof Error ? err.message : 'Candidate review failed.', variant: 'error' });
    } finally {
      setCandidateActionId(null);
    }
  };

  const handleImportCandidate = async (id: string, defaultName?: string) => {
    const entityType = candidateImportTypes[id] || 'company';
    const category = candidateImportCategories[id] || '';
    if (entityType === 'business' && !category.trim()) {
      addToast({ title: 'Enter a business category before importing.', variant: 'error' });
      return;
    }
    if (entityType === 'college' && !category.trim()) {
      addToast({ title: 'Enter an institution type before importing.', variant: 'error' });
      return;
    }
    setCandidateActionId(id);
    try {
      const result = await intelligenceApi.importDiscoveryCandidate(id, {
        entityType,
        name: (candidateImportNames[id] || '').trim() || defaultName,
        ...(entityType === 'business' ? { category: category.trim() } : {}),
        ...(entityType === 'college' ? { institutionType: category.trim() } : {}),
      });
      addToast({ title: `Imported into ${result.entityType} records (${result.action}).`, variant: 'success' });
      setCandidateImportNames((current) => ({ ...current, [id]: '' }));
      setCandidateImportCategories((current) => ({ ...current, [id]: '' }));
      await loadDiscoveryCandidates();
      void loadData();
    } catch (err) {
      addToast({ title: err instanceof Error ? err.message : 'Candidate import failed.', variant: 'error' });
    } finally {
      setCandidateActionId(null);
    }
  };

  const handleBatchEnrich = async () => {
    try {
      const res = await intelligenceApi.triggerBatchEnrichment(entityTab, 10);
      void refreshSystemStatus();
      addToast({
        title: `Queued ${res.queuedCount} lead(s)`,
        description:
          typeof res.alreadyCompletedCount === 'number' && res.alreadyCompletedCount > 0
            ? `${res.alreadyCompletedCount} already researched.`
            : 'Contacts will appear automatically as they are found.',
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Could not start batch search',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleExportReadyEntityCsv = async () => {
    setExportingCsv(true);
    const label =
      entityTab === 'company'
        ? 'companies'
        : entityTab === 'business'
        ? 'businesses'
        : 'colleges';
    try {
      const filters = {
        q: query || undefined,
        state: stateFilter || undefined,
      };
      const csvText =
        entityTab === 'company'
          ? await intelligenceApi.exportCompaniesReadyCsv(filters)
          : entityTab === 'business'
          ? await intelligenceApi.exportBusinessesReadyCsv(filters)
          : await intelligenceApi.exportCollegesReadyCsv(filters);
      const rowCount = Math.max(0, csvText.trim().split('\n').length - 1);
      if (rowCount === 0) {
        addToast({
          title: `No ${label} with contacts to export`,
          description: `No matching ${label} have saved contact details yet.`,
          variant: 'error',
        });
        return;
      }
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${label}-ready-to-contact-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      addToast({
        title: 'CSV exported',
        description: `Downloaded ${rowCount} ${label} contact(s).`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'CSV export failed',
        description: err instanceof Error ? err.message : 'Unable to export CSV.',
        variant: 'error',
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const handleEnrichSingle = async (id: string, label: string) => {
    try {
      await intelligenceApi.triggerEnrichment(entityTab, id, true);
      void refreshSystemStatus();
      addToast({
        title: 'Searching for contacts',
        description: `Looking up official website and contacts for ${label}.`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Search failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleToggleAutomation = async () => {
    if (!automationStatus) return;
    setTogglingAuto(true);
    try {
      const nextEnabled = !automationStatus.config.automationEnabled;
      await intelligenceApi.updateAutomationConfig({ automationEnabled: nextEnabled });
      await refreshSystemStatus();
      addToast({
        title: `Auto-research ${nextEnabled ? 'enabled' : 'paused'}`,
        variant: 'info',
      });
    } catch (err) {
      addToast({
        title: 'Could not update setting',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setTogglingAuto(false);
    }
  };

  const handleCheckNewDataNow = async () => {
    try {
      const res = await intelligenceApi.triggerAutomationTick();
      await refreshSystemStatus();
      addToast({
        title: res.ran ? 'Checked for new leads' : 'Check skipped',
        description: res.ran
          ? `Queued ${res.queuedCount} lead(s) for research.`
          : 'Auto-research is paused or daily limit reached.',
        variant: res.ran ? 'success' : 'info',
      });
    } catch (err) {
      addToast({
        title: 'Check failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleRefreshSourceMetadata = async () => {
    setRefreshingMeta(true);
    try {
      const res = await intelligenceApi.refreshSourceMetadata('data_gov_mca');
      setFreshness(res.freshness);
      addToast({ title: 'Source update info refreshed', variant: 'success' });
    } catch (err) {
      addToast({
        title: 'Refresh failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setRefreshingMeta(false);
    }
  };

  const handleToggleSource = async (code: string) => {
    try {
      await intelligenceApi.toggleSource(code);
      addToast({ title: `Updated ${code}`, variant: 'info' });
      void loadData();
    } catch (err) {
      addToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleSyncSource = async (code: string, stateCode?: string) => {
    try {
      await intelligenceApi.triggerSync(code, stateCode);
      void refreshSystemStatus();
      addToast({ title: 'Data sync started', variant: 'success' });
    } catch (err) {
      addToast({
        title: 'Could not start sync',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await intelligenceApi.importCsv({
        entityType: csvEntityType,
        source: csvSource,
        csvText,
      });
      addToast({
        title: 'CSV imported',
        description: `Added ${res.syncJob.counts.added}, updated ${res.syncJob.counts.updated}.`,
        variant: 'success',
      });
      setCsvOpen(false);
      setCsvText('');
      void loadData();
    } catch (err) {
      addToast({
        title: 'CSV import failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleRetryJob = async (queueName: string, jobId: string) => {
    try {
      await intelligenceApi.retryJob(queueName, jobId);
      addToast({ title: 'Job queued for retry', variant: 'success' });
      void loadData();
    } catch (err) {
      addToast({
        title: 'Retry failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleAddSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supValue.trim() || !supReason.trim()) return;
    try {
      await intelligenceApi.addSuppression({
        identifierType: supType,
        identifierValue: supValue.trim(),
        reason: supReason.trim(),
      });
      setSupValue('');
      setSupReason('');
      addToast({ title: 'Added to do-not-contact list', variant: 'success' });
      void loadData();
    } catch (err) {
      addToast({
        title: 'Could not save entry',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const confirmRemoveSuppression = async () => {
    if (!removeSupId) return;
    try {
      await intelligenceApi.removeSuppression(removeSupId);
      setRemoveSupId(null);
      addToast({ title: 'Removed from do-not-contact list', variant: 'info' });
      void loadData();
    } catch (err) {
      addToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const formatDate = (iso?: string | null) => {
    if (!iso) return 'Not available';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Not available';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  const renderStatusPill = (outcome?: string, websiteStatus?: string) => {
    if (outcome === 'in_progress') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#FDECE9] text-[#C4301D]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <span>Researching</span>
        </span>
      );
    }
    if (outcome === 'completed_with_contacts') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#E5ECD9] text-[#39462D]">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Ready to contact</span>
        </span>
      );
    }
    if (websiteStatus === 'no_website_found' || websiteStatus === 'social_only') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#EBE6D8] text-[#181A17]">
          <span>Needs website</span>
        </span>
      );
    }
    if (outcome === 'failed_provider' || outcome === 'failed_extraction') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#FDECE9] text-[#C4301D]">
          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Needs retry</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#F7F5EF] text-[#52584D] border border-[#D8D2C2]">
        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Not yet researched</span>
      </span>
    );
  };

  // Unified normalized row view for Companies, Businesses, Colleges (max 5 columns)
  const activeRows =
    entityTab === 'company'
      ? companies.map((c) => ({
          _id: c._id,
          name: c.legalName,
          subline: c.state || c.cin || '',
          primaryEmail: c.primaryEmail,
          primaryPhone: c.primaryPhone,
          website: c.website,
          websiteVerified: c.websiteVerified,
          websiteStatus: c.websiteStatus,
          enrichmentOutcome: c.enrichmentOutcome,
          leadScore: c.leadScore,
        }))
      : entityTab === 'business'
      ? businesses.map((b) => ({
          _id: b._id,
          name: b.businessName,
          subline: [b.city, b.state].filter(Boolean).join(', '),
          primaryEmail: b.primaryEmail,
          primaryPhone: b.primaryPhone,
          website: b.website,
          websiteVerified: b.websiteVerified,
          websiteStatus: b.websiteStatus,
          enrichmentOutcome: b.enrichmentOutcome,
          leadScore: b.leadScore,
        }))
      : colleges.map((col) => ({
          _id: col._id,
          name: col.institutionName,
          subline: [col.district, col.state].filter(Boolean).join(', '),
          primaryEmail: col.primaryEmail,
          primaryPhone: col.primaryPhone,
          website: col.website,
          websiteVerified: col.websiteVerified,
          websiteStatus: col.websiteStatus,
          enrichmentOutcome: col.enrichmentOutcome,
          leadScore: col.leadScore,
        }));

  /* =========================================================
     MODE: LEADS (Daily Workspace — Simple, 5-Column Directory)
     ========================================================= */
  if (mode === 'leads') {
    const totalPages = Math.max(1, Math.ceil(total / 15));

    return (
      <div className="space-y-4">
        {/* Plain Status + Single Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#52584D]">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium ${
                workerHealth?.online
                  ? 'bg-[#E5ECD9] text-[#39462D]'
                  : 'bg-[#FDECE9] text-[#C4301D]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  workerHealth?.online ? 'bg-[#39462D]' : 'bg-[#E8412C]'
                }`}
              />
              <span>Data sync: {workerHealth?.online ? 'Running' : 'Paused'}</span>
            </span>
            {freshness && (
              <span>
                Dataset updated:{' '}
                {freshness.sourceUpdatedAt
                  ? formatDate(freshness.sourceUpdatedAt)
                  : freshness.sourceUpdatedLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleBatchEnrich()}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E8412C] text-[#F7F5EF] text-sm font-semibold hover:bg-[#C4301D] transition-colors"
          >
            <span>Find contacts for 10 leads</span>
          </button>
        </div>

        {/* Independent Search & Discovery */}
        <section className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h3 className="text-sm font-semibold text-[#181A17]">Optional manual web search</h3>
              <p className="text-xs text-[#52584D] mt-1">
                Secondary fallback tool. Normal discovery should run through connected provider APIs and scheduled syncs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowDiscovery((current) => !current);
                if (!showDiscovery) void loadDiscoveryCandidates();
              }}
              className="min-h-[38px] px-3 py-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs font-semibold text-[#181A17]"
            >
              {showDiscovery ? 'Close manual search' : 'Open manual search'}
            </button>
          </div>

          {showDiscovery && (
            <div className="border-t border-[#D8D2C2] p-4 space-y-3">
              <form onSubmit={handleDiscoverySubmit} className="flex flex-wrap gap-2">
                <input
                  value={discoveryQuery}
                  onChange={(event) => setDiscoveryQuery(event.target.value)}
                  maxLength={500}
                  placeholder="e.g. manufacturing companies in Pune"
                  className="flex-1 min-w-[220px] min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm text-[#181A17]"
                />
                <button
                  type="submit"
                  disabled={discoveryLoading || !discoveryQuery.trim()}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#E8412C] text-[#F7F5EF] text-sm font-semibold disabled:opacity-50"
                >
                  {discoveryLoading ? 'Searching…' : 'Search web'}
                </button>
              </form>

              {discoveryError && (
                <p role="alert" className="text-sm text-[#C4301D]">{discoveryError}</p>
              )}

              {discoveryResult && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#52584D]">
                    <span>Provider: {discoveryResult.providerUsed || 'No provider returned results'}</span>
                    <span>{discoveryResult.results.length} result(s)</span>
                    <span>{discoveryResult.durationMs} ms</span>
                  </div>
                  {discoveryResult.pickedWebsite && (
                    <div className="rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] p-3">
                      <p className="text-xs font-semibold text-[#39462D]">Best website candidate</p>
                      <a
                        href={discoveryResult.pickedWebsite.origin}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-semibold text-[#181A17] underline break-all"
                      >
                        {discoveryResult.pickedWebsite.origin}
                      </a>
                      <p className="text-xs text-[#52584D] mt-1">
                        Confidence: {Math.round(discoveryResult.pickedWebsite.confidence * 100)}%
                        {discoveryResult.pickedWebsite.verified ? ' · verified by matching evidence' : ' · requires review'}
                      </p>
                    </div>
                  )}
                  <div className="space-y-2">
                    {discoveryResult.results.map((item, index) => (
                      <article key={`${item.provider}-${item.url}-${index}`} className="rounded-lg border border-[#D8D2C2] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm font-semibold text-[#181A17] underline break-all"
                          >
                            {item.title || item.domain}
                          </a>
                          <span className="text-[11px] text-[#52584D]">{item.provider}</span>
                        </div>
                        <p className="text-xs text-[#52584D] mt-1">{item.snippet}</p>
                        <p className="text-[11px] text-[#52584D] mt-1">{item.domain}</p>
                      </article>
                    ))}
                    {discoveryResult.results.length === 0 && (
                      <p className="text-sm text-[#52584D]">No results were returned for this query.</p>
                    )}
                  </div>
                </div>
              )}

              <div className="border-t border-[#D8D2C2] pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[#181A17]">Saved discovery candidates</h4>
                    <p className="text-xs text-[#52584D]">Review evidence before importing it into CRM records.</p>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={candidateStatusFilter}
                      onChange={(event) => {
                        const status = event.target.value as typeof candidateStatusFilter;
                        setCandidateStatusFilter(status);
                        void loadDiscoveryCandidates(status);
                      }}
                      className="min-h-[36px] px-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs"
                    >
                      <option value="pending">Pending review</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                      <option value="imported">Imported</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void loadDiscoveryCandidates()}
                      disabled={candidateLoading}
                      className="min-h-[36px] px-3 rounded-lg border border-[#D8D2C2] text-xs font-semibold disabled:opacity-50"
                    >
                      {candidateLoading ? 'Loading…' : 'Refresh'}
                    </button>
                  </div>
                </div>

                {discoveryCandidates.length === 0 && !candidateLoading && (
                  <p className="text-sm text-[#52584D]">No candidates in this review state.</p>
                )}

                {discoveryCandidates.map((candidate) => (
                  <article key={candidate._id} className="rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] p-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <a href={candidate.url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[#181A17] underline break-all">
                          {candidate.title || candidate.domain}
                        </a>
                        <p className="text-[11px] text-[#52584D] mt-1">
                          {candidate.provider} · {candidate.domain} · {candidate.isPickedWebsite ? 'Best website candidate' : 'Search result'}
                          {typeof candidate.confidence === 'number' ? ` · ${Math.round(candidate.confidence * 100)}% confidence` : ''}
                        </p>
                      </div>
                      <span className="text-[11px] rounded-md bg-[#EBE6D8] px-2 py-1 text-[#52584D]">{candidate.reviewStatus}</span>
                    </div>
                    {candidate.snippet && <p className="text-xs text-[#52584D]">{candidate.snippet}</p>}

                    {candidate.reviewStatus === 'pending' && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={candidateActionId === candidate._id}
                          onClick={() => void handleReviewCandidate(candidate._id, 'approved')}
                          className="min-h-[36px] px-3 rounded-lg bg-[#E5ECD9] text-[#39462D] text-xs font-semibold disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={candidateActionId === candidate._id}
                          onClick={() => void handleReviewCandidate(candidate._id, 'rejected')}
                          className="min-h-[36px] px-3 rounded-lg border border-[#D8D2C2] text-xs font-semibold disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}

                    {candidate.reviewStatus === 'approved' && (
                      <div className="space-y-2 border-t border-[#D8D2C2] pt-2">
                        <p className="text-xs font-semibold text-[#39462D]">Import approved candidate</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={candidateImportTypes[candidate._id] || 'company'}
                            onChange={(event) => {
                              const nextType = event.target.value as IntelEntityType;
                              setCandidateImportTypes((current) => ({ ...current, [candidate._id]: nextType }));
                              setCandidateImportCategories((current) => ({ ...current, [candidate._id]: '' }));
                            }}
                            className="min-h-[38px] px-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs"
                          >
                            <option value="company">Company</option>
                            <option value="business">Business</option>
                            <option value="college">College / University</option>
                          </select>
                          <input
                            value={candidateImportNames[candidate._id] ?? candidate.title ?? ''}
                            onChange={(event) => setCandidateImportNames((current) => ({ ...current, [candidate._id]: event.target.value }))}
                            placeholder="Record name"
                            className="min-h-[38px] px-3 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs"
                          />
                        </div>
                        {(candidateImportTypes[candidate._id] || 'company') !== 'company' && (
                          <input
                            value={candidateImportCategories[candidate._id] || ''}
                            onChange={(event) => setCandidateImportCategories((current) => ({ ...current, [candidate._id]: event.target.value }))}
                            placeholder={(candidateImportTypes[candidate._id] || 'company') === 'business' ? 'Business category (required)' : 'Institution type (required)'}
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs"
                          />
                        )}
                        <button
                          type="button"
                          disabled={candidateActionId === candidate._id}
                          onClick={() => void handleImportCandidate(candidate._id, candidate.title)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#E8412C] text-[#F7F5EF] text-xs font-semibold disabled:opacity-50"
                        >
                          {candidateActionId === candidate._id ? 'Importing…' : 'Import to Intelligence Hub'}
                        </button>
                      </div>
                    )}

                    {candidate.reviewStatus === 'imported' && candidate.importedEntityId && (
                      <p className="text-xs text-[#39462D]">Imported record ID: {candidate.importedEntityId}</p>
                    )}
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Search & Filters */}
        <form
          onSubmit={handleSearchSubmit}
          className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-lg bg-[#EBE6D8]">
              {(
                [
                  { key: 'company', label: 'Companies' },
                  { key: 'business', label: 'Businesses' },
                  { key: 'college', label: 'Colleges' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setShowKpppTab(false);
                    setShowCompaniesHouseTab(false);
                    setShowSamGovTab(false);
                    setShowColoradoSosTab(false);
                    setShowTenderbTab(false);
                    setShowManualTab(false);
                    setEntityTab(item.key);
                    setPage(1);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    !showKpppTab && !showCompaniesHouseTab && !showSamGovTab && !showColoradoSosTab && !showTenderbTab && !showManualTab && entityTab === item.key
                      ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                      : 'text-[#52584D] hover:text-[#181A17]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setShowCompaniesHouseTab(false);
                  setShowSamGovTab(false);
                  setShowColoradoSosTab(false);
                  setShowTenderbTab(false);
                  setShowManualTab(false);
                  setShowKpppTab(true);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  showKpppTab
                    ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                    : 'text-[#52584D] hover:text-[#181A17]'
                }`}
              >
                KPPP
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowKpppTab(false);
                  setShowSamGovTab(false);
                  setShowColoradoSosTab(false);
                  setShowTenderbTab(false);
                  setShowManualTab(false);
                  setShowCompaniesHouseTab(true);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  showCompaniesHouseTab
                    ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                    : 'text-[#52584D] hover:text-[#181A17]'
                }`}
              >
                Companies House
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowKpppTab(false);
                  setShowCompaniesHouseTab(false);
                  setShowColoradoSosTab(false);
                  setShowTenderbTab(false);
                  setShowManualTab(false);
                  setShowSamGovTab(true);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  showSamGovTab
                    ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                    : 'text-[#52584D] hover:text-[#181A17]'
                }`}
              >
                SAM.gov
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowKpppTab(false);
                  setShowCompaniesHouseTab(false);
                  setShowSamGovTab(false);
                  setShowTenderbTab(false);
                  setShowManualTab(false);
                  setShowColoradoSosTab(true);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  showColoradoSosTab
                    ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                    : 'text-[#52584D] hover:text-[#181A17]'
                }`}
              >
                Colorado SOS
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowKpppTab(false);
                  setShowCompaniesHouseTab(false);
                  setShowSamGovTab(false);
                  setShowColoradoSosTab(false);
                  setShowManualTab(false);
                  setShowTenderbTab(true);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  showTenderbTab
                    ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                    : 'text-[#52584D] hover:text-[#181A17]'
                }`}
              >
                TenderB
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowKpppTab(false);
                  setShowCompaniesHouseTab(false);
                  setShowSamGovTab(false);
                  setShowColoradoSosTab(false);
                  setShowTenderbTab(false);
                  setShowManualTab(true);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  showManualTab
                    ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                    : 'text-[#52584D] hover:text-[#181A17]'
                }`}
              >
                Manual
              </button>
            </div>

            {!showKpppTab && !showCompaniesHouseTab && !showSamGovTab && !showColoradoSosTab && !showTenderbTab && !showManualTab && (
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
                    className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      quickFilter === f.key
                        ? 'bg-[#E5ECD9] text-[#39462D] font-semibold'
                        : 'text-[#52584D] hover:text-[#181A17]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                </div>
                <button
                  type="button"
                  disabled={exportingCsv}
                  title={`Export ${
                    entityTab === 'company'
                      ? 'companies'
                      : entityTab === 'business'
                      ? 'businesses'
                      : 'colleges'
                  } with contacts (Name & Contact) as CSV`}
                  onClick={() => void handleExportReadyEntityCsv()}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#39462D] text-[#F7F5EF] text-xs font-semibold hover:bg-[#2c3723] disabled:opacity-60 transition-colors"
                >
                  {exportingCsv ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{exportingCsv ? 'Exporting...' : 'Export CSV'}</span>
                </button>
              </div>
            )}
          </div>

          {!showKpppTab && !showCompaniesHouseTab && !showSamGovTab && !showColoradoSosTab && !showTenderbTab && !showManualTab && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[#52584D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by business name or registration number..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm text-[#181A17]"
                />
              </div>
              <input
                type="text"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                placeholder="State (e.g. Maharashtra)"
                className="w-48 min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm text-[#181A17]"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-sm font-semibold text-[#181A17] hover:bg-[#EBE6D8]"
              >
                Search
              </button>
            </div>
          )}
        </form>

        {showKpppTab ? (
          <KpppPanel />
        ) : showCompaniesHouseTab ? (
          <CompaniesHousePanel />
        ) : showSamGovTab ? (
          <SamGovPanel />
        ) : showColoradoSosTab ? (
          <ColoradoSosPanel />
        ) : showTenderbTab ? (
          <TenderbPanel />
        ) : showManualTab ? (
          <ManualLeadsPanel />
        ) : (
          <>

        {/* Error State */}
        {apiError && (
          <div className="p-4 rounded-xl bg-[#FDECE9] border border-[#E8412C]/40 flex flex-wrap items-center justify-between gap-3 text-sm text-[#181A17]">
            <div>
              <p className="font-semibold text-[#C4301D]">Could not load leads</p>
              <p className="text-xs text-[#52584D] mt-0.5">
                {apiError} Check that the backend server is running and try again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#E8412C]/40 bg-[#FCFBF8] text-xs font-semibold text-[#C4301D]"
            >
              Try again
            </button>
          </div>
        )}

        {/* Skeleton Loading */}
        {loading && activeRows.length === 0 ? (
          <div className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-4 space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-12 rounded-lg bg-[#EBE6D8]/60 animate-pulse" />
            ))}
          </div>
        ) : activeRows.length === 0 ? (
          <div className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]">
            <EmptyState
              icon={Building2}
              title="No matching leads found"
              description="Try clearing your search filters, or import new data in Settings > Data Sources."
              actionLabel="Reset filters"
              onAction={() => {
                setQuery('');
                setStateFilter('');
                setQuickFilter('all');
                setPage(1);
              }}
            />
          </div>
        ) : (
          <>
            {/* Top Pagination Summary */}
            <div className="flex items-center justify-between text-xs text-[#52584D]">
              <span>
                Showing page <strong className="text-[#181A17]">{page}</strong> of{' '}
                <strong className="text-[#181A17]">{totalPages}</strong> ({total.toLocaleString()} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] font-medium text-[#181A17] disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] font-medium text-[#181A17] disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>

            {/* Desktop 5-Column Table */}
            <div className="hidden md:block rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F7F5EF] border-b border-[#D8D2C2] text-xs font-semibold text-[#52584D]">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Score</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D2C2]">
                  {activeRows.map((row) => {
                    const hasContact = Boolean(row.primaryEmail || row.primaryPhone);
                    const isRunning = row.enrichmentOutcome === 'in_progress';
                    return (
                      <tr
                        key={row._id}
                        onClick={() => setLeadTarget({ type: entityTab, id: row._id })}
                        className="hover:bg-[#F7F5EF] cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#181A17]">{row.name}</p>
                          <p className="text-xs text-[#52584D] mt-0.5 flex items-center gap-1.5">
                            {row.subline && <span>{row.subline}</span>}
                            {row.website && (
                              <span className="inline-flex items-center gap-1 text-[#39462D]">
                                · {row.website.replace(/^https?:\/\//, '')}
                                {row.websiteVerified && (
                                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </span>
                            )}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          {hasContact || row.website ? (
                            <div className="space-y-0.5 text-xs">
                              {row.primaryEmail && (
                                <p className="text-[#181A17] font-medium">{row.primaryEmail}</p>
                              )}
                              {row.primaryPhone && (
                                <p className="font-mono text-[#52584D]">{row.primaryPhone}</p>
                              )}
                              {row.website && (
                                <a
                                  href={/^https?:\/\//i.test(row.website) ? row.website : `https://${row.website}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-block text-[#39462D] hover:underline break-all"
                                >
                                  {row.website.replace(/^https?:\/\//i, '')}
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-[#52584D]">No contact yet</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {renderStatusPill(row.enrichmentOutcome, row.websiteStatus)}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-[#181A17] tabular-nums">
                          {row.leadScore}/100
                        </td>
                        <td
                          className="py-3.5 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title={row.primaryEmail ? `Send email to ${row.primaryEmail}` : `Compose email for ${row.name}`}
                              onClick={() =>
                                setComposeTarget({
                                  to: row.primaryEmail || undefined,
                                  orgName: row.name,
                                  bannerRegion: 'india',
                                })
                              }
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-[#181A17] hover:bg-[#E5ECD9]"
                            >
                              <Mail className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isRunning}
                              onClick={() => void handleEnrichSingle(row._id, row.name)}
                              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17] hover:bg-[#E5ECD9] disabled:opacity-60 whitespace-nowrap"
                            >
                              {isRunning
                                ? 'Searching...'
                                : hasContact
                                ? 'Refresh'
                                : 'Get contacts'}
                            </button>
                            <button
                              type="button"
                              aria-label={`Open details for ${row.name}`}
                              onClick={() => setLeadTarget({ type: entityTab, id: row._id })}
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-[#52584D] hover:bg-[#EBE6D8]"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (< 768px) */}
            <div className="md:hidden space-y-3">
              {activeRows.map((row) => {
                const hasContact = Boolean(row.primaryEmail || row.primaryPhone);
                const isRunning = row.enrichmentOutcome === 'in_progress';
                return (
                  <div
                    key={row._id}
                    onClick={() => setLeadTarget({ type: entityTab, id: row._id })}
                    className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#181A17]">{row.name}</p>
                        {row.subline && (
                          <p className="text-xs text-[#52584D] mt-0.5">{row.subline}</p>
                        )}
                      </div>
                      <span className="font-mono text-xs font-bold text-[#181A17] tabular-nums">
                        {row.leadScore}/100
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      {renderStatusPill(row.enrichmentOutcome, row.websiteStatus)}
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleEnrichSingle(row._id, row.name);
                        }}
                        className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs font-semibold text-[#181A17]"
                      >
                        {isRunning ? 'Searching...' : hasContact ? 'Refresh' : 'Get contacts'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            <PaginationBar
              page={page}
              totalPages={totalPages}
              total={total}
              onPageChange={setPage}
            />
          </>
        )}

        <LeadDetailModal
          open={Boolean(leadTarget)}
          entityType={leadTarget?.type || 'company'}
          entityId={leadTarget?.id || null}
          onClose={() => setLeadTarget(null)}
          onUpdated={() => void loadData()}
        />
        <LeadComposeEmailModal
          target={composeTarget}
          onClose={() => setComposeTarget(null)}
        />
          </>
        )}
      </div>
    );
  }

  /* =========================================================
     MODE: REPORTS (Leads > Reports)
     ========================================================= */
  if (mode === 'reports') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-6 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-4">
          <h3 className="font-display text-lg font-bold text-[#181A17]">
            Research &amp; contact coverage
          </h3>
          {analytics ? (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-lg bg-[#E5ECD9]">
                  <p className="text-xs font-medium text-[#39462D]">Leads researched</p>
                  <p className="font-display text-2xl font-bold text-[#181A17] tabular-nums mt-1">
                    {analytics.rates.enrichmentRatePct}%
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]">
                  <p className="text-xs font-medium text-[#52584D]">Verified emails</p>
                  <p className="font-display text-2xl font-bold text-[#181A17] tabular-nums mt-1">
                    {analytics.rates.contactVerificationRatePct}%
                  </p>
                </div>
              </div>

              {analytics.contactQuality && (
                <div className="p-4 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] space-y-2">
                  <p className="text-xs font-semibold text-[#52584D]">Contacts discovered</p>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <span>Total saved: {analytics.contactQuality.totalContacts}</span>
                    <span>Verified emails: {analytics.contactQuality.verifiedEmails}</span>
                    <span>Phone numbers: {analytics.contactQuality.phoneContacts}</span>
                    <span>Rejected: {analytics.contactQuality.invalidContacts}</span>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#52584D]">Top states</p>
                {analytics.byState.slice(0, 6).map((row) => (
                  <div key={row.state} className="flex justify-between text-sm">
                    <span className="text-[#181A17]">{row.state}</span>
                    <span className="font-mono text-[#52584D] tabular-nums">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#52584D]">No report data available yet.</p>
          )}
        </section>

        <section className="p-6 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-4">
          <div className="flex items-center gap-2">
            <ShieldBan className="w-4 h-4 text-[#C4301D]" aria-hidden="true" />
            <h3 className="font-display text-lg font-bold text-[#181A17]">Do-not-contact list</h3>
          </div>
          <p className="text-xs text-[#52584D]">
            Emails, phone numbers, or domains added here are never contacted or researched again.
          </p>

          <form onSubmit={handleAddSuppression} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={supType}
              onChange={(e) =>
                setSupType(e.target.value as 'email' | 'phone' | 'domain' | 'entity')
              }
              className="min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm"
            >
              <option value="email">Email</option>
              <option value="phone">Phone</option>
              <option value="domain">Domain</option>
              <option value="entity">Lead ID</option>
            </select>
            <input
              type="text"
              required
              value={supValue}
              onChange={(e) => setSupValue(e.target.value)}
              placeholder="Value to block"
              className="min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm"
            />
            <input
              type="text"
              required
              value={supReason}
              onChange={(e) => setSupReason(e.target.value)}
              placeholder="Reason (e.g. Opt-out)"
              className="min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm"
            />
            <button
              type="submit"
              className="sm:col-span-3 min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-sm font-semibold text-[#181A17] hover:bg-[#EBE6D8]"
            >
              Add to do-not-contact list
            </button>
          </form>

          <div className="divide-y divide-[#D8D2C2] max-h-64 overflow-y-auto">
            {suppression.length === 0 ? (
              <p className="text-sm text-[#52584D] py-3">No blocked contacts yet.</p>
            ) : (
              suppression.slice(0, 7).map((s) => (
                <div key={s._id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <p className="font-medium text-[#181A17]">
                      {s.identifierType}: {s.identifierValue}
                    </p>
                    <p className="text-xs text-[#52584D]">{s.reason}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${s.identifierValue}`}
                    onClick={() => setRemoveSupId(s._id)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#C4301D] hover:bg-[#FDECE9]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <ConfirmDialog
          open={Boolean(removeSupId)}
          title="Remove from do-not-contact list?"
          description="This contact may be researched again in future syncs."
          confirmLabel="Remove"
          destructive
          onConfirm={() => void confirmRemoveSuppression()}
          onClose={() => setRemoveSupId(null)}
        />
      </div>
    );
  }

  /* =========================================================
     MODE: ADMIN (Settings > Data Sources & Advanced Diagnostics)
     ========================================================= */
  return (
    <div className="space-y-6">
      {/* Plain Status + Check Now + Collapsible Advanced */}
      <div className="p-5 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                  workerHealth?.online
                    ? 'bg-[#E5ECD9] text-[#39462D]'
                    : 'bg-[#FDECE9] text-[#C4301D]'
                }`}
              >
                Data sync: {workerHealth?.online ? 'Running' : 'Offline'}
              </span>
              {automationStatus && (
                <span className="text-xs text-[#52584D]">
                  Auto-research: {automationStatus.config.automationEnabled ? 'On' : 'Paused'}
                </span>
              )}
            </div>
            <p className="text-xs text-[#52584D]">
              {freshness
                ? `Government dataset updated: ${
                    freshness.sourceUpdatedAt
                      ? formatDate(freshness.sourceUpdatedAt)
                      : freshness.sourceUpdatedLabel
                  } · Last checked: ${formatDate(freshness.lastCheckedAt)}`
                : 'Manage MCA, CSV imports, and automated research settings.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCheckNewDataNow()}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#E8412C] text-[#F7F5EF] text-sm font-semibold hover:bg-[#C4301D]"
            >
              Check for new data now
            </button>
            {automationStatus && (
              <button
                type="button"
                disabled={togglingAuto}
                onClick={() => void handleToggleAutomation()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-sm font-medium text-[#181A17] hover:bg-[#EBE6D8]"
              >
                {automationStatus.config.automationEnabled ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>Pause auto-research</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>Enable auto-research</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Technical Details */}
        <div className="border-t border-[#D8D2C2] pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52584D] hover:text-[#181A17]"
          >
            {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>{showAdvanced ? 'Hide advanced details' : 'Show advanced system status'}</span>
          </button>

          {showAdvanced && (
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]">
                <p className="text-[#52584D]">Worker PID / TTL</p>
                <p className="font-mono font-semibold text-[#181A17] mt-0.5">
                  {workerHealth?.pid ?? '—'} · {workerHealth?.ttlSeconds ?? 0}s
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]">
                <p className="text-[#52584D]">Queue Wait / Active</p>
                <p className="font-mono font-semibold text-[#181A17] mt-0.5">
                  {totalWaiting} / {totalActive}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]">
                <p className="text-[#52584D]">Daily / Monthly credits</p>
                <p className="font-mono font-semibold text-[#181A17] mt-0.5">
                  {automationStatus
                    ? `${automationStatus.budget.dailyUsedEstimate}/${automationStatus.budget.dailyBudget} · ${
                        automationStatus.tavilyUsage?.available
                          ? `${automationStatus.tavilyUsage.planCreditsUsed}/${automationStatus.tavilyUsage.planCreditsLimit}`
                          : `${automationStatus.budget.monthlyUsedEstimate}/${automationStatus.budget.monthlyBudget}`
                      }`
                    : '—'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]">
                <p className="text-[#52584D]">Problems today</p>
                <p className="font-mono font-semibold text-[#181A17] mt-0.5">
                  {automationStatus?.budget.providerErrorsToday ?? 0}
                </p>
              </div>
              {automationStatus?.searchProviders && (
                <div className="col-span-2 sm:col-span-4 p-3 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] space-y-2">
                  <p className="font-semibold text-[#181A17]">
                    Search providers (Exa → Brave → Serper → Tavily fallback)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {automationStatus.searchProviders.map((sp) => {
                      const ph = automationStatus.providerHealth?.find(
                        (h) => h.provider === sp.provider
                      );
                      const statusLabel = ph?.quotaExhausted
                        ? 'Quota Exhausted'
                        : ph && !ph.enabled
                        ? ph.disabledReason || 'Disabled'
                        : sp.configured
                        ? 'Ready'
                        : 'No key';
                      return (
                        <div
                          key={sp.provider}
                          className="p-2 rounded bg-[#FCFBF8] border border-[#D8D2C2]"
                        >
                          <p className="font-semibold capitalize text-[#181A17]">
                            {sp.provider}{' '}
                            <span
                              className={`font-normal ${
                                ph?.quotaExhausted
                                  ? 'text-[#C4301D]'
                                  : 'text-[#52584D]'
                              }`}
                            >
                              ({statusLabel})
                            </span>
                          </p>
                          <p className="font-mono text-[#52584D] mt-0.5">
                            Req: {sp.requestsToday} · {sp.avgLatencyMs}ms
                          </p>
                          {ph?.lastError && (
                            <p className="text-[11px] text-[#C4301D] truncate mt-0.5" title={ph.lastError}>
                              {ph.lastError}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Admin Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-lg bg-[#EBE6D8]">
          {(
            [
              { key: 'sources', label: 'Data sources' },
              { key: 'states', label: `States (${statesWithDataCount})` },
              { key: 'jobs', label: 'Sync history' },
            ] as const
          ).map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setAdminSection(s.key)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-medium ${
                adminSection === s.key
                  ? 'bg-[#FCFBF8] text-[#181A17] font-semibold'
                  : 'text-[#52584D] hover:text-[#181A17]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefreshSourceMetadata()}
            disabled={refreshingMeta}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingMeta ? 'animate-spin' : ''}`} />
            <span>Check dataset update</span>
          </button>
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>
        </div>
      </div>

      {adminSection === 'sources' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sources.map((src) => (
            <div
              key={src._id}
              className="p-5 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#181A17]">{src.name}</p>
                  <p className="text-xs text-[#52584D] mt-0.5">
                    Records imported: {src.totalRecordsImported.toLocaleString()} · Status:{' '}
                    {src.configurationStatus || 'configured'}
                  </p>
                  {src.cadenceNote && (
                    <p className="text-xs text-[#52584D] mt-2 leading-relaxed">{src.cadenceNote}</p>
                  )}
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-[#52584D]">
                    <span>Last successful: {src.lastSuccessfulSyncAt ? formatDate(src.lastSuccessfulSyncAt) : 'Never'}</span>
                    <span>Last attempted: {src.lastAttemptedSyncAt ? formatDate(src.lastAttemptedSyncAt) : 'Never'}</span>
                    <span>Next scheduled: {src.nextScheduledSyncAt ? formatDate(src.nextScheduledSyncAt) : 'Not scheduled'}</span>
                    <span>Consecutive failures: {src.consecutiveFailures}</span>
                  </div>
                  {src.lastError && (
                    <p className="mt-2 text-xs text-[#C4301D]">Latest error: {src.lastError}</p>
                  )}
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                    src.isEnabled ? 'bg-[#E5ECD9] text-[#39462D]' : 'bg-[#EBE6D8] text-[#52584D]'
                  }`}
                >
                  {src.isEnabled ? 'Active' : 'Paused'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleSource(src.code)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#F7F5EF] text-xs font-semibold text-[#181A17]"
                >
                  {src.isEnabled ? 'Pause' : 'Enable'}
                </button>
                {src.isEnabled && src.category !== 'enrichment' && src.configurationStatus === 'configured' && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleSyncSource(
                        src.code,
                        src.code === 'data_gov_mca' ? 'ALL_INDIA' : undefined
                      )
                    }
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17] hover:bg-[#E5ECD9]"
                  >
                    Sync now
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {adminSection === 'states' && (
        <div className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F7F5EF] border-b border-[#D8D2C2] text-xs font-semibold text-[#52584D]">
                <th className="py-3 px-4">State / UT</th>
                <th className="py-3 px-4">Saved records</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8D2C2]">
              {statesCoverage.map((st) => (
                <tr key={st.code}>
                  <td className="py-3 px-4 font-medium text-[#181A17]">{st.displayName}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{st.dbCount}</td>
                  <td className="py-3 px-4 text-xs text-[#52584D]">{st.syncStatus}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => void handleSyncSource('data_gov_mca', st.code)}
                      className="min-h-[36px] px-3 py-1 rounded-lg border border-[#D8D2C2] text-xs font-semibold text-[#181A17]"
                    >
                      Sync state
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adminSection === 'jobs' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {queues.map((q) => (
              <div
                key={q.name}
                className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-2 text-xs"
              >
                <div className="flex justify-between font-semibold text-[#181A17]">
                  <span>{q.name}</span>
                  <span className="font-mono">
                    Wait: {q.counts.waiting ?? 0} · Active: {q.counts.active ?? 0} · Failed:{' '}
                    {q.counts.failed ?? 0}
                  </span>
                </div>
                {q.failedSamples.slice(0, 2).map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#FDECE9]"
                  >
                    <span className="truncate text-[#C4301D]">{f.failedReason}</span>
                    <button
                      type="button"
                      onClick={() => void handleRetryJob(q.name, f.id)}
                      className="px-2.5 py-1 rounded bg-[#FCFBF8] border border-[#D8D2C2] font-semibold text-[#181A17] shrink-0"
                    >
                      Retry
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F5EF] border-b border-[#D8D2C2] font-semibold text-[#52584D]">
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Added / Updated</th>
                  <th className="py-2.5 px-4">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8D2C2]">
                {jobHistory.slice(0, 10).map((j) => (
                  <tr key={j._id}>
                    <td className="py-2.5 px-4 font-medium text-[#181A17]">{j.sourceCode}</td>
                    <td className="py-2.5 px-4">{j.status}</td>
                    <td className="py-2.5 px-4 font-mono">
                      +{j.counts.added} / ~{j.counts.updated}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#52584D]">
                      {formatDate(j.startedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      <Modal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Import CSV dataset"
        subtitle="Upload permitted CSV rows for companies, businesses, or colleges."
      >
        <form onSubmit={handleCsvImport} className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={csvEntityType}
              onChange={(e) => setCsvEntityType(e.target.value as IntelEntityType)}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
            >
              <option value="company">Companies</option>
              <option value="business">Businesses</option>
              <option value="college">Colleges</option>
            </select>
            <input
              type="text"
              value={csvSource}
              onChange={(e) => setCsvSource(e.target.value)}
              placeholder="Source name (e.g. aishe)"
              className="min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
            />
          </div>
          <textarea
            rows={6}
            required
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV content with headers..."
            className="w-full p-3 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] font-mono text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCsvOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D2C2] text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#E8412C] text-[#F7F5EF] text-sm font-semibold"
            >
              Import rows
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
