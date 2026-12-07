import Link from 'next/link';
import type { HomePage, ImageRef, SiteSettings } from '@cerfern/shared';
import { textOn } from '@cerfern/shared';
import { Icon } from '@/lib/icons';
import { initials, safeHref, tpl } from '@/lib/format';
import type { BlogPost, CaseStudy, Faq, Service, WhyUs } from '@/lib/types';
import { CmsImage } from './CmsImage';
import { PanelArt, TeamArt } from './Illustrations';
import { Carousel } from './Interactive';
import { Markdown } from '../Markdown';

export function Person({ name, role, avatar }: { name: string; role: string; avatar: ImageRef | null }) {
  return (
    <div className="cz-person">
      {avatar ? (
        <CmsImage image={avatar} width={48} height={48} sizes="48px" />
      ) : (
        <span className="cz-avatar" aria-hidden="true">
          {initials(name)}
        </span>
      )}
      <div>
        <b>{name}</b>
        <span>{role}</span>
      </div>
    </div>
  );
}

export function BigQuote({ text, name, role, avatar }: { text: string; name: string; role: string; avatar: ImageRef | null }) {
  if (!text) return null;
  return (
    <section className="cz-quote cz-reveal">
      <div className="cz-wrap">
        <figure className="cz-quote__box">
          <span className="cz-quote__mark cz-quote__mark--l" aria-hidden="true">
            “
          </span>
          <blockquote className="cz-quote__text">{text}</blockquote>
          <figcaption>
            <Person name={name} role={role} avatar={avatar} />
          </figcaption>
          <span className="cz-quote__mark cz-quote__mark--r" aria-hidden="true">
            ”
          </span>
        </figure>
      </div>
    </section>
  );
}

export function ServiceCards({
  services,
  servicesVisible,
  ctaHref,
}: {
  services: Service[];
  servicesVisible: boolean;
  ctaHref: string;
}) {
  return (
    <div className="cz-svc-grid">
      {services.map((s) => (
        <article key={s.id} className="cz-svc cz-reveal">
          <div>
            <span className="cz-tag" style={{ background: s.tagColor, color: textOn(s.tagColor) }}>
              {s.tag}
            </span>
            <h3>{s.title}</h3>
            <h4>{s.subtitle}</h4>
            <p>{s.desc}</p>
            {servicesVisible ? (
              <Link className="cz-link" href={`/services?f=${s.id}`}>
                Learn more<span className="cz-sr-only"> about {s.title}</span>
              </Link>
            ) : (
              <a className="cz-link" href={ctaHref}>
                Talk to us<span className="cz-sr-only"> about {s.title}</span>
              </a>
            )}
          </div>
          {s.image ? (
            <CmsImage image={s.image} width={400} height={340} sizes="(max-width: 820px) 90vw, 300px" />
          ) : (
            <TeamArt kind={s.art} />
          )}
        </article>
      ))}
    </div>
  );
}

