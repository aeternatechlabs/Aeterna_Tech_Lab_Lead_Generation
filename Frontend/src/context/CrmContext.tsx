import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../services/apiClient';
import { useAuth } from './AuthContext';
import {
  ActivityItem,
  AdminInvitation,
  AdminRegistrationRequest,
  AdminUser,
  CallLog,
  DataSourceProvider,
  EmailMessage,
  IntegrationSettings,
  JobApplication,
  Meeting,
  MeetingRequest,
  Organisation,
  OrganisationOpportunity,
  PublicEnquiry,
  ResearchResult,
  TeamCalendarMember,
} from '../types/crm';
import {
  INITIAL_CALLS,
  INITIAL_DATA_SOURCES,
  INITIAL_ENQUIRIES,
  INITIAL_ORGANISATIONS,
  INITIAL_RESEARCH_RESULTS,
} from '../data/mockData';

const DEFAULT_SETTINGS: IntegrationSettings = {
  googleCalendarConnected: false,
  googleCalendarEmail: '',
  emailProvider: 'Resend',
  emailSenderAddress: 'contact@notifications.aeternatechlabs.com',
  emailConnected: false,
  callingProvider: 'Exotel',
  callingNumber: '',
  callingConnected: false,
  crmApiEndpoint: '/api/crm',
  crmApiConnected: true,
  crmEnvironment: 'Production',
  crmLastSync: 'Live',
  crmErrorStatus: null,
};

interface CrmContextValue {
  organisations: Organisation[];
  dataSources: DataSourceProvider[];
  researchResults: ResearchResult[];
  meetings: Meeting[];
  meetingRequests: MeetingRequest[];
  teamCalendars: TeamCalendarMember[];
  calls: CallLog[];
  emails: EmailMessage[];
  enquiries: PublicEnquiry[];
  applications: JobApplication[];
  admins: AdminUser[];
  invitations: AdminInvitation[];
  registrationRequests: AdminRegistrationRequest[];
  activity: ActivityItem[];
  settings: IntegrationSettings;

  addOrganisation: (org: Omit<Organisation, 'id' | 'addedAt' | 'contacts' | 'opportunities' | 'researchEvidence'> & { researchEvidence?: string }) => void;
  updateOrganisation: (id: string, patch: Partial<Organisation>) => void;
  archiveOrganisation: (id: string) => void;
  addOpportunityToOrg: (orgId: string, opp: Omit<OrganisationOpportunity, 'id' | 'crmTransferred'>) => void;
  transferOpportunityToCrm: (orgId: string, oppId: string) => { ok: boolean; error?: string };

  importCsvOrganisations: (
    sourceName: string,
    rows: { name: string; type: Organisation['type']; industry: string; location: string; website: string }[]
  ) => void;
  addResearchSampleDiscovery: (sourceName: string) => void;
  verifyResearchResult: (id: string) => void;
  promoteResearchToOrganisation: (id: string) => void;

  toggleTeamCalendarConnection: (memberId: string) => void;
  addTeamCalendarMember: (name: string, email: string) => void;
  removeTeamCalendarMember: (memberId: string) => void;
  checkMemberAvailability: (memberName: string, date: string, time: string) => { available: boolean; reason?: string };
  addMeeting: (meeting: Omit<Meeting, 'id'>) => void;
  updateMeeting: (id: string, patch: Partial<Meeting>) => void;
  cancelMeeting: (id: string) => void;
  submitMeetingRequest: (
    request: Omit<MeetingRequest, 'id' | 'submittedDate' | 'status'>
  ) => Promise<string>;
  approveMeetingRequest: (
    id: string,
    confirmedDate?: string,
    confirmedTime?: string
  ) => void;
  rejectMeetingRequest: (id: string, reason: string) => void;
  suggestMeetingRequestTime: (
    id: string,
    suggestedDate: string,
    suggestedTime: string,
    message?: string
  ) => void;
  completeMeetingRequest: (id: string) => void;
  calcomConnected: boolean;
  syncCalcomNow: () => Promise<{ imported: number; updated: number; pushed: number } | null>;

  addCallLog: (call: Omit<CallLog, 'id'>) => void;
  updateCallNotes: (id: string, notes: string, followUpReminder: string | null) => void;

