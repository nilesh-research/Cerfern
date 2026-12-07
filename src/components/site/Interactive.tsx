'use client';

import Link from 'next/link';
import { useSearchParams } from '@/lib/navigation';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '@/lib/icons';

export function BackToTop() {
  return (
    <button
      type="button"
      onClick={() => {
        window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }}
      style={{ color: '#fff', display: 'inline-flex', gap: 6, alignItems: 'center' }}
    >
      Back to top <Icon name="arrowUp" size={18} />
    </button>
  );
}

/** Accessible carousel: horizontal scroll-snap track with labelled previous/next controls. */
export function Carousel({
  id,
  label,
  heading,
  children,
}: {
  id: string;
  label: string;
  heading: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({
      left: dir * Math.min(el.clientWidth * 0.8, 600),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };
  return (
    <section aria-roledescription="carousel" aria-label={label}>
      <div className="cz-car-head">
        <div>{heading}</div>
        <div className="cz-arrows">
          <button
            type="button"
            className="cz-arrow"
            aria-controls={id}
            aria-label="Previous items"
            onClick={() => {
              scroll(-1);
            }}
          >
            <Icon name="arrowL" />
          </button>
          <button
            type="button"
            className="cz-arrow"
            aria-controls={id}
            aria-label="Next items"
            onClick={() => {
              scroll(1);
            }}
          >
            <Icon name="arrowR" />
          </button>
        </div>
      </div>
      {/* Scrollable regions must be keyboard-focusable (WCAG 2.1.1); role=region gives it an accessible name. */}
      <div className="cz-track" id={id} ref={ref} tabIndex={0} role="region" aria-label={`${label} - scroll horizontally`}>
        {children}
      </div>
    </section>
  );
}

export function Marquee({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="cz-marquee" aria-label={label} role="region">
      <div className="cz-marquee__track">{children}</div>
    </div>
  );
}

/** WAI-ARIA tabs with roving focus (arrow keys, Home/End). */
export function Tabs({
  labels,
  panels,
  listClassName,
  tabClassName = '',
  initial = 0,
  onChange,
  orientation = 'horizontal',
  tabContents,
}: {
  labels: string[];
  panels: ReactNode[];
  listClassName: string;
  tabClassName?: string;
  initial?: number;
  onChange?: (i: number) => void;
  orientation?: 'horizontal' | 'vertical';
  /** Optional rich tab labels, pre-rendered on the server (functions can't cross the client boundary). */
  tabContents?: ReactNode[];
}) {
  const [active, setActive] = useState(initial);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (i: number) => {
    setActive(i);
    onChange?.(i);
    refs.current[i]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const n = labels.length;
    const next = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
    const prev = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
    if (e.key === next) select((active + 1) % n);
    else if (e.key === prev) select((active - 1 + n) % n);
    else if (e.key === 'Home') select(0);
    else if (e.key === 'End') select(n - 1);
    else return;
    e.preventDefault();
  };
  return (
    <>
      <div className={listClassName} role="tablist" aria-orientation={orientation}>
        {labels.map((l, i) => (
          <button
            key={l + String(i)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            onKeyDown={onKey}
            id={`${base}-t${String(i)}`}
            aria-selected={i === active}
            aria-controls={`${base}-p${String(i)}`}
            tabIndex={i === active ? 0 : -1}
            className={`${tabClassName} ${i === active ? 'on' : ''}`.trim()}
            onClick={() => {
              select(i);
            }}
          >
            {tabContents?.[i] ?? l}
          </button>
        ))}
      </div>
      {panels.map((p, i) => (
        <div
          key={i}
          role="tabpanel"
          id={`${base}-p${String(i)}`}
          aria-labelledby={`${base}-t${String(i)}`}
          hidden={i !== active}
          tabIndex={0}
        >
          {p}
        </div>
      ))}
    </>
  );
}

/** Services toggle synced to ?f=<service id> without a navigation (canonical stays /services). */
export function ServicesToggle({ ids, labels, panels }: { ids: string[]; labels: string[]; panels: ReactNode[] }) {
  const params = useSearchParams();
  const initial = Math.max(0, ids.indexOf(params.get('f') ?? ''));
  return (
    <Tabs
      labels={labels}
      panels={panels}
      initial={initial}
      listClassName="cz-toggle"
      onChange={(i) => {
        const u = new URL(window.location.href);
        u.searchParams.set('f', ids[i] ?? '');
        window.history.replaceState(null, '', u);
      }}
    />
  );
}

export interface JobCard {
  id: string;
  slug: string;
  title: string;
  summary: string;
  department: string;
  location: string;
  type: string;
}
export function CareersList({ jobs, emptyText, email }: { jobs: JobCard[]; emptyText: string; email: string }) {
  const params = useSearchParams();
  const depts = [...new Set(jobs.map((j) => j.department).filter(Boolean))];
  const [dep, setDep] = useState(() => (depts.includes(params.get('d') ?? '') ? (params.get('d') ?? '') : ''));
  const choose = (d: string) => {
    setDep(d);
    const u = new URL(window.location.href);
    if (d) u.searchParams.set('d', d);
    else u.searchParams.delete('d');
    window.history.replaceState(null, '', u);
  };
  const shown = dep ? jobs.filter((j) => j.department === dep) : jobs;
  return (
    <>
      {depts.length > 1 ? (
        <div className="cz-filters" role="group" aria-label="Filter roles by department">
          <button
            type="button"
            className={dep ? '' : 'on'}
            aria-pressed={!dep}
            onClick={() => {
              choose('');
            }}
          >
            All roles
          </button>
          {depts.map((d) => (
            <button
              key={d}
              type="button"
              className={d === dep ? 'on' : ''}
              aria-pressed={d === dep}
              onClick={() => {
                choose(d);
              }}
            >
              {d}
            </button>
          ))}
        </div>
      ) : null}
      <div className="cz-jobs" aria-live="polite">
        {shown.length ? (
          shown.map((j) => (
            <Link key={j.id} className="cz-job" href={`/careers/${j.slug}`}>
              <div>
                <h3>{j.title}</h3>
                <p style={{ marginTop: 6 }}>{j.summary}</p>
                <div className="cz-meta">
                  {[j.department, j.location, j.type].filter(Boolean).map((m) => (
                    <span key={m} className="cz-chip">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
              <span className="cz-btn cz-btn--ghost">
                View role <Icon name="arrowR" size={18} />
              </span>
            </Link>
          ))
        ) : (
          <div className="cz-empty">
            {emptyText}
            <br />
            {email ? (
              <a className="cz-link" style={{ marginTop: 12 }} href={`mailto:${email}`}>
                {email}
              </a>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
