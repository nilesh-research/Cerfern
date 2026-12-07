import type { Metadata } from 'next';
import { CmsImage } from '@/components/site/CmsImage';
import { ContactForm } from '@/components/site/ContactForm';
import { PanelArt } from '@/components/site/Illustrations';
import { FaqSection } from '@/components/site/Sections';
import { WorldMap } from '@/components/site/WorldMap';
import { JsonLd } from '@/components/JsonLd';
import { getBundle, getSite } from '@/lib/api-server';
import { initials, safeHref, tpl } from '@/lib/format';
import { Icon } from '@/lib/icons';
import { absolute, breadcrumb, faqJsonLd, pageMetadata } from '@/lib/seo';
import { textOn } from '@cerfern/shared';

export async function generateMetadata(): Promise<Metadata> {
  const [{ settings }, b] = await Promise.all([getSite(), getBundle('contact')]);
  return pageMetadata(settings, b.page.seo, '/contact', { title: 'Talk to a founder', description: b.page.heroSub });
}

export default async function ContactPage() {
  const [site, b] = await Promise.all([getSite(), getBundle('contact')]);
  const p = b.page;
  const s = site.settings;
  const needs = ['Staff augmentation', 'Dedicated team', ...b.capabilities.map((c) => c.name), 'Something else'];
  return (
    <>
      <section className="cz-phero" style={{ textAlign: 'left', paddingBottom: 60 }}>
        <div className="cz-wrap cz-contact-hero cz-contact-hero--top">
          <div>
            <h1 className="cz-h1" style={{ fontSize: 'clamp(42px,5vw,72px)' }}>
              {p.heroTitle}
            </h1>
            <p style={{ margin: '26px 0 0', maxWidth: 520 }}>{p.heroSub}</p>
            <p style={{ margin: '14px 0 0' }}>{p.heroNote}</p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 30 }}>
              <a className="cz-btn" href="#contact-form">
                Schedule a call
              </a>
              {b.founders.length ? (
                <a className="cz-btn cz-btn--ghost" href="#founders">
                  Meet the founders <Icon name="arrowR" size={18} />
                </a>
              ) : null}
            </div>
            {s.email || s.phone ? (
              <>
                <div className="cz-or">OR REACH US DIRECTLY</div>
                <div className="cz-direct">
                  {s.email ? (
                    <a href={`mailto:${s.email}`}>
                      <Icon name="mail" /> {s.email}
                    </a>
                  ) : null}
                  {s.phone ? (
                    s.whatsapp ? (
                      <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener noreferrer">
                        <Icon name="whatsapp" /> {s.phone}
                      </a>
                    ) : (
                      <a href={`tel:${s.phone.replace(/\s+/g, '')}`}>
                        <Icon name="phone" /> {s.phone}
                      </a>
                    )
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
          <div className="cz-contact-hero__media">
            {p.heroImage ? (
              <CmsImage image={p.heroImage} width={900} height={960} sizes="(max-width: 1100px) 90vw, 640px" priority />
            ) : (
              <PanelArt icon="users" label="Talk to a founder" />
            )}
          </div>
        </div>
      </section>

      <section className="cz-sec" id="contact-form">
        <div className="cz-wrap cz-form-grid">
          <div>
            <h2 className="cz-h2">{p.formTitle}</h2>
            <p className="cz-lead" style={{ marginTop: 16 }}>
              {p.formSub}
            </p>
          </div>
          <ContactForm
            needs={needs}
            timeNote={p.timeNote}
            privacyHref={site.visibility.privacy ? null : '/privacy'}
            turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''}
          />
        </div>
      </section>

      {b.founders.length ? (
        <section className="cz-sec cz-round cz-pinkbg" id="founders">
          <div className="cz-wrap">
            <h2 className="cz-h2">{p.foundersTitle}</h2>
            <p className="cz-lead" style={{ marginTop: 14 }}>
              {p.foundersSub}
            </p>
            <div className="cz-founders">
              {b.founders.map((f) => {
                const li = f.linkedin ? safeHref(f.linkedin) : undefined;
                return (
                  <div key={f.id} className="cz-founder cz-reveal">
                    <div className="ph" style={{ background: f.color }}>
                      {f.photo ? (
                        <CmsImage image={f.photo} width={260} height={240} sizes="260px" />
                      ) : (
                        <span className="cz-founder__ini" style={{ color: textOn(f.color) }} aria-hidden="true">
                          {initials(f.name)}
                        </span>
                      )}
                    </div>
                    <header>
                      <b>{f.name}</b>
                      {li ? (
                        <a
                          href={li}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${f.name} on LinkedIn`}
                          style={{ color: '#0a66c2' }}
                        >
                          <Icon name="linkedin" />
                        </a>
                      ) : null}
                    </header>
                    <small>{f.role}</small>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <section className="cz-sec">
        <div className="cz-wrap cz-center">
          <h2 className="cz-h2" style={{ maxWidth: 720, margin: '0 auto' }}>
            {p.officesTitle}
          </h2>
          <p className="cz-lead" style={{ maxWidth: 820, margin: '18px auto 0' }}>
            {p.officesSub}
          </p>
          <WorldMap offices={b.offices} />
        </div>
      </section>

      <FaqSection
        top
        faqs={b.faqs}
        settings={s}
        side={
          <>
            <h2 className="cz-h2" id="faq-heading">
              {p.faqTitle}
            </h2>
            {s.email ? (
              <p className="cz-lead" style={{ margin: '18px 0 24px' }}>
                Still unsure? Email{' '}
                <a className="cz-link" href={`mailto:${s.email}`}>
                  {s.email}
                </a>
              </p>
            ) : null}
            <a className="cz-btn" href="#contact-form">
              Contact us
            </a>
          </>
        }
      />
      <JsonLd
        data={[
          breadcrumb(s, [{ name: 'Contact', path: '/contact' }]),
          {
            '@context': 'https://schema.org',
            '@type': 'ContactPage',
            name: p.heroTitle,
            url: absolute(s, '/contact'),
            mainEntity: {
              '@type': 'Organization',
              name: s.siteName,
              ...(s.email ? { email: s.email } : {}),
              ...(s.phone ? { telephone: s.phone } : {}),
            },
          },
          ...(b.faqs.length ? [faqJsonLd(b.faqs.map((f) => ({ q: f.q, a: tpl(f.a, s) })))] : []),
        ]}
      />
    </>
  );
}