export function CaseCard({ c, wide }: { c: CaseStudy; wide: boolean }) {
  const href = c.url ? safeHref(c.url) : undefined;
  return (
    <article className={`cz-case ${wide ? 'cz-case--wide' : ''}`}>
      <div className="cz-case__img" style={{ position: 'relative', overflow: 'hidden' }}>
        {c.image ? (
          <CmsImage
            image={c.image}
            width={800}
            height={600}
            sizes="(max-width: 820px) 86vw, 460px"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <PanelArt icon="briefcase" />
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}>
        {c.logo ? (
          <CmsImage image={c.logo} width={140} height={26} sizes="140px" className="cz-case__logo" />
        ) : (
          <span className="cz-chip" style={{ alignSelf: 'flex-start' }}>
            {c.client}
          </span>
        )}
        <h3>{c.title}</h3>
        <p>{c.summary}</p>
        {href ? (
          <a
            className="cz-link"
            style={{ alignSelf: 'flex-start', margin: '14px 0 20px' }}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
          >
            View case study<span className="cz-sr-only">: {c.title}</span>
          </a>
        ) : null}
        <div className="cz-case__tags">{c.tags}</div>
      </div>
    </article>
  );
}

export function TrackRecord({ title, cases }: { title: string; cases: CaseStudy[] }) {
  if (!cases.length) return null;
  return (
    <section className="cz-sec">
      <div className="cz-wrap">
        <Carousel id="cases" label="Case studies" heading={<h2 className="cz-h2">{title}</h2>}>
          {cases.map((c) => (
            <CaseCard key={c.id} c={c} wide={c.featured} />
          ))}
        </Carousel>
      </div>
    </section>
  );
}

export function WhyUsGrid({ title, sub, items }: { title: string; sub: string; items: WhyUs[] }) {
  if (!items.length) return null;
  return (
    <section className="cz-sec">
      <div className="cz-wrap">
        <h2 className="cz-h2 cz-reveal">{title}</h2>
        <p className="cz-lead" style={{ maxWidth: 560, marginTop: 18 }}>
          {sub}
        </p>
        <div className="cz-why">
          {items.map((w) => (
            <div key={w.id} className="cz-wcard cz-reveal" style={{ background: w.color }}>
              <Icon name={w.icon} size={30} className="ico" />
              <h3>{w.title}</h3>
              <p>{w.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FounderCta({ home, cta }: { home: HomePage; cta: { label: string; href: string } }) {
  return (
    <section className="cz-sec" style={{ overflow: 'hidden' }}>
      <div className="cz-wrap cz-cta">
        <div className="cz-cta__art cz-reveal">
          <div className="cz-cta__arch" />
          <p className="cz-bubble">{home.founderMsg}</p>
          {home.founderImage ? (
            <CmsImage image={home.founderImage} width={440} height={520} sizes="(max-width: 820px) 70vw, 440px" />
          ) : (
            <div className="cz-cta__mono">
              <CmsImage
                image={{ url: '/brand/mark-black.png', alt: '', decorative: true }}
                width={180}
                height={180}
                sizes="180px"
              />
              {home.founderName ? <span>{home.founderName}</span> : null}
            </div>
          )}
        </div>
        <div className="cz-reveal">
          <h2 className="cz-h2">{home.ctaTitle}</h2>
          {cta.href.startsWith('/') ? (
            <Link className="cz-btn cz-btn--lg" style={{ marginTop: 34 }} href={cta.href}>
              {cta.label}
            </Link>
          ) : (
            <a className="cz-btn cz-btn--lg" style={{ marginTop: 34 }} href={cta.href}>
              {cta.label}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

export function FaqSection({
  faqs,
  side,
  settings,
  top = false,
}: {
  faqs: Faq[];
  side: React.ReactNode;
  settings: SiteSettings;
  top?: boolean;
}) {
  if (!faqs.length) return null;
  return (
    <section className="cz-sec" style={{ overflow: 'hidden' }} aria-labelledby="faq-heading">
      <div className={`cz-wrap cz-faq-grid ${top ? 'cz-faq-grid--top' : ''}`}>
        <div className="cz-reveal">
          {faqs.map((f) => (
            <details key={f.id} className="cz-acc">
              <summary>
                <span>{f.q}</span>
                <span className="pm" aria-hidden="true">
                  <Icon name="plus" size={16} />
                </span>
              </summary>
              <Markdown className="cz-acc__answer">{tpl(f.a, settings)}</Markdown>
            </details>
          ))}
        </div>
        <div className="cz-reveal">{side}</div>
      </div>
    </section>
  );
}

export function Resources({
  id,
  title,
  sub,
  posts,
  blogUrl,
}: {
  id: string;
  title: string;
  sub: string;
  posts: BlogPost[];
  blogUrl: string;
}) {
  if (!posts.length) return null;
  const blog = blogUrl ? safeHref(blogUrl) : undefined;
  return (
    <section className="cz-sec">
      <div className="cz-wrap">
        <Carousel
          id={id}
          label={title}
          heading={
            <>
              <h2 className="cz-h2">{title}</h2>
              <p className="cz-lead" style={{ marginTop: 14 }}>
                {sub}{' '}
                {blog ? (
                  <a className="cz-link" style={{ marginLeft: 10 }} href={blog} target="_blank" rel="noopener noreferrer">
                    View the blog
                  </a>
                ) : null}
              </p>
            </>
          }
        >
          {posts.map((b) => {
            const href = safeHref(b.url);
            return (
              <a key={b.id} className="cz-post" href={href} target="_blank" rel="noopener noreferrer">
                {b.image ? (
                  <CmsImage image={b.image} width={360} height={225} sizes="360px" className="cz-post__img" />
                ) : (
                  <div className="cz-post__img">
                    <PanelArt icon="book" />
                  </div>
                )}
                <small>{b.readTime} min read</small>
                <h3>{b.title}</h3>
                <span className="cz-link" style={{ alignSelf: 'flex-start' }}>
                  Read more
                </span>
              </a>
            );
          })}
        </Carousel>
      </div>
    </section>
  );
}
