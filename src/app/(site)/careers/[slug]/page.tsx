import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ApplyForm } from '@/components/site/ApplyForm';
import { JsonLd } from '@/components/JsonLd';
import { Markdown } from '@/components/Markdown';
import { getJob, getSite } from '@/lib/api-server';
import { absolute, breadcrumb, pageMetadata } from '@/lib/seo';

type Params = { params: Promise<{ slug: string }> };
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function load(slug: string) {
  if (!SLUG.test(slug)) notFound();
  const r = await getJob(slug);
  if ('redirectTo' in r) permanentRedirect(r.redirectTo);
  return r.job;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const [{ settings }, job] = await Promise.all([getSite(), load(slug)]);
  const meta = pageMetadata(
    settings,
    { title: job.title, description: job.summary, ogImage: '', ogImageAlt: '', canonical: '', noindex: job.status !== 'open' },
    `/careers/${job.slug}`,
    { title: job.title, description: job.summary },
  );
  return meta;
}

export default async function JobPage({ params }: Params) {
  const { slug } = await params;
  const [site, job] = await Promise.all([getSite(), load(slug)]);
  const s = site.settings;
  const open = job.status === 'open';
  return (
    <>
      <section className="cz-phero" style={{ textAlign: 'left', paddingBottom: 30 }}>
        <div className="cz-wrap" style={{ maxWidth: 1000 }}>
          <Link href="/careers" className="cz-link" style={{ marginBottom: 26 }}>
            ← All roles
          </Link>
          <h1 className="cz-h1" style={{ fontSize: 'clamp(36px,4.6vw,64px)' }}>
            {job.title}
          </h1>
          <div className="cz-meta" style={{ marginTop: 20 }}>
            {[job.department, job.location, job.type].filter(Boolean).map((m) => (
              <span key={m} className="cz-chip">
                {m}
              </span>
            ))}
            {!open ? (
              <span className="cz-chip" style={{ background: '#fdeeee' }}>
                Closed
              </span>
            ) : null}
          </div>
        </div>
      </section>
      <section className="cz-sec" style={{ paddingTop: 10 }}>
        <div className="cz-wrap" style={{ maxWidth: 1000 }}>
          <div className="cz-prose">
            <p className="cz-lead" style={{ fontWeight: 500, color: 'var(--cz-ink)' }}>
              {job.summary}
            </p>
            <Markdown>{job.body}</Markdown>
          </div>
          <div className="cz-apply" id="apply">
            <h2 className="cz-h3">Apply for this role</h2>
            {open ? (
              <ApplyForm
                jobId={job.id}
                privacyHref={site.visibility.privacy ? null : '/privacy/recruitment'}
                turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''}
              />
            ) : (
              <p className="cz-notice" style={{ marginTop: 16 }}>
                This role is no longer accepting applications. See{' '}
                <Link className="cz-link" href="/careers">
                  current openings
                </Link>
                .
              </p>
            )}
          </div>
        </div>
      </section>
      <JsonLd
        data={breadcrumb(s, [
          { name: 'Careers', path: '/careers' },
          { name: job.title, path: `/careers/${job.slug}` },
        ])}
      />
      {open ? (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'JobPosting',
            title: job.title,
            description: `<p>${job.summary.replace(/[<>&]/g, '')}</p>${job.body
              .replace(/[<>&]/g, '')
              .split('\n')
              .filter(Boolean)
              .map((l) => `<p>${l}</p>`)
              .join('')}`,
            datePosted: job.postedAt,
            ...(job.validThrough ? { validThrough: `${job.validThrough}T23:59:59Z` } : {}),
            employmentType: job.employmentType,
            hiringOrganization: {
              '@type': 'Organization',
              name: s.siteName,
              sameAs: s.siteUrl,
              logo: absolute(s, s.logoDark?.url ?? '/brand/logo-black.png'),
            },
            jobLocation: {
              '@type': 'Place',
              address: { '@type': 'PostalAddress', addressLocality: job.location || s.locations, addressCountry: 'LK' },
            },
            directApply: true,
            url: absolute(s, `/careers/${job.slug}`),
          }}
        />
      ) : null}
    </>
  );
}
