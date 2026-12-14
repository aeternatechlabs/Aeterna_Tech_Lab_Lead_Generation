import { apiRequest } from './apiClient';

export interface TenderbRecord {
  _id: string;
  sourceId: string;
  source?: string;
  country?: string;
  buyer?: string;
  title: string;
  description?: string;
  summary?: string;
  noticeType: string;
  nature?: string;
  cpv?: string;
  valueAmount?: string;
  valueCurrency?: string;
  postedDate?: string;
  deadline?: string;
  sourceUrl?: string;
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

export const tenderbApi = {
  list: (params: Record<string, string | number | undefined>) =>
    apiRequest<{
      items: TenderbRecord[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/tenderb${toQueryString(params)}`),

  syncLive: (payload?: {
    limit?: number;
    offset?: number;
    keyword?: string;
    country?: string;
  }) =>
    apiRequest<{
      fetched: number;
      added: number;
      updated: number;
      totalRecords: number;
      nextOffset: number;
    }>('/api/tenderb/sync', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  enrichSingle: (id: string) =>
    apiRequest<{ tender: TenderbRecord }>(`/api/tenderb/${id}/enrich`, {
      method: 'POST',
    }),

  enrichBatch: (limit = 10) =>
    apiRequest<{ processed: number; enriched: number }>('/api/tenderb/enrich-batch', {
      method: 'POST',
      body: JSON.stringify({ limit }),
    }),

  updateLead: (id: string, payload: { crmStage?: string; notes?: string }) =>
    apiRequest<{ tender: TenderbRecord }>(`/api/tenderb/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  exportCsv: async (
    params: Record<string, string | number | undefined> = {},
  ): Promise<string> => {
    const baseUrl =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
    const response = await fetch(
      `${baseUrl}/api/tenderb/export-csv${toQueryString(params)}`,
      { credentials: 'include' },
    );
    if (!response.ok) {
      throw new Error(`CSV export failed (HTTP ${response.status}).`);
    }
    return response.text();
  },
};
