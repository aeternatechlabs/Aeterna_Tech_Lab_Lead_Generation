import {
  ActivityItem,
  AdminInvitation,
  AdminRegistrationRequest,
  AdminUser,
  BrandToneKey,
  CallLog,
  DataSourceProvider,
  EmailMessage,
  EmailTemplate,
  IntegrationSettings,
  Meeting,
  MeetingRequest,
  Organisation,
  ProcessStageLabel,
  PublicEnquiry,
  ResearchResult,
  TeamCalendarMember,
} from "../types/crm";

export interface ServiceOffering {
  id: string;
  number: string;
  name: string;
  shortDescription: string;
  fullDescription: string;
  category: string;
  deliverables: string[];
  engagementWindow: string;
  tone: BrandToneKey;
  iconName:
    | "Smartphone"
    | "MonitorSmartphone"
    | "ShoppingCart"
    | "LayoutTemplate"
    | "Palette";
  imageKey:
    | "mobileDev"
    | "webCraft"
    | "ecommerceDesk"
    | "cmsStudio"
    | "webDesignStudio";
}

export interface ProcessStep {
  stepNumber: string;
  title: ProcessStageLabel;
  description: string;
  deliverablePreview: string[];
}

export interface JobPosition {
  id: string;
  title: string;
  department: "Engineering" | "Product & Design" | "Operations";
  location: string;
  type: string;
  experience: string;
  summary: string;
  requirements: string[];
}

export const PUBLIC_SERVICES: ServiceOffering[] = [
  {
    id: "srv-mobile-app",
    number: "01",
    name: "Mobile App Development",
    shortDescription:
      "Build modern, user-friendly mobile applications designed to provide smooth performance and engaging experiences across mobile devices.",
    fullDescription:
      "Build modern, user-friendly mobile applications designed to provide smooth performance and engaging experiences across mobile devices. From intuitive onboarding to offline-ready data sync and store deployment, we craft apps customers enjoy using every day.",
    category: "iOS & Android",
    deliverables: [
      "Cross-platform iOS & Android engineering",
      "Fluid touch navigation and fast load performance",
      "Push notifications, analytics & store submission",
    ],
    engagementWindow: "6–10 weeks",
    tone: "sage",
    iconName: "Smartphone",
    imageKey: "mobileDev",
  },
  {
    id: "srv-responsive-web",
    number: "02",
    name: "Responsive Web Design",
    shortDescription:
      "Create responsive websites that adapt seamlessly to desktops, tablets, and smartphones, ensuring a consistent user experience on every screen.",
    fullDescription:
      "Create responsive websites that adapt seamlessly to desktops, tablets, and smartphones, ensuring a consistent user experience on every screen. Every grid, navigation drawer, and media block scales cleanly without layout shifts.",
    category: "Multi-Device Layouts",
    deliverables: [
      "Fluid desktop, tablet & mobile breakpoint systems",
      "Accessible touch targets and fast asset delivery",
      "Cross-browser testing & Core Web Vitals tuning",
    ],
    engagementWindow: "3–5 weeks",
    tone: "ivory",
    iconName: "MonitorSmartphone",
    imageKey: "webCraft",
  },
  {
    id: "srv-ecommerce",
    number: "03",
    name: "E-Commerce Development",
    shortDescription:
      "Develop secure and scalable e-commerce websites with product management, shopping carts, payment integration, and smooth checkout experiences.",
    fullDescription:
      "Develop secure and scalable e-commerce websites with product management, shopping carts, payment integration, and smooth checkout experiences. Built for fast browsing, clear inventory control, and high conversion.",
    category: "Digital Storefronts",
    deliverables: [
      "Structured product catalogues, search & variants",
      "Frictionless shopping cart & secure payment gateway",
      "Order management, dispatch alerts & customer portal",
    ],
    engagementWindow: "6–9 weeks",
    tone: "charcoal",
    iconName: "ShoppingCart",
    imageKey: "ecommerceDesk",
  },
  {
    id: "srv-cms",
    number: "04",
    name: "CMS Development",
    shortDescription:
      "Build easy-to-manage content management systems that allow businesses to update website content, images, pages, and other information without technical knowledge.",
    fullDescription:
      "Build easy-to-manage content management systems that allow businesses to update website content, images, pages, and other information without technical knowledge. Give your editorial and marketing teams instant publishing independence.",
    category: "Content Publishing",
    deliverables: [
      "Visual page & block editor with live draft previews",
      "Organised media library & role-based permissions",
      "SEO metadata controls & team onboarding guide",
    ],
    engagementWindow: "4–6 weeks",
    tone: "sageDeep",
    iconName: "LayoutTemplate",
    imageKey: "cmsStudio",
  },
  {
    id: "srv-web-design",
    number: "05",
    name: "Web Design",
    shortDescription:
      "Design visually appealing, professional, and user-friendly websites that reflect each business's brand identity and create a strong online presence.",
    fullDescription:
      "Design visually appealing, professional, and user-friendly websites that reflect each business's brand identity and create a strong online presence. Every layout pairs clear typography, balanced colour, and purposeful user journeys.",
    category: "Brand & UI Systems",
    deliverables: [
      "Bespoke brand colour, typography & layout direction",
      "Custom 2D illustrations and component kits",
      "High-converting landing and service page flows",
    ],
    engagementWindow: "3–5 weeks",
    tone: "coral",
    iconName: "Palette",
    imageKey: "webDesignStudio",
  },
];

