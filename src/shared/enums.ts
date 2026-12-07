export const ROLES = ['admin', 'editor'] as const;
export type Role = (typeof ROLES)[number];

export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'won', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const APPLICATION_STATUSES = ['new', 'reviewing', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const JOB_STATUSES = ['open', 'closed', 'draft'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'TEMPORARY', 'INTERN'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const PAGE_KEYS = ['home', 'services', 'portfolio', 'culture', 'careers', 'contact', 'privacy'] as const;
export type PageKey = (typeof PAGE_KEYS)[number];
/** Pages that can be hidden from the public site (home is always visible). */
export const HIDEABLE_PAGES = [
  'services',
  'portfolio',
  'culture',
  'careers',
  'contact',
  'privacy',
] as const satisfies readonly PageKey[];

export const TESTIMONIAL_PAGES = ['home', 'culture'] as const;
export const FAQ_PAGES = ['home', 'contact'] as const;
export const BLOG_PAGES = ['services', 'culture'] as const;
export const SERVICE_ART = ['augment', 'dedicated'] as const;
/** Where a client review was originally published (shown as a verifiable source link). */
export const REVIEW_SOURCES = ['direct', 'fiverr', 'upwork', 'google', 'clutch', 'linkedin', 'other'] as const;
export type ReviewSource = (typeof REVIEW_SOURCES)[number];

export const ICON_NAMES = [
  'code',
  'image',
  'globe',
  'search',
  'flag',
  'layers',
  'grid',
  'calendar',
  'lock',
  'bolt',
  'users',
  'trend',
  'shield',
  'star',
  'heart',
  'book',
  'briefcase',
  'check',
  'help',
] as const;
export type IconName = (typeof ICON_NAMES)[number];

export const LEAD_NEED_FIXED = ['Staff augmentation', 'Dedicated team', 'Something else'] as const;

export const AUDIT_ACTIONS = [
  'auth.login',
  'auth.login_failed',
  'auth.logout',
  'auth.logout_all',
  'auth.refresh_reuse',
  'auth.locked',
  'auth.password_changed',
  'auth.password_reset_requested',
  'auth.password_reset',
  'auth.2fa_enabled',
  'auth.2fa_disabled',
  'content.create',
  'content.update',
  'content.delete',
  'content.reorder',
  'content.bulk',
  'settings.update',
  'page.update',
  'media.upload',
  'media.delete',
  'cv.download',
  'backup.export',
  'backup.import',
  'user.create',
  'user.update',
  'user.delete',
  'user.role_change',
  'privacy.export',
  'privacy.erase',
  'retention.purge',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
