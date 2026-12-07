import { type Model, Schema } from 'mongoose';
import type { ResourceKey } from '@cerfern/shared';
import {
  BLOG_PAGES,
  EMPLOYMENT_TYPES,
  FAQ_PAGES,
  ICON_NAMES,
  JOB_STATUSES,
  RESOURCES,
  REVIEW_SOURCES,
  SERVICE_ART,
  TESTIMONIAL_PAGES,
} from '@cerfern/shared';
import { contentSchema, defineModel, ImageSchema } from './common';

const str = (max: number, required = false) => ({
  type: String,
  maxlength: max,
  default: required ? undefined : '',
  required,
  trim: true,
});
const img = { type: ImageSchema, default: null };
const color = { type: String, match: /^#[0-9a-fA-F]{6}$/, default: '#ffea00' };
const icon = { type: String, enum: ICON_NAMES, default: 'star' };

const schemas: Record<ResourceKey, Schema> = {
  services: contentSchema({
    title: str(80, true),
    subtitle: str(120),
    tag: str(60),
    tagColor: color,
    desc: str(600, true),
    longTitle: str(120),
    longDesc: str(1200),
    image: img,
    art: { type: String, enum: SERVICE_ART, default: 'augment' },
  }),
  capabilities: contentSchema({
    name: str(80, true),
    desc: str(1200, true),
    icon,
    image: img,
    tech: { type: [new Schema({ name: str(60, true), logo: str(2048) }, { _id: false })], default: [] },
  }),
  processSteps: contentSchema({ title: str(80, true), desc: str(400, true), color }),
  caseStudies: contentSchema({
    client: str(80, true),
    title: str(140, true),
    summary: str(600, true),
    tags: str(200),
    url: str(2048),
    logo: img,
    image: img,
    featured: { type: Boolean, default: false },
  }),
  testimonials: contentSchema({
    quote: str(800, true),
    name: str(80, true),
    role: str(120),
    page: { type: String, enum: TESTIMONIAL_PAGES, default: 'home' },
    avatar: img,
    companyLogo: img,
  }),
  projects: contentSchema({
    title: str(140, true),
    startedAt: str(10, true),
    builtBy: str(80),
    summary: str(600, true),
    body: str(20000),
    tags: { type: [{ type: String, maxlength: 40, trim: true }], default: [] },
    costRange: str(40),
    duration: str(40),
    images: { type: [ImageSchema], default: [] },
    url: str(2048),
    featured: { type: Boolean, default: false },
  }),
  reviews: contentSchema({
    name: str(80, true),
    country: str(60),
    countryCode: { type: String, maxlength: 2, uppercase: true, trim: true, default: '' },
    avatar: img,
    rating: { type: Number, min: 1, max: 5, default: 5 },
    reviewedAt: str(10, true),
    body: str(2000, true),
    priceRange: str(40),
    duration: str(40),
    projectTitle: str(140),
    ongoing: { type: Boolean, default: false },
    source: { type: String, enum: REVIEW_SOURCES, default: 'direct' },
    sourceUrl: str(2048),
    response: str(1500),
    responseBy: str(80),
    // Server-managed counters (never part of the editable input schema).
    helpfulYes: { type: Number, default: 0, min: 0 },
    helpfulNo: { type: Number, default: 0, min: 0 },
  }),
  clients: contentSchema({ name: str(80, true), logo: { type: ImageSchema, required: true }, url: str(2048) }),
  whyUs: contentSchema({ title: str(80, true), desc: str(300, true), icon, color }),
  faqs: contentSchema({ page: { type: String, enum: FAQ_PAGES, default: 'home' }, q: str(200, true), a: str(3000, true) }),
  founders: contentSchema({ name: str(80, true), role: str(120), photo: img, linkedin: str(2048), color }),
  offices: contentSchema({
    name: str(80, true),
    flag: str(16),
    country: str(80),
    note: str(120),
    lat: { type: Number, min: -90, max: 90, required: true },
    lon: { type: Number, min: -180, max: 180, required: true },
  }),
  values: contentSchema({ name: str(60, true), headline: str(160), body: str(4000) }),
  pledges: contentSchema({ title: str(100, true), desc: str(600, true), color }),
  benefits: contentSchema({ title: str(80, true), desc: str(300, true), icon, image: img }),
  blogPosts: contentSchema({
    title: str(200, true),
    url: str(2048, true),
    readTime: { type: Number, min: 1, max: 120, default: 5 },
    pages: { type: [{ type: String, enum: BLOG_PAGES }], default: [] },
    image: img,
  }),
  jobs: contentSchema(
    {
      title: str(120, true),
      slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
      previousSlugs: { type: [String], default: [], index: true },
      department: str(60),
      location: str(80),
      type: str(60),
      employmentType: { type: String, enum: EMPLOYMENT_TYPES, default: 'FULL_TIME' },
      status: { type: String, enum: JOB_STATUSES, default: 'draft' },
      summary: str(400, true),
      body: str(20000),
      postedAt: { type: String, default: () => new Date().toISOString().slice(0, 10) },
      validThrough: str(10),
    },
    { orderable: true, hasActive: false },
  ),
  redirects: contentSchema(
    {
      from: { type: String, required: true, unique: true, maxlength: 512 },
      to: str(2048, true),
      permanent: { type: Boolean, default: true },
    },
    { orderable: true, hasActive: true },
  ),
};

schemas.faqs.index({ page: 1, active: 1, order: 1 });
schemas.testimonials.index({ page: 1, active: 1, order: 1 });
schemas.blogPosts.index({ pages: 1, active: 1, order: 1 });
schemas.projects.index({ active: 1, featured: -1, order: 1 });
schemas.jobs.index({ status: 1, order: 1 });
schemas.jobs.index({ status: 1, department: 1 });

const cache = new Map<ResourceKey, Model<Record<string, unknown>>>();
export function contentModel(key: ResourceKey): Model<Record<string, unknown>> {
  let m = cache.get(key);
  if (!m) {
    const name = `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    m = defineModel<Record<string, unknown>>(name, schemas[key], RESOURCES[key].collection);
    cache.set(key, m);
  }
  return m;
}
export function allContentModels(): Model<Record<string, unknown>>[] {
  return (Object.keys(schemas) as ResourceKey[]).map(contentModel);
}
