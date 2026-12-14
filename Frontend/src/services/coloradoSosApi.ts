import { apiRequest } from './apiClient';

export interface ColoradoSosRecord {
  _id: string;
  entityId: string;
  entityName: string;
  entityStatus: string;
  entityType?: string;
  entityFormDate?: string;
  principalAddress?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  agentName?: string;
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

export const coloradoSosApi = {
  list: (params: Record<string, string | number | undefined>) =>
    apiRequest<{
      items: ColoradoSosRecord[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/colorado-sos${toQueryString(params)}`),

  syncLive: (payload?: {
    limit?: number;
    offset?: number;
    q?: string;
    city?: string;
  }) =>
    apiRequest<{
      fetched: number;
      added: number;
      updated: number;
      nextOffset: number;
    }>('/api/colorado-sos/sync', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  enrichSingle: (id: string) =>
    apiRequest<{ entity: ColoradoSosRecord }>(`/api/colorado-sos/${id}/enrich`, {
      method: 'POST',
    }),

  enrichBatch: (limit = 10) =>
    apiRequest<{ processed: number; enriched: number }>('/api/colorado-sos/enrich-batch', {
      method: 'POST',
      body: JSON.stringify({ limit }),
    }),

  updateLead: (id: string, payload: { crmStage?: string; notes?: string }) =>
    apiRequest<{ entity: ColoradoSosRecord }>(`/api/colorado-sos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  exportCsv: async (
    params: Record<string, string | number | undefined> = {},
  ): Promise<string> => {
    const baseUrl =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
    const response = await fetch(
      `${baseUrl}/api/colorado-sos/export-csv${toQueryString(params)}`,
      { credentials: 'include' },
    );
    if (!response.ok) {
      throw new Error(`CSV export failed (HTTP ${response.status}).`);
    }
    return response.text();
  },
};
