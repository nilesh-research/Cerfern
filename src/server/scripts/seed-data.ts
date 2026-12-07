import type { PageKey, ResourceKey } from '@cerfern/shared';
import { siteOrigin } from '../config/platform';

/**
 * Port of the prototype's seed() content. All imagery uses neutral local placeholders
 * (public/placeholders) - see README "Placeholders" before launch.
 */
const img = (url: string, alt: string) => ({ url, alt, decorative: false });
/** Portfolio placeholder screenshots: /placeholders/project-<slug>-<n>.svg, alt text "Placeholder screenshot - <label>". */
const shots = (slug: string, labels: string[]) =>
  labels.map((label, i) => img(`/placeholders/project-${slug}-${String(i + 1)}.svg`, `Placeholder screenshot - ${label}`));
const LIME = '#ffea00';
const INK = '#0a0a0a';

export const SETTINGS = {
  siteName: 'Cerfern',
  // The deployment's public URL (Vercel production domain, SITE_URL, or localhost); editable later in Site settings.
  siteUrl: process.env.SEED_SITE_URL ?? siteOrigin(),
  logoDark: img('/brand/logo-black.png', 'Cerfern'),
  logoLight: img('/brand/logo-white.png', 'Cerfern'),
  favicon: '/brand/favicon-32.png',
  tagline: 'Software engineering • Done right •',
  metaTitle: 'Cerfern - Expert software teams, built with you',
  defaultOgImage: '',
  twitterHandle: '',
  analyticsDomain: '',
  email: 'hello@cerfern.com',
  phone: '+94 00 000 0000',
  whatsapp: '',
  privacyEmail: 'privacy@cerfern.com',
  locations: 'Sri Lanka',
  ctaLabel: 'Schedule a call',
  linkedin: '',
  facebook: '',
  instagram: '',
  youtube: '',
  tiktok: '',
  blogUrl: '',
  externalCareersUrl: '',
  footerHeading: 'Let’s build something great together.',
  copyright: 'Copyright © Cerfern.',
  accent: LIME,
  brand: INK,
  showAdminButton: false,
};

const seo = (title: string, description: string) => ({
  title,
  description,
  ogImage: '',
  ogImageAlt: '',
  canonical: '',
  noindex: false,
});
const quote = {
  quoteText: 'Add a featured client quote here. Edit it any time from Admin → Pages.',
  quoteName: 'Client Name',
  quoteRole: 'Role, Company',
  quoteAvatar: null,
};