export const PROCESS_INTRO =
  "Our website design and development process is focused on turning your business requirements into a professional, user-friendly website. We follow a structured approach that includes understanding your goals, planning the website structure, creating the design, developing the required features, and testing everything before launch. From the initial discussion to the final website launch, we focus on quality, performance, mobile responsiveness, and a smooth user experience to help your business build a strong online presence.";

export const DEVELOPMENT_PROCESS_STEPS: ProcessStep[] = [
  {
    stepNumber: "01",
    title: "Info Gathering",
    description:
      "We understand your business, goals, target audience, and project requirements to establish a clear direction.",
    deliverablePreview: [
      "Business goals & audience alignment brief",
      "Feature checklist & project scope document",
      "Technical and content requirement summary",
    ],
  },
  {
    stepNumber: "02",
    title: "Planning",
    description:
      "We plan the website structure, features, content flow, and project timeline to create a clear development roadmap.",
    deliverablePreview: [
      "Full sitemap & page flow architecture",
      "Connected structural wireframes",
      "Milestone schedule & delivery roadmap",
    ],
  },
  {
    stepNumber: "03",
    title: "Design",
    description:
      "We create a professional and user-friendly design that reflects your brand identity and provides an intuitive experience.",
    deliverablePreview: [
      "Brand-aligned colour & typography system",
      "High-fidelity desktop & mobile UI screens",
      "Interactive layout prototype for review",
    ],
  },
  {
    stepNumber: "04",
    title: "Development",
    description:
      "We transform the approved design into a functional website or application with the required features and responsive layouts.",
    deliverablePreview: [
      "Clean responsive frontend & API build",
      "CMS, e-commerce or mobile app features",
      "Staging environment for live walkthroughs",
    ],
  },
  {
    stepNumber: "05",
    title: "Testing & Launch",
    description:
      "We test functionality, performance, responsiveness, and compatibility, fix issues, and prepare the final project for launch.",
    deliverablePreview: [
      "Cross-device & browser QA verification",
      "Performance, accessibility & speed audit",
      "Production deployment & launch handover",
    ],
  },
];

export const WHY_CHOOSE_POINTS = [
  {
    title: "User-Focused Design",
    description:
      "Every layout starts from clarity, intuitive navigation, and real customer needs.",
    accent: "coral" as const,
  },
  {
    title: "Responsive Development",
    description:
      "Consistent, reliable experiences across desktop monitors, tablets, and mobile screens.",
    accent: "sage" as const,
  },
  {
    title: "Performance and Quality",
    description:
      "Fast load speeds, clean engineering, and thorough QA checks before every launch.",
    accent: "coral" as const,
  },
  {
    title: "Scalable Solutions",
    description:
      "Modular architecture ready to grow alongside your traffic, team, and product catalog.",
    accent: "sage" as const,
  },
  {
    title: "Modern Technologies",
    description:
      "Built with proven TypeScript, React, cloud APIs, and maintainable component systems.",
    accent: "coral" as const,
  },
  {
    title: "Dedicated Support",
    description:
      "Direct collaboration from discovery calls through post-launch updates and care.",
    accent: "sage" as const,
  },
];

export const CONTACT_PLACEHOLDERS = {
  email: "info@aeternatechlabs.com",
  phone: "+91 9620177700",
  address:
    "Aeterna Tech Labs\nBaldwins Road, 2nd Floor, Novel Business Park 57, 13th Cross Rd, Adugodi, Koramangala, Bengaluru, Karnataka 560030",
  hours: "Monday – Friday, 9:30 AM – 6:30 PM IST (Configurable)",
};

export const OPEN_POSITIONS: JobPosition[] = [
  {
    id: "job-senior-ts",
    title: "Full-Stack Web Developer",
    department: "Engineering",
    location: "Hybrid / Remote (Demonstration Listing)",
    type: "Full-time",
    experience: "3+ years",
    summary:
      "Build responsive websites, e-commerce platforms, and custom CMS backends using React, TypeScript, and Node.js.",
    requirements: [
      "Proficiency with React, TypeScript, Tailwind CSS, and REST APIs.",
      "Experience with Node.js, Express, and MongoDB or relational databases.",
      "Strong focus on clean code, responsive layouts, and testing.",
    ],
  },
  {
    id: "job-mobile-eng",
    title: "Mobile Application Developer",
    department: "Engineering",
    location: "On-site / Hybrid (Demonstration Listing)",
    type: "Full-time",
    experience: "2+ years",
    summary:
      "Craft smooth, reliable iOS and Android applications with responsive interfaces and seamless backend integration.",
    requirements: [
      "Hands-on experience shipping React Native, Flutter, or native mobile apps.",
      "Attention to touch ergonomics, smooth transitions, and offline resilience.",
      "Familiarity with App Store and Google Play release workflows.",
    ],
  },
  {
    id: "job-ui-ux-designer",
    title: "UI/UX & Web Designer",
    department: "Product & Design",
    location: "Hybrid (Demonstration Listing)",
    type: "Full-time",
    experience: "2+ years",
    summary:
      "Design expressive, user-friendly brand websites, 2D visual systems, and responsive interface mockups.",
    requirements: [
      "Portfolio featuring modern web design, responsive grids, and mobile UI.",
      "Strong command of Figma, typography hierarchy, and accessible colour contrast.",
      "Ability to collaborate directly with developers during implementation.",
    ],
  },
  {
    id: "job-project-coord",
    title: "Digital Project Coordinator",
    department: "Operations",
    location: "On-site (Demonstration Listing)",
    type: "Full-time",
    experience: "2+ years",
    summary:
      "Guide client websites and mobile builds smoothly from Info Gathering and Planning to Testing & Launch.",
    requirements: [
      "Experience coordinating digital agency timelines and client communication.",
      "Structured approach to requirement gathering and QA review checklists.",
      "Clear written and verbal communication skills.",
    ],
  },
];

