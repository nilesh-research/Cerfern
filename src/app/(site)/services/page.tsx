import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CmsImage } from '@/components/site/CmsImage';
import { JourneyArt, PanelArt, TeamArt } from '@/components/site/Illustrations';
import { ServicesToggle, Tabs } from '@/components/site/Interactive';
import { BigQuote, FounderCta, Resources, WhyUsGrid } from '@/components/site/Sections';
import { JsonLd } from '@/components/JsonLd';
import { getBundle, getSite } from '@/lib/api-server';
import { safeHref } from '@/lib/format';
import { Icon } from '@/lib/icons';
import { breadcrumb, pageMetadata } from '@/lib/seo';
import type { Capability, Service } from '@/lib/types';
import { ctaFor } from '../site-shell';

export async function generateMetadata(): Promise<Metadata> {
  const [{ settings }, b] = await Promise.all([getSite(), getBundle('services')]);
  return pageMetadata(settings, b.page.seo, '/services', { title: 'Services', description: b.page.heroSub });
}

function Offer({ s }: { s: Service }) {
  return (
    <div className="cz-offer">
      <h2>{s.longTitle || s.subtitle}</h2>
      {s.image ? (
        <CmsImage image={s.image} width={560} height={420} sizes="(max-width: 820px) 90vw, 560px" />
      ) : (
        <div style={{ maxWidth: 460, margin: '20px auto' }}>
          <TeamArt kind={s.art} />
        </div>
      )}
      <p className="cz-lead">{s.longDesc || s.desc}</p>
    </div>
  );
}

function CapPanel({ c }: { c: Capability }) {
  return (
    <>
      <div className="cz-capimg">
        {c.image ? (
          <CmsImage
            image={c.image}
            width={960}
            height={540}
            sizes="(max-width: 1100px) 90vw, 760px"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <PanelArt icon={c.icon} label={c.name} />
        )}
      </div>
      <p className="cz-lead">{c.desc}</p>
      {c.tech.length ? (
        <>
          <b style={{ display: 'block', marginTop: 26, color: 'var(--cz-ink)', font: '700 18px/1 var(--cz-head)' }}>Tech stack</b>
          <ul className="cz-tech" aria-label={`${c.name} tech stack`}>
            {c.tech.map((t) => (
              <li key={t.name}>
                {t.logo ? (
                  <CmsImage
                    image={{ url: t.logo, alt: t.name, decorative: false }}
                    width={96}
                    height={38}
                    sizes="96px"
                    style={{ height: 38, width: 'auto' }}
                  />
                ) : (
                  <span className="cz-chip cz-chip--tech">{t.name}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

export default async function ServicesPage() {
  const [site, b] = await Promise.all([getSite(), getBundle('services')]);
  const p = b.page;
  const feat = b.caseStudies.find((c) => c.featured) ?? b.caseStudies[0];
  const featHref = feat?.url ? safeHref(feat.url) : undefined;
  return (
    <>
      <section className="cz-phero">
        <div className="cz-wrap">
          <h1 className="cz-h1">{p.heroTitle}</h1>
          <p>{p.heroSub}</p>
          {b.services.length ? (
            <Suspense fallback={<Offer s={b.services[0] as Service} />}>
              <ServicesToggle
                ids={b.services.map((s) => s.id)}
                labels={b.services.map((s) => s.title)}
                panels={b.services.map((s) => (
                  <Offer key={s.id} s={s} />
                ))}
              />
            </Suspense>
          ) : null}
        </div>
      </section>

      <section className="cz-sec">
        <div className="cz-wrap cz-journey">
          <div className="cz-reveal">
            <h2 className="cz-h2">{p.journeyEyebrow}</h2>
            <h3>{p.journeyTitle}</h3>
            <p>{p.journeyText}</p>
          </div>
          {p.journeyImage ? (
            <CmsImage image={p.journeyImage} width={640} height={420} sizes="(max-width: 1100px) 90vw, 700px" />
          ) : (
            <JourneyArt />
          )}
        </div>
      </section>

      <BigQuote text={p.quoteText} name={p.quoteName} role={p.quoteRole} avatar={p.quoteAvatar} />

      {b.capabilities.length ? (
        <section className="cz-sec cz-round cz-pinkbg">
          <div className="cz-wrap">
            <h2 className="cz-h2">{p.capsTitle}</h2>
            <div className="cz-caps">
              <Tabs
                orientation="vertical"
                listClassName="cz-caps__list"
                labels={b.capabilities.map((c) => c.name)}
                tabContents={b.capabilities.map((c) => (
                  <>
                    <Icon name={c.icon} size={26} />
                    {c.name}
                  </>
                ))}
                panels={b.capabilities.map((c) => (
                  <div key={c.id} className="cz-caps__panel">
                    <CapPanel c={c} />
                  </div>
                ))}
              />
            </div>
          </div>
        </section>
      ) : null}

      {b.processSteps.length ? (
        <section className="cz-sec">
          <div className="cz-wrap">
            <h2 className="cz-h2" style={{ maxWidth: 560 }}>
              {p.processTitle}
            </h2>
            <div className="cz-process">
              <ol className="cz-steps">
                {b.processSteps.map((s, i) => (
                  <li key={s.id} className="cz-step cz-reveal" style={{ color: s.color }}>
                    <span className="cz-step__pin" aria-hidden="true" />
                    <div className="cz-step__card">
                      <small>Step {i + 1}</small>
                      <b>{s.title}</b>
                      <p>{s.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      ) : null}

      {feat ? (
        <section className="cz-sec" style={{ paddingTop: 20 }}>
          <div className="cz-wrap">
            <div className="cz-feature-case">
              <div className="cz-case__img" style={{ position: 'relative', overflow: 'hidden' }}>
                {feat.image ? (
                  <CmsImage
                    image={feat.image}
                    width={800}
                    height={600}
                    sizes="(max-width: 1100px) 90vw, 640px"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <PanelArt icon="briefcase" />
                )}
              </div>
              <div>
                {feat.logo ? (
                  <CmsImage image={feat.logo} width={140} height={26} sizes="140px" className="cz-case__logo" />
                ) : (
                  <span className="cz-chip">{feat.client}</span>
                )}
                <h3 className="cz-h3" style={{ fontSize: 34, margin: '16px 0 14px' }}>
                  {feat.title}
                </h3>
                <p>{feat.summary}</p>
                <p style={{ margin: '18px 0', fontSize: 15 }}>{feat.tags}</p>
                {featHref ? (
                  <a className="cz-link" href={featHref} target="_blank" rel="noopener noreferrer">
                    View case study
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <WhyUsGrid title={b.home.whyTitle} sub={b.home.whySub} items={b.whyUs} />
      <FounderCta home={b.home} cta={ctaFor(site)} />
      <Resources
        id="posts-services"
        title={p.resourcesTitle}
        sub={p.resourcesSub}
        posts={b.blogPosts}
        blogUrl={site.settings.blogUrl}
      />
      <JsonLd data={breadcrumb(site.settings, [{ name: 'Services', path: '/services' }])} />
    </>
  );
}
