import Link from 'next/link';
import type { PrivacyPage, SiteSettings } from '@cerfern/shared';
import { Markdown } from '@/components/Markdown';
import { tpl } from '@/lib/format';

export function PolicyView({
  page,
  settings,
  tab,
}: {
  page: PrivacyPage;
  settings: SiteSettings;
  tab: 'website' | 'recruitment';
}) {
  const secs = page[tab];
  return (
    <>
      <section className="cz-phero" style={{ paddingBottom: 40 }}>
        <div className="cz-wrap">
          <h1 className="cz-h1">{tab === 'website' ? 'Privacy Policy' : 'Recruitment Privacy Notice'}</h1>
          <nav className="cz-toggle" aria-label="Privacy documents">
            <Link
              href="/privacy"
              className={tab === 'website' ? 'on' : ''}
              aria-current={tab === 'website' ? 'page' : undefined}
              style={{
                height: 52,
                padding: '0 34px',
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                font: '500 17px/1 var(--cz-body)',
              }}
            >
              Website Privacy Policy
            </Link>
            <Link
              href="/privacy/recruitment"
              className={tab === 'recruitment' ? 'on' : ''}
              aria-current={tab === 'recruitment' ? 'page' : undefined}
              style={{
                height: 52,
                padding: '0 34px',
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                font: '500 17px/1 var(--cz-body)',
              }}
            >
              Recruitment Privacy Notice
            </Link>
          </nav>
        </div>
      </section>
      <section className="cz-sec" style={{ paddingTop: 20 }}>
        <div className="cz-wrap">
          <div className="cz-policy">
            {tab === 'website' ? (
              <p>
                <b style={{ color: 'var(--cz-ink)' }}>Effective date: {page.effective}</b>
              </p>
            ) : null}
            {secs.map((sec, i) => (
              <div key={sec.title}>
                <h2 className="cz-policy__h">
                  {i + 1}. {sec.title}
                </h2>
                <Markdown>{tpl(sec.body, settings)}</Markdown>
              </div>
            ))}
            <h2 className="cz-policy__h">Contact</h2>
            <p>
              {settings.siteName}
              {settings.privacyEmail ? (
                <>
                  {' '}
                  ·{' '}
                  <a className="cz-link" href={`mailto:${settings.privacyEmail}`}>
                    {settings.privacyEmail}
                  </a>
                </>
              ) : null}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