export const INITIAL_ORGANISATIONS: Organisation[] = [
  {
    id: "org-001",
    name: "Vistara Precision Systems Pvt. Ltd.",
    type: "Company",
    industry: "Industrial Automation",
    location: "Bengaluru, Karnataka",
    dataSource: "MCA",
    website: "https://vistaraprecision.example.in",
    verificationStatus: "Verified",
    contactPerson: "Raghavendra Kulkarni",
    contactEmail: "r.kulkarni@vistaraprecision.example.in",
    contactPhone: "+91 80 2648 9120",
    notes:
      "Active R&D unit registered under MCA; evaluating responsive web overhaul and dealer portal.",
    addedAt: "2026-10-14",
    researchEvidence:
      "Verified MCA Master Data CIN U29253KA2021PTC019284 · Active compliance filing.",
    contacts: [
      {
        id: "cnt-101",
        name: "Raghavendra Kulkarni",
        role: "VP Engineering",
        email: "r.kulkarni@vistaraprecision.example.in",
        phone: "+91 80 2648 9120",
        primary: true,
      },
      {
        id: "cnt-102",
        name: "Sneha Rao",
        role: "Marketing Operations",
        email: "sneha.r@vistaraprecision.example.in",
        phone: "+91 80 2648 9124",
      },
    ],
    opportunities: [
      {
        id: "opp-201",
        title: "Responsive Corporate Website & Dealer CMS",
        service: "CMS Development",
        estimatedValue: "₹6,80,000",
        stage: "Approved",
        proposalSummary:
          "Modular CMS + responsive product showcase across desktop, tablet, and mobile.",
        crmTransferred: false,
      },
    ],
  },
  {
    id: "org-002",
    name: "Deccan Institute of Applied Photonics",
    type: "University",
    industry: "Higher Education & Optics",
    location: "Hyderabad, Telangana",
    dataSource: "UGC",
    website: "https://diap-research.example.edu.in",
    verificationStatus: "Verified",
    contactPerson: "Dr. Meenakshi Rao",
    contactEmail: "m.rao@diap-research.example.edu.in",
    contactPhone: "+91 40 2300 4418",
    notes:
      "UGC-recognised university building faculty publication CMS and admissions web portal.",
    addedAt: "2026-10-21",
    researchEvidence:
      "UGC Official University Directory Entry #412 · Accredited campus registry.",
    contacts: [
      {
        id: "cnt-103",
        name: "Dr. Meenakshi Rao",
        role: "Dean of Digital Initiatives",
        email: "m.rao@diap-research.example.edu.in",
        phone: "+91 40 2300 4418",
        primary: true,
      },
    ],
    opportunities: [
      {
        id: "opp-202",
        title: "Academic CMS & Research Repository",
        service: "CMS Development",
        estimatedValue: "₹5,40,000",
        stage: "Transferred to CRM",
        proposalSummary:
          "No-code faculty publishing portal with department pages and document workflows.",
        crmTransferred: true,
        crmReferenceId: "A1-CRM-8841",
      },
    ],
  },
  {
    id: "org-003",
    name: "Sahyadri Engineering & Robotics College",
    type: "College",
    industry: "Technical Education",
    location: "Pune, Maharashtra",
    dataSource: "AICTE",
    website: "https://sahyadritech.example.edu.in",
    verificationStatus: "Pending Review",
    contactPerson: "Prof. Arvind Deshmukh",
    contactEmail: "arvind.d@sahyadritech.example.edu.in",
    contactPhone: "+91 20 2565 7710",
    notes:
      "AICTE-approved campus evaluating mobile student companion app and responsive website.",
    addedAt: "2026-11-02",
    researchEvidence:
      "AICTE Approved Institution List 2026 · Code 1-704921081.",
    contacts: [
      {
        id: "cnt-104",
        name: "Prof. Arvind Deshmukh",
        role: "Head of Computer Systems",
        email: "arvind.d@sahyadritech.example.edu.in",
        phone: "+91 20 2565 7710",
        primary: true,
      },
    ],
    opportunities: [
      {
        id: "opp-203",
        title: "Campus Responsive Web Redesign",
        service: "Responsive Web Design",
        estimatedValue: "₹4,20,000",
        stage: "Proposal Sent",
        proposalSummary:
          "Mobile-first admissions and academic calendar web design.",
        crmTransferred: false,
      },
    ],
  },
  {
    id: "org-004",
    name: "Kaveri BioGrid Technologies",
    type: "Startup",
    industry: "Agri-Biotech & Sensors",
    location: "Chennai, Tamil Nadu",
    dataSource: "Startup India",
    website: "https://kaveribiogrid.example.com",
    verificationStatus: "Verified",
    contactPerson: "Nandini Subramanian",
    contactEmail: "nandini@kaveribiogrid.example.com",
    contactPhone: "+91 44 2815 3392",
    notes:
      "DPIIT-recognised startup commissioning iOS & Android field telemetry mobile app.",
    addedAt: "2026-11-08",
    researchEvidence:
      "Startup India DIPP Certificate Reference #DIPP91842 · Active cohort.",
    contacts: [
      {
        id: "cnt-105",
        name: "Nandini Subramanian",
        role: "Co-Founder & Product Lead",
        email: "nandini@kaveribiogrid.example.com",
        phone: "+91 44 2815 3392",
        primary: true,
      },
    ],
    opportunities: [
      {
        id: "opp-204",
        title: "Field Telemetry Mobile App (iOS & Android)",
        service: "Mobile App Development",
        estimatedValue: "₹9,50,000",
        stage: "Negotiation",
        proposalSummary:
          "Cross-platform mobile app with offline sync, push alerts, and dashboard.",
        crmTransferred: false,
      },
    ],
  },
  {
    id: "org-005",
    name: "Meridian Diagnostics Store",
    type: "Company",
    industry: "Medical Commerce",
    location: "Mumbai, Maharashtra",
    dataSource: "Website Enquiry",
    website: "https://meridianbio.example.in",
    verificationStatus: "Verified",
    contactPerson: "Siddharth Verma",
    contactEmail: "siddharth.verma@meridianbio.example.in",
    contactPhone: "+91 98204 11234",
    notes:
      "Inbound enquiry seeking scalable e-commerce storefront with catalog, cart, and order tracking.",
    addedAt: "2026-11-12",
    researchEvidence:
      "Direct inbound enquiry + MCA corporate registry verification.",
    contacts: [
      {
        id: "cnt-106",
        name: "Siddharth Verma",
        role: "Director of Commerce",
        email: "siddharth.verma@meridianbio.example.in",
        phone: "+91 98204 11234",
        primary: true,
      },
    ],
    opportunities: [
      {
        id: "opp-205",
        title: "B2B & B2C E-Commerce Platform Build",
        service: "E-Commerce Development",
        estimatedValue: "₹8,40,000",
        stage: "Approved",
        proposalSummary:
          "Full product management, cart, Razorpay/Stripe checkout, and order tracking.",
        crmTransferred: false,
      },
    ],
  },
  {
    id: "org-006",
    name: "Navigant CleanEnergy Institution",
    type: "Institution",
    industry: "Clean Energy & Materials",
    location: "Ahmedabad, Gujarat",
    dataSource: "ZaubaCorp",
    website: "https://navigantlabs.example.in",
    verificationStatus: "Unverified",
    contactPerson: "Harshvardhan Patel",
    contactEmail: "h.patel@navigantlabs.example.in",
    contactPhone: "+91 79 2640 1190",
    notes:
      "Cross-referenced filings via ZaubaCorp; awaiting introductory discovery call.",
    addedAt: "2026-11-19",
    researchEvidence:
      "ZaubaCorp public director filing snapshot (pending manual outreach).",
    contacts: [
      {
        id: "cnt-107",
        name: "Harshvardhan Patel",
        role: "Managing Partner",
        email: "h.patel@navigantlabs.example.in",
        phone: "+91 79 2640 1190",
        primary: true,
      },
    ],
    opportunities: [
      {
        id: "opp-206",
        title: "Brand Identity & Web Design Refresh",
        service: "Web Design",
        estimatedValue: "₹3,90,000",
        stage: "Discovery",
        proposalSummary:
          "Custom brand web design with interactive sustainability showcase.",
        crmTransferred: false,
      },
    ],
  },
];

