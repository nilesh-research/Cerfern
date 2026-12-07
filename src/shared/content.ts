import { z } from 'zod';
import {
  BLOG_PAGES,
  EMPLOYMENT_TYPES,
  FAQ_PAGES,
  ICON_NAMES,
  JOB_STATUSES,
  REVIEW_SOURCES,
  SERVICE_ART,
  TESTIMONIAL_PAGES,
} from './enums';
import {
  hexColor,
  httpUrl,
  image,
  internalPath,
  isoDate,
  linkTarget,
  markdown,
  mediaUrl,
  optionalImage,
  optionalUrl,
  order,
  requiredText,
  singleLine,
  slug,
  text,
} from './primitives';

const base = { order: order.default(0), active: z.boolean().default(true) };

export const serviceInput = z.strictObject({
  title: requiredText(80, 'Title'),
  subtitle: text(120).default(''),
  tag: text(60).default(''),
  tagColor: hexColor.default('#ffea00'),
  desc: requiredText(600, 'Description'),
  longTitle: text(120).default(''),
  longDesc: text(1200).default(''),
  image: optionalImage,
  art: z.enum(SERVICE_ART).default('augment'),
  ...base,
});

export const techItem = z.strictObject({ name: requiredText(60, 'Name'), logo: z.union([z.literal(''), mediaUrl]).default('') });
export const capabilityInput = z.strictObject({
  name: requiredText(80, 'Name'),
  desc: requiredText(1200, 'Description'),
  icon: z.enum(ICON_NAMES).default('code'),
  image: optionalImage,
  tech: z.array(techItem).max(30).default([]),
  ...base,
});

export const processStepInput = z.strictObject({
  title: requiredText(80, 'Title'),
  desc: requiredText(400, 'Description'),
  color: hexColor.default('#0a0a0a'),
  ...base,
});

export const caseStudyInput = z.strictObject({
  client: requiredText(80, 'Client'),
  title: requiredText(140, 'Title'),
  summary: requiredText(600, 'Summary'),
  tags: text(200).default(''),
  url: optionalUrl,
  logo: optionalImage,
  image: optionalImage,
  featured: z.boolean().default(false),
  ...base,
});

export const testimonialInput = z.strictObject({
  quote: requiredText(800, 'Quote'),
  name: requiredText(80, 'Name'),
  role: text(120).default(''),
  page: z.enum(TESTIMONIAL_PAGES).default('home'),
  avatar: optionalImage,
  companyLogo: optionalImage,
  ...base,
});

/** Portfolio project shown on /portfolio (card + detail dialog). */
export const projectInput = z.strictObject({
  title: requiredText(140, 'Title'),
  startedAt: isoDate,
  builtBy: text(80).default(''),
  summary: requiredText(600, 'Summary'),
  body: markdown(20000).default(''),
  tags: z
    .array(singleLine(40).pipe(z.string().min(1)))
    .max(20)
    .default([]),
  costRange: text(40).default(''),
  duration: text(40).default(''),
  images: z.array(image).max(12).default([]),
  url: optionalUrl,
  featured: z.boolean().default(false),
  ...base,
});

/**
 * A client review. Reviews must be genuine: `source` / `sourceUrl` point to where the client originally wrote it,
 * so visitors can verify it. Helpful votes are counted server-side and are not part of the editable input.
 */
export const reviewInput = z.strictObject({
  name: requiredText(80, 'Name'),
  country: text(60).default(''),
  countryCode: z
    .string()
    .trim()
    .regex(/^([A-Za-z]{2})?$/, { error: 'Use a 2-letter country code, e.g. US or LK' })
    .transform((s) => s.toUpperCase())
    .default(''),
  avatar: optionalImage,
  rating: z.coerce.number().int().min(1).max(5).default(5),
  reviewedAt: isoDate,
  body: requiredText(2000, 'Review'),
  priceRange: text(40).default(''),
  duration: text(40).default(''),
  projectTitle: text(140).default(''),
  ongoing: z.boolean().default(false),
  source: z.enum(REVIEW_SOURCES).default('direct'),
  sourceUrl: optionalUrl,
  response: text(1500).default(''),
  responseBy: text(80).default(''),
  ...base,
});
export const reviewVoteInput = z.strictObject({ helpful: z.boolean() });

