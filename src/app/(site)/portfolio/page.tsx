import type { Metadata } from 'next';
import Link from 'next/link';
import { Markdown } from '@/components/Markdown';
import { JsonLd } from '@/components/JsonLd';
import { PortfolioProjects, ReviewList, Stars, type ProjectView, type ReviewView } from '@/components/site/Portfolio';
import { getBundle, getSite } from '@/lib/api-server';
import { safeHref, tpl } from '@/lib/format';
import { avatarColor, flagEmoji, monthYear, projectHref, relativeDate, sourceLabel, summarise } from '@/lib/portfolio';
import { absolute, breadcrumb, pageMetadata } from '@/lib/seo';
import { ctaFor } from '../site-shell';

export async function generateMetadata(): Promise<Metadata> {
  const [{ settings }, b] = await Promise.all([getSite(), getBundle('portfolio')]);
  return pageMetadata(settings, b.page.seo, '/portfolio', { title: 'Portfolio', description: b.page.heroSub });
}

export default async function PortfolioPage() {
  const [site, b] = await Promise.all([getSite(), getBundle('portfolio')]);
  const s = site.settings;
  const p = b.page;
  const cta = ctaFor(site);
  const now = new Date();

  const projects: ProjectView[] = b.projects.map((x) => ({
    id: x.id,
    title: x.title,
    from: monthYear(x.startedAt),
    summary: x.summary,
    tags: x.tags,
    costRange: x.costRange,
    duration: x.duration,
    images: x.images,
    url: x.url ? (safeHref(x.url) ?? null) : null,
    builtBy: x.builtBy || s.siteName,
  }));
  // Markdown is rendered on the server and handed to the client dialog as ready-made nodes.
  const details = b.projects.map((x) =>
    x.body ? (
      <Markdown key={x.id} className="cz-md">
        {tpl(x.body, s)}
      </Markdown>
    ) : null,
  );

  const reviews: ReviewView[] = b.reviews.map((r) => ({
    id: r.id,
    name: r.name,
    country: r.country,
    flag: flagEmoji(r.countryCode),
    avatar: r.avatar,
    avatarColor: avatarColor(r.name),
    rating: r.rating,
    date: r.reviewedAt,
    dateLabel: relativeDate(r.reviewedAt, now),
    dateFull: new Date(`${r.reviewedAt}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' }),
    body: r.body,
    priceRange: r.priceRange,
    duration: r.duration,
    projectTitle: r.projectTitle,
    ongoing: r.ongoing,
    sourceLabel: sourceLabel(r.source),
    sourceUrl: r.sourceUrl ? (safeHref(r.sourceUrl) ?? null) : null,
    response: r.response,
    responseBy: r.responseBy || s.siteName,
  }));
  const rating = summarise(b.reviews.map((r) => r.rating));

  return (
    <>
      <section className="cz-phero">
        <div className="cz-wrap">
          <h1 className="cz-h1">{p.heroTitle}</h1>
          <p>{p.heroSub}</p>
        </div>
      </section>

      {projects.length ? (
        <section className="cz-sec" id="projects" aria-labelledby="pf-projects">
          <div className="cz-wrap">
            <header className="cz-pf-head">
              <h2 className="cz-h2" id="pf-projects">
                {p.projectsTitle}
              </h2>
              {p.projectsSub ? <p>{p.projectsSub}</p> : null}
            </header>
            <PortfolioProjects projects={projects} details={details} contactHref={cta.href} />
          </div>
        </section>
      ) : null}

      {reviews.length ? (
        <section className="cz-sec" id="reviews" aria-labelledby="pf-reviews">
          <div className="cz-wrap">
            <div className="cz-rv-top">
              <header className="cz-pf-head">
                <h2 className="cz-h2" id="pf-reviews">
                  {p.reviewsTitle}
                </h2>
                {p.reviewsSub ? <p>{p.reviewsSub}</p> : null}
              </header>
              <div className="cz-rv-summary">
                <p className="cz-rv-summary__avg">
                  <b>{rating.average.toFixed(1)}</b>
                  <Stars value={Math.round(rating.average)} size={22} />
                  <span>
                    {rating.count} {rating.count === 1 ? 'review' : 'reviews'}
                  </span>
                </p>
                <ul className="cz-rv-dist" aria-label="Rating breakdown">
                  {rating.distribution.map((n, i) => (
                    <li key={5 - i}>
                      <span>
                        {5 - i} {5 - i === 1 ? 'star' : 'stars'}
                      </span>
                      <span className="cz-rv-dist__bar" aria-hidden="true">
                        <i style={{ width: `${String(rating.count ? (n / rating.count) * 100 : 0)}%` }} />
                      </span>
                      <span>({n})</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <ReviewList reviews={reviews} />
          </div>
        </section>
      ) : null}

      <section className="cz-sec">
        <div className="cz-wrap">
          <div className="cz-pf-cta cz-reveal">
            <div>
              <h2 className="cz-h2">{p.ctaTitle}</h2>
              {p.ctaText ? <p>{p.ctaText}</p> : null}
            </div>
            <Link className="cz-btn cz-btn--lg" href={cta.href}>
              {p.ctaLabel || cta.label}
            </Link>
          </div>
        </div>
      </section>

      <JsonLd
        data={[
          breadcrumb(s, [{ name: 'Portfolio', path: '/portfolio' }]),
          // Projects as a list of creative works. Reviews are deliberately not marked up: first-party reviews of your
          // own business are not eligible for review rich results and can be treated as self-serving.
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: p.projectsTitle || 'Projects',
            itemListElement: projects.map((x, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              item: {
                '@type': 'CreativeWork',
                name: x.title,
                description: x.summary,
                dateCreated: b.projects[i]?.startedAt,
                creator: { '@type': 'Organization', name: x.builtBy },
                url: absolute(s, projectHref(x.id)),
                ...(x.images[0] ? { image: absolute(s, x.images[0].url) } : {}),
                ...(x.tags.length ? { keywords: x.tags.join(', ') } : {}),
              },
            })),
          },
        ]}
      />
    </>
  );
}
