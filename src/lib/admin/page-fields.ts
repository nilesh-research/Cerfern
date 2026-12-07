import { SEO_DESCRIPTION_SOFT_LIMIT, SEO_TITLE_SOFT_LIMIT, SWATCHES, type PageKey } from '@cerfern/shared';
import type { AdminField, AdminFieldType } from './form';

const F = (key: string, label: string, type: AdminFieldType = 'text', extra: Partial<AdminField> = {}): AdminField => ({
  key,
  label,
  type,
  ...extra,
});

export type FieldGroup = readonly [title: string, fields: readonly AdminField[]];

const quote: FieldGroup = [
  'Featured quote',
  [
    F('quoteText', 'Quote', 'textarea'),
    F('quoteName', 'Name', 'text', { half: true }),
    F('quoteRole', 'Role', 'text', { half: true }),
    F('quoteAvatar', 'Photo', 'image'),
  ],
];

export const PAGE_FIELDS: Record<Exclude<PageKey, 'privacy'>, readonly FieldGroup[]> = {
  home: [
    [
      'Hero',
      [
        F('heroTitle', 'Headline'),
        F('heroSub', 'Sub-heading', 'textarea'),
        F('heroImage', 'Hero image', 'image'),
        F('heroVideo', 'Hero video URL (optional, plays instead of the image)', 'url'),
      ],
    ],
    quote,
    [
      'Sections',
      [
        F('buildTitle', 'Services section title'),
        F('buildSub', 'Services section text', 'textarea'),
        F('trackTitle', 'Case studies title'),
        F('testiTitle', 'Testimonials title', 'text', { half: true }),
        F('testiSub', 'Testimonials sub', 'text', { half: true }),
        F('whyTitle', 'Why us title'),
        F('whySub', 'Why us text', 'textarea'),
      ],
    ],
    [
      'Founder call-to-action',
      [
        F('ctaTitle', 'Heading'),
        F('founderMsg', 'Speech bubble', 'textarea'),
        F('founderImage', 'Founder photo - transparent PNG (optional)', 'image'),
        F('founderName', 'Name badge (shown when there is no photo)'),
      ],
    ],
    [
      'FAQ side panel',
      [F('faqTitle', 'Title'), F('faqSub', 'Sub', 'text', { half: true }), F('faqNote', 'Note', 'text', { half: true })],
    ],
  ],
  services: [
    ['Hero', [F('heroTitle', 'Headline'), F('heroSub', 'Sub-heading', 'textarea')]],
    [
      'Customer journey',
      [
        F('journeyEyebrow', 'Section title'),
        F('journeyTitle', 'Heading'),
        F('journeyText', 'Text', 'textarea'),
        F('journeyImage', 'Illustration', 'image'),
      ],
    ],
    quote,
    [
      'Section titles',
      [
        F('capsTitle', 'Capabilities title'),
        F('processTitle', 'Process title'),
        F('resourcesTitle', 'Resources title', 'text', { half: true }),
        F('resourcesSub', 'Resources sub', 'text', { half: true }),
      ],
    ],
  ],
  culture: [
    ['Hero', [F('heroTitle', 'Headline'), F('heroSub', 'Sub-heading'), F('nameTags', 'Floating name tags (up to 4)', 'tags')]],
    ['About', [F('aboutText', 'About text (Markdown)', 'markdown', { rows: 8 }), F('aboutImage', 'Image', 'image')]],
    quote,
    [
      'Section titles',
      [
        F('valuesTitle', 'Values title', 'text', { half: true }),
        F('valuesSub', 'Values sub', 'text', { half: true }),
        F('chatTitle', 'Client chat title'),
        F('pledgesTitle', 'Pledges title', 'text', { half: true }),
        F('benefitsTitle', 'Benefits title', 'text', { half: true }),
      ],
    ],
    [
      'Gallery',
      [
        F('galleryTitle', 'Title', 'text', { half: true }),
        F('gallerySub', 'Sub', 'text', { half: true }),
        F('gallery', 'Images', 'gallery'),
      ],
    ],
    [
      'Join & resources',
      [
        F('joinTitle', 'Join title'),
        F('joinText', 'Join text', 'textarea'),
        F('resourcesTitle', 'Resources title', 'text', { half: true }),
        F('resourcesSub', 'Resources sub', 'text', { half: true }),
      ],
    ],
  ],
  portfolio: [
    ['Hero', [F('heroTitle', 'Headline'), F('heroSub', 'Sub-heading', 'textarea')]],
    [
      'Projects section',
      [
        F('projectsTitle', 'Title', 'text', { half: true }),
        F('projectsSub', 'Sub', 'text', { half: true, hint: 'Projects themselves are edited in Website → Portfolio projects.' }),
      ],
    ],
    [
      'Reviews section',
      [
        F('reviewsTitle', 'Title', 'text', { half: true }),
        F('reviewsSub', 'Sub', 'text', { half: true, hint: 'Reviews are edited in Website → Client reviews.' }),
      ],
    ],
    ['Call to action', [F('ctaTitle', 'Heading'), F('ctaText', 'Text', 'textarea'), F('ctaLabel', 'Button label')]],
  ],
  careers: [
    [
      'Careers page',
      [
        F('heroTitle', 'Headline'),
        F('heroSub', 'Sub-heading', 'textarea'),
        F('emptyText', 'Message when no roles are open', 'textarea'),
      ],
    ],
  ],
  contact: [
    [
      'Hero',
      [
        F('heroTitle', 'Headline'),
        F('heroSub', 'Sub-heading', 'textarea'),
        F('heroNote', 'Note line'),
        F('heroImage', 'Image', 'image'),
      ],
    ],
    ['Form', [F('formTitle', 'Title'), F('formSub', 'Sub'), F('timeNote', 'Time-zone note', 'textarea')]],
    [
      'Founders & offices',
      [
        F('foundersTitle', 'Founders title', 'text', { half: true }),
        F('foundersSub', 'Founders sub', 'text', { half: true }),
        F('officesTitle', 'Offices title'),
        F('officesSub', 'Offices text', 'textarea'),
        F('faqTitle', 'FAQ title'),
      ],
    ],
  ],
};

