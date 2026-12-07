import { z } from 'zod';
import { hexColor, httpUrl, image, markdown, mediaUrl, optionalImage, optionalUrl, singleLine, text } from './primitives';

export const seoInput = z.strictObject({
  title: text(120).default(''),
  description: text(320).default(''),
  ogImage: z.union([z.literal(''), mediaUrl]).default(''),
  ogImageAlt: text(200).default(''),
  canonical: optionalUrl,
  noindex: z.boolean().default(false),
});
export type SeoInput = z.infer<typeof seoInput>;
export const SEO_TITLE_SOFT_LIMIT = 60;
export const SEO_DESCRIPTION_SOFT_LIMIT = 160;

const quote = {
  quoteText: text(600).default(''),
  quoteName: text(80).default(''),
  quoteRole: text(120).default(''),
  quoteAvatar: optionalImage,
};
const common = { hidden: z.boolean().default(false), seo: seoInput.prefault({}) };

export const homePageInput = z.strictObject({
  ...common,
  heroTitle: text(140).default(''),
  heroSub: text(400).default(''),
  heroImage: optionalImage,
  heroVideo: optionalUrl,
  ...quote,
  buildTitle: text(140).default(''),
  buildSub: text(400).default(''),
  trackTitle: text(120).default(''),
  testiTitle: text(120).default(''),
  testiSub: text(240).default(''),
  whyTitle: text(120).default(''),
  whySub: text(400).default(''),
  ctaTitle: text(120).default(''),
  founderMsg: text(300).default(''),
  founderImage: optionalImage,
  founderName: text(60).default(''),
  faqTitle: text(120).default(''),
  faqSub: text(120).default(''),
  faqNote: text(200).default(''),
});

export const servicesPageInput = z.strictObject({
  ...common,
  heroTitle: text(140).default(''),
  heroSub: text(400).default(''),
  journeyEyebrow: text(80).default(''),
  journeyTitle: text(140).default(''),
  journeyText: text(1200).default(''),
  journeyImage: optionalImage,
  ...quote,
  capsTitle: text(120).default(''),
  processTitle: text(120).default(''),
  resourcesTitle: text(120).default(''),
  resourcesSub: text(240).default(''),
});

export const portfolioPageInput = z.strictObject({
  ...common,
  heroTitle: text(140).default(''),
  heroSub: text(400).default(''),
  projectsTitle: text(120).default(''),
  projectsSub: text(240).default(''),
  reviewsTitle: text(120).default(''),
  reviewsSub: text(240).default(''),
  ctaTitle: text(140).default(''),
  ctaText: text(300).default(''),
  ctaLabel: text(40).default('Start a project'),
});

export const culturePageInput = z.strictObject({
  ...common,
  heroTitle: text(140).default(''),
  heroSub: text(240).default(''),
  nameTags: z.array(text(40)).max(4).default([]),
  aboutText: markdown(4000).default(''),
  aboutImage: optionalImage,
  ...quote,
  valuesTitle: text(120).default(''),
  valuesSub: text(240).default(''),
  chatTitle: text(120).default(''),
  pledgesTitle: text(120).default(''),
  benefitsTitle: text(120).default(''),
  galleryTitle: text(120).default(''),
  gallerySub: text(240).default(''),
  gallery: z.array(image).max(24).default([]),
  joinTitle: text(120).default(''),
  joinText: text(800).default(''),
  resourcesTitle: text(120).default(''),
  resourcesSub: text(240).default(''),
});

export const careersPageInput = z.strictObject({
  ...common,
  heroTitle: text(140).default(''),
  heroSub: text(400).default(''),
  emptyText: text(400).default(''),
});

export const contactPageInput = z.strictObject({
  ...common,
  heroTitle: text(140).default(''),
  heroSub: text(400).default(''),
  heroNote: text(200).default(''),
  heroImage: optionalImage,
  formTitle: text(140).default(''),
  formSub: text(240).default(''),
  timeNote: text(300).default(''),
  foundersTitle: text(120).default(''),
  foundersSub: text(240).default(''),
  officesTitle: text(140).default(''),
  officesSub: text(400).default(''),
  faqTitle: text(120).default(''),
});

export const policySection = z.strictObject({ title: text(140).pipe(z.string().min(1)), body: markdown(8000) });
export const privacyPageInput = z.strictObject({
  ...common,
  effective: z.iso.date(),
  website: z.array(policySection).max(40).default([]),
  recruitment: z.array(policySection).max(40).default([]),
  recruitmentSeo: seoInput.prefault({}),
});

export const PAGE_SCHEMAS = {
  home: homePageInput,
  services: servicesPageInput,
  portfolio: portfolioPageInput,
  culture: culturePageInput,
  careers: careersPageInput,
  contact: contactPageInput,
  privacy: privacyPageInput,
} as const;
export type PageSchemas = typeof PAGE_SCHEMAS;
export type PageContent<K extends keyof PageSchemas> = z.infer<PageSchemas[K]>;
export type HomePage = PageContent<'home'>;
export type ServicesPage = PageContent<'services'>;
export type PortfolioPage = PageContent<'portfolio'>;
export type CulturePage = PageContent<'culture'>;
export type CareersPage = PageContent<'careers'>;
export type ContactPage = PageContent<'contact'>;
export type PrivacyPage = PageContent<'privacy'>;

export const siteSettingsInput = z.strictObject({
  siteName: text(60).pipe(z.string().min(1)),
  siteUrl: httpUrl,
  logoDark: optionalImage,
  logoLight: optionalImage,
  favicon: z.union([z.literal(''), mediaUrl]).default(''),
  tagline: text(80).default(''),
  metaTitle: text(120).default(''),
  defaultOgImage: z.union([z.literal(''), mediaUrl]).default(''),
  twitterHandle: z
    .string()
    .trim()
    .regex(/^(@?[A-Za-z0-9_]{1,15})?$/, { error: 'Use a handle like @cerfern' })
    .default(''),
  analyticsDomain: z
    .string()
    .trim()
    .regex(/^([a-z0-9-]+\.)+[a-z]{2,}$|^$/i, { error: 'Use a domain like cerfern.com' })
    .default(''),
  email: z.union([z.literal(''), z.email()]).default(''),
  phone: singleLine(40).default(''),
  whatsapp: z
    .string()
    .trim()
    .regex(/^\d{0,15}$/, { error: 'Digits only, with country code' })
    .default(''),
  privacyEmail: z.union([z.literal(''), z.email()]).default(''),
  locations: text(120).default(''),
  ctaLabel: text(40).default('Schedule a call'),
  linkedin: optionalUrl,
  facebook: optionalUrl,
  instagram: optionalUrl,
  youtube: optionalUrl,
  tiktok: optionalUrl,
  blogUrl: optionalUrl,
  externalCareersUrl: optionalUrl,
  footerHeading: text(140).default(''),
  copyright: text(140).default(''),
  accent: hexColor.default('#ffea00'),
  brand: hexColor.default('#0a0a0a'),
  showAdminButton: z.boolean().default(false),
});
export type SiteSettings = z.infer<typeof siteSettingsInput>;
