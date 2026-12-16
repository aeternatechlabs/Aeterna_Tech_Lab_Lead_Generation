import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  MoreHorizontal,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  manualLeadsApi,
  type ManualLeadInput,
  type ManualLeadRecord,
} from '../../../services/manualLeadsApi';
import { useToast } from '../../ui/ToastContext';
import { EmptyState } from '../../ui/EmptyState';
import { PaginationBar } from '../../ui/PaginationBar';
import { Modal } from '../../ui/Modal';
import {
  LeadComposeEmailModal,
  type LeadComposeTarget,
} from './LeadComposeEmailModal';

const EMPTY_FORM: ManualLeadInput = {
  companyName: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  website: '',
  location: '',
  industry: '',
  registrationNumber: '',
  crmStage: 'new',
  notes: '',
};

const LABEL_BOUNDARY =
  '(?=\\s*(?:Company\\s*Name|Business\\s*Name|Organisation|Organization|Entity\\s*Name|Name|Requirement|Requirements|Scope|Project|Description|Service|Contact(?:\\s*Person|\\s*Name)?|POC|Owner|Email|E-mail|Mail|Phone|Mobile|Tel|Telephone|Website|Web|URL|Site|Location|City|State|Address|Industry|Category|Sector|CIN|GST|Registration(?:\\s*Number)?|Notes?|Remarks?)\\s*:|[\\n\\r]|$)';

function extractLabeledField(text: string, labels: string[]): string {
  const pattern = new RegExp(
    `(?:^|[\\n\\r]|\\s)(?:${labels.join('|')})\\s*:\\s*(.+?)${LABEL_BOUNDARY}`,
    'i',
  );
  const match = text.match(pattern);
  return match?.[1]?.trim().replace(/\s+/g, ' ') || '';
}

export function parseManualLeadText(rawText: string): Partial<ManualLeadInput> {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  if (!text) return {};

  const parsed: Partial<ManualLeadInput> = {};

  // Company name
  const company = extractLabeledField(text, [
    'Company\\s*Name',
    'Business\\s*Name',
    'Organisation',
    'Organization',
    'Entity\\s*Name',
  ]);
  if (company) {
    parsed.companyName = company;
  } else {
    const genericName = extractLabeledField(text, ['Name']);
    if (genericName) parsed.companyName = genericName;
  }

  // Fallback: first non-empty line if it has no colon
  if (!parsed.companyName) {
    const firstLine = text.split('\n').map((l) => l.trim()).find(Boolean) || '';
    if (firstLine && !firstLine.includes(':') && firstLine.length <= 120) {
      parsed.companyName = firstLine;
    }
  }

  // Email (first valid email anywhere in text)
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) {
    parsed.contactEmail = emailMatch[0].toLowerCase();
  }

  // Phone (prefer labeled Phone/Mobile/Tel, otherwise regex)
  const labeledPhone = extractLabeledField(text, [
    'Phone(?:\\s*Number)?',
    'Mobile(?:\\s*Number)?',
    'Telephone',
    'Tel',
  ]);
  if (labeledPhone) {
    parsed.contactPhone = labeledPhone
      .replace(/\(.*?\)/g, '')
      .trim()
      .replace(/\s+/g, ' ');
  } else {
    const phoneMatch = text.match(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)\d{3,5}[\s-]?\d{3,5}/);
    if (phoneMatch) parsed.contactPhone = phoneMatch[0].trim();
  }

  // Website (prefer labeled Website/URL/Web/Site, otherwise bare domain not from email)
  const labeledWebsite = extractLabeledField(text, [
    'Website',
    'Web\\s*URL',
    'URL',
    'Site',
    'Web',
  ]);
  if (labeledWebsite) {
    const siteToken = labeledWebsite.split(/[\s,()]+/).find((t) => t.includes('.')) || labeledWebsite;
    parsed.website = /^https?:\/\//i.test(siteToken) ? siteToken : `https://${siteToken}`;
  } else {
    const withoutEmails = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, ' ');
    const urlMatch = withoutEmails.match(
      /(?:https?:\/\/)?(?:www\.)?[a-zA-Z0-9-]+\.(?:com|in|co\.in|org|net|io|co|uk|us|gov|edu|ai|tech|biz|info)(?:\/[^\s,)]*)?/i,
    );
    if (urlMatch) {
      const candidate = urlMatch[0];
      parsed.website = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    }
  }

  // Contact person
  const contactName = extractLabeledField(text, [
    'Contact\\s*Person',
    'Contact\\s*Name',
    'POC(?:\\s*Name)?',
    'Owner',
  ]);
  if (contactName) parsed.contactName = contactName;

  // Location
  const location = extractLabeledField(text, [
    'Location',
    'Address',
    'City',
    'State',
  ]);
  if (location) parsed.location = location;

  // Industry
  const industry = extractLabeledField(text, ['Industry', 'Category', 'Sector']);
  if (industry) parsed.industry = industry;

  // Registration number
  const regNo = extractLabeledField(text, [
    'Registration\\s*Number',
    'Reg(?:istration)?\\s*No\\.?',
    'CIN',
    'GST',
  ]);
  if (regNo) parsed.registrationNumber = regNo;

  // Notes / Requirement
  const req = extractLabeledField(text, [
    'Requirements?',
    'Scope',
    'Project',
    'Description',
    'Service(?:s)?',
  ]);
  const note = extractLabeledField(text, ['Notes?', 'Remarks?']);
  const noteParts: string[] = [];
  if (req) noteParts.push(`Requirement: ${req}`);
  if (note) noteParts.push(note);
  if (noteParts.length > 0) {
    parsed.notes = noteParts.join('\n');
  }

  return parsed;
}

