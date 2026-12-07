import type {
  BenefitInput,
  BlogPostInput,
  CapabilityInput,
  CaseStudyInput,
  ClientInput,
  FaqInput,
  FounderInput,
  HomePage,
  JobInput,
  OfficeInput,
  PageKey,
  PledgeInput,
  PortfolioPage,
  ProjectInput,
  ReviewInput,
  ProcessStepInput,
  ServiceInput,
  SiteSettings,
  TestimonialInput,
  ValueInput,
  WhyUsInput,
  CareersPage,
  ContactPage,
  CulturePage,
  PrivacyPage,
  ServicesPage,
} from '@cerfern/shared';

type Row<T> = T & { id: string };
export type Service = Row<ServiceInput>;
export type Capability = Row<CapabilityInput>;
export type ProcessStep = Row<ProcessStepInput>;
export type CaseStudy = Row<CaseStudyInput>;
export type Testimonial = Row<TestimonialInput>;
export type Client = Row<ClientInput>;
export type WhyUs = Row<WhyUsInput>;
export type Faq = Row<FaqInput>;
export type Founder = Row<FounderInput>;
export type Office = Row<OfficeInput>;
export type Value = Row<ValueInput>;
export type Pledge = Row<PledgeInput>;
export type Benefit = Row<BenefitInput>;
export type BlogPost = Row<BlogPostInput>;
export type Project = Row<ProjectInput>;
export type Review = Row<ReviewInput>;
export type Job = Row<Omit<JobInput, 'slug'> & { slug: string; postedAt: string; updatedAt?: string }>;

export interface SiteInfo {
  settings: SiteSettings;
  visibility: Record<PageKey, boolean>;
  redirects: { from: string; to: string; permanent: boolean }[];
}
export interface Bundles {
  home: {
    page: HomePage;
    clients: Client[];
    services: Service[];
    caseStudies: CaseStudy[];
    testimonials: Testimonial[];
    whyUs: WhyUs[];
    faqs: Faq[];
  };
  services: {
    page: ServicesPage;
    home: HomePage;
    services: Service[];
    capabilities: Capability[];
    processSteps: ProcessStep[];
    caseStudies: CaseStudy[];
    whyUs: WhyUs[];
    blogPosts: BlogPost[];
  };
  culture: {
    page: CulturePage;
    values: Value[];
    testimonials: Testimonial[];
    pledges: Pledge[];
    benefits: Benefit[];
    blogPosts: BlogPost[];
  };
  portfolio: { page: PortfolioPage; projects: Project[]; reviews: Review[] };
  careers: { page: CareersPage; benefits: Benefit[]; jobs: Job[] };
  contact: {
    page: ContactPage;
    capabilities: { id: string; name: string }[];
    founders: Founder[];
    offices: Office[];
    faqs: Faq[];
  };
  privacy: { page: PrivacyPage };
}
