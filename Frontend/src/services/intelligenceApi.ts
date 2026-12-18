import { apiRequest } from './apiClient';

export type IntelEntityType = 'company' | 'business' | 'college';

export interface ScoreBreakdownItem {
  factor: string;
  points: number;
  maxPoints: number;
  reason: string;
}

export interface IntelligenceRecordBase {
  _id: string;
  source: string;
  sourceRecordId: string;
  state?: string;
  city?: string;
  district?: string;
  website?: string;
  websiteStatus: string;
  websiteVerified?: boolean;
  websiteConfidence?: number;
  websiteVerificationEvidence?: string;
  enrichmentOutcome?: string;
  lastEnrichedAt?: string;
  emailEnrichmentStatus?:
    | 'pending'
    | 'searching_tavily'
    | 'searching_hunter'
    | 'email_found'
    | 'email_not_found'
    | 'failed';
  emailEnrichmentSource?: 'tavily' | 'hunter' | 'none' | 'official_website' | null;
  lastEmailEnrichedAt?: string;
  firstImportedAt?: string;
  lastSourceCheckedAt?: string;
  lastSourceChangedAt?: string;
  digitalOpportunityScore?: number;
  digitalOpportunityReasons?: string[];
  leadScore: number;
  scoreBreakdown: ScoreBreakdownItem[];
  crmStage: string;
  verificationStatus: string;
  discoveredAt: string;
  lastSyncedAt: string;
  lastVerifiedAt?: string;
  primaryEmail?: string;
  primaryPhone?: string;
  contactCount?: number;
}

export interface CompanyIntelRecord extends IntelligenceRecordBase {
  legalName: string;
  cin?: string;
  llpin?: string;
  companyStatus?: string;
  industrialClassification?: string;
  incorporationDate?: string;
  registeredAddress?: string;
}

export interface BusinessIntelRecord extends IntelligenceRecordBase {
  businessName: string;
  category: string;
  subCategory?: string;
  gstin?: string;
  udyamNumber?: string;
  msmeCategory?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  openingHours?: string;
  license?: string;
  attribution?: string;
}

export interface CollegeIntelRecord extends IntelligenceRecordBase {
  institutionName: string;
  institutionType: string;
  aisheCode?: string;
  aicteId?: string;
  ugcRecognized?: boolean;
  ugcReference?: string;
  affiliatedUniversity?: string;
  approvalStatus?: string;
  recognitionStatus?: string;
  academicYear?: string;
  nirfRank?: number;
  nirfCategory?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  license?: string;
  attribution?: string;
}

export interface DiscoveryCandidateDto {
  _id: string;
  query: string;
  provider: string;
  title?: string;
  url: string;
  domain: string;
  snippet?: string;
  confidence?: number;
  isPickedWebsite: boolean;
  reviewStatus: 'pending' | 'approved' | 'rejected' | 'imported';
  importedEntityType?: IntelEntityType;
  importedEntityId?: string;
  createdAt: string;
  reviewNote?: string;
}

export interface SearchDiscoveryResultDto {
  query: string;
  results: Array<{
    provider: string;
    title: string;
    url: string;
    domain: string;
    snippet: string;
    retrievedAt: string;
  }>;
  pickedWebsite: {
    origin: string;
    domain: string;
    confidence: number;
    verified: boolean;
    evidence: string;
  } | null;
  providerUsed: string | null;
  providersAttempted: Array<{
    provider: string;
    status: string;
    durationMs: number;
    creditsUsed: number;
  }>;
  totalCreditsUsed: number;
  durationMs: number;
}

export interface DashboardSummaryDto {
  totalCompanies: number;
  totalBusinesses: number;
  totalColleges: number;
  discoveredToday: number;
  newCompaniesToday: number;
  enrichedLeads: number;
  verifiedContacts: number;
  pendingEnrichment: number;
  failedSyncJobs: number;
}

export interface SourceDto {
  _id: string;
  code: string;
  name: string;
  category: string;
  isEnabled: boolean;
  configurationStatus?:
    | 'configured'
    | 'credentials_required'
    | 'permission_required'
    | 'manual_csv_only'
    | 'mock_dev_only'
    | 'storage_restricted'
    | 'single_lookup_only'
    | 'integration_pending';
  truthfulCadence: string;
  cadenceNote?: string;
  lastSuccessfulSyncAt?: string;
  lastAttemptedSyncAt?: string;
  nextScheduledSyncAt?: string;
  totalRecordsImported: number;
  lastError?: string;
  consecutiveFailures: number;
}