export const PAGES: Record<PageKey, Record<string, unknown>> = {
  home: {
    hidden: false,
    seo: seo(
      'Cerfern - Expert software teams, built with you',
      'Staff augmentation and dedicated remote product teams from our engineering hub in Sri Lanka.',
    ),
    heroTitle: 'Expert teams that build with you.',
    heroSub:
      'Bring us the software vision - we bring the engineers, designers and delivery leads to take it from first idea to launch, and keep it growing after.',
    heroImage: img('/placeholders/hero.svg', 'Placeholder: team collaborating'),
    heroVideo: '',
    ...quote,
    buildTitle: 'Build the team you actually need.',
    buildSub:
      'Partner with people who care about your outcomes as much as you do - specialists who act like part of your company, not a vendor.',
    trackTitle: 'Our Track Record',
    testiTitle: 'Don’t Take Our Word for It',
    testiSub: 'Hear it from the teams we work with.',
    whyTitle: 'Why Choose Us?',
    whySub: 'We’re not another staffing agency. We stay for the long run and measure ourselves by your results.',
    ctaTitle: 'Ready to meet your team?',
    founderMsg: 'Hi! I’m one of the founders of Cerfern. Book a quick chat and tell me what you’re building.',
    founderImage: null,
    founderName: 'Ridmal',
    faqTitle: 'More Questions?',
    faqSub: 'Ask away',
    faqNote: 'We’re here to help!',
  },
  services: {
    hidden: false,
    seo: seo(
      'Services - Staff augmentation & dedicated teams',
      'From one specialist to a full remote product team: engineering, UI/UX, cloud, QA and delivery.',
    ),
    heroTitle: 'What can we do for you',
    heroSub:
      'From one specialist to a full remote team - we shape the engagement around where you are today and where you’re heading.',
    journeyEyebrow: 'Customer Journey',
    journeyTitle: 'From staff augmentation to a dedicated team',
    journeyText:
      'Start small with a single hand-picked expert who fills an immediate gap in your team. As your product and ambitions grow, expand into a complete dedicated team assembled around your long-term goals.',
    journeyImage: null,
    ...quote,
    capsTitle: 'Our Capabilities',
    processTitle: 'Here’s how we get going: process',
    resourcesTitle: 'Our Resources',
    resourcesSub: 'Technical insights and ideas from the engineers behind our work.',
  },
  portfolio: {
    hidden: false,
    seo: seo(
      'Portfolio - Projects & client reviews',
      'Selected software projects delivered by Cerfern, with reviews from the clients we built them for.',
    ),
    heroTitle: 'Work we’re proud of',
    heroSub: 'A selection of products we’ve designed, built and shipped - and what our clients say about working with us.',
    projectsTitle: 'Selected projects',
    projectsSub: 'Pick a project to see what we built, the stack we used and how long it took.',
    reviewsTitle: 'What clients say',
    reviewsSub: 'Reviews from the people we’ve built software with.',
    ctaTitle: 'Have a project in mind?',
    ctaText: 'Tell us what you’re building - we’ll come back with a team, a plan and a fixed price range.',
    ctaLabel: 'Start a project',
  },
  culture: {
    hidden: false,
    seo: seo('Culture - Life at Cerfern', 'Our values, pledges and benefits - and the people powering your projects.'),
    heroTitle: 'Our Culture Is Our Canvas',
    heroSub: 'Let’s paint something great together.',
    nameTags: [],
    aboutText:
      'Cerfern is a community as much as a workplace - we build software, and we build relationships.\n\nOur culture shapes how we work every day. We turn our values into habits, so everyone feels trusted to contribute, speak up and grow.\n\nAs we grow, protecting that people-first culture matters more than ever. It is the foundation everything else stands on.',
    aboutImage: img('/placeholders/about.svg', 'Placeholder: team photo'),
    ...quote,
    valuesTitle: 'Our Values',
    valuesSub: 'At the core of Cerfern',
    chatTitle: 'Clients Love Our Teams',
    pledgesTitle: 'Our Pledges',
    benefitsTitle: 'Our Benefits',
    galleryTitle: 'Inside Cerfern',
    gallerySub: 'Meet the people powering your projects.',
    gallery: [1, 2, 3, 4, 5, 6].map((i) => img(`/placeholders/gallery-${i}.svg`, `Placeholder: team photo ${i}`)),
    joinTitle: 'Join our Movement',
    joinText:
      'We bring curiosity and craft to everyday engineering problems. We encourage our people to question the usual blueprint, stretch their potential and help shape what comes next.',
    resourcesTitle: 'Our Resources',
    resourcesSub: 'Reading on culture and teamwork in remote tech teams.',
  },
  careers: {
    hidden: true,
    seo: seo(
      'Careers at Cerfern',
      'Open roles in engineering, QA and design. Work on international products with a team that invests in you.',
    ),
    heroTitle: 'Build your career with Cerfern',
    heroSub: 'Work on international products with a team that invests in your growth. Find an open role below.',
    emptyText: 'No open roles right now - check back soon or send your CV to the email below.',
  },
  contact: {
    hidden: false,
    seo: seo(
      'Contact - Talk straight to a founder',
      'Tell us what you’re building. No sales reps, no screening call, no slide deck.',
    ),
    heroTitle: 'Talk straight to a founder',
    heroSub:
      'Tell us what you’re building. We’ll suggest the team shape that fits and give you an honest view of how long it will take.',
    heroNote: 'No sales reps. No screening call. No slide deck.',
    heroImage: img('/placeholders/contact.svg', 'Placeholder: founders discussing a project'),
    formTitle: 'Prefer to write? Send us a note.',
    formSub: 'It goes straight to the people you’d speak with on a call.',
    timeNote: 'Sri Lanka time (UTC+05:30) · Monday–Friday, 09:00–18:00. We’ll confirm your preferred time.',
    foundersTitle: 'Our founders',
    foundersSub: 'Look us up before we talk.',
    officesTitle: 'One team. Clients worldwide.',
    officesSub: 'Our engineering team works from Sri Lanka and partners with clients around the world - on your timezone.',
    faqTitle: 'More Questions?',
  },
  privacy: {
    hidden: false,
    seo: seo('Privacy Policy', 'How Cerfern collects, uses and protects personal information.'),
    recruitmentSeo: seo('Recruitment Privacy Notice', 'How Cerfern handles personal information provided by job candidates.'),
    effective: new Date().toISOString().slice(0, 10),
    website: [
      [
        'Introduction',
        'Cerfern (“we”, “us”, “our”) respects your privacy. This policy describes how we collect, use and share personal information when you visit our website. Processing is carried out in line with Sri Lanka’s Personal Data Protection Act No. 9 of 2022 (PDPA). You may withdraw consent by written request at any time; this does not affect processing that took place before withdrawal.',
      ],
      [
        'Information We Collect',
        '- Personal data you give us, such as your name, email, company and phone number.\n- Usage data such as IP address (stored only as a salted hash), browser type and pages viewed.\n- Cookies strictly necessary to run the site; analytics only with your consent.',
      ],
      [
        'How We Use Your Information',
        '- To run, maintain and improve the website.\n- To respond to enquiries and provide support.\n- To understand site usage and performance.',
      ],
      [
        'Sharing Your Information',
        'We share information only with trusted service providers who help us operate the site, and with authorities where the law requires it.',
      ],
      [
        'Data Security',
        'We use reasonable technical and organisational safeguards to protect your information against unauthorised processing, loss or damage. No method is completely secure, so we cannot guarantee absolute security.',
      ],
      ['Your Rights', 'You can ask to access, correct or delete your personal data by emailing {privacyEmail}.'],
      ['Data Retention', 'We keep personal data only as long as needed for the purposes in this policy.'],
      [
        'Cross-Border Transfers',
        'Your information may be processed in other countries. We take steps to make sure it stays adequately protected.',
      ],
      ['Third-Party Links', 'Links to other websites are not covered by this policy; please review their privacy practices.'],
      ['Children’s Privacy', 'This website is not intended for children under 13 and we do not knowingly collect their data.'],
      [
        'Changes & Contact',
        'We may update this policy and will post changes here with a new effective date. Questions: {privacyEmail}.',
      ],
    ].map(([title, body]) => ({ title, body })),
    recruitment: [
      [
        'Purpose',
        'This notice explains how Cerfern handles personal information provided by job candidates, in line with applicable data protection laws including Sri Lanka’s Personal Data Protection Act No. 9 of 2022.',
      ],
      [
        'Information We Collect',
        '- Details you provide: name, contact details, CV, work history and qualifications.\n- Information we generate: interview notes and assessment results.',
      ],
      [
        'Why We Collect It',
        'To assess suitability, communicate with you, run interviews, prepare employment documents and meet legal obligations.',
      ],
      [
        'Sharing & Storage',
        'Shared on a need-to-know basis with hiring managers and approved providers. CVs are stored in a private, encrypted bucket with access restricted to authorised staff.',
      ],
      [
        'Retention',
        '- Unsuccessful or withdrawn candidates: 12 months.\n- Hired candidates: duration of employment plus 12 months.',
      ],
      [
        'Your Rights',
        'You may request access, correction or erasure of your data, and withdraw consent at any time, by contacting {privacyEmail}.',
      ],
      ['Automated Decisions', 'No hiring decision is made solely by automated means - a person reviews every final decision.'],
    ].map(([title, body]) => ({ title, body })),
  },
};

