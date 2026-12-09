import { apiRequest } from './apiClient';

export type EmploymentType = 'Full-time' | 'Part-time' | 'Internship' | 'Contract';
export type WorkMode = 'On-site' | 'Remote' | 'Hybrid';
export type JobPositionStatus = 'Draft' | 'Published' | 'Closed';

export interface CareerPosition {
  id: string;
  title: string;
  department: string;
  employmentType: EmploymentType;
  location: string;
  workMode: WorkMode;
  vacancies: number;
  experience: string;
  salaryRange: string;
  shortDescription: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  applicationInstructions: string;
  applicationUrl: string;
  applicationDeadline: string | null;
  status: JobPositionStatus;
  applicantCount?: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CareerPositionInput {
  title: string;
  department: string;
  employmentType: EmploymentType;
  location: string;
  workMode: WorkMode;
  vacancies: number;
  experience: string;
  salaryRange: string;
  shortDescription: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  applicationInstructions: string;
  applicationUrl: string;
  applicationDeadline: string | null;
  status: JobPositionStatus;
}

export interface CareerApplicationRecord {
  id: string;
  jobPositionId: string;
  positionTitle: string;
  department?: string;
  name: string;
  email: string;
  phone: string;
  resumeFileName: string;
  resumeFileSizeKb: number;
  resumeMimeType?: string;
  hasResumeFile?: boolean;
  storageReference: string;
  coverNote?: string;
  status: string;
  submittedAt: string;
}

export const careerApi = {
  // Public endpoints
  listPublic: () =>
    apiRequest<{ positions: CareerPosition[] }>('/api/careers'),

  getPublic: (id: string) =>
    apiRequest<{ position: CareerPosition }>(`/api/careers/${id}`),

  applyToPosition: (
    id: string,
    payload: {
      name: string;
      email: string;
      phone: string;
      resumeFileName: string;
      resumeFileSizeKb: number;
      resumeMimeType?: string;
      resumeDataBase64?: string;
      storageReference: string;
      coverNote: string;
    }
  ) =>
    apiRequest<{ application: CareerApplicationRecord }>(`/api/careers/${id}/apply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin endpoints
  listAdmin: (params?: { q?: string; department?: string; status?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q?.trim()) sp.set('q', params.q.trim());
    if (params?.department && params.department !== 'all') {
      sp.set('department', params.department);
    }
    if (params?.status && params.status !== 'all') {
      sp.set('status', params.status);
    }
    const qs = sp.toString();
    return apiRequest<{ positions: CareerPosition[] }>(
      `/api/admin/careers${qs ? `?${qs}` : ''}`
    );
  },

  getAdmin: (id: string) =>
    apiRequest<{ position: CareerPosition; applications: CareerApplicationRecord[] }>(
      `/api/admin/careers/${id}`
    ),

  createAdmin: (payload: CareerPositionInput) =>
    apiRequest<{ position: CareerPosition }>('/api/admin/careers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdmin: (id: string, payload: CareerPositionInput) =>
    apiRequest<{ position: CareerPosition }>(`/api/admin/careers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateStatusAdmin: (id: string, status: JobPositionStatus) =>
    apiRequest<{ position: CareerPosition }>(`/api/admin/careers/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteAdmin: (id: string) =>
    apiRequest<{ id: string; preservedApplications: number }>(
      `/api/admin/careers/${id}`,
      { method: 'DELETE' }
    ),

  listApplicationsAdmin: (jobPositionId?: string) => {
    const qs = jobPositionId
      ? `?jobPositionId=${encodeURIComponent(jobPositionId)}`
      : '';
    return apiRequest<{ applications: CareerApplicationRecord[] }>(
      `/api/admin/careers/applications${qs}`
    );
  },

  fetchApplicationResumeBlob: async (
    applicationId: string
  ): Promise<{ blob: Blob; mimeType: string }> => {
    const baseUrl =
      (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ||
      '';
    const res = await fetch(
      `${baseUrl}/api/admin/careers/applications/${applicationId}/resume`,
      { credentials: 'include' }
    );
    if (!res.ok) {
      const errJson = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      throw new Error(
        errJson?.message || 'Unable to load resume file for this application.'
      );
    }
    const blob = await res.blob();
    return {
      blob,
      mimeType: blob.type || res.headers.get('Content-Type') || 'application/pdf',
    };
  },

  emailApplicationAdmin: (
    applicationId: string,
    payload: { subject: string; body: string }
  ) =>
    apiRequest<{ messageId?: string; to: string }>(
      `/api/admin/careers/applications/${applicationId}/email`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  deleteApplicationAdmin: (applicationId: string) =>
    apiRequest<{ id: string }>(`/api/admin/careers/applications/${applicationId}`, {
      method: 'DELETE',
    }),
};