export const SEO_FIELDS = (prefix: string): AdminField[] => [
  F(`${prefix}.title`, 'SEO title (blank = page headline)', 'text', { softLimit: SEO_TITLE_SOFT_LIMIT }),
  F(`${prefix}.description`, 'Meta description', 'textarea', { rows: 3, softLimit: SEO_DESCRIPTION_SOFT_LIMIT }),
  F(`${prefix}.ogImage`, 'Social share image URL (blank = generated card)', 'url'),
  F(`${prefix}.ogImageAlt`, 'Social share image description'),
  F(`${prefix}.canonical`, 'Canonical URL (only if this page is published elsewhere first)', 'url'),
  F(`${prefix}.noindex`, 'Hide this page from search engines (noindex)', 'bool'),
];

export const SETTINGS_FIELDS: readonly FieldGroup[] = [
  [
    'Brand',
    [
      F('siteName', 'Company name', 'text', { half: true }),
      F('tagline', 'Tagline (footer badge)', 'text', { half: true }),
      F('siteUrl', 'Public site URL (used for canonical links and sitemaps)', 'url'),
      F('logoDark', 'Black logo - for light backgrounds (blank = Cerfern logo)', 'image'),
      F('logoLight', 'White logo - for dark backgrounds (blank = Cerfern logo)', 'image'),
      F('favicon', 'Favicon URL (blank = Cerfern icon)', 'url'),
      F('metaTitle', 'Browser title (home)', 'text', { softLimit: SEO_TITLE_SOFT_LIMIT }),
      F('brand', 'Brand colour', 'color', { half: true, swatches: SWATCHES }),
      F('accent', 'Button / accent colour', 'color', { half: true, swatches: SWATCHES }),
      F('ctaLabel', 'Header button label', 'text', { half: true }),
      F('showAdminButton', 'Show floating “Admin” button on site', 'bool', { half: true }),
    ],
  ],
  [
    'Search & social',
    [
      F('defaultOgImage', 'Default social share image URL', 'url'),
      F('twitterHandle', 'X / Twitter handle', 'text', { half: true }),
      F('analyticsDomain', 'Privacy-friendly analytics domain (optional)', 'text', { half: true }),
    ],
  ],
  [
    'Contact details',
    [
      F('email', 'Email', 'email', { half: true }),
      F('phone', 'Phone', 'text', { half: true }),
      F('whatsapp', 'WhatsApp number (digits only)', 'text', { half: true }),
      F('privacyEmail', 'Privacy email', 'email', { half: true }),
      F('locations', 'Locations line'),
    ],
  ],
  [
    'Social & links',
    [
      F('linkedin', 'LinkedIn', 'url', { half: true }),
      F('facebook', 'Facebook', 'url', { half: true }),
      F('instagram', 'Instagram', 'url', { half: true }),
      F('youtube', 'YouTube', 'url', { half: true }),
      F('tiktok', 'TikTok', 'url', { half: true }),
      F('blogUrl', 'Blog URL', 'url', { half: true }),
      F('externalCareersUrl', 'External careers URL (leave blank to use the built-in Careers page)', 'url'),
    ],
  ],
  ['Footer', [F('footerHeading', 'Footer heading'), F('copyright', 'Copyright line')]],
];

export const PAGE_TABS: readonly (readonly [PageKey, string])[] = [
  ['home', 'Home'],
  ['services', 'Services'],
  ['portfolio', 'Portfolio'],
  ['culture', 'Culture'],
  ['careers', 'Careers'],
  ['contact', 'Contact'],
];
export const PAGE_PATHS: Record<PageKey, string> = {
  home: '/',
  services: '/services',
  portfolio: '/portfolio',
  culture: '/culture',
  careers: '/careers',
  contact: '/contact',
  privacy: '/privacy',
};
