import { apiRequest } from './apiClient';

export interface CompaniesHouseRecord {
  _id: string;
  companyNumber: string;
  companyName: string;
  companyStatus: string;
  companyType?: string;
  dateOfCreation?: string;
  registeredAddress?: string;
  locality?: string;
  region?: string;
  postalCode?: string;
  sicCodes?: string[];
  website?: string;
  websiteVerified?: boolean;
  websiteStatus?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactSource?: string;
  enrichmentOutcome?: string;
  leadScore: number;
  crmStage?: string;
  notes?: string;
  sourceUrl?: string;
  lastSyncedAt?: string;
  lastEnrichedAt?: string;
  createdAt?: string;
}

function toQueryString(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      sp.set(key, String(value));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const companiesHouseApi = {
  list: (params: Record<string, string | number | undefined>) =>
    apiRequest<{
      items: CompaniesHouseRecord[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/companies-house${toQueryString(params)}`),

  syncLive: (payload?: {
    size?: number;
    startIndex?: number;
    query?: string;
    location?: string;
    companyStatus?: string;
  }) =>
    apiRequest<{
      fetched: number;
      added: number;
      updated: number;
      totalHits: number;
      nextStartIndex: number;
    }>('/api/companies-house/sync', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  enrichSingle: (id: string) =>
    apiRequest<{ company: CompaniesHouseRecord }>(`/api/companies-house/${id}/enrich`, {
      method: 'POST',
    }),

  enrichBatch: (limit = 10) =>
    apiRequest<{ processed: number; enriched: number }>('/api/companies-house/enrich-batch', {
      method: 'POST',
      body: JSON.stringify({ limit }),
    }),

  updateLead: (id: string, payload: { crmStage?: string; notes?: string }) =>
    apiRequest<{ company: CompaniesHouseRecord }>(`/api/companies-house/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  exportCsv: async (
    params: Record<string, string | number | undefined> = {},
  ): Promise<string> => {
    const baseUrl =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
    const response = await fetch(
      `${baseUrl}/api/companies-house/export-csv${toQueryString(params)}`,
      { credentials: 'include' },
    );
    if (!response.ok) {
      throw new Error(`CSV export failed (HTTP ${response.status}).`);
    }
    return response.text();
  },
};