export interface QueueSummaryDto {
  name: string;
  counts: Record<string, number>;
  failedSamples: Array<{
    id: string;
    name: string;
    failedReason: string;
    attemptsMade: number;
    timestamp: number;
  }>;
  error?: string;
}

export interface SyncJobDto {
  _id: string;
  sourceCode: string;
  queueName: string;
  triggerType: string;
  status: string;
  startedAt: string;
  durationMs?: number;
  counts: {
    fetched: number;
    added: number;
    updated: number;
    skipped: number;
    failed: number;
  };
  errorSummary?: string;
}

export interface SuppressionDto {
  _id: string;
  identifierType: 'email' | 'phone' | 'domain' | 'entity';
  identifierValue: string;
  reason: string;
  requestedAt: string;
}

export interface WorkerHealthDto {
  online: boolean;
  status: 'online' | 'stale' | 'offline';
  pid: number | null;
  startedAt: string | null;
  lastBeatAt: string | null;
  activeQueues: string[];
  ttlSeconds: number;
}

export interface SourceFreshnessDto {
  code: string;
  name: string;
  resourceId?: string;
  resourceTitle?: string;
  publishingOrg?: string | null;
  sourcePublishedAt?: string | null;
  sourceUpdatedAt?: string | null;
  sourceUpdatedLabel: string;
  sourceFrequency?: string | null;
  lastCheckedAt?: string | null;
  lastSuccessfulSyncAt?: string | null;
  lastSuccessfulEnrichmentAt?: string | null;
  nextScheduledSyncAt?: string | null;
  lastSyncStatus?: string;
  lastSyncRecordCount?: number;
  lastSyncDurationMs?: number | null;
}

export interface AutomationStatusDto {
  config: {
    automationEnabled: boolean;
    globalPauseReason?: string;
    globalPausedAt?: string;
    dailyCreditBudget: number;
    monthlyCreditBudget: number;
    dispatcherBatchSize: number;
    concurrency: number;
  };
  budget: {
    dailyBudget: number;
    monthlyBudget: number;
    dailyUsedEstimate: number;
    monthlyUsedEstimate: number;
    remainingDaily: number;
    remainingMonthly: number;
    providerErrorsToday: number;
    budgetExhausted: boolean;
    accountingSource: 'local_estimate';
  };
  tavilyUsage?: {
    available: boolean;
    planCreditsUsed?: number;
    planCreditsLimit?: number;
    remainingPlanCredits?: number;
    fetchedAt?: string;
    error?: string;
  };
  searchProviders?: Array<{
    provider: string;
    configured: boolean;
    requestsToday: number;
    okToday: number;
    errorsToday: number;
    monthCredits: number;
    avgLatencyMs: number;
  }>;
  providerHealth?: Array<{
    provider: string;
    enabled: boolean;
    providerStatus: string;
    quotaExhausted: boolean;
    disabledReason?: string;
    lastError?: string;
    lastSuccessfulRequest?: string;
    lastFailureAt?: string;
    dailyUsage: number;
    monthlyUsage: number;
  }>;
  backlog: {
    total: number;
    neverEnriched: number;
    inProgress: number;
    completedWithContacts: number;
    completedWebsiteOnly: number;
    completedNoContacts: number;
    failed: number;
    websiteDiscovered: number;
    completedTotal: number;
    totalEligible: number;
    verifiedContacts: number;
    progressPct: number;
  };
  dispatcher: {
    lastDispatcherRunAt: string | null;
    lastDispatcherQueued: number;
    intervalMs: number;
  };
}

export interface StateCoverageItemDto {
  code: string;
  name: string;
  displayName: string;
  type: 'state' | 'ut';
  apiFilterValue: string;
  enabled: boolean;
  dbCount: number;
  syncStatus: string;
  httpStatus: number | null;
  totalAvailable: number;
  lastOffset: number;
  lastSuccessAt: string | null;
  lastError: string | null;
}

function toQueryString(params: Record<string, string | number | boolean | undefined>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '' && v !== false) {
      qs.set(k, String(v));
    }
  }
  const built = qs.toString();
  return built ? `?${built}` : '';
}

