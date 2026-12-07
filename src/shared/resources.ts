import type { z } from 'zod';
import {
  benefitInput,
  blogPostInput,
  capabilityInput,
  caseStudyInput,
  clientInput,
  faqInput,
  founderInput,
  jobInput,
  officeInput,
  pledgeInput,
  processStepInput,
  projectInput,
  redirectInput,
  reviewInput,
  serviceInput,
  testimonialInput,
  valueInput,
  whyUsInput,
} from './content';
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

export type FieldType =
  | 'text'
  | 'textarea'
  | 'markdown'
  | 'image'
  | 'url'
  | 'number'
  | 'bool'
  | 'color'
  | 'select'
  | 'multiselect'
  | 'tech'
  | 'date'
  | 'tags'
  | 'gallery';
export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  half?: boolean;
  options?: readonly (readonly [string, string])[];
  rows?: number;
  hint?: string;
  maxLength?: number;
  swatches?: readonly string[];
}
const F = (
  key: string,
  label: string,
  type: FieldType = 'text',
  extra: Omit<FieldDef, 'key' | 'label' | 'type'> = {},
): FieldDef => ({ key, label, type, ...extra });
const opts = (values: readonly string[], labels?: Record<string, string>) => values.map((v) => [v, labels?.[v] ?? v] as const);
const ORDER = [F('order', 'Sort order', 'number', { half: true }), F('active', 'Visible on site', 'bool', { half: true })];
export const SWATCHES = ['#fffbe0', '#f5f5f0', '#fff6b3', '#ededea', '#ffea00', '#0a0a0a'] as const;

export interface ColumnDef {
  key: string;
  label: string;
  kind?: 'text' | 'badge' | 'bool' | 'date' | 'count' | 'image' | 'clip';
  sortable?: boolean;
  hideOnMobile?: boolean;
}
export interface FilterDef {
  /** Document field the filter matches. */
  key: string;
  /** Query-string parameter; must not collide with the list contract (page, limit, sort, q, active). */
  param: string;
  label: string;
  options: readonly (readonly [string, string])[];
}

export interface ResourceDef<S extends z.ZodType = z.ZodType> {
  key: string;
  collection: string;
  label: string;
  single: string;
  icon: string;
  titleField: string;
  thumbField?: string;
  group: 'website' | 'company' | 'system';
  schema: S;
  fields: readonly FieldDef[];
  columns: readonly ColumnDef[];
  sortable: readonly [string, ...string[]];
  defaultSort: string;
  searchFields: readonly string[];
  filters: readonly FilterDef[];
  orderable: boolean;
  hasActive: boolean;
  /** Which public pages must be revalidated when this resource changes. */
  revalidate: readonly string[];
}

function def<S extends z.ZodType>(d: ResourceDef<S>): ResourceDef<S> {
  return d;
}

