import { apiRequest } from './apiClient';

export type KpppCategory = 'Works' | 'Goods' | 'Services';
export type KpppStatusLabel =
  | 'Live'
  | 'Closing Soon'
  | 'Closed'
  | 'Awarded'
  | 'Cancelled'
  | 'Other';

export interface KpppScoreFactor {
  factor: string;
  points: number;
  maxPoints: number;
  reason: string;
}

export interface KpppActivityItem {
  action: string;
  note: string;
  actorName: string;
  createdAt: string;
}

export interface KpppTenderRecord {
  _id: string;
  tenderId: string;
  nitId?: string | null;
  tenderReferenceNumber: string;
  title: string;
  description?: string | null;
  department?: string | null;
  organisation?: string | null;
  tenderCategory: KpppCategory;
  workCategoryName?: string | null;
  tenderType?: string | null;
  invitingStrategy?: string | null;
  sourceStatus: string;
  sourceStatusText?: string | null;
  statusLabel: KpppStatusLabel;
  tenderValue?: number | null;
  emdAmount?: number | null;
  tenderFee?: number | null;
  publishedDate?: string | null;
  submissionStartDate?: string | null;
  submissionDeadline?: string | null;
  openingDate?: string | null;
  location?: string | null;
  district?: string | null;
  state: string;
  contactPerson?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  tenderDocumentUrl?: string | null;
  originalTenderUrl?: string | null;
  awardInfo?: unknown;
  contractInfo?: unknown;
  sourceName?: string;
  importOrigin?: string;
  permissionStatus?: string;
  lastSourceUpdateAt?: string | null;
  lastSyncedAt?: string | null;
  leadScore: number;
  scoreBreakdown: KpppScoreFactor[];
  savedAsLead: boolean;
  linkedOpportunityId?: string | null;
  assignedTo?: string | null;
  assignedToName?: string | null;
  reviewStatus: 'pending' | 'reviewed' | 'qualified' | 'rejected';
  salesStage: 'new' | 'contacted' | 'qualified' | 'rejected';
  followUpDate?: string | null;
  internalNotes?: string;
  activityHistory?: KpppActivityItem[];
}

export interface KpppConfigDto {
  paused: boolean;
  connectionStatus: 'connected' | 'paused' | 'error' | 'idle';
  lastSuccessfulSyncAt?: string | null;
  lastAttemptedSyncAt?: string | null;
  nextScheduledSyncAt?: string | null;
  lastError?: string | null;
  requestDelayMs: number;
  maxPagesPerSync: number;
  pageSize: number;
  schedules: {
    newTendersMinutes: number;
    deadlineChangesMinutes: number;
    statusChangesMinutes: number;
    historicalDailyMinutes: number;
    reconciliationWeeklyMinutes: number;
  };
  scoringWeights: {
    valueWeight: number;
    deadlineWeight: number;
    categoryWeight: number;
    completenessWeight: number;
  };
}

export interface KpppStatusResponse {
  config: KpppConfigDto;
  connectivity: {
    reachable: boolean;
    authRequired: boolean;
    statusCode: number;
    totalWorksPublished?: number;
    latencyMs: number;
    error?: string;
  } | null;
  metrics: {
    total: number;
    live: number;
    newLast24h: number;
    closingSoon: number;
    closed: number;
    awarded: number;
    cancelled: number;
    worksCount: number;
    goodsCount: number;
    servicesCount: number;
  };
  recentJobs: Array<{
    _id: string;
    sourceCode: string;
    status: string;
    triggerType: string;
    startedAt: string;
    finishedAt?: string;
    durationMs?: number;
    errorSummary?: string;
    counts?: {
      fetched: number;
      added: number;
      updated: number;
      skipped: number;
      failed: number;
    };
  }>;
}

export interface KpppListParams {
  q?: string;
  category?: string;
  department?: string;
  district?: string;
  status?: string;
  minValue?: string;
  maxValue?: string;
  publishedFrom?: string;
  publishedTo?: string;
  closingFrom?: string;
  closingTo?: string;
  assignedTo?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

function buildQueryString(params: KpppListParams): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '' && v !== 'all') {
      sp.set(k, String(v));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const kpppApi = {
  getStatus: (probe = false) =>
    apiRequest<KpppStatusResponse>(`/api/kppp/status?probe=${probe ? 'true' : 'false'}`),

  updateConfig: (patch: Record<string, unknown>) =>
    apiRequest<{ config: KpppConfigDto }>('/api/kppp/config', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  triggerSync: (payload?: {
    categories?: KpppCategory[];
    statuses?: Array<'PUBLISHED' | 'CLOSED' | 'AWARDED'>;
    maxPages?: number;
    async?: boolean;
  }) =>
    apiRequest<{
      skipped?: boolean;
      reason?: string;
      queuedJobId?: string;
      counts?: {
        fetched: number;
        added: number;
        updated: number;
        skipped: number;
        failed: number;
      };
    }>('/api/kppp/sync', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  listTenders: (params: KpppListParams) =>
    apiRequest<{
      items: KpppTenderRecord[];
      pagination: {
        page: number;
        pageSize: number;
        total: number;
        totalPages: number;
      };
      facets: {
        departments: string[];
        districts: string[];
      };
    }>(`/api/kppp/tenders${buildQueryString(params)}`),

  getTender: (id: string) =>
    apiRequest<{ tender: KpppTenderRecord }>(`/api/kppp/tenders/${id}`),

  updateTenderLead: (
    id: string,
    patch: {
      saveAsLead?: boolean;
      assignedTo?: string | null;
      internalNotes?: string;
      followUpDate?: string | null;
      salesStage?: 'new' | 'contacted' | 'qualified' | 'rejected';
      reviewStatus?: 'pending' | 'reviewed' | 'qualified' | 'rejected';
    }
  ) =>
    apiRequest<{ tender: KpppTenderRecord }>(`/api/kppp/tenders/${id}/lead`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getExportUrl: (params: KpppListParams) => {
    const base =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ||
      '';
    return `${base}/api/kppp/tenders/export${buildQueryString(params)}`;
  },

  getCsvTemplateUrl: () => {
    const base =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ||
      '';
    return `${base}/api/kppp/tenders/csv-template`;
  },

  importCsv: (payload: {
    csvText: string;
    dryRun?: boolean;
    sourceName?: string;
    permissionConfirmed: boolean;
  }) =>
    apiRequest<{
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
    }>('/api/kppp/tenders/import-csv', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  enrichContacts: (id: string) =>
    apiRequest<{ tender: KpppTenderRecord; found: boolean }>(
      `/api/kppp/tenders/${id}/enrich-contacts`,
      { method: 'POST' }
    ),

  enrichBatchContacts: (limit = 10) =>
    apiRequest<{ processed: number; enrichedCount: number }>(
      '/api/kppp/enrich-batch',
      {
        method: 'POST',
        body: JSON.stringify({ limit }),
      }
    ),
};
