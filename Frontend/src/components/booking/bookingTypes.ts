export type MeetingPurpose =
  | 'Website Development'
  | 'Mobile App Development'
  | 'E-Commerce Development'
  | 'CMS Development'
  | 'General Business Consultation';

export interface BookingFormData {
  purpose: MeetingPurpose;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMinutes: number;
  timezone: string;
  assignedMember: string;
  fullName: string;
  email: string;
  phone: string;
  companyName: string;
  notes: string;
}

export interface PurposeOption {
  id: MeetingPurpose;
  title: string;
  subtitle: string;
  recommendedMember: string;
  iconName: 'Layout' | 'Smartphone' | 'ShoppingCart' | 'FileCode' | 'Briefcase';
}

export const PURPOSE_OPTIONS: PurposeOption[] = [
  {
    id: 'Website Development',
    title: 'Website Development',
    subtitle: 'Responsive web applications, landing platforms, and custom frontend systems.',
    recommendedMember: 'Ananya Sharma',
    iconName: 'Layout',
  },
  {
    id: 'Mobile App Development',
    title: 'Mobile App Development',
    subtitle: 'Cross-platform iOS and Android builds with offline storage and push telemetry.',
    recommendedMember: 'Karthik Nair',
    iconName: 'Smartphone',
  },
  {
    id: 'E-Commerce Development',
    title: 'E-Commerce Development',
    subtitle: 'High-conversion storefronts, product catalogues, cart drawers, and payment integrations.',
    recommendedMember: 'Ananya Sharma',
    iconName: 'ShoppingCart',
  },
  {
    id: 'CMS Development',
    title: 'CMS Development',
    subtitle: 'Editorial publishing workflows, block builders, and structured headless CMS.',
    recommendedMember: 'Rohan Mehta',
    iconName: 'FileCode',
  },
  {
    id: 'General Business Consultation',
    title: 'General Business Consultation',
    subtitle: 'Technology roadmap review, architecture discovery, and scoping consultation.',
    recommendedMember: 'Ananya Sharma',
    iconName: 'Briefcase',
  },
];

export const STANDARD_TIME_SLOTS = [
  '09:30',
  '10:30',
  '11:30',
  '13:30',
  '14:30',
  '15:30',
  '16:30',
  '17:30',
];
