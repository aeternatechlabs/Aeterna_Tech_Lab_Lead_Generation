export type VerificationStatus = 'Verified' | 'Pending Review' | 'Unverified' | 'Archived';

export type SourceIntegrationStatus =
  | 'Connected'
  | 'Manual Import'
  | 'Pending Setup'
  | 'Not Connected';

export type PriorityPhase =
  | 'Phase 1 — Initial Sources'
  | 'Phase 2 — Discovery Expansion'
  | 'Phase 3 — Corporate Intelligence'
  | 'Phase 4 — Platform Research';

export type BrandToneKey = 'sage' | 'coral' | 'ivory' | 'charcoal' | 'sageDeep';

export type ProcessStageLabel =
  | 'Info Gathering'
  | 'Planning'
  | 'Design'
  | 'Development'
  | 'Testing & Launch';

export type OrganisationType =
  | 'Company'
  | 'Startup'
  | 'College'
  | 'University'
  | 'Institution'
  | 'Research Lab';

export interface OrganisationContact {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  primary?: boolean;
}

export interface OrganisationOpportunity {
  id: string;
  title: string;
  service: string;
  estimatedValue: string;
  stage: 'Discovery' | 'Proposal Sent' | 'Negotiation' | 'Approved' | 'Transferred to CRM';
  proposalSummary: string;
  crmTransferred: boolean;
  crmReferenceId?: string;
}

export interface Organisation {
  id: string;
  name: string;
  type: OrganisationType;
  industry: string;
  location: string;
  dataSource: string;
  website: string;
  verificationStatus: VerificationStatus;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
  addedAt: string;
  contacts: OrganisationContact[];
  opportunities: OrganisationOpportunity[];
  researchEvidence: string;
}

export interface DataSourceProvider {
  id: string;
  name: string;
  phase: PriorityPhase;
  phaseOrder: 1 | 2 | 3 | 4;
  category:
    | 'Corporate Registry'
    | 'Academic & Higher Ed'
    | 'Procurement & Startup'
    | 'Professional Network'
    | 'Freelance Marketplace';
  description: string;
  status: SourceIntegrationStatus;
  lastSyncDate: string | null;
  recordCount: number;
  supportsCsvImport: boolean;
  apiNote: string;
}

export interface ResearchResult {
  id: string;
  organisationName: string;
  website: string;
  sourceName: string;
  sourceUrl: string;
  summary: string;
  evidenceInfo: string;
  collectionDate: string;
  verificationStatus: 'Verified Fact' | 'Pending Review' | 'AI Suggestion';
  confidence: string;
  industry: string;
  location: string;
  promoted?: boolean;
}

export type MeetingStatus = 'Upcoming' | 'Completed' | 'Cancelled';
export type CalendarSyncStatus = 'Synced' | 'Pending Sync' | 'Not Connected' | 'Sync Failed';

export type MeetingRequestStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Reschedule Suggested'
  | 'Completed';

export interface MeetingRequest {
  id: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhone: string;
  companyName: string;
  purpose: string;
  preferredDate: string;
  preferredTime: string;
  durationMinutes: number;
  timezone: string;
  assignedSpecialist: string;
  submittedDate: string;
  status: MeetingRequestStatus;
  notes: string;
  rejectionReason?: string;
  suggestedDate?: string;
  suggestedTime?: string;
  suggestedMessage?: string;
  confirmedDate?: string;
  confirmedTime?: string;
  calcomBookingUid?: string;
  calcomMeetingUrl?: string;
  calcomSyncError?: string;
}

export interface TeamCalendarMember {
  id: string;
  name: string;
  role: string;
  email: string;
  connected: boolean;
  lastSync: string | null;
  busySlotsByDate: Record<string, string[]>;
}

export interface Meeting {
  id: string;
  title: string;
  prospectName: string;
  prospectEmail: string;
  prospectPhone: string;
  organisationName: string;
  date: string;
  time: string;
  durationMinutes: number;
  assignedMember: string;
  status: MeetingStatus;
  calendarSyncStatus: CalendarSyncStatus;
  notes: string;
}

export interface CallLog {
  id: string;
  contactName: string;
  organisationName: string;
  phoneNumber: string;
  direction: 'Incoming' | 'Outgoing';
  duration: string;
  status: 'Completed' | 'Missed' | 'Voicemail' | 'Follow-up Required';
  dateTime: string;
  notes: string;
  followUpReminder: string | null;
}

export type EmailFolder = 'inbox' | 'sent' | 'follow-ups' | 'failed';
export type EmailDeliveryStatus = 'Delivered' | 'Sent' | 'Received' | 'Failed' | 'Scheduled';
export type EmailBannerRegionPreference = 'auto' | 'india' | 'international';

export interface EmailMessage {
  id: string;
  folder: EmailFolder;
  from: string;
  to: string;
  contactName: string;
  organisationName: string;
  subject: string;
  body: string;
  dateTime: string;
  deliveryStatus: EmailDeliveryStatus;
  templateUsed?: string;
  followUpDate?: string;
  includeBanner?: boolean;
  bannerRegion?: EmailBannerRegionPreference;
}

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
}

export interface PublicEnquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  serviceInterestedIn: string;
  budget?: string;
  message: string;
  submittedAt: string;
  status: 'New' | 'In Review' | 'Contacted';
}

export interface JobApplication {
  id: string;
  name: string;
  email: string;
  phone: string;
  position: string;
  resumeFileName: string;
  resumeFileSizeKb: number;
  storageReference: string;
  coverNote: string;
  submittedAt: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'Principal Admin' | 'Research Lead' | 'Operations Manager';
  status: 'Active' | 'Pending';
  lastActive: string;
  avatarTone?: BrandToneKey;
}

export interface AdminInvitation {
  id: string;
  email: string;
  role: 'Principal Admin' | 'Research Lead' | 'Operations Manager';
  code: string;
  createdAt: string;
  expiresAt: string;
  status: 'Active' | 'Used' | 'Revoked';
}

export interface AdminRegistrationRequest {
  id: string;
  name: string;
  email: string;
  requestedRole: AdminUser['role'];
  reason: string;
  submittedAt: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface ActivityItem {
  id: string;
  type: 'organisation' | 'meeting' | 'call' | 'email' | 'enquiry';
  description: string;
  actor: string;
  timestamp: string;
}

export interface IntegrationSettings {
  googleCalendarConnected: boolean;
  googleCalendarEmail: string;
  emailProvider: 'Resend' | 'Postmark' | 'Amazon SES';
  emailSenderAddress: string;
  emailConnected: boolean;
  callingProvider: 'Twilio' | 'Exotel' | 'Plivo';
  callingNumber: string;
  callingConnected: boolean;
  crmApiEndpoint: string;
  crmApiConnected: boolean;
  crmEnvironment: 'Staging' | 'Production';
  crmLastSync: string;
  crmErrorStatus: string | null;
}