export const INITIAL_DATA_SOURCES: DataSourceProvider[] = [
  {
    id: "src-mca",
    name: "MCA",
    phase: "Phase 1 — Initial Sources",
    phaseOrder: 1,
    category: "Corporate Registry",
    description:
      "Ministry of Corporate Affairs master data, CIN registrations, and active company filings.",
    status: "Connected",
    lastSyncDate: "2026-11-26",
    recordCount: 142,
    supportsCsvImport: true,
    apiNote: "Authorised registry dataset & periodic CSV batch sync.",
  },
  {
    id: "src-ugc",
    name: "UGC",
    phase: "Phase 1 — Initial Sources",
    phaseOrder: 1,
    category: "Academic & Higher Ed",
    description:
      "University Grants Commission directory of accredited universities and research centres.",
    status: "Manual Import",
    lastSyncDate: "2026-11-20",
    recordCount: 68,
    supportsCsvImport: true,
    apiNote:
      "Permitted CSV/Excel directory import with institutional verification.",
  },
  {
    id: "src-aicte",
    name: "AICTE",
    phase: "Phase 1 — Initial Sources",
    phaseOrder: 1,
    category: "Academic & Higher Ed",
    description:
      "All India Council for Technical Education approved colleges and technical institutes.",
    status: "Manual Import",
    lastSyncDate: "2026-11-18",
    recordCount: 94,
    supportsCsvImport: true,
    apiNote:
      "Structured CSV/Excel import from published institutional directories.",
  },
  {
    id: "src-startup-india",
    name: "Startup India",
    phase: "Phase 2 — Discovery Expansion",
    phaseOrder: 2,
    category: "Procurement & Startup",
    description:
      "DPIIT-recognised startups, incubators, and high-growth technology ventures.",
    status: "Pending Setup",
    lastSyncDate: null,
    recordCount: 24,
    supportsCsvImport: true,
    apiNote: "Partner dataset pending; manual CSV import ready.",
  },
  {
    id: "src-gem",
    name: "GeM",
    phase: "Phase 2 — Discovery Expansion",
    phaseOrder: 2,
    category: "Procurement & Startup",
    description:
      "Government e-Marketplace institutional buyers, OEM sellers, and digital service tenders.",
    status: "Pending Setup",
    lastSyncDate: null,
    recordCount: 15,
    supportsCsvImport: true,
    apiNote:
      "Permitted public catalogue export supported via CSV/Excel upload.",
  },
  {
    id: "src-zaubacorp",
    name: "ZaubaCorp",
    phase: "Phase 3 — Corporate Intelligence",
    phaseOrder: 3,
    category: "Corporate Registry",
    description:
      "Supplementary corporate officer cross-references, incorporation dates, and filings.",
    status: "Not Connected",
    lastSyncDate: null,
    recordCount: 11,
    supportsCsvImport: true,
    apiNote: "Requires licensed dataset access or manual researcher export.",
  },
  {
    id: "src-linkedin",
    name: "LinkedIn",
    phase: "Phase 4 — Platform Research",
    phaseOrder: 4,
    category: "Professional Network",
    description:
      "Decision-maker role verification and company presence checks for matched leads.",
    status: "Not Connected",
    lastSyncDate: null,
    recordCount: 19,
    supportsCsvImport: false,
    apiNote:
      "Manual researcher verification only; respects platform terms (no scraping).",
  },
  {
    id: "src-upwork",
    name: "Upwork",
    phase: "Phase 4 — Platform Research",
    phaseOrder: 4,
    category: "Freelance Marketplace",
    description:
      "Digital product demand signals and market research for web and mobile niches.",
    status: "Not Connected",
    lastSyncDate: null,
    recordCount: 6,
    supportsCsvImport: false,
    apiNote:
      "Optional research connector; requires authorised API credentials.",
  },
  {
    id: "src-freelancer",
    name: "Freelancer.com",
    phase: "Phase 4 — Platform Research",
    phaseOrder: 4,
    category: "Freelance Marketplace",
    description: "Public RFP and project requirement intelligence snapshots.",
    status: "Not Connected",
    lastSyncDate: null,
    recordCount: 4,
    supportsCsvImport: false,
    apiNote: "Not connected; scheduled for Phase 4 evaluation.",
  },
];

