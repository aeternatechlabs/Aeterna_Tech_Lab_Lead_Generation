export interface MediaConfigEntry {
  src: string;
  alt: string;
  caption: string;
  aspectClass: string;
}

export type AgencyMediaKey =
  | 'aboutTeam'
  | 'mobileDev'
  | 'webCraft'
  | 'ecommerceDesk'
  | 'cmsStudio'
  | 'webDesignStudio'
  | 'careerTeam'
  | 'contactOffice';

export const AGENCY_MEDIA: Record<AgencyMediaKey, MediaConfigEntry> = {
  aboutTeam: {
    src: '/src/assets/images/about_indian_team.jpg',
    alt: 'Indian software engineers and product designers collaborating around laptops in a modern studio',
    caption: 'Indian Engineering & Product Collaboration',
    aspectClass: 'aspect-[4/3]',
  },
  mobileDev: {
    src: '/src/assets/images/service_mobile_dev.jpg',
    alt: 'Mobile application interface prototype tested alongside live code on a developer laptop',
    caption: 'Mobile App Development · iOS & Android',
    aspectClass: 'aspect-[4/3]',
  },
  webCraft: {
    src: '/src/assets/images/service_responsive_web.jpg',
    alt: 'Indian frontend engineer building responsive web interfaces across dual studio monitors',
    caption: 'Responsive Web Engineering',
    aspectClass: 'aspect-[4/3]',
  },
  ecommerceDesk: {
    src: '/src/assets/images/service_ecommerce.jpg',
    alt: 'Digital storefront administration and e-commerce product catalogue management on laptop',
    caption: 'E-Commerce Storefront Systems',
    aspectClass: 'aspect-[4/3]',
  },
  cmsStudio: {
    src: '/src/assets/images/service_cms.jpg',
    alt: 'Editorial content management system preview and publishing workflow on studio laptop',
    caption: 'CMS & Content Publishing',
    aspectClass: 'aspect-[4/3]',
  },
  webDesignStudio: {
    src: '/src/assets/images/service_web_design.jpg',
    alt: 'Hand-drawn UI wireframe and brand web layout planning on a designer studio desk',
    caption: 'Brand & UI/UX Web Design',
    aspectClass: 'aspect-[4/3]',
  },
  careerTeam: {
    src: '/src/assets/images/career_indian_studio.jpg',
    alt: 'Indian technology and design team members working together on laptops and mobile prototypes',
    caption: 'Collaborative Studio Culture',
    aspectClass: 'aspect-[4/3]',
  },
  contactOffice: {
    src: '/src/assets/images/contact_indian_meeting.jpg',
    alt: 'Indian business founders and engineering leads discussing project goals in a modern workspace',
    caption: 'Client Discovery & Consultation',
    aspectClass: 'aspect-[4/3]',
  },
};

export interface HeroSlide {
  id: string;
  src: string;
  alt: string;
  objectPositionClass?: string;
}

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'hero-slide-1',
    src: '/src/assets/images/hero_slide_1.jpg',
    alt: 'Diverse international software engineering and product design team collaborating around a laptop in a bright modern office',
    objectPositionClass: 'object-[center_20%]',
  },
  {
    id: 'hero-slide-2',
    src: '/src/assets/images/hero_slide_2.jpg',
    alt: 'Software developers and UI engineers working at multi-monitor desktop workstations in a sunlit technology studio',
    objectPositionClass: 'object-center',
  },
  {
    id: 'hero-slide-3',
    src: '/src/assets/images/hero_slide_3.jpg',
    alt: 'International business leaders and digital strategists discussing project milestones in a city-view conference room',
    objectPositionClass: 'object-[center_35%]',
  },
  {
    id: 'hero-slide-4',
    src: '/src/assets/images/hero_slide_4.jpg',
    alt: 'Global corporate technology team reviewing product architecture around a modern meeting table',
    objectPositionClass: 'object-[center_20%]',
  },
  {
    id: 'hero-slide-5',
    src: '/src/assets/images/hero_slide_5.jpg',
    alt: 'Modern international technology office hub with engineers collaborating across rows of laptop workstations',
    objectPositionClass: 'object-center',
  },
];
