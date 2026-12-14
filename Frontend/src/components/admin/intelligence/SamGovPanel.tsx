import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  MoreHorizontal,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { samGovApi, type SamGovRecord } from '../../../services/samGovApi';
import { useToast } from '../../ui/ToastContext';
import { EmptyState } from '../../ui/EmptyState';
import {
  LeadComposeEmailModal,
  type LeadComposeTarget,
} from './LeadComposeEmailModal';

export function SamGovPanel() {
  const { addToast } = useToast();
  const [composeTarget, setComposeTarget] = useState<LeadComposeTarget | null>(null);

  const [items, setItems] = useState<SamGovRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const [query, setQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [quickFilter, setQuickFilter] = useState<
    'all' | 'needs_website' | 'ready' | 'pending'
  >('all');

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [batchEnriching, setBatchEnriching] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [enrichingId, setEnrichingId] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [selected, setSelected] = useState<SamGovRecord | null>(null);
  const [detailStage, setDetailStage] = useState('new');
  const [detailNotes, setDetailNotes] = useState('');
  const [savingDetail, setSavingDetail] = useState(false);

  const loadRecords = async (autoSyncIfEmpty = false) => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await samGovApi.list({
        q: query || undefined,
        location: locationFilter || undefined,
        quickFilter,
        page,
        pageSize,
      });
      if (
        autoSyncIfEmpty &&
        res.pagination.total === 0 &&
        !query &&
        !locationFilter &&
        quickFilter === 'all'
      ) {
        setSyncing(true);
        try {
          await samGovApi.syncLive({ pages: 5 });
          const afterSync = await samGovApi.list({
            page: 1,
            pageSize,
            quickFilter: 'all',
          });
          setItems(afterSync.items);
          setTotal(afterSync.pagination.total);
          return;
        } finally {
          setSyncing(false);
        }
      }
      setItems(res.items);
      setTotal(res.pagination.total);
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Unable to load SAM.gov records.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRecords(page === 1 && !query && !locationFilter && quickFilter === 'all');
  }, [page, quickFilter]);

  useEffect(() => {
    if (selected) return;
    const timer = window.setInterval(() => {
      void samGovApi
        .list({
          q: query || undefined,
          location: locationFilter || undefined,
          quickFilter,
          page,
          pageSize,
        })
        .then((res) => {
          setItems(res.items);
          setTotal(res.pagination.total);
        })
        .catch(() => undefined);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [page, quickFilter, query, locationFilter, selected]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void loadRecords(false);
  };

  const handleSyncLive = async () => {
    setSyncing(true);
    try {
      const res = await samGovApi.syncLive({
        pages: 5,
        q: query || undefined,
        state: locationFilter.length === 2 ? locationFilter : undefined,
      });
      addToast({
        title: 'SAM.gov synced',
        description: `Fetched ${res.fetched} US entities (${res.added} added, ${res.updated} updated).`,
        variant: 'success',
      });
      setPage(1);
      await loadRecords(false);
    } catch (err) {
      addToast({
        title: 'Sync failed',
        description: err instanceof Error ? err.message : 'Unable to sync SAM.gov.',
        variant: 'error',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleBatchEnrich = async () => {
    setBatchEnriching(true);
    try {
      const res = await samGovApi.enrichBatch(10);
      addToast({
        title: 'Contact enrichment complete',
        description: `Processed ${res.processed} businesses; found contacts for ${res.enriched}.`,
        variant: 'success',
      });
      await loadRecords(false);
    } catch (err) {
      addToast({
        title: 'Batch search failed',
        description: err instanceof Error ? err.message : 'Unable to enrich contacts.',
        variant: 'error',
      });
    } finally {
      setBatchEnriching(false);
    }
  };

  const handleEnrichSingle = async (row: SamGovRecord) => {
    setEnrichingId(row._id);
    try {
      const res = await samGovApi.enrichSingle(row._id);
      setItems((prev) => prev.map((item) => (item._id === row._id ? res.entity : item)));
      if (selected?._id === row._id) {
        setSelected(res.entity);
      }
      addToast({
        title: res.entity.contactEmail ? 'Contact found' : 'Lookup complete',
        description: res.entity.contactEmail
          ? `Found ${res.entity.contactEmail} for ${row.legalBusinessName}.`
          : `No public email found for ${row.legalBusinessName}.`,
        variant: res.entity.contactEmail ? 'success' : 'info',
      });
    } catch (err) {
      addToast({
        title: 'Lookup failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setEnrichingId(null);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const csvText = await samGovApi.exportCsv({
        q: query || undefined,
        location: locationFilter || undefined,
      });
      const rowCount = Math.max(0, csvText.trim().split('\n').length - 1);
      if (rowCount === 0) {
        addToast({
          title: 'No businesses with contacts to export',
          description: 'No matching SAM.gov businesses have saved contact details yet.',
          variant: 'error',
        });
        return;
      }
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sam-gov-contacts-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      addToast({
        title: 'CSV exported',
        description: `Downloaded ${rowCount} business contact(s).`,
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

  const openDetailModal = (row: SamGovRecord) => {
    setSelected(row);
    setDetailStage(row.crmStage || 'new');
    setDetailNotes(row.notes || '');
  };

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSavingDetail(true);
    try {
      const res = await samGovApi.updateLead(selected._id, {
        crmStage: detailStage,
        notes: detailNotes,
      });
      setItems((prev) => prev.map((i) => (i._id === selected._id ? res.entity : i)));
      setSelected(res.entity);
      addToast({ title: 'Saved lead updates', variant: 'success' });
    } catch (err) {
      addToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save.',
        variant: 'error',
      });
    } finally {
      setSavingDetail(false);
    }
  };

  const renderStatusPill = (outcome?: string, websiteStatus?: string) => {
    if (outcome === 'in_progress') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#EBE6D8] text-[#181A17]">
          <Loader2 className="w-3 h-3 animate-spin" />
          <span>Searching</span>
        </span>
      );
    }
    if (outcome === 'completed_with_contacts') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#E5ECD9] text-[#39462D]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Ready to contact</span>
        </span>
      );
    }
    if (outcome === 'completed_website_only' || websiteStatus === 'website_active') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#EBE6D8] text-[#181A17]">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#39462D]" />
          <span>Website found</span>
        </span>
      );
    }
    if (outcome === 'completed_no_contacts') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#EBE6D8] text-[#52584D]">
          <span>No contact found</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#F7F5EF] border border-[#D8D2C2] text-[#52584D]">
        <Clock className="w-3 h-3" />
        <span>Not yet researched</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Quick Filters & Actions */}
      <form
        onSubmit={handleSearchSubmit}
        className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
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
              title="Export SAM.gov businesses with contacts (Name & Contact) as CSV"
              onClick={() => void handleExportCsv()}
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncLive()}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17] hover:bg-[#EBE6D8] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Live'}</span>
            </button>
            <button
              type="button"
              disabled={batchEnriching}
              onClick={() => void handleBatchEnrich()}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E8412C] text-[#F7F5EF] text-xs font-semibold hover:bg-[#C4301D] disabled:opacity-60 transition-colors"
            >
              {batchEnriching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Find contacts for 10 leads</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#52584D] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by US business name or UEI..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm text-[#181A17]"
            />
          </div>
          <input
            type="text"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            placeholder="State or City (e.g. NY, Buffalo)"
            className="w-52 min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm text-[#181A17]"
          />
          <button
            type="submit"
            className="min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-sm font-semibold text-[#181A17] hover:bg-[#EBE6D8]"
          >
            Search
          </button>
        </div>
      </form>

      {apiError && (
        <div className="p-4 rounded-xl bg-[#FDECE9] border border-[#E8412C]/40 flex flex-wrap items-center justify-between gap-3 text-sm text-[#181A17]">
          <div>
            <p className="font-semibold text-[#C4301D]">Could not load SAM.gov data</p>
            <p className="text-xs text-[#52584D] mt-0.5">{apiError}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadRecords(false)}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#E8412C]/40 bg-[#FCFBF8] text-xs font-semibold text-[#C4301D]"
          >
            Try again
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-4 space-y-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-12 rounded-lg bg-[#EBE6D8]/60 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]">
          <EmptyState
            icon={Building2}
            title="No matching SAM.gov leads found"
            description="Click Sync Live to pull fresh US businesses from SAM.gov, or adjust your filters."
            actionLabel="Sync Live Now"
            onAction={() => void handleSyncLive()}
          />
        </div>
      ) : (
        <>
          {/* Desktop 5-Column Table — exact same structure as Companies & Companies House */}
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
                {items.map((row) => {
                  const hasContact = Boolean(row.contactEmail || row.contactPhone);
                  const isRunning =
                    enrichingId === row._id || row.enrichmentOutcome === 'in_progress';
                  const locationText = [row.city, row.stateOrProvince]
                    .filter(Boolean)
                    .join(', ');
                  const subline = [row.ueiSAM, locationText].filter(Boolean).join(' · ');

                  return (
                    <tr
                      key={row._id}
                      onClick={() => openDetailModal(row)}
                      className="hover:bg-[#F7F5EF] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#181A17]">
                          {row.legalBusinessName}
                        </p>
                        <p className="text-xs text-[#52584D] mt-0.5 flex items-center gap-1.5">
                          {subline && <span>{subline}</span>}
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
                            {row.contactEmail && (
                              <p className="text-[#181A17] font-medium">{row.contactEmail}</p>
                            )}
                            {row.contactPhone && (
                              <p className="font-mono text-[#52584D]">{row.contactPhone}</p>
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
                        ) : row.pocName ? (
                          <span className="text-xs text-[#52584D]">POC: {row.pocName}</span>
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
                            title={row.contactEmail ? `Send email to ${row.contactEmail}` : `Compose email for ${row.legalBusinessName}`}
                            onClick={() =>
                              setComposeTarget({
                                to: row.contactEmail || undefined,
                                contactName: row.pocName || undefined,
                                orgName: row.legalBusinessName,
                              })
                            }
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-[#181A17] hover:bg-[#E5ECD9]"
                          >
                            <Mail className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isRunning}
                            onClick={() => void handleEnrichSingle(row)}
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
                            aria-label={`Open details for ${row.legalBusinessName}`}
                            onClick={() => openDetailModal(row)}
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

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {items.map((row) => {
              const hasContact = Boolean(row.contactEmail || row.contactPhone);
              const isRunning =
                enrichingId === row._id || row.enrichmentOutcome === 'in_progress';
              return (
                <div
                  key={row._id}
                  onClick={() => openDetailModal(row)}
                  className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#181A17]">
                        {row.legalBusinessName}
                      </p>
                      <p className="text-xs text-[#52584D] mt-0.5">
                        {[row.ueiSAM, row.city, row.stateOrProvince]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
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
                        void handleEnrichSingle(row);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17]"
                    >
                      {isRunning ? 'Searching...' : hasContact ? 'Refresh' : 'Get contacts'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Pagination */}
          <div className="flex items-center justify-between text-xs text-[#52584D]">
            <span>
              Showing page <strong className="text-[#181A17]">{page}</strong> of{' '}
              <strong className="text-[#181A17]">{totalPages}</strong> ({total.toLocaleString()}{' '}
              total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] font-medium text-[#181A17] disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] font-medium text-[#181A17] disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#181A17]">
                  {selected.legalBusinessName}
                </h3>
                <p className="text-xs text-[#52584D] mt-0.5">
                  UEI: {selected.ueiSAM}
                  {selected.cageCode ? ` · CAGE: ${selected.cageCode}` : ''} · Status:{' '}
                  {selected.registrationStatus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg text-[#52584D] hover:bg-[#EBE6D8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F7F5EF] p-3.5 rounded-lg border border-[#D8D2C2]">
              <div>
                <p className="text-[#52584D]">Physical Address</p>
                <p className="font-medium text-[#181A17] mt-0.5">
                  {selected.physicalAddress || 'Not provided'}
                </p>
              </div>
              <div>
                <p className="text-[#52584D]">Point of Contact</p>
                <p className="font-medium text-[#181A17] mt-0.5">
                  {selected.pocName || 'Not provided'}
                  {selected.pocTitle ? ` (${selected.pocTitle})` : ''}
                </p>
              </div>
              <div>
                <p className="text-[#52584D]">Email</p>
                <p className="font-medium text-[#181A17] mt-0.5">
                  {selected.contactEmail || 'Not found'}
                </p>
              </div>
              <div>
                <p className="text-[#52584D]">Website</p>
                <p className="font-medium text-[#181A17] mt-0.5">
                  {selected.website || 'Not found'}
                </p>
              </div>
            </div>

            {selected.sourceUrl && (
              <a
                href={selected.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#39462D] hover:underline"
              >
                <span>View on SAM.gov</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <form onSubmit={handleSaveDetail} className="space-y-3 border-t border-[#D8D2C2] pt-3">
              <div>
                <label className="block text-xs font-semibold text-[#52584D] mb-1">
                  CRM Stage
                </label>
                <select
                  value={detailStage}
                  onChange={(e) => setDetailStage(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-xs text-[#181A17]"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="qualified">Qualified</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#52584D] mb-1">
                  Internal Notes
                </label>
                <textarea
                  rows={3}
                  value={detailNotes}
                  onChange={(e) => setDetailNotes(e.target.value)}
                  placeholder="Add outreach notes..."
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-xs text-[#181A17]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingDetail}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#39462D] text-[#F7F5EF] text-xs font-semibold disabled:opacity-60"
                >
                  {savingDetail ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <LeadComposeEmailModal
        target={composeTarget}
        onClose={() => setComposeTarget(null)}
      />
    </div>
  );
}
