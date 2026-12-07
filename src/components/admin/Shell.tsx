'use client';

import { RESOURCES } from '@cerfern/shared';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from '@/lib/navigation';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { get, hardNavigate, send } from '@/lib/admin/api';
import { qk, useDebounced, useMe } from '@/lib/admin/hooks';
import { initials } from '@/lib/format';
import { Icon } from '@/lib/icons';

interface NavItem {
  href: string;
  label: string;
  icon: string;
  count?: 'leads' | 'applications' | 'jobs';
  adminOnly?: boolean;
}
type NavEntry = NavItem | { section: string };

const res = (k: keyof typeof RESOURCES, adminOnly = false): NavItem => ({
  href: `/admin/${k}`,
  label: RESOURCES[k].label,
  icon: RESOURCES[k].icon,
  adminOnly,
});
export const NAV: NavEntry[] = [
  { href: '/admin', label: 'Dashboard', icon: 'home' },
  { section: 'Inbox' },
  { href: '/admin/leads', label: 'Leads', icon: 'inbox', count: 'leads' },
  { href: '/admin/applications', label: 'Applications', icon: 'file', count: 'applications' },
  { section: 'Sales' },
  { href: '/admin/invoices', label: 'Invoices & quotations', icon: 'receipt', adminOnly: true },
  { section: 'Website' },
  { href: '/admin/pages/home', label: 'Pages', icon: 'layers' },
  res('services'),
  res('capabilities'),
  res('processSteps'),
  res('caseStudies'),
  res('projects'),
  res('reviews'),
  res('testimonials'),
  res('clients'),
  res('whyUs'),
  res('faqs'),
  { href: '/admin/media', label: 'Media library', icon: 'image' },
  { section: 'Company' },
  res('founders'),
  res('offices'),
  res('values'),
  res('pledges'),
  res('benefits'),
  { ...res('jobs'), count: 'jobs' },
  res('blogPosts'),
  { href: '/admin/privacy', label: 'Privacy policy', icon: 'lock' },
  { section: 'System' },
  { href: '/admin/settings', label: 'Settings', icon: 'settings' },
  res('redirects', true),
  { href: '/admin/users', label: 'Users', icon: 'users', adminOnly: true },
  { href: '/admin/audit', label: 'Audit log', icon: 'shield', adminOnly: true },
  { href: '/admin/tools', label: 'Backup & data requests', icon: 'download', adminOnly: true },
];

/** Nav for the signed-in role; section headings with nothing visible under them are dropped. */
function visibleNav(isAdmin: boolean): NavEntry[] {
  const items = NAV.filter((n) => !('href' in n) || !n.adminOnly || isAdmin);
  return items.filter((n, i) => 'href' in n || (items[i + 1] !== undefined && 'href' in (items[i + 1] as NavEntry)));
}

const isActive = (pathname: string, href: string) =>
  href === '/admin'
    ? pathname === '/admin'
    : pathname === href ||
      pathname.startsWith(`${href}/`) ||
      (href.startsWith('/admin/pages') && pathname.startsWith('/admin/pages'));