export const INITIAL_RESEARCH_RESULTS: ResearchResult[] = [
  {
    id: "res-101",
    organisationName: "Triveni Autonomous Robotics Pvt. Ltd.",
    website: "https://trivenirobotics.example.in",
    sourceName: "MCA",
    sourceUrl: "https://www.mca.gov.in/mcafoportal/viewCompanyMasterData.do",
    summary:
      "Verified corporate filing: Incorporated in 2022 under NIC 72100. Active R&D automation manufacturer lacking a responsive customer portal.",
    evidenceInfo:
      "Verified Fact: MCA CIN U72100KA2022PTC000001 · Active Compliance Filing",
    collectionDate: "2026-11-25",
    verificationStatus: "Verified Fact",
    confidence: "96% Verified",
    industry: "Autonomous Robotics",
    location: "Bengaluru, Karnataka",
    promoted: false,
  },
  {
    id: "res-102",
    organisationName: "Malabar Coastal Materials Research Centre",
    website: "https://malabarmaterials.example.edu.in",
    sourceName: "UGC",
    sourceUrl: "https://www.ugc.gov.in/university-directory",
    summary:
      "Verified directory listing: Interdisciplinary polymer laboratory publishing annual research bulletins via legacy static PDFs.",
    evidenceInfo:
      "Verified Fact: UGC Directory Entry #418 · Annual Research Bulletin 2025–26",
    collectionDate: "2026-11-24",
    verificationStatus: "Pending Review",
    confidence: "88% Evidence Match",
    industry: "Materials Science",
    location: "Kochi, Kerala",
    promoted: false,
  },
  {
    id: "res-103",
    organisationName: "Solstice Retail Collective Pvt. Ltd.",
    website: "https://solsticeretail.example.in",
    sourceName: "Startup India",
    sourceUrl: "https://www.startupindia.gov.in/",
    summary:
      "AI-assisted opportunity suggestion: Growing D2C lifestyle brand may benefit from E-Commerce Development with integrated cart and order tracking.",
    evidenceInfo:
      "AI Suggestion (Requires Verification): Inferred from public storefront speed & checkout check.",
    collectionDate: "2026-11-26",
    verificationStatus: "AI Suggestion",
    confidence: "74% AI Hypothesis",
    industry: "D2C Retail & E-Commerce",
    location: "Jaipur, Rajasthan",
    promoted: false,
  },
];

export const INITIAL_TEAM_CALENDARS: TeamCalendarMember[] = [
  {
    id: "tm-ananya",
    name: "Ananya Sharma",
    role: "Principal Solutions Architect",
    email: "ananya@aeternatechlabs.com",
    connected: true,
    lastSync: "2026-11-28 01:40",
    busySlotsByDate: {
      "2026-11-28": ["11:30", "14:00"],
      "2026-12-02": ["10:30"],
    },
  },
  {
    id: "tm-karthik",
    name: "Karthik Nair",
    role: "Lead Mobile & Web Engineer",
    email: "karthik@aeternatechlabs.com",
    connected: true,
    lastSync: "2026-11-28 01:32",
    busySlotsByDate: {
      "2026-11-30": ["15:30"],
    },
  },
  {
    id: "tm-rohan",
    name: "Rohan Mehta",
    role: "Product Design & Delivery Lead",
    email: "rohan@aeternatechlabs.com",
    connected: false,
    lastSync: null,
    busySlotsByDate: {},
  },
];