export const RESOURCES = {
  services: def({
    key: 'services',
    collection: 'services',
    label: 'Services',
    single: 'service',
    icon: 'grid',
    titleField: 'title',
    thumbField: 'image',
    group: 'website',
    schema: serviceInput,
    fields: [
      F('title', 'Title'),
      F('subtitle', 'Short subtitle'),
      F('tag', 'Audience tag', 'text', { half: true }),
      F('tagColor', 'Tag colour', 'color', { half: true, swatches: SWATCHES }),
      F('desc', 'Card description (home page)', 'textarea'),
      F('longTitle', 'Services page heading'),
      F('longDesc', 'Services page description', 'textarea'),
      F('image', 'Image (optional - a branded illustration is shown when empty)', 'image'),
      F('art', 'Built-in illustration', 'select', {
        options: opts(SERVICE_ART, { augment: 'Team orbit', dedicated: 'Company orbit' }),
      }),
      ...ORDER,
    ],
    columns: [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'tag', label: 'Audience', hideOnMobile: true },
      { key: 'order', label: 'Order', sortable: true, hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'title', 'createdAt', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['title', 'subtitle', 'tag'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['home', 'services'],
  }),
  capabilities: def({
    key: 'capabilities',
    collection: 'capabilities',
    label: 'Capabilities',
    single: 'capability',
    icon: 'code',
    titleField: 'name',
    thumbField: 'image',
    group: 'website',
    schema: capabilityInput,
    fields: [
      F('name', 'Name'),
      F('desc', 'Description', 'textarea'),
      F('icon', 'Icon', 'select', { options: opts(ICON_NAMES) }),
      F('image', 'Image (optional)', 'image'),
      F('tech', 'Tech stack', 'tech'),
      ...ORDER,
    ],
    columns: [
      { key: 'name', label: 'Name', sortable: true },
      { key: 'tech', label: 'Tech', kind: 'count', hideOnMobile: true },
      { key: 'order', label: 'Order', sortable: true, hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'name', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['name', 'desc'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['services', 'contact'],
  }),
  processSteps: def({
    key: 'processSteps',
    collection: 'processsteps',
    label: 'Process steps',
    single: 'step',
    icon: 'flag',
    titleField: 'title',
    group: 'website',
    schema: processStepInput,
    fields: [
      F('title', 'Step title'),
      F('desc', 'Description', 'textarea'),
      F('color', 'Pin colour', 'color', { swatches: SWATCHES }),
      ...ORDER,
    ],
    columns: [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'desc', label: 'Description', kind: 'clip', hideOnMobile: true },
      { key: 'order', label: 'Order', sortable: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'title'],
    defaultSort: 'order',
    searchFields: ['title', 'desc'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['services'],
  }),
  caseStudies: def({
    key: 'caseStudies',
    collection: 'casestudies',
    label: 'Case studies',
    single: 'case study',
    icon: 'briefcase',
    titleField: 'title',
    thumbField: 'image',
    group: 'website',
    schema: caseStudyInput,
    fields: [
      F('client', 'Client name', 'text', { half: true }),
      F('featured', 'Featured (wide card)', 'bool', { half: true }),
      F('title', 'Title'),
      F('summary', 'Summary', 'textarea'),
      F('tags', 'Tags (separate with |)'),
      F('url', 'Case study link (PDF or article)', 'url'),
      F('logo', 'Client logo', 'image'),
      F('image', 'Thumbnail', 'image'),
      ...ORDER,
    ],
    columns: [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'client', label: 'Client', sortable: true, hideOnMobile: true },
      { key: 'featured', label: 'Featured', kind: 'bool', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'title', 'client', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['title', 'client', 'tags'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['home', 'services'],
  }),
  testimonials: def({
    key: 'testimonials',
    collection: 'testimonials',
    label: 'Testimonials',
    single: 'testimonial',
    icon: 'quote',
    titleField: 'name',
    thumbField: 'avatar',
    group: 'website',
    schema: testimonialInput,
    fields: [
      F('quote', 'Quote', 'textarea'),
      F('name', 'Name', 'text', { half: true }),
      F('role', 'Role / company', 'text', { half: true }),
      F('page', 'Show on', 'select', {
        options: opts(TESTIMONIAL_PAGES, { home: 'Home page', culture: 'Culture page (chat cards)' }),
      }),
      F('avatar', 'Photo', 'image'),
      F('companyLogo', 'Company logo', 'image'),
      ...ORDER,
    ],
    columns: [
      { key: 'name', label: 'Name', sortable: true },
      { key: 'page', label: 'Page', kind: 'badge' },
      { key: 'quote', label: 'Quote', kind: 'clip', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'name', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['name', 'role', 'quote'],
    filters: [{ key: 'page', param: 'shownOn', label: 'Page', options: opts(TESTIMONIAL_PAGES) }],
    orderable: true,
    hasActive: true,
    revalidate: ['home', 'culture'],
  }),
  projects: def({
    key: 'projects',
    collection: 'projects',
    label: 'Portfolio projects',
    single: 'project',
    icon: 'trend',
    titleField: 'title',
    thumbField: 'images',
    group: 'website',
    schema: projectInput,
    fields: [
      F('title', 'Project name'),
      F('startedAt', 'Started (shown as “From: Month Year”)', 'date', { half: true }),
      F('builtBy', 'Made by (blank = company name)', 'text', { half: true }),
      F('summary', 'Short summary (card)', 'textarea', { rows: 3 }),
      F('body', 'Details (Markdown - key features, tech stack, outcome)', 'markdown', { rows: 12 }),
      F('tags', 'Tags (industry, platform, tech)', 'tags'),
      F('costRange', 'Project cost (e.g. $2,500–$5,000)', 'text', { half: true }),
      F('duration', 'Project duration (e.g. 1–3 months)', 'text', { half: true }),
      F('images', 'Screenshots (first image is the cover)', 'gallery'),
      F('url', 'Live site or case study link (optional)', 'url'),
      F('featured', 'Show first on the portfolio page', 'bool'),
      ...ORDER,
    ],
    columns: [
      { key: 'title', label: 'Project', sortable: true },
      { key: 'startedAt', label: 'From', kind: 'date', sortable: true, hideOnMobile: true },
      { key: 'costRange', label: 'Cost', hideOnMobile: true },
      { key: 'images', label: 'Images', kind: 'count', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'title', 'startedAt', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['title', 'summary', 'tags'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['portfolio'],
  }),
  reviews: def({
    key: 'reviews',
    collection: 'reviews',
    label: 'Client reviews',
    single: 'review',
    icon: 'star',
    titleField: 'name',
    thumbField: 'avatar',
    group: 'website',
    schema: reviewInput,
    fields: [
      F('name', 'Client name (as shown on the original review)', 'text', { half: true }),
      F('rating', 'Rating', 'select', {
        half: true,
        options: [
          ['5', '★★★★★  5'],
          ['4', '★★★★☆  4'],
          ['3', '★★★☆☆  3'],
          ['2', '★★☆☆☆  2'],
          ['1', '★☆☆☆☆  1'],
        ],
      }),
      F('country', 'Country', 'text', { half: true }),
      F('countryCode', 'Country code for the flag (e.g. US, LK)', 'text', { half: true }),
      F('reviewedAt', 'Review date', 'date', { half: true }),
      F('ongoing', 'Ongoing collaboration', 'bool', { half: true }),
      F('body', 'Review (exactly as the client wrote it)', 'textarea', { rows: 5 }),
      F('projectTitle', 'Project (optional)'),
      F('priceRange', 'Price (e.g. $200–$400)', 'text', { half: true }),
      F('duration', 'Duration (e.g. 9 days)', 'text', { half: true }),
      F('source', 'Originally posted on', 'select', {
        half: true,
        options: opts(REVIEW_SOURCES, {
          direct: 'Sent to us directly',
          fiverr: 'Fiverr',
          upwork: 'Upwork',
          google: 'Google',
          clutch: 'Clutch',
          linkedin: 'LinkedIn',
          other: 'Other',
        }),
      }),
      F('sourceUrl', 'Link to the original review (recommended)', 'url', { half: true }),
      F('avatar', 'Client photo (optional - initials are shown otherwise)', 'image'),
      F('response', 'Our response (optional)', 'textarea', { rows: 3 }),
      F('responseBy', 'Response by (blank = company name)'),
      ...ORDER,
    ],
    columns: [
      { key: 'name', label: 'Client', sortable: true },
      { key: 'rating', label: 'Rating', sortable: true },
      { key: 'source', label: 'Source', kind: 'badge', hideOnMobile: true },
      { key: 'reviewedAt', label: 'Date', kind: 'date', sortable: true, hideOnMobile: true },
      { key: 'helpfulYes', label: 'Helpful', kind: 'count', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'name', 'rating', 'reviewedAt', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['name', 'body', 'country', 'projectTitle'],
    filters: [{ key: 'source', param: 'source', label: 'Source', options: opts(REVIEW_SOURCES) }],
    orderable: true,
    hasActive: true,
    revalidate: ['portfolio'],
  }),
  clients: def({
    key: 'clients',
    collection: 'clients',
    label: 'Client logos',
    single: 'client logo',
    icon: 'image',
    titleField: 'name',
    thumbField: 'logo',
    group: 'website',
    schema: clientInput,
    fields: [F('name', 'Client name'), F('logo', 'Logo', 'image'), F('url', 'Website (optional)', 'url'), ...ORDER],
    columns: [
      { key: 'name', label: 'Name', sortable: true },
      { key: 'url', label: 'Link', kind: 'clip', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'name'],
    defaultSort: 'order',
    searchFields: ['name'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['home'],
  }),
  whyUs: def({
    key: 'whyUs',
    collection: 'whyus',
    label: 'Why choose us',
    single: 'reason',
    icon: 'star',
    titleField: 'title',
    group: 'website',
    schema: whyUsInput,
    fields: [
      F('title', 'Title'),
      F('desc', 'Description', 'textarea'),
      F('icon', 'Icon', 'select', { options: opts(ICON_NAMES) }),
      F('color', 'Card colour', 'color', { swatches: SWATCHES }),
      ...ORDER,
    ],
    columns: [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'desc', label: 'Description', kind: 'clip', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'title'],
    defaultSort: 'order',
    searchFields: ['title', 'desc'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['home', 'services'],
  }),
  faqs: def({
    key: 'faqs',
    collection: 'faqs',
    label: 'FAQs',
    single: 'FAQ',
    icon: 'help',
    titleField: 'q',
    group: 'website',
    schema: faqInput,
    fields: [
      F('page', 'Show on', 'select', { options: opts(FAQ_PAGES, { home: 'Home page', contact: 'Contact page' }) }),
      F('q', 'Question'),
      F('a', 'Answer (Markdown - {privacyEmail} and {email} are replaced)', 'markdown', { rows: 5 }),
      ...ORDER,
    ],
    columns: [
      { key: 'q', label: 'Question', sortable: true },
      { key: 'page', label: 'Page', kind: 'badge' },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'q', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['q', 'a'],
    filters: [{ key: 'page', param: 'shownOn', label: 'Page', options: opts(FAQ_PAGES) }],
    orderable: true,
    hasActive: true,
    revalidate: ['home', 'contact'],
  }),
  founders: def({
    key: 'founders',
    collection: 'founders',
    label: 'Founders',
    single: 'founder',
    icon: 'users',
    titleField: 'name',
    thumbField: 'photo',
    group: 'company',
    schema: founderInput,
    fields: [
      F('name', 'Name'),
      F('role', 'Role'),
      F('photo', 'Photo', 'image'),
      F('linkedin', 'LinkedIn URL', 'url'),
      F('color', 'Photo background', 'color', { swatches: SWATCHES }),
      ...ORDER,
    ],
    columns: [
      { key: 'name', label: 'Name', sortable: true },
      { key: 'role', label: 'Role', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'name'],
    defaultSort: 'order',
    searchFields: ['name', 'role'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['contact'],
  }),
  offices: def({
    key: 'offices',
    collection: 'offices',
    label: 'Offices',
    single: 'office',
    icon: 'pin',
    titleField: 'name',
    group: 'company',
    schema: officeInput,
    fields: [
      F('name', 'Name'),
      F('flag', 'Flag emoji', 'text', { half: true }),
      F('country', 'Country', 'text', { half: true }),
      F('note', 'Note'),
      F('lat', 'Latitude (map pin)', 'number', { half: true }),
      F('lon', 'Longitude (map pin)', 'number', { half: true }),
      ...ORDER,
    ],
    columns: [
      { key: 'name', label: 'Name', sortable: true },
      { key: 'country', label: 'Country', hideOnMobile: true },
      { key: 'note', label: 'Note', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'name'],
    defaultSort: 'order',
    searchFields: ['name', 'country'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['contact'],
  }),
  values: def({
    key: 'values',
    collection: 'values',
    label: 'Values',
    single: 'value',
    icon: 'heart',
    titleField: 'name',
    group: 'company',
    schema: valueInput,
    fields: [F('name', 'Value'), F('headline', 'Headline'), F('body', 'Body (Markdown)', 'markdown', { rows: 6 }), ...ORDER],
    columns: [
      { key: 'name', label: 'Value', sortable: true },
      { key: 'headline', label: 'Headline', kind: 'clip', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'name'],
    defaultSort: 'order',
    searchFields: ['name', 'headline'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['culture'],
  }),
  pledges: def({
    key: 'pledges',
    collection: 'pledges',
    label: 'Pledges',
    single: 'pledge',
    icon: 'shield',
    titleField: 'title',
    group: 'company',
    schema: pledgeInput,
    fields: [
      F('title', 'Title'),
      F('desc', 'Description', 'textarea'),
      F('color', 'Card colour', 'color', { swatches: SWATCHES }),
      ...ORDER,
    ],
    columns: [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'desc', label: 'Description', kind: 'clip', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'title'],
    defaultSort: 'order',
    searchFields: ['title', 'desc'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['culture'],
  }),
  benefits: def({
    key: 'benefits',
    collection: 'benefits',
    label: 'Benefits',
    single: 'benefit',
    icon: 'star',
    titleField: 'title',
    thumbField: 'image',
    group: 'company',
    schema: benefitInput,
    fields: [
      F('title', 'Title'),
      F('desc', 'Description', 'textarea'),
      F('icon', 'Icon', 'select', { options: opts(ICON_NAMES) }),
      F('image', 'Image (optional)', 'image'),
      ...ORDER,
    ],
    columns: [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'desc', label: 'Description', kind: 'clip', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'title'],
    defaultSort: 'order',
    searchFields: ['title', 'desc'],
    filters: [],
    orderable: true,
    hasActive: true,
    revalidate: ['culture', 'careers'],
  }),
  jobs: def({
    key: 'jobs',
    collection: 'jobs',
    label: 'Jobs',
    single: 'job',
    icon: 'briefcase',
    titleField: 'title',
    group: 'company',
    schema: jobInput,
    fields: [
      F('title', 'Job title'),
      F('slug', 'URL slug (leave empty to generate)', 'text', { half: true }),
      F('status', 'Status', 'select', {
        half: true,
        options: opts(JOB_STATUSES, { open: 'Open', closed: 'Closed', draft: 'Draft' }),
      }),
      F('department', 'Department', 'text', { half: true }),
      F('location', 'Location', 'text', { half: true }),
      F('type', 'Type label (e.g. Full-time · Hybrid)', 'text', { half: true }),
      F('employmentType', 'Employment type (search engines)', 'select', { half: true, options: opts(EMPLOYMENT_TYPES) }),
      F('postedAt', 'Posted on', 'date', { half: true }),
      F('validThrough', 'Closes on (optional)', 'date', { half: true }),
      F('summary', 'Summary', 'textarea'),
      F('body', 'Full description (Markdown)', 'markdown', { rows: 14 }),
      F('order', 'Sort order', 'number'),
    ],
    columns: [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'department', label: 'Department', sortable: true, hideOnMobile: true },
      { key: 'status', label: 'Status', kind: 'badge', sortable: true },
      { key: 'applicants', label: 'Applicants', kind: 'count' },
      { key: 'postedAt', label: 'Posted', kind: 'date', sortable: true, hideOnMobile: true },
    ],
    sortable: ['order', 'title', 'department', 'status', 'postedAt', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['title', 'department', 'location'],
    filters: [{ key: 'status', param: 'status', label: 'Status', options: opts(JOB_STATUSES) }],
    orderable: true,
    hasActive: false,
    revalidate: ['careers'],
  }),
  blogPosts: def({
    key: 'blogPosts',
    collection: 'blogposts',
    label: 'Blog posts',
    single: 'post',
    icon: 'book',
    titleField: 'title',
    thumbField: 'image',
    group: 'company',
    schema: blogPostInput,
    fields: [
      F('title', 'Title'),
      F('url', 'Article URL', 'url'),
      F('readTime', 'Read time (minutes)', 'number', { half: true }),
      F('pages', 'Show on pages', 'multiselect', {
        half: true,
        options: opts(BLOG_PAGES, { services: 'Services', culture: 'Culture' }),
      }),
      F('image', 'Cover image', 'image'),
      ...ORDER,
    ],
    columns: [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'pages', label: 'Shown on', kind: 'badge', hideOnMobile: true },
      { key: 'readTime', label: 'Read', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['order', 'title', 'readTime', 'updatedAt'],
    defaultSort: 'order',
    searchFields: ['title'],
    filters: [{ key: 'pages', param: 'shownOn', label: 'Page', options: opts(BLOG_PAGES) }],
    orderable: true,
    hasActive: true,
    revalidate: ['services', 'culture'],
  }),
  redirects: def({
    key: 'redirects',
    collection: 'redirects',
    label: 'Redirects',
    single: 'redirect',
    icon: 'ext',
    titleField: 'from',
    group: 'system',
    schema: redirectInput,
    fields: [
      F('from', 'From path (e.g. /old-page)'),
      F('to', 'To (path or full URL)'),
      F('permanent', 'Permanent (301) - untick for temporary (302)', 'bool'),
      ...ORDER,
    ],
    columns: [
      { key: 'from', label: 'From', sortable: true },
      { key: 'to', label: 'To', kind: 'clip' },
      { key: 'permanent', label: '301', kind: 'bool', hideOnMobile: true },
      { key: 'active', label: 'Status', kind: 'bool' },
    ],
    sortable: ['from', 'order', 'updatedAt'],
    defaultSort: 'from',
    searchFields: ['from', 'to'],
    filters: [],
    orderable: false,
    hasActive: true,
    revalidate: [],
  }),
} as const;

export type ResourceKey = keyof typeof RESOURCES;
export const RESOURCE_KEYS = Object.keys(RESOURCES) as ResourceKey[];
export function isResourceKey(k: string): k is ResourceKey {
  return Object.prototype.hasOwnProperty.call(RESOURCES, k);
}
export type ResourceInput<K extends ResourceKey> = z.infer<(typeof RESOURCES)[K]['schema']>;