  sendEmail: (
    email: Omit<EmailMessage, 'id' | 'dateTime' | 'deliveryStatus' | 'folder'> & {
      folder?: EmailMessage['folder'];
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  retryEmail: (id: string) => void;
  deleteEmail: (id: string) => Promise<boolean>;

  submitPublicEnquiry: (enquiry: Omit<PublicEnquiry, 'id' | 'submittedAt' | 'status'>) => void;
  updateEnquiryStatus: (id: string, status: PublicEnquiry['status']) => void;
  submitJobApplication: (application: Omit<JobApplication, 'id' | 'submittedAt'>) => void;

  createInvitation: (
    email: string,
    role: AdminUser['role']
  ) => Promise<AdminInvitation & { emailSent?: boolean; emailError?: string; apiError?: string }>;
  revokeInvitation: (id: string) => void;
  markInvitationUsed: (
    code: string,
    user: { name: string; email: string; role: AdminUser['role'] }
  ) => void;
  submitRegistrationRequest: (req: Omit<AdminRegistrationRequest, 'id' | 'submittedAt' | 'status'>) => void;
  reviewRegistrationRequest: (id: string, decision: 'Approved' | 'Rejected') => void;
  updateAdminRole: (id: string, role: AdminUser['role']) => void;
  toggleAdminAccess: (id: string, active: boolean) => Promise<boolean>;
  updateSettings: (patch: Partial<IntegrationSettings>) => void;
  monthlyPipelineChart: Array<{
    month: string;
    enquiries: number;
    opportunities: number;
  }>;
}

function buildEmptyMonthlyChart(): Array<{
  month: string;
  enquiries: number;
  opportunities: number;
}> {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const list: Array<{ month: string; enquiries: number; opportunities: number }> = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    list.push({ month: names[d.getMonth()], enquiries: 0, opportunities: 0 });
  }
  return list;
}

const globalForCrm = globalThis as typeof globalThis & {
  __AETERNA_CRM_CONTEXT__?: React.Context<CrmContextValue | undefined>;
};

const CrmContext =
  globalForCrm.__AETERNA_CRM_CONTEXT__ ??
  (globalForCrm.__AETERNA_CRM_CONTEXT__ = createContext<CrmContextValue | undefined>(undefined));

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const { adminUser } = useAuth();
  const [organisations, setOrganisations] = useState<Organisation[]>(INITIAL_ORGANISATIONS);
  const [dataSources, setDataSources] = useState<DataSourceProvider[]>(INITIAL_DATA_SOURCES);
  const [researchResults, setResearchResults] = useState<ResearchResult[]>(INITIAL_RESEARCH_RESULTS);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [meetingRequests, setMeetingRequests] = useState<MeetingRequest[]>([]);
  const [teamCalendars, setTeamCalendars] = useState<TeamCalendarMember[]>([]);
  const [calls, setCalls] = useState<CallLog[]>(INITIAL_CALLS);
  const [emails, setEmails] = useState<EmailMessage[]>([]);
  const [enquiries, setEnquiries] = useState<PublicEnquiry[]>(INITIAL_ENQUIRIES);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [invitations, setInvitations] = useState<AdminInvitation[]>([]);
  const [registrationRequests, setRegistrationRequests] = useState<AdminRegistrationRequest[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [settings, setSettings] = useState<IntegrationSettings>(DEFAULT_SETTINGS);
  const [calcomConnected, setCalcomConnected] = useState(false);
  const [monthlyPipelineChart, setMonthlyPipelineChart] = useState(buildEmptyMonthlyChart);

  useEffect(() => {
    if (!adminUser) return;
    let active = true;

    const loadSnapshot = () => {
      apiRequest<{
        enquiries: Array<PublicEnquiry & { _id?: string; createdAt?: string }>;
        meetingRequests: Array<MeetingRequest & { _id?: string; requestCode?: string; createdAt?: string }>;
        meetings?: Array<Meeting & { _id?: string }>;
        calls: Array<CallLog & { _id?: string }>;
        emails: Array<EmailMessage & { _id?: string }>;
        monthlyPipelineChart?: Array<{ month: string; enquiries: number; opportunities: number }>;
        workspaceSettings?: {
          integrationSettings?: Partial<IntegrationSettings>;
          teamCalendars?: TeamCalendarMember[];
        };
        admins?: Array<{
          _id: string;
          name: string;
          email: string;
          role?: string;
          isActive?: boolean;
          lastLoginAt?: string;
        }>;
        invitations?: Array<{
          _id: string;
          email: string;
          role?: string;
          createdAt?: string;
          expiresAt?: string;
          usedAt?: string;
        }>;
        calcomConnected?: boolean;
        resendConnected?: boolean;
      }>('/api/crm/snapshot')
        .then((snap) => {
          if (!active) return;
          setCalcomConnected(Boolean(snap.calcomConnected));
          if (Array.isArray(snap.admins)) {
            setAdmins(
              snap.admins.map((a) => ({
                id: a._id,
                name: a.name,
                email: a.email,
                role: a.role === 'superadmin' ? 'Principal Admin' : 'Research Lead',
                status: a.isActive === false ? 'Pending' : 'Active',
                lastActive: a.lastLoginAt
                  ? a.lastLoginAt.slice(0, 16).replace('T', ' ')
                  : 'Active',
                avatarTone: a.role === 'superadmin' ? 'coral' : 'sage',
              }))
            );
          }
          if (Array.isArray(snap.invitations)) {
            setInvitations(
              snap.invitations.map((inv) => ({
                id: inv._id,
                email: inv.email,
                role: inv.role === 'superadmin' ? 'Principal Admin' : 'Research Lead',
                code: inv._id.slice(-8).toUpperCase(),
                createdAt: inv.createdAt?.slice(0, 10) || '',
                expiresAt: inv.expiresAt?.slice(0, 10) || '',
                status: inv.usedAt ? 'Used' : 'Active',
              }))
            );
          }
          if (snap.enquiries?.length) {
            setEnquiries(
              snap.enquiries.map((e) => ({
                ...e,
                id: e._id || e.id,
                submittedAt: e.submittedAt || e.createdAt?.slice(0, 16).replace('T', ' ') || '',
              }))
            );
          }
          if (Array.isArray(snap.meetingRequests)) {
            setMeetingRequests(
              snap.meetingRequests.map((m) => ({
                ...m,
                id: m.requestCode || m._id || m.id,
                submittedDate: m.submittedDate || m.createdAt?.slice(0, 10) || '',
              }))
            );
          }
          if (Array.isArray(snap.meetings)) {
            setMeetings(snap.meetings.map((m) => ({ ...m, id: m._id || m.id })));
          }
          if (snap.calls?.length) {
            setCalls(snap.calls.map((c) => ({ ...c, id: c._id || c.id })));
          }
          if (Array.isArray(snap.emails)) {
            setEmails(snap.emails.map((m) => ({ ...m, id: m._id || m.id })));
          }
          if (snap.workspaceSettings?.integrationSettings || snap.resendConnected !== undefined) {
            setSettings((prev) => ({
              ...prev,
              ...snap.workspaceSettings?.integrationSettings,
              ...(snap.resendConnected !== undefined
                ? { emailConnected: Boolean(snap.resendConnected), emailProvider: 'Resend' }
                : {}),
              ...(snap.calcomConnected !== undefined
                ? { googleCalendarConnected: Boolean(snap.calcomConnected) }
                : {}),
            }));
          }
          if (Array.isArray(snap.workspaceSettings?.teamCalendars)) {
            setTeamCalendars(snap.workspaceSettings.teamCalendars);
          }
          if (Array.isArray(snap.monthlyPipelineChart) && snap.monthlyPipelineChart.length > 0) {
            setMonthlyPipelineChart(snap.monthlyPipelineChart);
          }
        })
        .catch(() => {
          // Keep current state if backend snapshot fails transiently
        });
    };

    loadSnapshot();
    const timer = window.setInterval(loadSnapshot, 20_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [adminUser]);

  const pushActivity = (
    type: ActivityItem['type'],
    description: string,
    actor = 'Admin User'
  ) => {
    const item: ActivityItem = {
      id: `act-${Date.now()}`,
      type,
      description,
      actor,
      timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    setActivity((prev) => [item, ...prev].slice(0, 16));
  };

  const addOrganisation: CrmContextValue['addOrganisation'] = (org) => {
    const newOrg: Organisation = {
      ...org,
      id: `org-${Date.now().toString().slice(-4)}`,
      addedAt: new Date().toISOString().slice(0, 10),
      researchEvidence: org.researchEvidence || `Added via ${org.dataSource}`,
      contacts: [
        {
          id: `cnt-${Date.now().toString().slice(-4)}`,
          name: org.contactPerson || 'Primary Contact',
          role: 'Point of Contact',
          email: org.contactEmail,
          phone: org.contactPhone,
          primary: true,
        },
      ],
      opportunities: [],
    };
    setOrganisations((prev) => [newOrg, ...prev]);
    pushActivity('organisation', `Added organisation ${org.name} (${org.dataSource})`, 'Ananya Sharma');
  };

  const updateOrganisation: CrmContextValue['updateOrganisation'] = (id, patch) => {
    setOrganisations((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
    pushActivity('organisation', `Updated organisation record #${id}`, 'Ananya Sharma');
  };

  const archiveOrganisation = (id: string) => {
    const target = organisations.find((o) => o.id === id);
    setOrganisations((prev) =>
      prev.map((o) => (o.id === id ? { ...o, verificationStatus: 'Archived' } : o))
    );
    if (target) {
      pushActivity('organisation', `Archived ${target.name}`, 'Ananya Sharma');
    }
  };

  const addOpportunityToOrg: CrmContextValue['addOpportunityToOrg'] = (orgId, opp) => {
    const created: OrganisationOpportunity = {
      ...opp,
      id: `opp-${Date.now().toString().slice(-4)}`,
      crmTransferred: false,
    };
    setOrganisations((prev) =>
      prev.map((o) =>
        o.id === orgId ? { ...o, opportunities: [created, ...o.opportunities] } : o
      )
    );
    pushActivity('organisation', `Added opportunity "${opp.title}"`, 'Ananya Sharma');
  };

  const transferOpportunityToCrm = (orgId: string, oppId: string) => {
    if (!settings.crmApiConnected) {
      setSettings((prev) => ({
        ...prev,
        crmErrorStatus: 'Aeterna One CRM API disconnected — configure endpoint in Settings.',
      }));
      return { ok: false, error: 'Aeterna One CRM API is currently disconnected.' };
    }
    const refId = `A1-CRM-${Math.floor(1000 + Math.random() * 9000)}`;
    setOrganisations((prev) =>
      prev.map((o) =>
        o.id === orgId
          ? {
              ...o,
              opportunities: o.opportunities.map((op) =>
                op.id === oppId
                  ? {
                      ...op,
                      stage: 'Transferred to CRM',
                      crmTransferred: true,
                      crmReferenceId: refId,
                    }
                  : op
              ),
            }
          : o
      )
    );
    setSettings((prev) => ({
      ...prev,
      crmLastSync: new Date().toISOString().slice(0, 16).replace('T', ' '),
      crmErrorStatus: null,
    }));
    pushActivity('organisation', `Transferred opportunity to Aeterna One CRM (${refId})`, 'Ananya Sharma');
    return { ok: true };
  };

  const importCsvOrganisations: CrmContextValue['importCsvOrganisations'] = (sourceName, rows) => {
    const nowDate = new Date().toISOString().slice(0, 10);
    const created: Organisation[] = rows.map((row, index) => ({
      id: `org-imp-${Date.now()}-${index}`,
      name: row.name,
      type: row.type,
      industry: row.industry,
      location: row.location,
      dataSource: sourceName,
      website: row.website,
      verificationStatus: 'Pending Review',
      contactPerson: 'Research Contact Pending',
      contactEmail: 'pending@example.com',
      contactPhone: '—',
      notes: `Imported via CSV/Excel from ${sourceName} permitted export.`,
      addedAt: nowDate,
      researchEvidence: `Imported via permitted CSV from ${sourceName} on ${nowDate}.`,
      contacts: [],
      opportunities: [],
    }));
    setOrganisations((prev) => [...created, ...prev]);
    setDataSources((prev) =>
      prev.map((ds) =>
        ds.name === sourceName
          ? { ...ds, lastSyncDate: nowDate, recordCount: ds.recordCount + rows.length }
          : ds
      )
    );
    pushActivity('organisation', `Imported ${rows.length} CSV records from ${sourceName}`, 'Ananya Sharma');
  };

  const addResearchSampleDiscovery = (sourceName: string) => {
    const nowDate = new Date().toISOString().slice(0, 10);
    const sampleItem: ResearchResult = {
      id: `res-${Date.now().toString().slice(-4)}`,
      organisationName: `${sourceName} Discovery — Horizon Photonics Pvt. Ltd.`,
      website: 'https://horizonphotonics.example.in',
      sourceName,
      sourceUrl: 'https://example.org/registry-sample-provenance',
      summary: `Frontend demonstration record discovered via ${sourceName} dataset workflow.`,
      evidenceInfo: `Sample Reference ID: ${sourceName.toUpperCase()}-DEMO-${Math.floor(1000 + Math.random() * 9000)}`,
      collectionDate: nowDate,
      verificationStatus: 'Pending Review',
      confidence: '85% Demonstration Match',
      industry: 'Optoelectronics & Sensors',
      location: 'Bengaluru, Karnataka',
      promoted: false,
    };
    setResearchResults((prev) => [sampleItem, ...prev]);
    setDataSources((prev) =>
      prev.map((ds) =>
        ds.name === sourceName ? { ...ds, lastSyncDate: nowDate, recordCount: ds.recordCount + 1 } : ds
      )
    );
    pushActivity('organisation', `Ran discovery preview on ${sourceName}`, 'Karthik Nair');
  };

  const verifyResearchResult = (id: string) => {
    setResearchResults((prev) =>
      prev.map((r) =>
        r.id === id
          ? { ...r, verificationStatus: 'Verified Fact', confidence: '97% Verified' }
          : r
      )
    );
  };

  const promoteResearchToOrganisation = (id: string) => {
    const item = researchResults.find((r) => r.id === id);
    if (!item || item.promoted) return;
    setResearchResults((prev) => prev.map((r) => (r.id === id ? { ...r, promoted: true } : r)));
    addOrganisation({
      name: item.organisationName,
      type: 'Company',
      industry: item.industry,
      location: item.location,
      dataSource: item.sourceName,
      website: item.website,
      verificationStatus: item.verificationStatus === 'Verified Fact' ? 'Verified' : 'Pending Review',
      contactPerson: 'To be assigned',
      contactEmail: 'research@aeternatechlabs.example',
      contactPhone: '—',
      notes: `Promoted from Research Results (${item.evidenceInfo}).`,
      researchEvidence: item.evidenceInfo,
    });
  };

  const toggleTeamCalendarConnection = (memberId: string) => {
    setTeamCalendars((prev) => {
      const next = prev.map((m) =>
        m.id === memberId
          ? {
              ...m,
              connected: !m.connected,
              lastSync: !m.connected ? new Date().toISOString().slice(0, 16).replace('T', ' ') : null,
            }
          : m
      );
      void apiRequest('/api/crm/settings', {
        method: 'PATCH',
        body: JSON.stringify({ teamCalendars: next }),
      }).catch(() => undefined);
      return next;
    });
  };

  const addTeamCalendarMember = (name: string, email: string) => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || !cleanEmail) return;
    setTeamCalendars((prev) => {
      if (prev.some((m) => m.email.toLowerCase() === cleanEmail)) return prev;
      const next: TeamCalendarMember[] = [
        ...prev,
        {
          id: `cal_${Date.now()}`,
          name: cleanName,
          email: cleanEmail,
          role: 'Team Member',
          connected: true,
          lastSync: new Date().toISOString().slice(0, 16).replace('T', ' '),
          busySlotsByDate: {},
        },
      ];
      void apiRequest('/api/crm/settings', {
        method: 'PATCH',
        body: JSON.stringify({ teamCalendars: next }),
      }).catch(() => undefined);
      return next;
    });
  };

  const removeTeamCalendarMember = (memberId: string) => {
    setTeamCalendars((prev) => {
      const next = prev.filter((m) => m.id !== memberId);
      void apiRequest('/api/crm/settings', {
        method: 'PATCH',
        body: JSON.stringify({ teamCalendars: next }),
      }).catch(() => undefined);
      return next;
    });
  };

  const checkMemberAvailability = (memberName: string, date: string, time: string) => {
    const member = teamCalendars.find((m) => m.name === memberName);
    const conflictMeeting = meetings.find(
      (mtg) =>
        mtg.assignedMember === memberName &&
        mtg.date === date &&
        mtg.time === time &&
        mtg.status === 'Upcoming'
    );
    if (conflictMeeting) {
      return {
        available: false,
        reason: `${memberName} already has "${conflictMeeting.title}" booked at ${time} on ${date}.`,
      };
    }
    const approvedRequestConflict = meetingRequests.find(
      (req) =>
        req.status === 'Approved' &&
        req.assignedSpecialist === memberName &&
        (req.confirmedDate || req.preferredDate) === date &&
        (req.confirmedTime || req.preferredTime) === time
    );
    if (approvedRequestConflict) {
      return {
        available: false,
        reason: `${memberName} already has an approved consultation at ${time} on ${date}.`,
      };
    }
    const busyList = member?.busySlotsByDate[date] ?? [];
    if (busyList.includes(time)) {
      return {
        available: false,
        reason: `${memberName} is currently unavailable at ${time} on ${date}.`,
      };
    }
    return { available: true };
  };

  const addMeeting: CrmContextValue['addMeeting'] = (meeting) => {
    const tempId = `mtg-${Date.now().toString().slice(-4)}`;
    const created: Meeting = { ...meeting, id: tempId };
    setMeetings((prev) => [created, ...prev]);
    void apiRequest<{ meeting: Meeting & { _id?: string } }>('/api/crm/meetings', {
      method: 'POST',
      body: JSON.stringify(meeting),
    })
      .then((res) => {
        if (res?.meeting?._id) {
          setMeetings((prev) =>
            prev.map((m) => (m.id === tempId ? { ...m, id: res.meeting._id! } : m))
          );
        }
      })
      .catch(() => undefined);
    setTeamCalendars((prev) =>
      prev.map((tm) => {
        if (tm.name !== meeting.assignedMember) return tm;
        const current = tm.busySlotsByDate[meeting.date] ?? [];
        return {
          ...tm,
          busySlotsByDate: {
            ...tm.busySlotsByDate,
            [meeting.date]: Array.from(new Set([...current, meeting.time])),
          },
        };
      })
    );
    pushActivity('meeting', `Scheduled meeting "${meeting.title}" with ${meeting.prospectName}`, meeting.assignedMember);
  };

  const updateMeeting: CrmContextValue['updateMeeting'] = (id, patch) => {
    setMeetings((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      void apiRequest(`/api/crm/meetings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }).catch(() => undefined);
    }
    pushActivity('meeting', `Updated meeting #${id}`, 'Ananya Sharma');
  };

  const cancelMeeting = (id: string) => {
    const target = meetings.find((m) => m.id === id);
    setMeetings((prev) =>
      prev.map((m) => (m.id === id ? { ...m, status: 'Cancelled' } : m))
    );
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      void apiRequest(`/api/crm/meetings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Cancelled' }),
      }).catch(() => undefined);
    }
    if (target) {
      pushActivity('meeting', `Cancelled meeting "${target.title}"`, 'Ananya Sharma');
    }
  };

  const submitMeetingRequest: CrmContextValue['submitMeetingRequest'] = async (request) => {
    const res = await apiRequest<{
      requestCode?: string;
      meetingRequest?: MeetingRequest & { requestCode?: string; createdAt?: string };
    }>('/api/crm/public/meeting-requests', {
      method: 'POST',
      body: JSON.stringify(request),
    });

    const realCode =
      res?.requestCode || res?.meetingRequest?.requestCode || `MTG-${Date.now()}`;
    const submittedDate =
      res?.meetingRequest?.createdAt?.slice(0, 10) ||
      new Date().toISOString().slice(0, 10);

    const created: MeetingRequest = {
      ...request,
      id: realCode,
      submittedDate,
      status: 'Pending',
      calcomBookingUid: res?.meetingRequest?.calcomBookingUid,
      calcomMeetingUrl: res?.meetingRequest?.calcomMeetingUrl,
      calcomSyncError: res?.meetingRequest?.calcomSyncError,
    };

    setMeetingRequests((prev) => [created, ...prev]);
    pushActivity(
      'meeting',
      `Received meeting request ${realCode} from ${request.visitorName} (${request.purpose})`,
      request.assignedSpecialist
    );
    return realCode;
  };

  const approveMeetingRequest: CrmContextValue['approveMeetingRequest'] = (
    id,
    confirmedDate,
    confirmedTime
  ) => {
    const target = meetingRequests.find((r) => r.id === id);
    if (!target) return;
    const finalDate = confirmedDate || target.confirmedDate || target.preferredDate;
    const finalTime = confirmedTime || target.confirmedTime || target.preferredTime;

    setMeetingRequests((prev) =>
      prev.map((req) =>
        req.id === id
          ? {
              ...req,
              status: 'Approved',
              confirmedDate: finalDate,
              confirmedTime: finalTime,
            }
          : req
      )
    );

    const linkedMeeting: Meeting = {
      id: `mtg-${id}`,
      title: `${target.purpose} — ${target.companyName || target.visitorName}`,
      prospectName: target.visitorName,
      prospectEmail: target.visitorEmail,
      prospectPhone: target.visitorPhone,
      organisationName: target.companyName || 'Independent Prospect',
      date: finalDate,
      time: finalTime,
      durationMinutes: target.durationMinutes,
      assignedMember: target.assignedSpecialist,
      status: 'Upcoming',
      calendarSyncStatus: 'Pending Sync',
      notes: `${target.notes ? `${target.notes} · ` : ''}Timezone: ${target.timezone}`,
    };

    setMeetings((prev) => {
      const exists = prev.some((m) => m.id === linkedMeeting.id);
      return exists
        ? prev.map((m) => (m.id === linkedMeeting.id ? linkedMeeting : m))
        : [linkedMeeting, ...prev];
    });

    setTeamCalendars((prev) =>
      prev.map((tm) => {
        if (tm.name !== target.assignedSpecialist) return tm;
        const current = tm.busySlotsByDate[finalDate] ?? [];
        return {
          ...tm,
          busySlotsByDate: {
            ...tm.busySlotsByDate,
            [finalDate]: Array.from(new Set([...current, finalTime])),
          },
        };
      })
    );

    pushActivity(
      'meeting',
      `Approved meeting request ${id} with ${target.visitorName} for ${finalDate} ${finalTime}`,
      'Ananya Sharma'
    );
    void apiRequest<{
      meetingRequest?: MeetingRequest & { _id?: string; requestCode?: string };
    }>(`/api/crm/meeting-requests/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'approve', confirmedDate: finalDate, confirmedTime: finalTime }),
    })
      .then((res) => {
        const updated = res?.meetingRequest;
        if (!updated) return;
        setMeetingRequests((prev) =>
          prev.map((req) =>
            req.id === id
              ? {
                  ...req,
                  calcomBookingUid: updated.calcomBookingUid,
                  calcomMeetingUrl: updated.calcomMeetingUrl,
                  calcomSyncError: updated.calcomSyncError,
                }
              : req
          )
        );
      })
      .catch(() => undefined);
  };

  const rejectMeetingRequest: CrmContextValue['rejectMeetingRequest'] = (id, reason) => {
    const target = meetingRequests.find((r) => r.id === id);
    setMeetingRequests((prev) =>
      prev.map((req) =>
        req.id === id
          ? {
              ...req,
              status: 'Rejected',
              rejectionReason: reason,
            }
          : req
      )
    );
    void apiRequest(`/api/crm/meeting-requests/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'reject', reason }),
    }).catch(() => undefined);
    if (target) {
      pushActivity(
        'meeting',
        `Rejected meeting request ${id} from ${target.visitorName}`,
        'Ananya Sharma'
      );
    }
  };

  const suggestMeetingRequestTime: CrmContextValue['suggestMeetingRequestTime'] = (
    id,
    suggestedDate,
    suggestedTime,
    message
  ) => {
    const target = meetingRequests.find((r) => r.id === id);
    setMeetingRequests((prev) =>
      prev.map((req) =>
        req.id === id
          ? {
              ...req,
              status: 'Reschedule Suggested',
              suggestedDate,
              suggestedTime,
              suggestedMessage: message,
            }
          : req
      )
    );
    void apiRequest(`/api/crm/meeting-requests/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'suggest', suggestedDate, suggestedTime, message }),
    }).catch(() => undefined);
    if (target) {
      pushActivity(
        'meeting',
        `Suggested alternative time (${suggestedDate} ${suggestedTime}) for ${id}`,
        'Ananya Sharma'
      );
    }
  };

  const completeMeetingRequest: CrmContextValue['completeMeetingRequest'] = (id) => {
    const target = meetingRequests.find((r) => r.id === id);
    setMeetingRequests((prev) =>
      prev.map((req) => (req.id === id ? { ...req, status: 'Completed' } : req))
    );
    setMeetings((prev) =>
      prev.map((m) => (m.id === `mtg-${id}` ? { ...m, status: 'Completed' } : m))
    );
    void apiRequest(`/api/crm/meeting-requests/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'complete' }),
    }).catch(() => undefined);
    if (target) {
      pushActivity(
        'meeting',
        `Marked meeting ${id} with ${target.visitorName} as Completed`,
        'Ananya Sharma'
      );
    }
  };

  const addCallLog: CrmContextValue['addCallLog'] = (call) => {
    const tempId = `call-${Date.now().toString().slice(-4)}`;
    const created: CallLog = { ...call, id: tempId };
    setCalls((prev) => [created, ...prev]);
    void apiRequest<{ call: CallLog & { _id?: string } }>('/api/crm/calls', {
      method: 'POST',
      body: JSON.stringify(call),
    })
      .then((res) => {
        if (res?.call?._id) {
          setCalls((prev) =>
            prev.map((c) => (c.id === tempId ? { ...c, id: res.call._id! } : c))
          );
        }
      })
      .catch(() => undefined);
    pushActivity('call', `Logged ${call.direction.toLowerCase()} call with ${call.contactName}`, 'Ananya Sharma');
  };

  const updateCallNotes: CrmContextValue['updateCallNotes'] = (id, notes, followUpReminder) => {
    setCalls((prev) =>
      prev.map((c) => (c.id === id ? { ...c, notes, followUpReminder } : c))
    );
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      void apiRequest(`/api/crm/calls/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes, followUpReminder }),
      }).catch(() => undefined);
    }
  };

  const sendEmail: CrmContextValue['sendEmail'] = async (email) => {
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    try {
      const res = await apiRequest<{
        email: EmailMessage & { _id?: string };
        sent?: boolean;
        error?: string;
      }>('/api/crm/emails', {
        method: 'POST',
        body: JSON.stringify({
          ...email,
          dateTime: now,
        }),
      });
      if (res?.email) {
        const saved = { ...res.email, id: res.email._id || res.email.id };
        setEmails((prev) => [saved, ...prev]);
      }
      const ok = Boolean(res?.sent);
      pushActivity(
        'email',
        ok
          ? `Sent email "${email.subject}" to ${email.to}`
          : `Email failed: "${email.subject}" (${res?.error || 'Check Resend API key'})`,
        'Ananya Sharma'
      );
      return { ok, error: res?.error };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to send email.';
      return { ok: false, error: message };
    }
  };

  const retryEmail = (id: string) => {
    if (!/^[0-9a-fA-F]{24}$/.test(id)) return;
    void apiRequest<{ email?: EmailMessage & { _id?: string }; sent?: boolean }>(
      `/api/crm/emails/${id}/retry`,
      {
        method: 'PATCH',
      }
    )
      .then((res) => {
        if (!res?.email) return;
        const saved = { ...res.email, id: res.email._id || res.email.id };
        setEmails((prev) => prev.map((e) => (e.id === id ? saved : e)));
      })
      .catch(() => undefined);
    pushActivity('email', `Retried email delivery for #${id}`, 'Ananya Sharma');
  };

  const deleteEmail = async (id: string): Promise<boolean> => {
    setEmails((prev) => prev.filter((e) => e.id !== id));
    if (!/^[0-9a-fA-F]{24}$/.test(id)) return true;
    try {
      await apiRequest(`/api/crm/emails/${id}`, { method: 'DELETE' });
      pushActivity('email', `Deleted email log #${id}`, 'Ananya Sharma');
      return true;
    } catch {
      return false;
    }
  };

  const submitPublicEnquiry: CrmContextValue['submitPublicEnquiry'] = (enquiry) => {
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const created: PublicEnquiry = {
      ...enquiry,
      id: `enq-${Date.now().toString().slice(-4)}`,
      submittedAt: now,
      status: 'New',
    };
    setEnquiries((prev) => [created, ...prev]);
    void apiRequest('/api/crm/public/enquiries', {
      method: 'POST',
      body: JSON.stringify(enquiry),
    }).catch(() => undefined);
    pushActivity('enquiry', `New enquiry from ${enquiry.name} (${enquiry.serviceInterestedIn})`, 'Public Website');
  };

  const updateEnquiryStatus: CrmContextValue['updateEnquiryStatus'] = (id, status) => {
    setEnquiries((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)));
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      void apiRequest(`/api/crm/enquiries/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }).catch(() => undefined);
    }
  };

  const submitJobApplication: CrmContextValue['submitJobApplication'] = (application) => {
    const created: JobApplication = {
      ...application,
      id: `app-${Date.now().toString().slice(-4)}`,
      submittedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    setApplications((prev) => [created, ...prev]);
  };

  const createInvitation: CrmContextValue['createInvitation'] = async (email, role) => {
    const now = new Date();
    const exp = new Date(now.getTime() + 7 * 86400000);
    const tempId = `inv-${Date.now()}`;
    const inv: AdminInvitation = {
      id: tempId,
      email: email.trim().toLowerCase(),
      role,
      code: 'PENDING',
      createdAt: now.toISOString().slice(0, 10),
      expiresAt: exp.toISOString().slice(0, 10),
      status: 'Active',
    };
    setInvitations((prev) => [inv, ...prev]);
    try {
      const res = await apiRequest<{
        id?: string;
        invitationToken?: string;
        expiresAt?: string;
        emailSent?: boolean;
        emailError?: string;
      }>('/api/auth/invitations', {
        method: 'POST',
        body: JSON.stringify({ email: inv.email, role }),
      });
      const updated: AdminInvitation = {
        ...inv,
        id: res?.id || tempId,
        code: res?.invitationToken || inv.code,
        expiresAt: res?.expiresAt?.slice(0, 10) || inv.expiresAt,
      };
      setInvitations((prev) =>
        prev.map((item) => (item.id === tempId ? updated : item))
      );
      return {
        ...updated,
        emailSent: res?.emailSent,
        emailError: res?.emailError,
      };
    } catch (err) {
      setInvitations((prev) => prev.filter((item) => item.id !== tempId));
      return {
        ...inv,
        apiError: err instanceof Error ? err.message : 'Failed to create invitation.',
      };
    }
  };

  const revokeInvitation = (id: string) => {
    setInvitations((prev) => prev.filter((inv) => inv.id !== id));
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      void apiRequest(`/api/crm/settings/invitations/${id}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    }
  };

  const markInvitationUsed: CrmContextValue['markInvitationUsed'] = (code, user) => {
    setInvitations((prev) =>
      prev.map((inv) =>
        inv.code.toUpperCase() === code.toUpperCase() ? { ...inv, status: 'Used' } : inv
      )
    );
    setAdmins((prev) => [
      {
        id: `adm-${Date.now().toString().slice(-4)}`,
        name: user.name,
        email: user.email,
        role: user.role,
        status: 'Active',
        lastActive: new Date().toISOString().slice(0, 16).replace('T', ' '),
        avatarTone: 'sage',
      },
      ...prev,
    ]);
  };

  const submitRegistrationRequest: CrmContextValue['submitRegistrationRequest'] = (req) => {
    const created: AdminRegistrationRequest = {
      ...req,
      id: `req-${Date.now().toString().slice(-4)}`,
      submittedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      status: 'Pending',
    };
    setRegistrationRequests((prev) => [created, ...prev]);
  };

  const reviewRegistrationRequest = (id: string, decision: 'Approved' | 'Rejected') => {
    const req = registrationRequests.find((r) => r.id === id);
    setRegistrationRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: decision } : r))
    );
    if (decision === 'Approved' && req) {
      void createInvitation(req.email, req.requestedRole);
      setAdmins((prev) => [
        {
          id: `adm-${Date.now().toString().slice(-4)}`,
          name: req.name,
          email: req.email,
          role: req.requestedRole,
          status: 'Active',
          lastActive: new Date().toISOString().slice(0, 16).replace('T', ' '),
          avatarTone: 'sage',
        },
        ...prev,
      ]);
    }
  };

  const updateAdminRole = (id: string, role: AdminUser['role']) => {
    setAdmins((prev) => prev.map((a) => (a.id === id ? { ...a, role } : a)));
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      const backendRole = role === 'Principal Admin' ? 'superadmin' : 'admin';
      void apiRequest(`/api/admin/${id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: backendRole }),
      }).catch(() => undefined);
    }
  };

  const toggleAdminAccess = async (id: string, active: boolean): Promise<boolean> => {
    if (!/^[0-9a-fA-F]{24}$/.test(id)) return false;
    try {
      await apiRequest(`/api/admin/${id}/${active ? 'reactivate' : 'deactivate'}`, {
        method: 'PATCH',
      });
      setAdmins((prev) =>
        prev.map((a) =>
          a.id === id ? { ...a, status: active ? 'Active' : 'Pending' } : a
        )
      );
      return true;
    } catch {
      return false;
    }
  };

  const updateSettings: CrmContextValue['updateSettings'] = (patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void apiRequest('/api/crm/settings', {
        method: 'PATCH',
        body: JSON.stringify({ integrationSettings: next }),
      }).catch(() => undefined);
      return next;
    });
  };

  const syncCalcomNow: CrmContextValue['syncCalcomNow'] = async () => {
    try {
      const res = await apiRequest<{
        connected: boolean;
        imported: number;
        updated: number;
        pushed: number;
      }>('/api/crm/calcom/sync', { method: 'POST' });
      setCalcomConnected(Boolean(res.connected));
      const snap = await apiRequest<{
        meetings?: Array<Meeting & { _id?: string }>;
        meetingRequests?: Array<MeetingRequest & { _id?: string; requestCode?: string; createdAt?: string }>;
        workspaceSettings?: { teamCalendars?: TeamCalendarMember[] };
      }>('/api/crm/snapshot');
      if (Array.isArray(snap.workspaceSettings?.teamCalendars)) {
        setTeamCalendars(snap.workspaceSettings.teamCalendars);
      }
      if (snap.meetings?.length) {
        setMeetings(snap.meetings.map((m) => ({ ...m, id: m._id || m.id })));
      }
      if (snap.meetingRequests?.length) {
        setMeetingRequests(
          snap.meetingRequests.map((m) => ({
            ...m,
            id: m.requestCode || m._id || m.id,
            submittedDate: m.submittedDate || m.createdAt?.slice(0, 10) || '',
          }))
        );
      }
      return {
        imported: res.imported,
        updated: res.updated,
        pushed: res.pushed,
      };
    } catch {
      return null;
    }
  };

  return (
    <CrmContext.Provider
      value={{
        organisations,
        dataSources,
        researchResults,
        meetings,
        meetingRequests,
        teamCalendars,
        calls,
        emails,
        enquiries,
        applications,
        admins,
        invitations,
        registrationRequests,
        activity,
        settings,
        addOrganisation,
        updateOrganisation,
        archiveOrganisation,
        addOpportunityToOrg,
        transferOpportunityToCrm,
        importCsvOrganisations,
        addResearchSampleDiscovery,
        verifyResearchResult,
        promoteResearchToOrganisation,
        toggleTeamCalendarConnection,
        addTeamCalendarMember,
        removeTeamCalendarMember,
        checkMemberAvailability,
        addMeeting,
        updateMeeting,
        cancelMeeting,
        submitMeetingRequest,
        approveMeetingRequest,
        rejectMeetingRequest,
        suggestMeetingRequestTime,
        completeMeetingRequest,
        calcomConnected,
        syncCalcomNow,
        addCallLog,
        updateCallNotes,
        sendEmail,
        retryEmail,
        deleteEmail,
        submitPublicEnquiry,
        updateEnquiryStatus,
        submitJobApplication,
        createInvitation,
        revokeInvitation,
        markInvitationUsed,
        submitRegistrationRequest,
        reviewRegistrationRequest,
        updateAdminRole,
        toggleAdminAccess,
        updateSettings,
        monthlyPipelineChart,
      }}
    >
      {children}
    </CrmContext.Provider>
  );
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error('useCrm must be used within CrmProvider');
  return ctx;
}