export const INITIAL_MEETINGS: Meeting[] = [
  {
    id: "mtg-01",
    title: "Mobile App Architecture Discovery",
    prospectName: "Nandini Subramanian",
    prospectEmail: "nandini@kaveribiogrid.example.com",
    prospectPhone: "+91 44 2815 3392",
    organisationName: "Kaveri BioGrid Technologies",
    date: "2026-11-28",
    time: "11:30",
    durationMinutes: 45,
    assignedMember: "Ananya Sharma",
    status: "Upcoming",
    calendarSyncStatus: "Synced",
    notes: "Walk through iOS & Android offline sync milestones and UI flow.",
  },
  {
    id: "mtg-02",
    title: "CMS Publishing Workflow Scope",
    prospectName: "Prakash Narayan",
    prospectEmail: "p.narayan@vidyapeeth.example.edu.in",
    prospectPhone: "+91 80 2319 4400",
    organisationName: "Deccan Institute of Applied Photonics",
    date: "2026-11-30",
    time: "15:30",
    durationMinutes: 30,
    assignedMember: "Karthik Nair",
    status: "Upcoming",
    calendarSyncStatus: "Synced",
    notes: "Review modular no-code page templates for faculty editors.",
  },
  {
    id: "mtg-03",
    title: "E-Commerce Checkout QA Sign-off",
    prospectName: "Siddharth Verma",
    prospectEmail: "siddharth.verma@meridianbio.example.in",
    prospectPhone: "+91 98204 11234",
    organisationName: "Meridian Diagnostics Store",
    date: "2026-12-02",
    time: "10:30",
    durationMinutes: 45,
    assignedMember: "Ananya Sharma",
    status: "Upcoming",
    calendarSyncStatus: "Synced",
    notes: "Verify payment gateway callbacks and order tracking status flow.",
  },
  {
    id: "mtg-04",
    title: "Responsive Brand Design Review",
    prospectName: "Raghavendra Kulkarni",
    prospectEmail: "r.kulkarni@vistaraprecision.example.in",
    prospectPhone: "+91 80 2648 9120",
    organisationName: "Vistara Precision Systems Pvt. Ltd.",
    date: "2026-11-24",
    time: "16:00",
    durationMinutes: 45,
    assignedMember: "Rohan Mehta",
    status: "Completed",
    calendarSyncStatus: "Not Connected",
    notes: "Approved homepage and responsive tablet/mobile breakpoints.",
  },
];

