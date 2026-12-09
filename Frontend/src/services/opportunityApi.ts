import { apiRequest } from './apiClient';

export type OpportunityDto = {
  _id: string; title: string; description: string; opportunityType: 'marketplace_project' | 'business_prospect'; source: string; sourceName?: string; sourceUrl?: string;
  clientName?: string; category: string; technologies: string[]; requiredSkills: string[]; scope?: string; relevanceScore: number;
  scoreBreakdown: Array<{ factor: string; points: number; maxPoints: number; reason: string }>;
  reviewStatus: 'pending' | 'qualified' | 'rejected'; salesStage: 'new' | 'contacted' | 'meeting' | 'proposal' | 'won' | 'lost';
  permissionStatus: string; isTestData: boolean; budget?: { min?: number; max?: number; currency?: string; period?: string }; createdAt: string;
};

export type CapabilitySettings = {
  companyName: string; capabilities: Array<{ name: string; technologies: string[]; keywords: string[] }>;
  preferredCategories: string[]; preferredProjectTypes: string[]; minimumBudget: number; targetBudget: number; maximumTeamSize: number; scopeKeywords: string[]; excludedKeywords: string[];
};

export const opportunityApi = {
  dashboard: () => apiRequest<{ total: number; pending: number; qualified: number; rejected: number; pipeline: Record<string, number>; top: OpportunityDto[]; externalIntegration: string }>('/api/opportunities/dashboard'),
  list: (params: Record<string, string | number | undefined>) => apiRequest<{ items: OpportunityDto[]; pagination: { page: number; pageSize: number; total: number } }>(`/api/opportunities${toQuery(params)}`),
  create: (payload: Record<string, unknown>) => apiRequest<{ opportunity: OpportunityDto; duplicate: boolean }>('/api/opportunities', { method: 'POST', body: JSON.stringify(payload) }),
  review: (id: string, status: 'qualified' | 'rejected', note: string) => apiRequest<{ opportunity: OpportunityDto }>(`/api/opportunities/${id}/review`, { method: 'PATCH', body: JSON.stringify({ status, note }) }),
  pipeline: (id: string, payload: Record<string, unknown>) => apiRequest<{ opportunity: OpportunityDto }>(`/api/opportunities/${id}/pipeline`, { method: 'PATCH', body: JSON.stringify(payload) }),
  importCsv: (csvText: string) => apiRequest<{ created: number; duplicates: number; failed: number; errors: string[] }>('/api/opportunities/import-csv', { method: 'POST', body: JSON.stringify({ csvText }) }),
  capabilities: () => apiRequest<{ settings: CapabilitySettings }>('/api/opportunities/capabilities'),
  saveCapabilities: (settings: Partial<CapabilitySettings>) => apiRequest<{ settings: CapabilitySettings; rescored: number }>('/api/opportunities/capabilities', { method: 'PATCH', body: JSON.stringify(settings) }),
  connectors: () => apiRequest<{ connectors: Array<{ code: string; name: string; status: string; credentialPresent: boolean; credentialsVerified: boolean; permissionVerified: boolean; explicitlyEnabled: boolean; canCollect: boolean; credentialEnv: string }> }>('/api/opportunities/connectors'),
  updateConnector: (code: string, payload: Record<string, unknown>) => apiRequest(`/api/opportunities/connectors/${code}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  collect: () => apiRequest('/api/opportunities/collect', { method: 'POST' }),
};

function toQuery(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== '') query.set(key, String(value)); });
  return query.size ? `?${query.toString()}` : '';
}