const order = <T extends Record<string, unknown>>(rows: T[]) =>
  rows.map((r, i) => ({ ...r, order: i + 1, active: r.active ?? true }));

export const COLLECTIONS: Partial<Record<ResourceKey, Record<string, unknown>[]>> = {
  clients: order(
    [1, 2, 3, 4, 5].map((i) => ({
      name: `Sample client ${i}`,
      logo: img(`/placeholders/client-${i}.svg`, `Sample client ${i} logo (placeholder)`),
      url: '',
    })),
  ),
  services: order([
    {
      tag: 'For SaaS Founders & CTOs',
      tagColor: LIME,
      title: 'Staff Augmentation',
      subtitle: 'Add skills, fast',
      desc: 'Plug senior specialists straight into your team. They adopt your tools and rituals from day one, so you ship more without the hiring overhead.',
      longTitle: 'Our engineers, inside your organisation',
      longDesc:
        'Engineers join your stand-ups, your repo and your chat. They follow your processes and cadence, adding velocity with no disruption to how you already work.',
      image: null,
      art: 'augment',
    },
    {
      tag: 'For Product & Growth Teams',
      tagColor: INK,
      title: 'Dedicated Team',
      subtitle: 'A team that’s all yours',
      desc: 'A complete remote squad focused only on your roadmap - aligned with your culture, accountable for outcomes and built to stay.',
      longTitle: 'Your own remote product team',
      longDesc:
        'We assemble a cross-functional team around your goals - engineering, design, QA and delivery - that works as one unit with your leadership and scales as you grow.',
      image: null,
      art: 'dedicated',
    },
  ]),
  capabilities: order(
    [
      {
        name: 'Custom Software Development',
        icon: 'code',
        desc: 'Bespoke software shaped around your business goals. We own the whole product lifecycle - from concept to release - and integrate cleanly with the systems you already run, so what we build stays fast, scalable and efficient.',
        tech: ['React', 'Next.js', 'Node.js', 'TypeScript', 'MongoDB', 'PostgreSQL', 'PHP', 'Python'],
      },
      {
        name: 'UI/UX Design',
        icon: 'image',
        desc: 'Research-led, user-centred design. We move from discovery to wireframes and interactive prototypes so every screen feels intuitive and engaging on any device.',
        tech: ['Figma', 'FigJam', 'Framer'],
      },
      {
        name: 'Cloud Engineering',
        icon: 'globe',
        desc: 'Reliable, secure and cost-aware cloud infrastructure. Migrations, cost management and ongoing optimisation across the major cloud platforms, tailored to how your business needs to grow.',
        tech: ['AWS', 'Azure', 'Google Cloud', 'Docker', 'Kubernetes', 'Terraform', 'Vercel'],
      },
      {
        name: 'QA and Testing',
        icon: 'search',
        desc: 'Manual and automated testing that keeps every release stable. We catch bugs and vulnerabilities early so your software performs reliably on every platform.',
        tech: ['Playwright', 'Cypress', 'Selenium', 'Postman', 'JMeter', 'Appium'],
      },
      {
        name: 'Project Management',
        icon: 'flag',
        desc: 'Kanban-based delivery with real-time visibility. Continuous delivery keeps projects on schedule and within budget, however complex they get.',
        tech: ['Jira', 'Trello', 'Asana', 'GitHub', 'Slack'],
      },
    ].map((c) => ({ ...c, image: null, tech: c.tech.map((name) => ({ name, logo: '' })) })),
  ),
  processSteps: order(
    [
      ['Discovery', 'We learn your goals, product, constraints and team setup.', INK],
      ['Proposal and Agreement', 'A clear team shape, timeline and rate you can plan around.', LIME],
      ['Resourcing', 'You meet hand-picked engineers - the people you meet are the people you get.', '#8a8a8a'],
      ['Project Kickoff', 'Onboarding into your tools, rituals and codebase.', LIME],
      ['Governance', 'Regular check-ins with founders and delivery leads keep everything on track.', INK],
    ].map(([title, desc, color]) => ({ title, desc, color })),
  ),
  projects: order(
    [
      {
        title: 'Sample project - Lead management platform',
        startedAt: '2025-02-01',
        summary:
          'Sample project - replace with your own work in Admin → Portfolio projects. Describe the problem, who it was for and the result in two sentences.',
        tags: ['Marketing', 'SaaS', 'Dashboard', 'PHP', 'MySQL'],
        costRange: '$2,500–$5,000',
        duration: '1–3 months',
        images: shots('leads', ['Dashboard', 'Leads table', 'Pipeline board', 'Lead form', 'Reports', 'Calendar', 'Settings']),
        featured: true,
        body: [
          'Sample project - write what you built here. Markdown works: use “- ” for bullets and “### ” for sub-headings.',
          '',
          '### Key features',
          '- Dashboard with the numbers the client cares about',
          '- Role-based access and secure sign-in',
          '- Reports and exports',
          '',
          '### Tech stack',
          'List the technologies you used, e.g. Next.js, Node.js, MongoDB.',
        ].join('\n'),
      },
      {
        title: 'Sample project - Point of sale & retail management',
        startedAt: '2026-08-01',
        summary: 'Sample project - a second example card. Replace the screenshots, cost and duration with real figures.',
        tags: ['Retail', 'POS', 'MERN', 'Next.js'],
        costRange: '$1,000–$2,500',
        duration: '1–2 months',
        images: shots('pos', ['Checkout', 'Product catalogue', 'Stock table', 'Sales reports', 'Mobile app', 'Settings']),
        body: 'Sample project - describe the features, the stack and the outcome.',
      },
      {
        title: 'Sample project - E-commerce storefront',
        startedAt: '2026-03-01',
        summary: 'Sample project - a third example. Hide or delete sample projects once your own are added.',
        tags: ['E-commerce', 'Storefront', 'Payments'],
        costRange: '$500–$1,000',
        duration: '3–6 weeks',
        images: shots('shop', [
          'Product catalogue',
          'Cart and checkout',
          'Mobile shop',
          'Sales dashboard',
          'Orders table',
          'Product form',
          'Reports',
          'Sign-in',
        ]),
        body: 'Sample project - describe the features, the stack and the outcome.',
      },
      {
        title: 'Sample project - Booking & scheduling app',
        startedAt: '2025-10-01',
        summary: 'Sample project - a fourth example. Each project can hold up to 12 screenshots; the first one is the cover.',
        tags: ['Bookings', 'Mobile', 'React Native', 'Node.js'],
        costRange: '$5,000–$10,000',
        duration: '3–6 months',
        images: shots('booking', ['Calendar', 'Mobile booking', 'Booking form', 'Dashboard', 'Sign-in']),
        body: 'Sample project - describe the features, the stack and the outcome.',
      },
      {
        title: 'Sample project - Fleet tracking dashboard',
        startedAt: '2024-11-01',
        summary: 'Sample project - a fifth example. Replace it with a real project, or hide it in Admin.',
        tags: ['Logistics', 'Maps', 'Real-time', 'MongoDB', 'AWS'],
        costRange: '$10,000+',
        duration: '6+ months',
        images: shots('fleet', [
          'Live map',
          'Dashboard',
          'Vehicles table',
          'Reports',
          'Jobs board',
          'Schedule',
          'Driver app',
          'Vehicle form',
          'Settings',
        ]),
        body: 'Sample project - describe the features, the stack and the outcome.',
      },
    ].map((p) => ({ builtBy: '', url: '', ...p })),
  ),
  reviews: order(
    [
      { rating: 5, country: 'United States', countryCode: 'US', ongoing: true, priceRange: '$200–$400', duration: '9 days' },
      { rating: 5, country: 'Australia', countryCode: 'AU', ongoing: false, priceRange: '$1,000–$2,500', duration: '6 weeks' },
      { rating: 4, country: 'Sri Lanka', countryCode: 'LK', ongoing: false, priceRange: '$500–$1,000', duration: '3 weeks' },
    ].map((r, i) => ({
      name: 'Client Name',
      reviewedAt: ['2026-10-15', '2026-07-02', '2026-03-20'][i],
      body: 'Sample review - replace with a genuine client review in Admin → Client reviews, exactly as the client wrote it, and add a link to the original (e.g. on Fiverr or Google) so visitors can verify it.',
      source: 'direct',
      sourceUrl: '',
      projectTitle: '',
      response: i === 0 ? 'Sample response - thank the client and mention what you enjoyed about the project.' : '',
      responseBy: '',
      ...r,
    })),
  ),
  caseStudies: order(
    [
      {
        client: 'Sample client',
        title: 'Sample case study - a booking platform',
        summary: 'Replace this with a real project in Admin → Case studies. Describe the problem, what you built and the result.',
        tags: 'Product Engineering | Web App | Cloud',
        featured: true,
        image: img('/placeholders/case-study-1.svg', 'Placeholder case study image'),
      },
      {
        client: 'Sample client',
        title: 'Sample case study - e-commerce store',
        summary: 'Add the client, a short summary, tags and a link to the full write-up.',
        tags: 'E-commerce | UI/UX | Integrations',
        featured: false,
        image: img('/placeholders/case-study-2.svg', 'Placeholder case study image'),
      },
      {
        client: 'Sample client',
        title: 'Sample case study - QA automation',
        summary: 'Hide or delete samples once your real case studies are in.',
        tags: 'QA Automation | CI/CD',
        featured: false,
        image: img('/placeholders/case-study-3.svg', 'Placeholder case study image'),
      },
    ].map((c) => ({ ...c, url: '', logo: null })),
  ),
  testimonials: order(
    [
      {
        quote:
          'Sample testimonial - replace with a real client quote in Admin → Testimonials. Describe the impact the team had on your product.',
        name: 'Client Name',
        role: 'CTO, Company',
        page: 'home',
      },
      {
        quote: 'Sample testimonial - share how the team worked as a partner rather than a supplier.',
        name: 'Client Name',
        role: 'Managing Director, Company',
        page: 'home',
      },
      {
        quote: 'Sample testimonial - a short note from a founder about working with your team.',
        name: 'Client Name',
        role: 'Founder',
        page: 'home',
      },
      {
        quote: 'Sample shout-out - paste a message a client posted in your team chat.',
        name: 'Client Name',
        role: 'via Slack',
        page: 'culture',
      },
      {
        quote: 'Sample shout-out - celebrate a release or milestone the team delivered.',
        name: 'Client Name',
        role: 'via Teams',
        page: 'culture',
      },
      {
        quote: 'Sample shout-out - recognise QA, design or delivery work that made a difference.',
        name: 'Client Name',
        role: 'via Slack',
        page: 'culture',
      },
    ].map((t) => ({ ...t, avatar: null, companyLogo: null })),
  ),
  whyUs: order(
    [
      [
        'Risk-free Trial Period',
        'Start with a trial engagement and see how we work before committing long-term.',
        'calendar',
        '#fffbe0',
      ],
      ['Transparent, Fixed Rates', 'Clear pricing agreed up front - no surprise increases, no hidden fees.', 'lock', '#f5f5f0'],
      ['Founder Involvement', 'Our founders stay hands-on, with regular check-ins on every engagement.', 'bolt', '#fffbe0'],
      ['Stable, Long-term Teams', 'Low turnover means no constant rebuilding and no lost project knowledge.', 'users', '#f5f5f0'],
      ['Less Management Overhead', 'Spend your time on growth instead of managing a remote team.', 'trend', '#fffbe0'],
      [
        'Subject Matter Experts In-house',
        'Design, engineering, QA and cloud specialists ready to back your team.',
        'shield',
        '#fff6b3',
      ],
    ].map(([title, desc, icon, color]) => ({ title, desc, icon, color })),
  ),
  faqs: order(
    [
      [
        'home',
        'Why choose a dedicated team?',
        'You get a focused group that knows your product deeply, collaborates closely, delivers faster and scales up or down with you.',
      ],
      [
        'home',
        'How do I get started with a dedicated team?',
        'Book a call. We’ll talk through your goals, propose a team shape that fits and onboard people - usually within a few weeks.',
      ],
      [
        'home',
        'Dedicated teams vs. staff augmentation: what’s the difference?',
        'A dedicated team is a long-term unit aligned to your goals and culture. Staff augmentation adds individual specialists to your existing team to close skill gaps. Both stay flexible.',
      ],
      [
        'home',
        'Can my dedicated team grow with my project?',
        'Yes. Scale up or down as your roadmap changes, drawing on a pool of vetted engineers.',
      ],
      [
        'home',
        'How do we stay connected with my dedicated team?',
        'Your team works in your Slack, Jira and Zoom every day, with regular check-ins and planning sessions on top.',
      ],
      [
        'contact',
        'Will I get the engineers you show me?',
        'Yes - the person you interview is the person who joins your project.',
      ],
      ['contact', 'Who owns the code?', 'You do. Code, designs and documentation produced for you belong to you.'],
      [
        'contact',
        'Will I work with the engineers directly?',
        'Yes. They work in your repository, tracker and chat like any other teammate.',
      ],
      [
        'contact',
        'What if an engineer isn’t working out?',
        'Tell us and we’ll replace them. Running handover notes keep work moving.',
      ],
      ['contact', 'What does it cost?', 'Pricing depends on team size and scope - we share real numbers on the call.'],
      ['contact', 'Media, partnerships or press enquiries?', 'Email {email} and we’ll get back to you.'],
      ['contact', 'I’m an engineer. Where do I apply?', 'Head to our Careers page and apply for an open role there.'],
      [
        'contact',
        'Do your engineers work my hours?',
        'Our engineers work Sri Lankan hours with overlap for your timezone. Decisions and handovers are written down, so work keeps moving while you’re offline.',
      ],
    ].map(([page, q, a]) => ({ page, q, a })),
  ),
  values: order(
    [
      [
        'Commitment',
        'Committed to your sustainable growth.',
        'Commitment for us goes well beyond hitting deadlines. We take time to understand your goals, your market and where you want to go.\n\nEvery solution is shaped around those objectives, and our support continues after launch as your business changes.',
      ],
      [
        'Competence',
        'Competent at building digital products.',
        'Our people keep their skills current so you get modern, robust solutions - and peace of mind.\n\nExperience across industries lets us take on complex problems with confidence and build products that scale.',
      ],
      [
        'Courage',
        'Courageous enough to push boundaries.',
        'Great digital products often need bold choices: a new strategy, an emerging technology, or questioning the way things have always been done.\n\nThat courage helps you stay ahead and act on new opportunities.',
      ],
      [
        'Community',
        'A community of like-minded people.',
        'Working with Cerfern means joining a network of problem-solvers who share knowledge freely.\n\nWe create chances for clients to connect and learn from each other, widening the expertise you can draw on.',
      ],
      [
        'Collaboration',
        'Collaborating to make you successful.',
        'We work with you, not just for you - adapting to your culture and processes and valuing your domain knowledge throughout.\n\nOpen communication and shared decisions turn your insight plus our engineering into products that matter.',
      ],
      [
        'Compassion',
        'Compassionate about positive impact.',
        'Behind every project are real people - your team, your customers, your stakeholders. We keep them in mind with every decision.\n\nWhether it’s a better user experience or a smoother operation, we aim for change that genuinely helps.',
      ],
    ].map(([name, headline, body]) => ({ name, headline, body })),
  ),
  pledges: order(
    [
      [
        'Diversity, equity and inclusion',
        'We are building a fair, diverse and inclusive workplace. As an equal-opportunity employer we treat every applicant and employee with respect and never discriminate unlawfully.',
        '#fffbe0',
      ],
      [
        'Work-life balance',
        'Flexible hours and a hybrid model help everyone grow, belong and thrive - at work and outside it.',
        '#f5f5f0',
      ],
      [
        'Career growth and learning',
        'New technology every day, structured learning, and room to grow into bigger roles.',
        '#fff6b3',
      ],
    ].map(([title, desc, color]) => ({ title, desc, color })),
  ),
  benefits: order(
    [
      ['Growth and Development', 'Broaden your global perspective by contributing to international products.', 'trend'],
      ['Health & Wellbeing', 'Benefits that look after you and your family.', 'heart'],
      ['Competitive Earnings', 'Pay that reflects your skills and impact.', 'star'],
      ['Work-Life Balance', 'Flexible working hours and a hybrid model that fits your life.', 'calendar'],
      ['Company Culture', 'Celebrate wins together with team outings and events.', 'users'],
    ].map(([title, desc, icon], i) => ({
      title,
      desc,
      icon,
      image: img(`/placeholders/benefit-${i + 1}.svg`, `Placeholder: ${String(title)}`),
    })),
  ),
  founders: order([{ name: 'Ridmal Akmeemana', role: 'Founder', photo: null, linkedin: '', color: LIME }]),
  offices: order([
    { name: 'Sri Lankan Office', country: 'Sri Lanka', flag: '🇱🇰', note: 'Engineering hub', lat: 7.87, lon: 80.77 },
    { name: 'Dubai Office', country: 'UAE', flag: '🇦🇪', note: 'Leadership & operations', lat: 25.2, lon: 55.27, active: false },
    { name: 'Australia', country: 'Clients served', flag: '🇦🇺', note: 'Client market', lat: -33.87, lon: 151.21, active: false },
  ]),
  blogPosts: [],
  jobs: [
    {
      title: 'Senior Full-Stack Engineer (React / Node.js)',
      slug: 'senior-full-stack-engineer',
      department: 'Engineering',
      location: 'Sri Lanka',
      type: 'Full-time · Hybrid',
      employmentType: 'FULL_TIME',
      status: 'draft',
      summary: 'Build and scale SaaS products for international clients as part of a dedicated product team.',
      body: 'SAMPLE LISTING - edit, publish or delete in Admin → Jobs.\n\n### What you’ll do\n- Design, build and ship features end to end\n- Review code and mentor engineers\n- Work directly with client product owners\n\n### What you bring\n- 5+ years with JavaScript/TypeScript, React and Node.js\n- Solid SQL/NoSQL and cloud experience\n- Clear written and spoken English',
    },
    {
      title: 'QA Automation Engineer',
      slug: 'qa-automation-engineer',
      department: 'Quality',
      location: 'Sri Lanka',
      type: 'Full-time · Hybrid',
      employmentType: 'FULL_TIME',
      status: 'draft',
      summary: 'Own test strategy and automation for web and mobile releases.',
      body: 'SAMPLE LISTING - edit, publish or delete in Admin → Jobs.\n\n### What you’ll do\n- Build and maintain automated suites (Playwright, Cypress or Selenium)\n- Test APIs and integrate tests in CI\n- Work with developers to prevent defects early\n\n### What you bring\n- 3+ years in QA with strong automation skills\n- Experience with CI/CD pipelines',
    },
    {
      title: 'UI/UX Designer',
      slug: 'ui-ux-designer',
      department: 'Design',
      location: 'Sri Lanka',
      type: 'Full-time · Hybrid',
      employmentType: 'FULL_TIME',
      status: 'draft',
      summary: 'Shape intuitive, research-led product experiences in Figma.',
      body: 'SAMPLE LISTING - edit, publish or delete in Admin → Jobs.\n\n### What you’ll do\n- Run discovery and usability research\n- Produce wireframes, prototypes and design systems\n\n### What you bring\n- A strong product design portfolio\n- Fluency in Figma and prototyping tools',
    },
  ].map((j, i) => ({ ...j, order: i + 1, postedAt: new Date().toISOString().slice(0, 10), validThrough: '' })),
  redirects: [],
};
