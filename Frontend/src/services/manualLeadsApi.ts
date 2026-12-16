import { apiRequest } from './apiClient';

export interface ManualLeadRecord {
  _id: string;
  companyName: string;
  contactName?: string;
  registrationNumber?: string;
  location?: string;
  industry?: string;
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
  source?: 'manual_form' | 'manual_csv';
  createdBy?: string;
  lastEnrichedAt?: string;
  createdAt?: string;
}

export interface ManualLeadInput {
  companyName: string;
  contactName?: string;
  registrationNumber?: string;
  location?: string;
  industry?: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  crmStage?: string;
  notes?: string;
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

function getBaseUrl(): string {
  return (
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || ''
  );
}

export const manualLeadsApi = {
  list: (params: Record<string, string | number | undefined>) =>
    apiRequest<{
      items: ManualLeadRecord[];
      pagination: { page: number; pageSize: number; total: number };
    }>(`/api/manual-leads${toQueryString(params)}`),

  create: (payload: ManualLeadInput) =>
    apiRequest<{ entity: ManualLeadRecord }>('/api/manual-leads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (id: string, payload: Partial<ManualLeadInput>) =>
    apiRequest<{ entity: ManualLeadRecord }>(`/api/manual-leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  remove: (id: string) =>
    apiRequest<void>(`/api/manual-leads/${id}`, {
      method: 'DELETE',
    }),

  importCsv: (csv: string) =>
    apiRequest<{
      totalRows: number;
      added: number;
      skipped: number;
      failed: number;
      errors: Array<{ row: number; reason: string }>;
    }>('/api/manual-leads/import-csv', {
      method: 'POST',
      body: JSON.stringify({ csv }),
    }),

  enrichSingle: (id: string) =>
    apiRequest<{ entity: ManualLeadRecord }>(`/api/manual-leads/${id}/enrich`, {
      method: 'POST',
    }),

  enrichBatch: (limit = 10) =>
    apiRequest<{ processed: number; enriched: number }>(
      '/api/manual-leads/enrich-batch',
      {
        method: 'POST',
        body: JSON.stringify({ limit }),
      },
    ),

  exportCsv: async (
    params: Record<string, string | number | undefined> = {},
  ): Promise<string> => {
    const response = await fetch(
      `${getBaseUrl()}/api/manual-leads/export-csv${toQueryString(params)}`,
      { credentials: 'include' },
    );
    if (!response.ok) {
      throw new Error(`CSV export failed (HTTP ${response.status}).`);
    }
    return response.text();
  },

  downloadTemplate: async (): Promise<string> => {
    const response = await fetch(`${getBaseUrl()}/api/manual-leads/template-csv`, {
      credentials: 'include',
    });
    if (!response.ok) {
      throw new Error(`Template download failed (HTTP ${response.status}).`);
    }
    return response.text();
  },
};
