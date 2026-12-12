import { apiRequest } from './apiClient';

export interface SamGovRecord {
  _id: string;
  ueiSAM: string;
  cageCode?: string;
  legalBusinessName: string;
  dbaName?: string;
  registrationStatus: string;
  registrationDate?: string;
  registrationExpirationDate?: string;
  physicalAddress?: string;
  city?: string;
  stateOrProvince?: string;
  zipCode?: string;
  countryCode?: string;
  pocName?: string;
  pocTitle?: string;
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

export const samGovApi = {
  list: (params: Record<string, string | number | undefined>) =>
    apiRequest<{
      items: SamGovRecord[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/sam-gov${toQueryString(params)}`),

  syncLive: (payload?: {
    pages?: number;
    startPage?: number;
    q?: string;
    state?: string;
  }) =>
    apiRequest<{
      fetched: number;
      added: number;
      updated: number;
      totalRecords: number;
      nextPage: number;
    }>('/api/sam-gov/sync', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  enrichSingle: (id: string) =>
    apiRequest<{ entity: SamGovRecord }>(`/api/sam-gov/${id}/enrich`, {
      method: 'POST',
    }),

  enrichBatch: (limit = 10) =>
    apiRequest<{ processed: number; enriched: number }>('/api/sam-gov/enrich-batch', {
      method: 'POST',
      body: JSON.stringify({ limit }),
    }),

  updateLead: (id: string, payload: { crmStage?: string; notes?: string }) =>
    apiRequest<{ entity: SamGovRecord }>(`/api/sam-gov/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  exportCsv: async (
    params: Record<string, string | number | undefined> = {},
  ): Promise<string> => {
    const baseUrl =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
    const response = await fetch(
      `${baseUrl}/api/sam-gov/export-csv${toQueryString(params)}`,
      { credentials: 'include' },
    );
    if (!response.ok) {
      throw new Error(`CSV export failed (HTTP ${response.status}).`);
    }
    return response.text();
  },
};