export const INITIAL_MEETING_REQUESTS: MeetingRequest[] = [
  {
    id: "DEMO-REQ-101",
    visitorName: "Aarav Deshpande",
    visitorEmail: "aarav@sahayacare.example.in",
    visitorPhone: "+91 98201 44510",
    companyName: "Sahaya Care HealthTech",
    purpose: "Mobile App Development",
    preferredDate: "2026-12-04",
    preferredTime: "11:30",
    durationMinutes: 45,
    timezone: "Asia/Kolkata (IST)",
    assignedSpecialist: "Karthik Nair",
    submittedDate: "2026-12-01",
    status: "Pending",
    notes:
      "Looking to build an Android and iOS patient appointment app with offline clinic sync.",
  },
  {
    id: "DEMO-REQ-102",
    visitorName: "Meera Krishnan",
    visitorEmail: "meera.k@malabarcrafts.example.in",
    visitorPhone: "+91 94471 22890",
    companyName: "Malabar Handloom Collective",
    purpose: "E-Commerce Development",
    preferredDate: "2026-12-05",
    preferredTime: "14:30",
    durationMinutes: 45,
    timezone: "Asia/Kolkata (IST)",
    assignedSpecialist: "Ananya Sharma",
    submittedDate: "2026-12-01",
    status: "Pending",
    notes:
      "Need product catalogue management, multi-currency checkout, and automated order tracking.",
  },
  {
    id: "DEMO-REQ-103",
    visitorName: "Vikramjit Gill",
    visitorEmail: "v.gill@induslogistics.example.com",
    visitorPhone: "+91 98114 77231",
    companyName: "Indus Freight Systems",
    purpose: "CMS Development",
    preferredDate: "2026-12-03",
    preferredTime: "10:30",
    durationMinutes: 30,
    timezone: "Asia/Kolkata (IST)",
    assignedSpecialist: "Rohan Mehta",
    submittedDate: "2026-11-30",
    status: "Reschedule Suggested",
    notes:
      "Want our regional operations team to publish service notices without developer help.",
    suggestedDate: "2026-12-04",
    suggestedTime: "15:30",
    suggestedMessage:
      "Rohan is in a client sprint review at 10:30 AM. Would Dec 4 at 15:30 IST work?",
  },
  {
    id: "DEMO-REQ-104",
    visitorName: "Nandini Subramanian",
    visitorEmail: "nandini@kaveribiogrid.example.com",
    visitorPhone: "+91 44 2815 3392",
    companyName: "Kaveri BioGrid Technologies",
    purpose: "Mobile App Development",
    preferredDate: "2026-12-08",
    preferredTime: "11:30",
    durationMinutes: 45,
    timezone: "Asia/Kolkata (IST)",
    assignedSpecialist: "Ananya Sharma",
    submittedDate: "2026-11-28",
    status: "Approved",
    confirmedDate: "2026-12-08",
    confirmedTime: "11:30",
    notes:
      "Walk through iOS & Android offline telemetry sync milestones and UI flow.",
  },
  {
    id: "DEMO-REQ-105",
    visitorName: "Siddharth Verma",
    visitorEmail: "siddharth.verma@meridianbio.example.in",
    visitorPhone: "+91 98204 11234",
    companyName: "Meridian Diagnostics Store",
    purpose: "E-Commerce Development",
    preferredDate: "2026-12-10",
    preferredTime: "10:30",
    durationMinutes: 45,
    timezone: "Asia/Kolkata (IST)",
    assignedSpecialist: "Ananya Sharma",
    submittedDate: "2026-11-27",
    status: "Approved",
    confirmedDate: "2026-12-10",
    confirmedTime: "10:30",
    notes: "Checkout QA sign-off and Razorpay webhook flow verification.",
  },
  {
    id: "DEMO-REQ-106",
    visitorName: "Raghavendra Kulkarni",
    visitorEmail: "r.kulkarni@vistaraprecision.example.in",
    visitorPhone: "+91 80 2648 9120",
    companyName: "Vistara Precision Systems Pvt. Ltd.",
    purpose: "Website Development",
    preferredDate: "2026-11-24",
    preferredTime: "16:00",
    durationMinutes: 45,
    timezone: "Asia/Kolkata (IST)",
    assignedSpecialist: "Rohan Mehta",
    submittedDate: "2026-11-20",
    status: "Completed",
    confirmedDate: "2026-11-24",
    confirmedTime: "16:00",
    notes: "Approved homepage and responsive tablet/mobile breakpoints.",
  },
  {
    id: "DEMO-REQ-107",
    visitorName: "Karan Malhotra",
    visitorEmail: "karan@quickpromo.example.net",
    visitorPhone: "+91 99100 51209",
    companyName: "QuickPromo Agency",
    purpose: "General Business Consultation",
    preferredDate: "2026-11-29",
    preferredTime: "17:30",
    durationMinutes: 60,
    timezone: "Asia/Kolkata (IST)",
    assignedSpecialist: "Ananya Sharma",
    submittedDate: "2026-11-26",
    status: "Rejected",
    notes: "Seeking white-label crypto lottery template.",
    rejectionReason:
      "Outside Aeterna Tech Labs service scope and compliance guidelines.",
  },
];

export const INITIAL_CALLS: CallLog[] = [
  {
    id: "call-01",
    contactName: "Siddharth Verma",
    organisationName: "Meridian Diagnostics Store",
    phoneNumber: "+91 98204 11234",
    direction: "Outgoing",
    duration: "08m 42s",
    status: "Completed",
    dateTime: "2026-11-27 16:15",
    notes:
      "Confirmed catalog import schema and payment gateway test credentials.",
    followUpReminder: "2026-11-29",
  },
  {
    id: "call-02",
    contactName: "Nandini Subramanian",
    organisationName: "Kaveri BioGrid Technologies",
    phoneNumber: "+91 44 2815 3392",
    direction: "Incoming",
    duration: "12m 10s",
    status: "Follow-up Required",
    dateTime: "2026-11-27 11:05",
    notes: "Requested iOS TestFlight timeline and offline caching scope.",
    followUpReminder: "2026-11-30",
  },
];

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: "tpl-discovery",
    name: "Project Kickoff & Info Gathering",
    subject: "Discovery & Requirements — Aeterna Tech Labs",
    body: `Hello {{contact_name}},\n\nThank you for connecting with Aeterna Tech Labs. We have prepared an Info Gathering brief for {{organisation_name}} covering goals, target users, and priority features.\n\nBest regards,\nAnanya Sharma\nAeterna Tech Labs`,
  },
  {
    id: "tpl-followup",
    name: "Design Prototype Ready for Review",
    subject: "UI Mockups & Staging Preview for {{organisation_name}}",
    body: `Hello {{contact_name}},\n\nYour responsive UI mockups and interactive staging link are ready for review.\n\nWarm regards,\nAeterna Tech Labs`,
  },
];

export const INITIAL_EMAILS: EmailMessage[] = [
  {
    id: "eml-01",
    folder: "sent",
    from: "outreach@aeternatechlabs.com",
    to: "siddharth.verma@meridianbio.example.in",
    contactName: "Siddharth Verma",
    organisationName: "Meridian Diagnostics Store",
    subject: "Staging Checkout Link & Order Tracker Preview",
    body: "Hello Siddharth,\n\nYour e-commerce staging preview with live order tracking is ready.\n\nBest regards,\nAnanya Sharma",
    dateTime: "2026-11-27 17:10",
    deliveryStatus: "Delivered",
  },
  {
    id: "eml-02",
    folder: "inbox",
    from: "m.rao@diap-research.example.edu.in",
    to: "outreach@aeternatechlabs.com",
    contactName: "Dr. Meenakshi Rao",
    organisationName: "Deccan Institute of Applied Photonics",
    subject: "Re: Faculty CMS Publishing Guide",
    body: "Hi team,\n\nThe modular CMS blocks are very intuitive for our department editors. Thank you!\n\nBest,\nDr. Meenakshi Rao",
    dateTime: "2026-11-27 12:45",
    deliveryStatus: "Received",
  },
];