export const clientInput = z.strictObject({ name: requiredText(80, 'Name'), logo: image, url: optionalUrl, ...base });

export const whyUsInput = z.strictObject({
  title: requiredText(80, 'Title'),
  desc: requiredText(300, 'Description'),
  icon: z.enum(ICON_NAMES).default('star'),
  color: hexColor.default('#fffbe0'),
  ...base,
});

export const faqInput = z.strictObject({
  page: z.enum(FAQ_PAGES).default('home'),
  q: requiredText(200, 'Question'),
  a: markdown(3000).pipe(z.string().min(1, { error: 'Answer is required' })),
  ...base,
});

export const founderInput = z.strictObject({
  name: requiredText(80, 'Name'),
  role: text(120).default(''),
  photo: optionalImage,
  linkedin: optionalUrl,
  color: hexColor.default('#ffea00'),
  ...base,
});

export const officeInput = z.strictObject({
  name: requiredText(80, 'Name'),
  flag: text(16).default(''),
  country: text(80).default(''),
  note: text(120).default(''),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  ...base,
});

export const valueInput = z.strictObject({
  name: requiredText(60, 'Value'),
  headline: text(160).default(''),
  body: markdown(4000).default(''),
  ...base,
});

export const pledgeInput = z.strictObject({
  title: requiredText(100, 'Title'),
  desc: requiredText(600, 'Description'),
  color: hexColor.default('#fffbe0'),
  ...base,
});

export const benefitInput = z.strictObject({
  title: requiredText(80, 'Title'),
  desc: requiredText(300, 'Description'),
  icon: z.enum(ICON_NAMES).default('star'),
  image: optionalImage,
  ...base,
});

export const blogPostInput = z.strictObject({
  title: requiredText(200, 'Title'),
  url: httpUrl,
  readTime: z.coerce.number().int().min(1).max(120).default(5),
  pages: z.array(z.enum(BLOG_PAGES)).max(2).default(['services']),
  image: optionalImage,
  ...base,
});

export const jobInput = z
  .strictObject({
    title: requiredText(120, 'Job title'),
    slug: slug.optional(),
    department: text(60).default(''),
    location: text(80).default(''),
    type: text(60).default(''),
    employmentType: z.enum(EMPLOYMENT_TYPES).default('FULL_TIME'),
    status: z.enum(JOB_STATUSES).default('draft'),
    summary: requiredText(400, 'Summary'),
    body: markdown(20000).default(''),
    postedAt: isoDate.optional(),
    validThrough: z.union([z.literal(''), isoDate]).default(''),
    order: order.default(0),
  })
  .refine((j) => !j.validThrough || !j.postedAt || j.validThrough >= j.postedAt, {
    error: 'Closing date must be after the posting date',
    path: ['validThrough'],
  });

export const redirectInput = z.strictObject({
  from: internalPath,
  to: linkTarget,
  permanent: z.boolean().default(true),
  ...base,
});

export const mediaUpdateInput = z.strictObject({ alt: text(250) });

export type ServiceInput = z.infer<typeof serviceInput>;
export type CapabilityInput = z.infer<typeof capabilityInput>;
export type ProcessStepInput = z.infer<typeof processStepInput>;
export type CaseStudyInput = z.infer<typeof caseStudyInput>;
export type TestimonialInput = z.infer<typeof testimonialInput>;
export type ClientInput = z.infer<typeof clientInput>;
export type ProjectInput = z.infer<typeof projectInput>;
export type ReviewInput = z.infer<typeof reviewInput>;
export type WhyUsInput = z.infer<typeof whyUsInput>;
export type FaqInput = z.infer<typeof faqInput>;
export type FounderInput = z.infer<typeof founderInput>;
export type OfficeInput = z.infer<typeof officeInput>;
export type ValueInput = z.infer<typeof valueInput>;
export type PledgeInput = z.infer<typeof pledgeInput>;
export type BenefitInput = z.infer<typeof benefitInput>;
export type BlogPostInput = z.infer<typeof blogPostInput>;
export type JobInput = z.infer<typeof jobInput>;
export type RedirectInput = z.infer<typeof redirectInput>;

/** Base fields every stored document exposes over the API. */
export interface DocMeta {
  id: string;
  createdAt: string;
  updatedAt: string;
}
export type WithMeta<T> = T & DocMeta;
