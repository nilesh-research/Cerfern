import type { Metadata } from 'next';
import Link from 'next/link';
import { CmsImage } from '@/components/site/CmsImage';
import { PanelArt } from '@/components/site/Illustrations';
import { Tabs } from '@/components/site/Interactive';
import { BigQuote, Resources } from '@/components/site/Sections';
import { JsonLd } from '@/components/JsonLd';
import { Markdown } from '@/components/Markdown';
import { getBundle, getSite } from '@/lib/api-server';
import { initials, paragraphs, safeHref } from '@/lib/format';
import { Icon } from '@/lib/icons';
import { breadcrumb, pageMetadata } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const [{ settings }, b] = await Promise.all([getSite(), getBundle('culture')]);
  return pageMetadata(settings, b.page.seo, '/culture', { title: 'Culture', description: b.page.heroSub });
}

const TAG_POS = [
  ['left:12%;top:130px', '#ffea00'],
  ['right:12%;top:440px', '#fff3a3'],
  ['left:5%;top:560px', '#0a0a0a'],
  ['right:30%;top:140px', '#ffea00'],
] as const;

export default async function CulturePage() {
  const [site, b] = await Promise.all([getSite(), getBundle('culture')]);
  const p = b.page;
  const careersHref = site.settings.externalCareersUrl
    ? safeHref(site.settings.externalCareersUrl)
    : !site.visibility.careers
      ? '/careers'
      : undefined;
  return (
    <>
      <section className="cz-phero" style={{ paddingBottom: 120 }}>
        {p.nameTags.map((t, i) => {
          const [pos, bg] = TAG_POS[i % 4] ?? TAG_POS[0];
          const style = Object.fromEntries(pos.split(';').map((d) => d.split(':') as [string, string]));
          return (
            <span
              key={t}
              className="cz-nametag"
              style={{ ...style, background: bg, color: bg === '#0a0a0a' ? '#fff' : '#0a0a0a' }}
              aria-hidden="true"
            >
              {t}
            </span>
          );
        })}
        <div className="cz-wrap">
          <h1 className="cz-h1" style={{ maxWidth: 640, margin: '0 auto' }}>
            {p.heroTitle}
          </h1>
          <p>{p.heroSub}</p>
        </div>
      </section>

      <section className="cz-sec" style={{ paddingTop: 20 }}>
        <div className="cz-wrap cz-about">
          <div className="cz-reveal">
            <span className="cz-eyebrow">About</span>
            <h2 className="cz-h2" style={{ marginBottom: 26 }}>
              Our Culture
            </h2>
            {paragraphs(p.aboutText).map((t) => (
              <p key={t.slice(0, 32)}>{t}</p>
            ))}
          </div>
          {p.aboutImage ? (
            <CmsImage image={p.aboutImage} width={1000} height={800} sizes="(max-width: 1100px) 90vw, 640px" />
          ) : (
            <div style={{ aspectRatio: '5/4' }}>
              <PanelArt icon="users" label="People first" />
            </div>
          )}
        </div>
      </section>

      <BigQuote text={p.quoteText} name={p.quoteName} role={p.quoteRole} avatar={p.quoteAvatar} />

      {b.values.length ? (
        <section className="cz-sec">
          <div className="cz-wrap cz-center">
            <h2 className="cz-h2">{p.valuesTitle}</h2>
            <p className="cz-lead" style={{ marginTop: 14 }}>
              {p.valuesSub}
            </p>
            <div style={{ textAlign: 'left' }}>
              <Tabs
                listClassName="cz-values__tabs"
                labels={b.values.map((v) => v.name)}
                panels={b.values.map((v) => (
                  <div key={v.id} className="cz-value">
                    <div>
                      <h3>{v.name}</h3>
                      <em>{v.headline}</em>
                    </div>
                    <Markdown>{v.body}</Markdown>
                  </div>
                ))}
              />
            </div>
          </div>
        </section>
      ) : null}

      {b.testimonials.length ? (
        <section className="cz-sec cz-round cz-lav">
          <div className="cz-wrap">
            <h2 className="cz-h2 cz-center">{p.chatTitle}</h2>
            <div className="cz-chat">
              {b.testimonials.map((t) => (
                <figure key={t.id} className="cz-chat__msg cz-reveal">
                  <header>
                    {t.avatar ? (
                      <CmsImage image={t.avatar} width={38} height={38} sizes="38px" className="cz-avatar" />
                    ) : (
                      <span className="cz-avatar" style={{ width: 38, height: 38, fontSize: 13 }} aria-hidden="true">
                        {initials(t.name)}
                      </span>
                    )}
                    <div>
                      <b>{t.name}</b>
                      <div style={{ fontSize: 13, color: 'var(--cz-muted)' }}>{t.role}</div>
                    </div>
                  </header>
                  <blockquote>
                    <p>{t.quote}</p>
                  </blockquote>
                </figure>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {b.pledges.length ? (
        <section className="cz-sec">
          <div className="cz-wrap">
            <h2 className="cz-h2">{p.pledgesTitle}</h2>
            <div className="cz-pledges">
              {b.pledges.map((x) => (
                <div key={x.id} className="cz-pledge cz-reveal" style={{ background: x.color }}>
                  <h3>{x.title}</h3>
                  <p>{x.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {b.benefits.length ? (
        <section className="cz-sec" style={{ paddingTop: 0 }}>
          <div className="cz-wrap">
            <h2 className="cz-h2">{p.benefitsTitle}</h2>
            <div className="cz-benefits">
              {b.benefits.map((x) => (
                <div key={x.id} className="cz-benefit cz-reveal">
                  {x.image ? (
                    <CmsImage
                      image={x.image}
                      width={800}
                      height={500}
                      sizes="(max-width: 820px) 90vw, 300px"
                      className="img"
                      style={{ width: '100%', height: 'auto', aspectRatio: '16/10', objectFit: 'cover' }}
                    />
                  ) : null}
                  <div className="body">
                    <Icon name={x.icon} size={30} />
                    <h3>{x.title}</h3>
                    <p>{x.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {p.gallery.length ? (
        <section className="cz-sec" style={{ paddingTop: 0 }}>
          <div className="cz-wrap">
            <h2 className="cz-h2">{p.galleryTitle}</h2>
            <p className="cz-lead" style={{ marginTop: 14 }}>
              {p.gallerySub}
            </p>
            <div className="cz-gallery">
              {p.gallery.map((g) => (
                <CmsImage key={g.url} image={g} width={800} height={800} sizes="(max-width: 1100px) 45vw, 320px" />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="cz-sec" style={{ paddingTop: 0 }}>
        <div className="cz-wrap">
          <div className="cz-join cz-reveal">
            <div>
              <h2 className="cz-h2">{p.joinTitle}</h2>
              <p style={{ marginTop: 18, maxWidth: 720 }}>{p.joinText}</p>
            </div>
            {careersHref ? (
              careersHref.startsWith('/') ? (
                <Link className="cz-btn cz-btn--lg" href={careersHref}>
                  See openings
                </Link>
              ) : (
                <a className="cz-btn cz-btn--lg" href={careersHref} target="_blank" rel="noopener noreferrer">
                  See openings
                </a>
              )
            ) : null}
          </div>
        </div>
      </section>

      <Resources
        id="posts-culture"
        title={p.resourcesTitle}
        sub={p.resourcesSub}
        posts={b.blogPosts}
        blogUrl={site.settings.blogUrl}
      />
      <JsonLd data={breadcrumb(site.settings, [{ name: 'Culture', path: '/culture' }])} />
    </>
  );
}
