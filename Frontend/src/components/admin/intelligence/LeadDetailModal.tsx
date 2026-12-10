import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Globe,
  Loader2,
  Mail,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { Modal } from '../../ui/Modal';
import { useToast } from '../../ui/ToastContext';
import {
  intelligenceApi,
  type IntelEntityType,
} from '../../../services/intelligenceApi';

interface LeadDetailModalProps {
  open: boolean;
  entityType: IntelEntityType;
  entityId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

const OUTCOME_LABELS: Record<string, string> = {
  completed_with_contacts: 'Contacts found',
  completed_website_only: 'Website found, no public contacts',
  completed_no_contacts: 'No public contacts found',
  in_progress: 'Researching now',
  failed_provider: 'Needs retry',
  failed_extraction: 'Needs retry',
  pending: 'Not yet researched',
};

export const LeadDetailModal: React.FC<LeadDetailModalProps> = ({
  open,
  entityType,
  entityId,
  onClose,
  onUpdated,
}) => {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [detail, setDetail] = useState<Awaited<
    ReturnType<typeof intelligenceApi.getLeadDetail>
  > | null>(null);

  const loadDetail = async () => {
    if (!entityId) return;
    setLoading(true);
    try {
      const data = await intelligenceApi.getLeadDetail(entityType, entityId);
      setDetail(data);
    } catch (err) {
      addToast({
        title: 'Could not load lead details',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && entityId) {
      void loadDetail();
    } else {
      setDetail(null);
    }
  }, [open, entityId, entityType]);

  useEffect(() => {
    if (!open || !entityId || detail?.entity.enrichmentOutcome !== 'in_progress') {
      return;
    }
    const timer = window.setInterval(() => {
      void loadDetail().then(() => onUpdated());
    }, 4000);
    return () => window.clearInterval(timer);
  }, [open, entityId, detail?.entity.enrichmentOutcome]);

  const handleStageChange = async (newStage: string) => {
    if (!entityId) return;
    try {
      await intelligenceApi.updateLeadStage(entityType, entityId, newStage);
      addToast({ title: `Stage updated to ${newStage}`, variant: 'success' });
      await loadDetail();
      onUpdated();
    } catch (err) {
      addToast({
        title: 'Could not update stage',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleEnrich = async () => {
    if (!entityId) return;
    setEnriching(true);
    try {
      const res = await intelligenceApi.triggerEnrichment(entityType, entityId, true);
      addToast({
        title: res.queued === false ? 'Already up to date' : 'Searching for website & contacts',
        description:
          res.queued === false
            ? 'This lead is already queued or running.'
            : 'Details will update automatically when finished.',
        variant: 'success',
      });
      await loadDetail();
      onUpdated();
    } catch (err) {
      addToast({
        title: 'Could not start search',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setEnriching(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityId || !noteText.trim()) return;
    try {
      await intelligenceApi.addLeadActivity(entityType, entityId, {
        activityType: 'note',
        summary: noteText.trim(),
      });
      setNoteText('');
      await loadDetail();
    } catch (err) {
      addToast({
        title: 'Could not save note',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const titleName =
    detail?.entity &&
    ('legalName' in detail.entity
      ? detail.entity.legalName
      : 'businessName' in detail.entity
      ? detail.entity.businessName
      : detail.entity.institutionName);

  const companyMeta =
    detail?.entity && 'cin' in detail.entity
      ? [detail.entity.cin || detail.entity.llpin, detail.entity.state].filter(Boolean).join(' · ')
      : detail?.entity.state || undefined;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={titleName || 'Lead details'}
      subtitle={
        detail
          ? `${companyMeta ? `${companyMeta} · ` : ''}Lead score: ${detail.entity.leadScore}/100`
          : undefined
      }
      maxWidthClass="max-w-3xl"
    >
      {loading || !detail ? (
        <div className="py-12 flex items-center justify-center text-sm text-[#52584D] gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#E8412C]" />
          <span>Loading lead details...</span>
        </div>
      ) : (
        <div className="space-y-5 text-sm">
          {/* Top Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2]">
            <div className="flex items-center gap-3">
              <label htmlFor="lead-stage-select" className="text-xs font-semibold text-[#52584D]">
                Stage
              </label>
              <select
                id="lead-stage-select"
                value={detail.entity.crmStage}
                onChange={(e) => void handleStageChange(e.target.value)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#FCFBF8] border border-[#D8D2C2] text-sm font-medium text-[#181A17]"
              >
                {['new', 'enriched', 'qualified', 'contacted', 'converted', 'suppressed'].map(
                  (st) => (
                    <option key={st} value={st}>
                      {st.charAt(0).toUpperCase() + st.slice(1)}
                    </option>
                  )
                )}
              </select>
            </div>

            <button
              type="button"
              onClick={handleEnrich}
              disabled={enriching || detail.entity.enrichmentOutcome === 'in_progress'}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] transition-colors disabled:opacity-60"
            >
              {enriching || detail.entity.enrichmentOutcome === 'in_progress' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Searching...</span>
                </>
              ) : (
                <span>{detail.contacts.length > 0 ? 'Refresh contacts' : 'Get contacts'}</span>
              )}
            </button>
          </div>

          {/* Website & Score Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-2">
              <p className="text-xs font-semibold text-[#52584D]">Website &amp; research status</p>
              {detail.entity.website ? (
                <a
                  href={detail.entity.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-sm text-[#181A17] hover:text-[#E8412C]"
                >
                  <Globe className="w-4 h-4 text-[#39462D]" />
                  <span className="break-all">{detail.entity.website}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </a>
              ) : (
                <p className="text-sm text-[#52584D]">No official website found.</p>
              )}
              <p className="text-xs text-[#52584D]">
                Status:{' '}
                <strong className="text-[#181A17]">
                  {OUTCOME_LABELS[detail.entity.enrichmentOutcome || 'pending'] || 'Pending'}
                </strong>
                {detail.entity.websiteVerified ? ' · Website verified' : ''}
              </p>
              <p className="text-xs text-[#52584D]">
                Last researched:{' '}
                {detail.entity.lastEnrichedAt ? detail.entity.lastEnrichedAt.slice(0, 10) : 'Not yet'}
              </p>
              <p className="text-xs text-[#52584D]">
                Email enrichment:{' '}
                <strong className="text-[#181A17]">
                  {(detail.entity.emailEnrichmentStatus || 'pending').replace(/_/g, ' ')}
                </strong>
                {detail.entity.emailEnrichmentSource &&
                  detail.entity.emailEnrichmentSource !== 'none' && (
                    <span> · Source: {detail.entity.emailEnrichmentSource}</span>
                  )}
                {detail.entity.lastEmailEnrichedAt && (
                  <span> · {detail.entity.lastEmailEnrichedAt.slice(0, 10)}</span>
                )}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#52584D]">Lead score breakdown</p>
                <span className="font-display font-bold text-lg text-[#181A17] tabular-nums">
                  {detail.entity.leadScore} / 100
                </span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {detail.entity.scoreBreakdown.length === 0 ? (
                  <p className="text-xs text-[#52584D]">
                    Click &ldquo;Get contacts&rdquo; to calculate the score breakdown.
                  </p>
                ) : (
                  detail.entity.scoreBreakdown.map((item) => (
                    <div key={item.factor} className="text-xs">
                      <div className="flex justify-between font-medium text-[#181A17]">
                        <span>{item.factor}</span>
                        <span className="font-mono tabular-nums">
                          {item.points}/{item.maxPoints}
                        </span>
                      </div>
                      <p className="text-[#52584D]">{item.reason}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Public Contacts */}
          <div className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-3">
            <p className="text-xs font-semibold text-[#52584D]">
              Public contacts ({detail.contacts.length})
            </p>
            {detail.contacts.length === 0 ? (
              <p className="text-sm text-[#52584D]">
                No public emails or phone numbers found yet.
              </p>
            ) : (
              <div className="divide-y divide-[#D8D2C2]">
                {detail.contacts.map((c) => (
                  <div
                    key={c._id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#181A17] flex items-center gap-2">
                        {c.email ? (
                          <Mail className="w-4 h-4 text-[#39462D]" />
                        ) : (
                          <Phone className="w-4 h-4 text-[#39462D]" />
                        )}
                        <span>{c.email || c.phone}</span>
                      </p>
                      <p className="text-xs text-[#52584D]">
                        Source: {c.sourceProvider || c.source}
                        {c.sourceUrl ? ` (${c.sourceUrl})` : ''} · Confidence: {c.confidenceLevel}
                        {c.discoveredAt ? ` · Discovered: ${c.discoveredAt.slice(0, 10)}` : ''}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#F7F5EF] border border-[#D8D2C2]">
                      {c.enrichmentStatus === 'verified' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#39462D]" />
                      ) : c.enrichmentStatus === 'suppressed' || c.enrichmentStatus === 'invalid' ? (
                        <ShieldAlert className="w-3.5 h-3.5 text-[#C4301D]" />
                      ) : null}
                      <span>
                        {c.enrichmentStatus === 'verified'
                          ? 'Verified'
                          : c.enrichmentStatus === 'suppressed'
                          ? 'Do not contact'
                          : c.enrichmentStatus === 'invalid'
                          ? 'Invalid'
                          : c.enrichmentStatus === 'unknown'
                          ? 'Unknown'
                          : 'Unverified'}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-3">
            <p className="text-xs font-semibold text-[#52584D]">Notes &amp; history</p>
            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add a call or outreach note..."
                className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-sm font-semibold text-[#181A17] hover:bg-[#EBE6D8]"
              >
                Save note
              </button>
            </form>
            {detail.activities.length > 0 && (
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {detail.activities.map((a) => (
                  <div
                    key={a._id}
                    className="p-2.5 rounded-lg bg-[#F7F5EF] flex justify-between gap-2 text-xs"
                  >
                    <span className="text-[#181A17]">{a.summary}</span>
                    <span className="font-mono text-[#52584D] shrink-0">
                      {a.createdAt.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