export function ManualLeadsPanel() {
  const { addToast } = useToast();
  const [composeTarget, setComposeTarget] = useState<LeadComposeTarget | null>(null);

  const [items, setItems] = useState<ManualLeadRecord[]>([]);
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
  const [exportingCsv, setExportingCsv] = useState(false);
  const [enrichingId, setEnrichingId] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Add Lead Modal
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState<ManualLeadInput>(EMPTY_FORM);
  const [pasteText, setPasteText] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  // Import CSV Modal
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    totalRows: number;
    added: number;
    skipped: number;
    failed: number;
    errors: Array<{ row: number; reason: string }>;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Details / Edit Modal
  const [selected, setSelected] = useState<ManualLeadRecord | null>(null);
  const [detailForm, setDetailForm] = useState<ManualLeadInput>(EMPTY_FORM);
  const [savingDetail, setSavingDetail] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadRecords = async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await manualLeadsApi.list({
        q: query || undefined,
        location: locationFilter || undefined,
        quickFilter,
        page,
        pageSize,
      });
      setItems(res.items);
      setTotal(res.pagination.total);
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Unable to load manual leads.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRecords();
  }, [page, quickFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void loadRecords();
  };

  const applyParsedText = (raw: string) => {
    const parsed = parseManualLeadText(raw);
    const count = Object.keys(parsed).length;
    if (count === 0) {
      addToast({
        title: 'Nothing detected',
        description: 'Paste company details containing a name, email, phone, or website.',
        variant: 'info',
      });
      return;
    }
    setForm((prev) => ({
      ...prev,
      ...Object.fromEntries(
        Object.entries(parsed).filter(([, v]) => v !== undefined && v !== ''),
      ),
    }));
    addToast({
      title: 'Lead details extracted',
      description: `Auto-filled ${count} field(s) from pasted text.`,
      variant: 'success',
    });
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) {
      addToast({ title: 'Company name is required', variant: 'error' });
      return;
    }
    setSavingNew(true);
    try {
      await manualLeadsApi.create({
        ...form,
        companyName: form.companyName.trim(),
      });
      addToast({
        title: 'Lead added',
        description: `${form.companyName.trim()} saved to Manual leads.`,
        variant: 'success',
      });
      setForm(EMPTY_FORM);
      setPasteText('');
      setAddOpen(false);
      setPage(1);
      await loadRecords();
    } catch (err) {
      addToast({
        title: 'Failed to add lead',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSavingNew(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    setImportSummary(null);
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
    };
    reader.readAsText(file);
  };

  const handleDownloadTemplate = async () => {
    try {
      const tpl = await manualLeadsApi.downloadTemplate();
      const blob = new Blob([tpl], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'manual-leads-template.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({
        title: 'Template download failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) {
      addToast({ title: 'Select a CSV file first', variant: 'error' });
      return;
    }
    setImporting(true);
    setImportSummary(null);
    try {
      const summary = await manualLeadsApi.importCsv(csvText);
      setImportSummary(summary);
      addToast({
        title: 'CSV imported',
        description: `Added ${summary.added}, skipped ${summary.skipped} duplicate(s), failed ${summary.failed}.`,
        variant: summary.failed > 0 && summary.added === 0 ? 'error' : 'success',
      });
      setPage(1);
      await loadRecords();
    } catch (err) {
      addToast({
        title: 'CSV import failed',
        description: err instanceof Error ? err.message : 'Invalid CSV file.',
        variant: 'error',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const csv = await manualLeadsApi.exportCsv({
        q: query || undefined,
        location: locationFilter || undefined,
        quickFilter,
      });
      const rowCount = Math.max(0, csv.trim().split('\n').length - 1);
      if (rowCount === 0) {
        addToast({
          title: 'No leads to export',
          description: 'Add or import leads before exporting CSV.',
          variant: 'error',
        });
        return;
      }
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `manual-leads-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      addToast({
        title: 'CSV exported',
        description: `Downloaded ${rowCount} manual lead(s).`,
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

  const handleEnrichSingle = async (row: ManualLeadRecord) => {
    setEnrichingId(row._id);
    try {
      const res = await manualLeadsApi.enrichSingle(row._id);
      setItems((prev) => prev.map((item) => (item._id === row._id ? res.entity : item)));
      if (selected?._id === row._id) {
        openDetailModal(res.entity);
      }
      addToast({
        title: res.entity.contactEmail ? 'Contact found' : 'Lookup complete',
        description: res.entity.contactEmail
          ? `Found ${res.entity.contactEmail} for ${row.companyName}.`
          : `No additional public email found for ${row.companyName}.`,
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

  const handleDeleteLead = async (row: ManualLeadRecord) => {
    if (!window.confirm(`Delete "${row.companyName}" from Manual leads?`)) return;
    setDeletingId(row._id);
    try {
      await manualLeadsApi.remove(row._id);
      setItems((prev) => prev.filter((item) => item._id !== row._id));
      setTotal((prev) => Math.max(0, prev - 1));
      if (selected?._id === row._id) {
        setSelected(null);
      }
      addToast({
        title: 'Lead deleted',
        description: `Removed ${row.companyName}.`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const openDetailModal = (row: ManualLeadRecord) => {
    setSelected(row);
    setDetailForm({
      companyName: row.companyName || '',
      contactName: row.contactName || '',
      contactEmail: row.contactEmail || '',
      contactPhone: row.contactPhone || '',
      website: row.website || '',
      location: row.location || '',
      industry: row.industry || '',
      registrationNumber: row.registrationNumber || '',
      crmStage: row.crmStage || 'new',
      notes: row.notes || '',
    });
  };

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSavingDetail(true);
    try {
      const res = await manualLeadsApi.update(selected._id, detailForm);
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
      {/* Top Quick Filters & Actions — exact same layout as SAM.gov */}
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
              title="Export manual leads as CSV"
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
              onClick={() => {
                setCsvText('');
                setCsvFileName('');
                setImportSummary(null);
                setImportOpen(true);
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17] hover:bg-[#EBE6D8]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setForm(EMPTY_FORM);
                setPasteText('');
                setAddOpen(true);
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E8412C] text-[#F7F5EF] text-xs font-semibold hover:bg-[#C4301D] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Lead</span>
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
              placeholder="Search by company name, email, phone, or industry..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] text-sm text-[#181A17]"
            />
          </div>
          <input
            type="text"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            placeholder="Location (e.g. Pune, USA)"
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
            <p className="font-semibold text-[#C4301D]">Could not load manual leads</p>
            <p className="text-xs text-[#52584D] mt-0.5">{apiError}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadRecords()}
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
            title="No manual leads yet"
            description="Click Add Lead to type a lead manually, or use Import CSV to upload a list."
            actionLabel="Add Lead"
            onAction={() => {
              setForm(EMPTY_FORM);
              setAddOpen(true);
            }}
          />
        </div>
      ) : (
        <>
          {/* Desktop 5-Column Table — exact same structure as SAM.gov */}
          <div className="hidden md:block rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F7F5EF] border-b border-[#D8D2C2] text-xs font-semibold text-[#52584D]">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Requirement</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8D2C2]">
                {items.map((row) => {
                  const hasContact = Boolean(row.contactEmail || row.contactPhone);
                  const isRunning =
                    enrichingId === row._id || row.enrichmentOutcome === 'in_progress';
                  const subline = [row.registrationNumber, row.location, row.industry]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr
                      key={row._id}
                      onClick={() => openDetailModal(row)}
                      className="hover:bg-[#F7F5EF] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-[#181A17]">{row.companyName}</p>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F7F5EF] border border-[#D8D2C2] text-[#52584D]">
                            {row.source === 'manual_csv' ? 'CSV' : 'Manual'}
                          </span>
                        </div>
                        <p className="text-xs text-[#52584D] mt-0.5 flex items-center gap-1.5">
                          {subline && <span>{subline}</span>}
                          {row.website && (
                            <span className="inline-flex items-center gap-1 text-[#39462D]">
                              {subline ? '· ' : ''}
                              {row.website.replace(/^https?:\/\//, '')}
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
                              <a
                                href={`mailto:${row.contactEmail}`}
                                onClick={(e) => e.stopPropagation()}
                                className="block text-[#181A17] font-medium hover:text-[#E8412C] hover:underline"
                              >
                                {row.contactEmail}
                              </a>
                            )}
                            {row.contactPhone && (
                              <p className="font-mono text-[#52584D]">{row.contactPhone}</p>
                            )}
                            {row.website && (
                              <a
                                href={
                                  /^https?:\/\//i.test(row.website)
                                    ? row.website
                                    : `https://${row.website}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-block text-[#39462D] hover:underline break-all"
                              >
                                {row.website.replace(/^https?:\/\//i, '')}
                              </a>
                            )}
                          </div>
                        ) : row.contactName ? (
                          <span className="text-xs text-[#52584D]">POC: {row.contactName}</span>
                        ) : (
                          <span className="text-xs text-[#52584D]">No contact yet</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {renderStatusPill(row.enrichmentOutcome, row.websiteStatus)}
                      </td>
                      <td className="py-3.5 px-4 max-w-[240px]">
                        {row.notes ? (
                          <p
                            title={row.notes}
                            className="text-xs text-[#181A17] line-clamp-2"
                          >
                            {row.notes.replace(/^Requirement:\s*/i, '')}
                          </p>
                        ) : (
                          <span className="text-xs text-[#52584D]">—</span>
                        )}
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
                            title={
                              row.contactEmail
                                ? `Send email to ${row.contactEmail}`
                                : `Compose email for ${row.companyName}`
                            }
                            onClick={() =>
                              setComposeTarget({
                                to: row.contactEmail || undefined,
                                contactName: row.contactName || undefined,
                                orgName: row.companyName,
                                bannerRegion: 'auto',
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
                            aria-label={`Open details for ${row.companyName}`}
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
                  className="p-4 rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-[#181A17]">
                        {row.companyName}
                      </p>
                      <p className="text-xs text-[#52584D] mt-0.5">
                        {[row.location, row.industry].filter(Boolean).join(' · ') || 'Manual lead'}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#181A17]">
                      {row.leadScore}/100
                    </span>
                  </div>
                  {row.notes && (
                    <p className="text-xs text-[#181A17] bg-[#F7F5EF] border border-[#D8D2C2] rounded-lg px-2.5 py-1.5 line-clamp-2">
                      <span className="font-semibold text-[#52584D]">Requirement: </span>
                      {row.notes.replace(/^Requirement:\s*/i, '')}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {renderStatusPill(row.enrichmentOutcome, row.websiteStatus)}
                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setComposeTarget({
                            to: row.contactEmail || undefined,
                            contactName: row.contactName || undefined,
                            orgName: row.companyName,
                            bannerRegion: 'auto',
                          })
                        }
                        className="p-2 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-[#181A17]"
                      >
                        <Mail className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => void handleEnrichSingle(row)}
                        className="px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold text-[#181A17]"
                      >
                        {isRunning ? 'Searching...' : hasContact ? 'Refresh' : 'Get contacts'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationBar
            page={page}
            totalPages={totalPages}
            total={total}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Add Manual Lead Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Manual Lead"
        subtitle="Paste company details to auto-fill, or type them manually"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreateLead} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#181A17]">
                <Sparkles className="w-3.5 h-3.5 text-[#39462D]" />
                <span>Quick Paste &amp; Auto-Fill</span>
              </label>
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={() => applyParsedText(pasteText)}
                className="px-2.5 py-1 rounded-lg bg-[#39462D] text-[#F7F5EF] text-xs font-semibold hover:bg-[#2c3723] disabled:opacity-50"
              >
                Analyze &amp; Fill
              </button>
            </div>
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text');
                if (pasted.trim()) {
                  setPasteText(pasted);
                  window.setTimeout(() => applyParsedText(pasted), 0);
                }
              }}
              placeholder={`Paste text like:\nCompany Name: Acme Pvt. Ltd.\nRequirement: Website development\nEmail: info@acme.com  Phone: +91 9876543210  Website: acme.com`}
              className="w-full px-3 py-2 text-xs rounded-lg bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Company Name *
              </label>
              <input
                type="text"
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="Acme Tech Solutions Pvt Ltd"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Contact Person
              </label>
              <input
                type="text"
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                placeholder="Rahul Sharma"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Industry / Category
              </label>
              <input
                type="text"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                placeholder="IT Services"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Email
              </label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                placeholder="contact@company.com"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Phone
              </label>
              <input
                type="text"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                placeholder="+91 9876543210"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Website
              </label>
              <input
                type="text"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                placeholder="https://company.com"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Location
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Bengaluru, India"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#181A17] mb-1">
                Notes
              </label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional notes..."
                className="w-full px-3 py-2 text-sm rounded-xl bg-[#FCFBF8] border border-[#D8D2C2]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#D8D2C2] bg-[#FCFBF8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D] disabled:opacity-60"
            >
              {savingNew ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{savingNew ? 'Saving...' : 'Save Lead'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Import CSV Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Leads from CSV"
        subtitle="Upload a CSV file containing a Company Name / Name column"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleImportSubmit} className="space-y-4">
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] text-xs text-[#52584D]">
            <span>Supported: Name, Contact Name, Email, Phone, Website, Location, Industry, Notes</span>
            <button
              type="button"
              onClick={() => void handleDownloadTemplate()}
              className="shrink-0 inline-flex items-center gap-1 font-semibold text-[#39462D] hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template</span>
            </button>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="p-6 rounded-xl border-2 border-dashed border-[#D8D2C2] bg-[#FCFBF8] hover:bg-[#F7F5EF] text-center cursor-pointer transition-colors"
          >
            <Upload className="w-6 h-6 text-[#52584D] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#181A17]">
              {csvFileName || 'Click to choose a CSV file'}
            </p>
            <p className="text-xs text-[#52584D] mt-1">
              Duplicates by company name / email are skipped automatically.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {importSummary && (
            <div className="p-3.5 rounded-xl bg-[#E5ECD9] border border-[#7E9468]/40 text-xs text-[#181A17] space-y-1">
              <p className="font-bold text-[#39462D]">Import Summary</p>
              <p>
                Total rows: <strong>{importSummary.totalRows}</strong> · Added:{' '}
                <strong>{importSummary.added}</strong> · Skipped duplicates:{' '}
                <strong>{importSummary.skipped}</strong> · Failed:{' '}
                <strong>{importSummary.failed}</strong>
              </p>
              {importSummary.errors.length > 0 && (
                <ul className="list-disc pl-4 text-[#C4301D] pt-1">
                  {importSummary.errors.slice(0, 5).map((err, i) => (
                    <li key={i}>
                      Row {err.row}: {err.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#D8D2C2] bg-[#FCFBF8]"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={importing || !csvText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#39462D] text-[#F7F5EF] hover:bg-[#2c3723] disabled:opacity-60"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{importing ? 'Importing...' : 'Import Now'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail / Edit Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-[#181A17]/60 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#FCFBF8] border border-[#D8D2C2] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 bg-[#E5ECD9] border-b border-[#D8D2C2] flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-lg text-[#181A17]">
                  {selected.companyName}
                </h3>
                <p className="text-xs text-[#39462D] mt-0.5">
                  Source: {selected.source === 'manual_csv' ? 'CSV Import' : 'Manual Entry'} · Score:{' '}
                  {selected.leadScore}/100
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg hover:bg-[#FCFBF8]"
              >
                <X className="w-4 h-4 text-[#181A17]" />
              </button>
            </div>

            <form onSubmit={handleSaveDetail} className="p-5 space-y-4">
              {selected.website && (
                <a
                  href={
                    /^https?:\/\//i.test(selected.website)
                      ? selected.website
                      : `https://${selected.website}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#39462D] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{selected.website}</span>
                </a>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#181A17] mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    required
                    value={detailForm.companyName}
                    onChange={(e) =>
                      setDetailForm({ ...detailForm, companyName: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={detailForm.contactName}
                    onChange={(e) =>
                      setDetailForm({ ...detailForm, contactName: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1">
                    Stage
                  </label>
                  <select
                    value={detailForm.crmStage}
                    onChange={(e) =>
                      setDetailForm({ ...detailForm, crmStage: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="qualified">Qualified</option>
                    <option value="proposal">Proposal</option>
                    <option value="won">Won</option>
                    <option value="lost">Lost</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={detailForm.contactEmail}
                    onChange={(e) =>
                      setDetailForm({ ...detailForm, contactEmail: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={detailForm.contactPhone}
                    onChange={(e) =>
                      setDetailForm({ ...detailForm, contactPhone: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1">
                    Website
                  </label>
                  <input
                    type="text"
                    value={detailForm.website}
                    onChange={(e) =>
                      setDetailForm({ ...detailForm, website: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#181A17] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={detailForm.location}
                    onChange={(e) =>
                      setDetailForm({ ...detailForm, location: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#181A17] mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={detailForm.notes}
                    onChange={(e) =>
                      setDetailForm({ ...detailForm, notes: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D8D2C2]">
                <button
                  type="button"
                  disabled={deletingId === selected._id}
                  onClick={() => void handleDeleteLead(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8412C]/40 bg-[#FDECE9] text-xs font-semibold text-[#C4301D] hover:bg-[#fbdad4] disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deletingId === selected._id ? 'Deleting...' : 'Delete Lead'}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="px-4 py-2 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] text-xs font-semibold"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={savingDetail}
                    className="px-4 py-2 rounded-lg bg-[#39462D] text-[#F7F5EF] text-xs font-semibold hover:bg-[#2c3723] disabled:opacity-60"
                  >
                    {savingDetail ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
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