export const intelligenceApi = {
  getDashboard: () =>
    apiRequest<{ summary: DashboardSummaryDto }>('/api/intelligence/dashboard'),

  discoverSearch: (payload: {
    query: string;
    entityName?: string;
    identifiers?: string[];
  }) =>
    apiRequest<SearchDiscoveryResultDto>('/api/intelligence/search/discover', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDiscoveryCandidates: (status = 'pending', page = 1) =>
    apiRequest<{
      items: DiscoveryCandidateDto[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/intelligence/search/candidates?status=${encodeURIComponent(status)}&page=${page}`),

  reviewDiscoveryCandidate: (id: string, status: 'approved' | 'rejected') =>
    apiRequest<{ candidate: DiscoveryCandidateDto }>(`/api/intelligence/search/candidates/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  importDiscoveryCandidate: (id: string, payload: {
    entityType: IntelEntityType;
    name?: string;
    category?: string;
    institutionType?: string;
  }) =>
    apiRequest<{ entityType: IntelEntityType; entityId: string; action: string }>(
      `/api/intelligence/search/candidates/${id}/import`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getAnalytics: (refresh = false) =>
    apiRequest<{
      summary: DashboardSummaryDto;
      rates: { enrichmentRatePct: number; contactVerificationRatePct: number };
      enrichmentPerformance?: {
        websiteDiscovery: { count: number; avgMs: number; p50Ms: number; p95Ms: number };
        contactEnrichment: { count: number; avgMs: number; p50Ms: number; p95Ms: number };
        jobsLastHour: number;
      };
      contactQuality?: {
        totalContacts: number;
        verifiedEmails: number;
        unverifiedContacts: number;
        invalidContacts: number;
        emailContacts: number;
        phoneContacts: number;
      };
      byState: Array<{ state: string; count: number }>;
      byCategory: Array<{ category: string; count: number }>;
      apiUsage: Array<{ _id: string; creditsUsed: number; jobs: number }>;
      generatedAt: string;
    }>(`/api/intelligence/analytics${refresh ? '?refresh=true' : ''}`),

  getAutomationStatus: () =>
    apiRequest<AutomationStatusDto>('/api/intelligence/automation/status'),

  updateAutomationConfig: (patch: Partial<AutomationStatusDto['config']>) =>
    apiRequest<{
      config: AutomationStatusDto['config'];
      budget: AutomationStatusDto['budget'];
    }>('/api/intelligence/automation/config', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  triggerAutomationTick: () =>
    apiRequest<{ ran: boolean; reason?: string; queuedCount: number }>(
      '/api/intelligence/automation/tick',
      { method: 'POST' }
    ),

  getCompanies: (params: Record<string, string | number | undefined>) =>
    apiRequest<{
      items: CompanyIntelRecord[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/intelligence/companies${toQueryString(params)}`),

  exportCompaniesReadyCsv: async (
    params: Record<string, string | number | undefined> = {},
  ): Promise<string> => {
    const baseUrl =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
    const response = await fetch(
      `${baseUrl}/api/intelligence/companies/export-csv${toQueryString(params)}`,
      { credentials: 'include' },
    );
    if (!response.ok) {
      throw new Error(`CSV export failed (HTTP ${response.status}).`);
    }
    return response.text();
  },

  exportBusinessesReadyCsv: async (
    params: Record<string, string | number | undefined> = {},
  ): Promise<string> => {
    const baseUrl =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
    const response = await fetch(
      `${baseUrl}/api/intelligence/businesses/export-csv${toQueryString(params)}`,
      { credentials: 'include' },
    );
    if (!response.ok) {
      throw new Error(`CSV export failed (HTTP ${response.status}).`);
    }
    return response.text();
  },

  exportCollegesReadyCsv: async (
    params: Record<string, string | number | undefined> = {},
  ): Promise<string> => {
    const baseUrl =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
    const response = await fetch(
      `${baseUrl}/api/intelligence/colleges/export-csv${toQueryString(params)}`,
      { credentials: 'include' },
    );
    if (!response.ok) {
      throw new Error(`CSV export failed (HTTP ${response.status}).`);
    }
    return response.text();
  },

  getBusinesses: (params: Record<string, string | number | boolean | undefined>) =>
    apiRequest<{
      items: BusinessIntelRecord[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/intelligence/businesses${toQueryString(params)}`),

  getColleges: (params: Record<string, string | number | undefined>) =>
    apiRequest<{
      items: CollegeIntelRecord[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/intelligence/colleges${toQueryString(params)}`),

  getLeadDetail: (entityType: IntelEntityType, id: string) =>
    apiRequest<{
      entityType: IntelEntityType;
      entity: CompanyIntelRecord | BusinessIntelRecord | CollegeIntelRecord;
      contacts: Array<{
        _id: string;
        contactType: string;
        email?: string;
        phone?: string;
        source: string;
        sourceProvider?: string;
        sourceUrl?: string;
        discoveredAt?: string;
        verificationMethod: string;
        confidenceLevel: string;
        enrichmentStatus: string;
      }>;
      activities: Array<{
        _id: string;
        activityType: string;
        summary: string;
        createdAt: string;
      }>;
      sourceRecords: Array<{
        source: string;
        sourceRecordId: string;
        fetchedAt: string;
      }>;
    }>(`/api/intelligence/leads/${entityType}/${id}`),

  updateLeadStage: (entityType: IntelEntityType, id: string, crmStage: string) =>
    apiRequest(`/api/intelligence/leads/${entityType}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ crmStage }),
    }),

  addLeadActivity: (
    entityType: IntelEntityType,
    id: string,
    payload: { activityType: 'note' | 'call' | 'email'; summary: string }
  ) =>
    apiRequest(`/api/intelligence/leads/${entityType}/${id}/activities`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  triggerEnrichment: (entityType: IntelEntityType, id: string, forceRefresh = true) =>
    apiRequest<{ queued?: boolean; reason?: string; queuedJobId: string }>(
      `/api/intelligence/leads/${entityType}/${id}/enrich`,
      { method: 'POST', body: JSON.stringify({ forceRefresh }) }
    ),

  triggerBatchEnrichment: (entityType: IntelEntityType, limit = 10) =>
    apiRequest<{
      queuedCount: number;
      skippedCount?: number;
      alreadyCompletedCount?: number;
    }>('/api/intelligence/enrich-batch', {
      method: 'POST',
      body: JSON.stringify({ entityType, limit }),
    }),

  getSources: () => apiRequest<{ sources: SourceDto[] }>('/api/sources'),

  getSourceFreshness: (code = 'data_gov_mca') =>
    apiRequest<{ freshness: SourceFreshnessDto }>(`/api/sources/${code}/freshness`),

  refreshSourceMetadata: (code = 'data_gov_mca') =>
    apiRequest<{ freshness: SourceFreshnessDto }>(
      `/api/sources/${code}/refresh-metadata`,
      { method: 'POST' }
    ),

  toggleSource: (code: string) =>
    apiRequest<{ source: SourceDto }>(`/api/sources/${code}/toggle`, {
      method: 'PATCH',
    }),

  triggerSync: (code: string, stateCode?: string) =>
    apiRequest<{ queuedJobId: string }>(`/api/sources/${code}/sync`, {
      method: 'POST',
      body: JSON.stringify(stateCode ? { stateCode } : {}),
    }),

  triggerLiveRefresh: (stateCode?: string) =>
    apiRequest<{ triggered: boolean; queued: string[]; reason?: string }>(
      '/api/sources/live-refresh',
      {
        method: 'POST',
        body: JSON.stringify(stateCode ? { stateCode } : {}),
      }
    ),

  importCsv: (payload: {
    entityType: IntelEntityType;
    source: string;
    csvText: string;
  }) =>
    apiRequest<{ syncJob: SyncJobDto }>('/api/sources/import-csv', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getQueues: () =>
    apiRequest<{ queues: QueueSummaryDto[] }>('/api/jobs/queues'),

  getWorkerHealth: () =>
    apiRequest<{ worker: WorkerHealthDto }>('/api/jobs/worker-health'),

  getStatesCoverage: () =>
    apiRequest<{
      totalStatesConfigured: number;
      statesWithData: number;
      states: StateCoverageItemDto[];
    }>('/api/intelligence/states-coverage'),

  getJobHistory: (page = 1) =>
    apiRequest<{
      jobs: SyncJobDto[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/jobs/history?page=${page}`),

  retryJob: (queueName: string, jobId: string) =>
    apiRequest(`/api/jobs/${encodeURIComponent(queueName)}/${encodeURIComponent(jobId)}/retry`, {
      method: 'POST',
    }),

  getSuppression: () =>
    apiRequest<{ entries: SuppressionDto[] }>('/api/suppression'),

  addSuppression: (payload: {
    identifierType: 'email' | 'phone' | 'domain' | 'entity';
    identifierValue: string;
    reason: string;
  }) =>
    apiRequest('/api/suppression', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeSuppression: (id: string) =>
    apiRequest(`/api/suppression/${id}`, { method: 'DELETE' }),
};
