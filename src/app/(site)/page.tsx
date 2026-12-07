import type { Metadata } from 'next';
import Link from 'next/link';
import { CmsImage } from '@/components/site/CmsImage';
import { HeroArt } from '@/components/site/Illustrations';
import { Marquee } from '@/components/site/Interactive';
import { BigQuote, FaqSection, FounderCta, Person, ServiceCards, TrackRecord, WhyUsGrid } from '@/components/site/Sections';
import { JsonLd } from '@/components/JsonLd';
import { getBundle, getSite } from '@/lib/api-server';
import { safeHref, tpl } from '@/lib/format';
import { faqJsonLd, pageMetadata } from '@/lib/seo';
import { ctaFor } from './site-shell';

export async function generateMetadata(): Promise<Metadata> {
  const [{ settings }, b] = await Promise.all([getSite(), getBundle('home')]);
  return pageMetadata(settings, b.page.seo, '/', { title: settings.metaTitle || settings.siteName, description: b.page.heroSub });
}

export default async function HomePage() {
  const [site, b] = await Promise.all([getSite(), getBundle('home')]);
  const h = b.page;
  const cta = ctaFor(site);
  const video = h.heroVideo ? safeHref(h.heroVideo) : undefined;
  return (
    <>
      <section className="cz-hero">
        <div className="cz-wrap cz-hero__inner">
          <h1 className="cz-h1">{h.heroTitle}</h1>
          <p className="cz-hero__sub">{h.heroSub}</p>
        </div>
        <div className="cz-hero__media">
          {video ? (
            <video
              src={video}
              poster={h.heroImage?.url}
              autoPlay
              muted
              loop
              playsInline
              aria-label={h.heroImage?.alt ?? 'Team at work'}
            />
          ) : h.heroImage ? (
            <CmsImage image={h.heroImage} width={2028} height={1050} sizes="(max-width: 1440px) 100vw, 1344px" priority />
          ) : (
            <HeroArt />
          )}
        </div>
      </section>

      {b.clients.length ? (
        <Marquee label="Clients we work with">
          {[0, 1, 2, 3].map((copy) =>
            b.clients.map((c) => {
              const img = (
                <CmsImage
                  key={`${c.id}-${String(copy)}`}
                  image={copy === 0 ? c.logo : { ...c.logo, decorative: true }}
                  width={180}
                  height={42}
                  sizes="180px"
                  style={{ height: 42, width: 'auto' }}
                />
              );
              const href = c.url ? safeHref(c.url) : undefined;
              return href && copy === 0 ? (
                <a key={`a-${c.id}`} href={href} target="_blank" rel="noopener noreferrer">
                  {img}
                </a>
              ) : (
                <span key={`s-${c.id}-${String(copy)}`} aria-hidden={copy > 0}>
                  {img}
                </span>
              );
            }),
          )}
        </Marquee>
      ) : null}

      <BigQuote text={h.quoteText} name={h.quoteName} role={h.quoteRole} avatar={h.quoteAvatar} />

      {b.services.length ? (
        <section className="cz-sec cz-round cz-lav">
          <div className="cz-wrap">
            <div className="cz-split-head">
              <h2 className="cz-h2 cz-reveal">{h.buildTitle}</h2>
              <p className="cz-lead">{h.buildSub}</p>
            </div>
            <ServiceCards services={b.services} servicesVisible={!site.visibility.services} ctaHref={cta.href} />
          </div>
        </section>
      ) : null}

      <TrackRecord title={h.trackTitle} cases={b.caseStudies} />

      {b.testimonials.length ? (
        <section className="cz-sec cz-peach" style={{ overflow: 'hidden' }}>
          <div className="cz-wrap cz-testi">
            <div className="cz-reveal">
              <h2 className="cz-h2">{h.testiTitle}</h2>
              <p className="cz-lead" style={{ marginTop: 20 }}>
                {h.testiSub}
              </p>
            </div>
            <div className="cz-testi__cols">
              {b.testimonials.map((t) => (
                <figure key={t.id} className="cz-tcard">
                  {t.companyLogo ? (
                    <CmsImage image={t.companyLogo} width={120} height={24} sizes="120px" className="logo" />
                  ) : null}
                  <blockquote>
                    <p>“{t.quote}”</p>
                  </blockquote>
                  <figcaption>
                    <Person name={t.name} role={t.role} avatar={t.avatar} />
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <WhyUsGrid title={h.whyTitle} sub={h.whySub} items={b.whyUs} />
      <FounderCta home={h} cta={cta} />
      <FaqSection
        faqs={b.faqs}
        settings={site.settings}
        side={
          <>
            <h2 className="cz-h2" id="faq-heading">
              {h.faqTitle}
            </h2>
            <p style={{ font: '600 26px/1.3 var(--cz-head)', color: '#5d6a73', margin: '20px 0 8px' }}>{h.faqSub}</p>
            <p>{h.faqNote}</p>
            {cta.href.startsWith('/') ? (
              <Link className="cz-btn" style={{ marginTop: 22 }} href="/contact#contact-form">
                Contact us
              </Link>
            ) : (
              <a className="cz-btn" style={{ marginTop: 22 }} href={cta.href}>
                Contact us
              </a>
            )}
          </>
        }
      />
      {b.faqs.length ? <JsonLd data={faqJsonLd(b.faqs.map((f) => ({ q: f.q, a: tpl(f.a, site.settings) })))} /> : null}
    </>
  );
}