function setPref(name: string, value: string) {
  document.cookie = `${name}=${value}; Path=/admin; Max-Age=31536000; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
}

export function Shell({
  children,
  initialCollapsed,
  initialTheme,
}: {
  children: ReactNode;
  initialCollapsed: boolean;
  initialTheme: 'light' | 'dark';
}) {
  const pathname = usePathname();
  const me = useMe();
  const counts = useQuery({
    queryKey: qk.navCounts,
    queryFn: async ({ signal }) =>
      (await get<Record<'leads' | 'applications' | 'jobs', number>>('/admin/nav-counts', signal)).data,
    refetchInterval: 60_000,
  });
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [theme, setTheme] = useState(initialTheme);
  const [mnav, setMnav] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const isAdmin = me.data?.role === 'admin';

  // Close the mobile menu and account popover on navigation (state adjusted during render, not in an effect).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMnav(false);
    setUserOpen(false);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
      }
      if (e.key === 'Escape') {
        setUserOpen(false);
        setMnav(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    setPref('cf_admin_theme', next);
  };
  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    setPref('cf_admin_sb', next ? '1' : '0');
  };
  const logout = async () => {
    try {
      await send('POST', '/auth/logout');
    } finally {
      hardNavigate('/admin/login');
    }
  };
  const name = me.data?.name ?? '';

  return (
    <div className={`admin-frame ${collapsed ? 'sb-collapsed' : ''} ${mnav ? 'm-nav' : ''}`}>
      <a className="cz-skip adm-skip" href="#admin-main">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Admin navigation">
        <div className="sb-top">
          <Link className="sb-logo" href="/admin" aria-label="Dashboard">
            <Image
              className="sb-logo__full"
              src="/brand/logo-white.png"
              alt="Cerfern"
              width={120}
              height={25}
              priority
              style={{ height: 22, width: 'auto' }}
            />
            <Image className="sb-logo__mark" src="/brand/mark-white.png" alt="" width={26} height={26} />
          </Link>
          <button
            type="button"
            className="sb-toggle"
            onClick={toggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={collapsed}
          >
            <Icon name="sidebar" size={18} />
          </button>
        </div>
        <button
          type="button"
          className="sb-search"
          onClick={() => {
            setPalette(true);
          }}
          aria-label={collapsed ? 'Search' : undefined}
          aria-keyshortcuts="Control+K Meta+K"
        >
          <Icon name="search" size={16} className="aic" />
          <span className="lbl">Search</span>
          <span className="kbd" aria-hidden="true">
            ⌘K
          </span>
        </button>
        <nav className="sidebar-nav">
          {visibleNav(isAdmin).map((n) => {
            if (!('href' in n))
              return (
                <div key={n.section} className="nav-section" role="heading" aria-level={2}>
                  {n.section}
                </div>
              );
            const active = isActive(pathname, n.href);
            const c = n.count ? counts.data?.[n.count] : undefined;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`nav-item ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? n.label : undefined}
              >
                <Icon name={n.icon} size={18} className="nav-icon aic" />
                <span className="nav-label">{n.label}</span>
                {c ? (
                  <span
                    className={`nav-count ${n.count === 'leads' ? 'critical' : ''}`}
                    aria-label={`${String(c)} ${n.count === 'jobs' ? 'open' : 'new'}`}
                  >
                    {c}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <div className={`user-pop ${userOpen ? 'open' : ''}`} id="user-pop" role="menu" aria-label="Account">
            <div className="pop-head">
              <div className="pop-name">{name}</div>
              <div className="pop-role">{me.data?.email}</div>
            </div>
            <div className="pop-list">
              <Link className="pop-item" role="menuitem" href="/admin/account">
                <Icon name="key" size={17} /> Account &amp; security
              </Link>
              <a className="pop-item" role="menuitem" href="/" target="_blank" rel="noopener noreferrer">
                <Icon name="ext" size={17} /> View website
              </a>
              <button type="button" className="pop-item" role="menuitem" onClick={toggleTheme}>
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} /> {theme === 'dark' ? 'Light' : 'Dark'} mode
              </button>
              <hr />
              <button
                type="button"
                className="pop-item critical"
                role="menuitem"
                onClick={() => {
                  void logout();
                }}
              >
                <Icon name="logout" size={17} /> Log out
              </button>
            </div>
          </div>
          <button
            type="button"
            className="store-row"
            aria-haspopup="menu"
            aria-expanded={userOpen}
            aria-controls="user-pop"
            onClick={() => {
              setUserOpen((o) => !o);
            }}
          >
            <span className="user-avatar" aria-hidden="true">
              {initials(name)}
            </span>
            <span className="user-meta">
              <span className="user-name">{name || ' '}</span>
              <span className="user-role">{me.data?.role === 'admin' ? 'Administrator' : me.data ? 'Editor' : ' '}</span>
            </span>
            <span className="store-row__chev">
              <Icon name="up" size={16} />
            </span>
          </button>
        </div>
      </aside>
      <div
        className={`sidebar-overlay ${mnav ? 'visible' : ''}`}
        onClick={() => {
          setMnav(false);
        }}
        aria-hidden="true"
      />
      <main className="main" id="admin-main" tabIndex={-1}>
        <button
          type="button"
          className="m-burger"
          onClick={() => {
            setMnav((v) => !v);
          }}
          aria-label="Open menu"
          aria-expanded={mnav}
        >
          <Icon name="menu" size={18} />
        </button>
        <div className="main-inner">
          <div className="content">{children}</div>
        </div>
      </main>
      {palette ? (
        <Palette
          isAdmin={isAdmin}
          onClose={() => {
            setPalette(false);
          }}
        />
      ) : null}
    </div>
  );
}