export const INITIAL_ENQUIRIES: PublicEnquiry[] = [
  {
    id: "enq-01",
    name: "Siddharth Verma",
    email: "siddharth.verma@meridianbio.example.in",
    phone: "+91 98204 11234",
    serviceInterestedIn: "E-Commerce Development",
    budget: "₹5,00,000 – ₹10,00,000",
    message:
      "We need a secure online storefront with product management, cart drawer, payment integration, and smooth checkout.",
    submittedAt: "2026-11-27 18:40",
    status: "New",
  },
  {
    id: "enq-02",
    name: "Prof. Arvind Deshmukh",
    email: "arvind.d@sahyadritech.example.edu.in",
    phone: "+91 20 2565 7710",
    serviceInterestedIn: "Responsive Web Design",
    budget: "₹3,00,000 – ₹5,00,000",
    message:
      "Looking to rebuild our institution website so every admissions and academic page adapts seamlessly across phones, tablets, and desktops.",
    submittedAt: "2026-11-26 14:12",
    status: "In Review",
  },
  {
    id: "enq-03",
    name: "Dr. Meenakshi Rao",
    email: "m.rao@diap-research.example.edu.in",
    phone: "+91 40 2300 4418",
    serviceInterestedIn: "CMS Development",
    budget: "₹4,00,000 – ₹6,00,000",
    message:
      "We want an easy-to-manage CMS so department staff can publish announcements and images without developer support.",
    submittedAt: "2026-11-24 10:05",
    status: "Contacted",
  },
];

export const INITIAL_ADMINS: AdminUser[] = [
  {
    id: "adm-01",
    name: "Ananya Sharma",
    email: "ananya@aeternatechlabs.com",
    role: "Principal Admin",
    status: "Active",
    lastActive: "2026-11-28 01:50",
    avatarTone: "coral",
  },
  {
    id: "adm-02",
    name: "Karthik Nair",
    email: "karthik@aeternatechlabs.com",
    role: "Research Lead",
    status: "Active",
    lastActive: "2026-11-27 19:30",
    avatarTone: "sage",
  },
  {
    id: "adm-03",
    name: "Rohan Mehta",
    email: "rohan@aeternatechlabs.com",
    role: "Operations Manager",
    status: "Active",
    lastActive: "2026-11-27 16:42",
    avatarTone: "charcoal",
  },
];

export const INITIAL_INVITATIONS: AdminInvitation[] = [
  {
    id: "inv-01",
    email: "priya.iyer@aeternatechlabs.com",
    role: "Research Lead",
    code: "AET-INV-2026",
    createdAt: "2026-11-25",
    expiresAt: "2026-12-10",
    status: "Active",
  },
];

export const INITIAL_REGISTRATION_REQUESTS: AdminRegistrationRequest[] = [
  {
    id: "req-01",
    name: "Devika Menon",
    email: "devika.m@aeternatechlabs.com",
    requestedRole: "Operations Manager",
    reason: "Joining client delivery & Google Calendar scheduling desk.",
    submittedAt: "2026-11-27 15:20",
    status: "Pending",
  },
];

export const INITIAL_ACTIVITY: ActivityItem[] = [
  {
    id: "act-01",
    type: "enquiry",
    description:
      "New enquiry received from Siddharth Verma (E-Commerce Development)",
    actor: "Public Website",
    timestamp: "2026-11-27 18:40",
  },
  {
    id: "act-02",
    type: "email",
    description: "Sent staging checkout preview to Meridian Diagnostics Store",
    actor: "Ananya Sharma",
    timestamp: "2026-11-27 17:10",
  },
  {
    id: "act-03",
    type: "meeting",
    description:
      "Scheduled Mobile App Architecture Discovery with Kaveri BioGrid",
    actor: "Karthik Nair",
    timestamp: "2026-11-27 14:20",
  },
  {
    id: "act-04",
    type: "organisation",
    description: "Transferred Academic CMS opportunity to Aeterna One CRM",
    actor: "Rohan Mehta",
    timestamp: "2026-11-26 11:20",
  },
];

export const INITIAL_SETTINGS: IntegrationSettings = {
  googleCalendarConnected: true,
  googleCalendarEmail: "scheduling@aeternatechlabs.com",
  emailProvider: "Resend",
  emailSenderAddress: "outreach@aeternatechlabs.com",
  emailConnected: true,
  callingProvider: "Twilio",
  callingNumber: "+91 80 0000 0000 (Demo)",
  callingConnected: false,
  crmApiEndpoint: "https://api.aeterna-one.internal/v1",
  crmApiConnected: true,
  crmEnvironment: "Production",
  crmLastSync: "2026-11-28 01:15",
  crmErrorStatus: null,
};

export const MONTHLY_PIPELINE_CHART = [
  { month: "Jun", organisations: 14, enquiries: 18, opportunities: 9 },
  { month: "Jul", organisations: 19, enquiries: 23, opportunities: 12 },
  { month: "Aug", organisations: 24, enquiries: 27, opportunities: 16 },
  { month: "Sep", organisations: 31, enquiries: 33, opportunities: 20 },
  { month: "Oct", organisations: 38, enquiries: 39, opportunities: 25 },
  { month: "Nov", organisations: 46, enquiries: 47, opportunities: 31 },
];
