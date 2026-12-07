import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CareersList } from '@/components/site/Interactive';
import { JsonLd } from '@/components/JsonLd';
import { getBundle, getSite } from '@/lib/api-server';
import { Icon } from '@/lib/icons';
import { breadcrumb, pageMetadata } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const [{ settings }, b] = await Promise.all([getSite(), getBundle('careers')]);
  return pageMetadata(settings, b.page.seo, '/careers', { title: 'Careers', description: b.page.heroSub });
}

export default async function CareersPage() {
  const [site, b] = await Promise.all([getSite(), getBundle('careers')]);
  const p = b.page;
  const jobs = b.jobs.map((j) => ({
    id: j.id,
    slug: j.slug,
    title: j.title,
    summary: j.summary,
    department: j.department,
    location: j.location,
    type: j.type,
  }));
  return (
    <>
      <section className="cz-phero">
        <div className="cz-wrap">
          <h1 className="cz-h1">{p.heroTitle}</h1>
          <p>{p.heroSub}</p>
        </div>
      </section>
      <section className="cz-sec" style={{ paddingTop: 0 }}>
        <div className="cz-wrap" style={{ maxWidth: 1100 }}>
          <Suspense fallback={null}>
            <CareersList jobs={jobs} emptyText={p.emptyText} email={site.settings.email} />
          </Suspense>
        </div>
      </section>
      {b.benefits.length ? (
        <section className="cz-sec" style={{ paddingTop: 20 }}>
          <div className="cz-wrap">
            <h2 className="cz-h2">Life at {site.settings.siteName}</h2>
            <p className="cz-lead" style={{ marginTop: 18 }}>
              Why engineers stay with us.
            </p>
            <div className="cz-why">
              {b.benefits.map((x) => (
                <div key={x.id} className="cz-wcard cz-reveal" style={{ background: '#f4f8f9' }}>
                  <Icon name={x.icon} size={30} className="ico" />
                  <h3>{x.title}</h3>
                  <p>{x.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}
      <JsonLd data={breadcrumb(site.settings, [{ name: 'Careers', path: '/careers' }])} />
    </>
  );
}