interface Hit {
  label: string;
  href: string;
  icon: string;
  meta: string;
}

function Palette({ isAdmin, onClose }: { isAdmin: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const dq = useDebounced(q.trim(), 200);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const remote = useQuery({
    queryKey: ['search', dq],
    queryFn: async ({ signal }) =>
      (
        await get<{ type: string; label: string; sub?: string; href: string }[]>(
          `/admin/search?q=${encodeURIComponent(dq)}`,
          signal,
        )
      ).data,
    enabled: dq.length > 0,
  });
  const sections: Hit[] = NAV.filter((n): n is NavItem => 'href' in n && (!n.adminOnly || isAdmin))
    .filter((n) => n.label.toLowerCase().includes(q.toLowerCase()))
    .map((n) => ({ label: n.label, href: n.href, icon: n.icon, meta: 'Go to' }));
  const ICON: Record<string, string> = { lead: 'inbox', application: 'file', job: 'briefcase', section: 'layers' };
  const records: Hit[] = (remote.data ?? [])
    .filter((h) => h.type !== 'section')
    .map((h) => ({
      label: h.sub ? `${h.label} - ${h.sub}` : h.label,
      href: h.href,
      icon: ICON[h.type] ?? 'search',
      meta: h.type.charAt(0).toUpperCase() + h.type.slice(1),
    }));
  const hits = [...sections, ...records].slice(0, 30);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => {
      prev?.focus();
    };
  }, []);
  const go = useCallback(
    (h: Hit | undefined) => {
      if (!h) return;
      onClose();
      router.push(h.href);
    },
    [onClose, router],
  );

  return createPortal(
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- backdrop click is a mouse-only shortcut; keyboard users close with Escape
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search">
        <div className="pal-in">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={hits[active] ? `${listId}-${String(active)}` : undefined}
            aria-label="Search sections, leads, applications and jobs"
            placeholder="Search sections, leads, applications, jobs…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, hits.length - 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                go(hits[active]);
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
              // Focus stays on the combobox while the palette is open; options are reached with the arrow keys.
              if (e.key === 'Tab') e.preventDefault();
            }}
          />
          <span className="kb" aria-hidden="true">
            esc
          </span>
        </div>
        <div className="pal-body" role="listbox" id={listId} aria-label="Results">
          {hits.length ? (
            hits.map((h, i) => (
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                id={`${listId}-${String(i)}`}
                key={`${h.href}-${String(i)}`}
                className={`pal-item ${i === active ? 'on' : ''}`}
                onMouseEnter={() => {
                  setActive(i);
                }}
                onClick={() => {
                  go(h);
                }}
              >
                <span className="pal-thumb">
                  <Icon name={h.icon} size={15} />
                </span>
                <span className="pal-title">{h.label}</span>
                <span className="pal-meta">{h.meta}</span>
              </button>
            ))
          ) : (
            <div className="pal-empty">{remote.isFetching ? 'Searching…' : 'No results'}</div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
