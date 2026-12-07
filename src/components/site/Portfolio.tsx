'use client';

import type { ImageRef } from '@cerfern/shared';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { Icon } from '@/lib/icons';
import { projectHref } from '@/lib/portfolio';
import { CmsImage } from './CmsImage';
import { PanelArt } from './Illustrations';

export interface ProjectView {
  id: string;
  title: string;
  from: string;
  summary: string;
  tags: string[];
  costRange: string;
  duration: string;
  images: ImageRef[];
  url: string | null;
  builtBy: string;
}

const VISIBLE_TAGS = 2;
/** Thumbnails shown under a project before the "+N" tile takes over. */
const STRIP = 5;
/** Matches the cz-drawer-out animation in site.css. */
const DRAWER_CLOSE_MS = 260;
/** Scrolling the drawer's details further than this expands it to full screen. */
const EXPAND_AFTER_PX = 8;

/** Ctrl/Cmd/Shift/middle clicks keep the browser's own behaviour (new tab, new window). */
const isModifiedClick = (e: MouseEvent) => e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;

function Stats({ p }: { p: ProjectView }) {
  if (!p.costRange && !p.duration) return null;
  return (
    <dl className="cz-pf-stats">
      {p.costRange ? (
        <div>
          <dt>Project cost</dt>
          <dd>{p.costRange}</dd>
        </div>
      ) : null}
      {p.duration ? (
        <div>
          <dt>Project duration</dt>
          <dd>{p.duration}</dd>
        </div>
      ) : null}
    </dl>
  );
}

function Cover({ p, image, priority }: { p: ProjectView; image: ImageRef | undefined; priority: boolean }) {
  // The cover sits inside a labelled button, so it is decorative there (the button names the project).
  return image ? (
    <CmsImage
      image={{ ...image, decorative: true }}
      width={900}
      height={600}
      sizes="(max-width: 1100px) 92vw, 560px"
      priority={priority}
      className="cz-pf-media__img"
    />
  ) : (
    <PanelArt icon="layers" label={p.title} />
  );
}

/**
 * One project card: the selected screenshot, the facts, and a "View project details" link. The link is a real URL
 * (?project=<id>) so it works without JavaScript and can be opened in a new tab; with JavaScript it opens the dialog.
 */
export function ProjectCard({
  p,
  image = 0,
  onOpen,
  priority = false,
}: {
  p: ProjectView;
  image?: number;
  onOpen?: (image: number) => void;
  priority?: boolean;
}) {
  const extra = p.tags.length - VISIBLE_TAGS;
  const n = p.images.length;
  return (
    <article className="cz-pf-card" aria-labelledby={`pf-title-${p.id}`}>
      <button
        type="button"
        className="cz-pf-media"
        onClick={() => onOpen?.(image)}
        aria-label={`View ${String(n)} ${n === 1 ? 'image' : 'images'} of ${p.title}`}
      >
        <Cover p={p} image={p.images[image] ?? p.images[0]} priority={priority} />
        {n ? (
          <span className="cz-pf-count" aria-hidden="true">
            <Icon name="image" size={18} /> {n}
          </span>
        ) : null}
      </button>
      <div className="cz-pf-body">
        <p className="cz-pf-from">From: {p.from}</p>
        <h3 className="cz-pf-title" id={`pf-title-${p.id}`}>
          {p.title}
        </h3>
        <p className="cz-pf-sum">{p.summary}</p>
        {p.tags.length ? (
          <ul className="cz-pf-tags" aria-label="Tags">
            {p.tags.slice(0, VISIBLE_TAGS).map((t) => (
              <li key={t}>{t}</li>
            ))}
            {extra > 0 ? (
              <li>
                <span aria-hidden="true">+{extra}</span>
                <span className="cz-sr-only">and {extra} more</span>
              </li>
            ) : null}
          </ul>
        ) : null}
        <Stats p={p} />
        <a
          className="cz-pf-more"
          href={projectHref(p.id)}
          onClick={(e) => {
            if (!onOpen || isModifiedClick(e)) return;
            e.preventDefault();
            onOpen(image);
          }}
        >
          View project details <Icon name="arrowR" size={18} />
        </a>
      </div>
    </article>
  );
}

/**
 * A project section: the card plus a strip of THIS project's screenshots. A thumbnail swaps the card's image; when there
 * are more than STRIP + 1 screenshots, the last tile shows "+N" and opens the full gallery in the dialog.
 */
export function ProjectSection({
  p,
  onOpen,
  priority = false,
}: {
  p: ProjectView;
  onOpen?: (image: number) => void;
  priority?: boolean;
}) {
  const [active, setActive] = useState(0);
  const n = p.images.length;
  const thumbs = n <= STRIP + 1 ? p.images : p.images.slice(0, STRIP);
  const rest = n - thumbs.length;
  const next = p.images[thumbs.length];
  return (
    <div className="cz-pf">
      <ProjectCard p={p} image={active} onOpen={onOpen} priority={priority} />
      {n > 1 ? (
        <ul className="cz-pf-strip" aria-label={`${p.title} screenshots`}>
          {thumbs.map((im, k) => (
            <li key={`${im.url}-${String(k)}`}>
              <button
                type="button"
                className={k === active ? 'is-on' : undefined}
                aria-pressed={k === active}
                aria-label={`Show image ${String(k + 1)} of ${String(n)}`}
                onClick={() => {
                  setActive(k);
                }}
              >
                <CmsImage image={{ ...im, decorative: true }} width={240} height={160} sizes="(max-width: 640px) 30vw, 180px" />
              </button>
            </li>
          ))}
          {rest > 0 && next ? (
            <li>
              <button type="button" className="cz-pf-strip__more" onClick={() => onOpen?.(thumbs.length)}>
                <CmsImage image={{ ...next, decorative: true }} width={240} height={160} sizes="(max-width: 640px) 30vw, 180px" />
                <span className="cz-pf-strip__label" aria-hidden="true">
                  <b>+{rest}</b>
                  <span>{rest === 1 ? 'Image' : 'Images'}</span>
                </span>
                <span className="cz-sr-only">
                  View all {n} images of {p.title}
                </span>
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function Gallery({ p, start }: { p: ProjectView; start: number }) {
  const n = p.images.length;
  const [i, setI] = useState(Math.min(Math.max(start, 0), Math.max(n - 1, 0)));
  const img = p.images[i];
  if (!img) return null;
  return (
    <div className="cz-pfm-gallery" aria-roledescription="carousel" aria-label={`${p.title} screenshots`}>
      <div className="cz-pfm-stage">
        <CmsImage image={img} width={1200} height={800} sizes="(max-width: 1100px) 92vw, 1000px" />
        {n > 1 ? (
          <>
            <button
              type="button"
              className="cz-pfm-nav cz-pfm-nav--prev"
              aria-label="Previous image"
              onClick={() => {
                setI((i - 1 + n) % n);
              }}
            >
              <Icon name="arrowL" size={18} />
            </button>
            <button
              type="button"
              className="cz-pfm-nav cz-pfm-nav--next"
              aria-label="Next image"
              onClick={() => {
                setI((i + 1) % n);
              }}
            >
              <Icon name="arrowR" size={18} />
            </button>
            <span className="cz-pfm-counter" aria-live="polite">
              {i + 1} / {n}
            </span>
          </>
        ) : null}
      </div>
      {n > 1 ? (
        <ul className="cz-pfm-thumbs">
          {p.images.map((im, k) => (
            <li key={`${im.url}-${String(k)}`}>
              <button
                type="button"
                aria-label={`Show image ${String(k + 1)} of ${String(n)}`}
                aria-pressed={k === i}
                className={k === i ? 'is-on' : undefined}
                onClick={() => {
                  setI(k);
                }}
              >
                <CmsImage image={{ ...im, decorative: true }} width={160} height={106} sizes="120px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ProjectDialog({
  projects,
  details,
  index,
  startImage,
  onIndex,
  onClose,
  contactHref,
}: {
  projects: ProjectView[];
  details: ReactNode[];
  index: number;
  startImage: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  contactHref: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [closing, setClosing] = useState(false);
  // The drawer opens at 75% height and grows to full screen once the visitor scrolls the details to read them.
  const [full, setFull] = useState(false);
  const p = projects[index];
  // Open as a modal once mounted. There is deliberately no cleanup that calls close(): in development React runs
  // effects twice, and a close() there fires the dialog's "close" event, which would immediately dismiss the popup.
  // Unmounting removes the dialog (and its modal state) anyway; only the pending slide-down timer is cleared.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      window.clearTimeout(timer.current);
    };
  }, []);
  if (!p) return null;
  const n = projects.length;
  /** Slide the drawer down, then close it (immediately when the visitor prefers reduced motion). */
  const dismiss = () => {
    const d = ref.current;
    if (!d?.open || closing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      d.close();
      return;
    }
    setClosing(true);
    timer.current = window.setTimeout(() => {
      d.close();
    }, DRAWER_CLOSE_MS);
  };
  return (
    // Native <dialog>: focus trap, Escape and inert background come from the browser. Every way of closing goes
    // through the dialog's "close" event, so the URL is updated exactly once.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- backdrop click is a mouse shortcut; Escape and the close button cover keyboard users
    <dialog
      ref={ref}
      className={['cz-pfm', full ? 'is-full' : '', closing ? 'is-closing' : ''].filter(Boolean).join(' ')}
      aria-labelledby="pfm-title"
      onCancel={(e) => {
        // Escape: animate out instead of vanishing. If the browser won't let us cancel, it simply closes.
        e.preventDefault();
        dismiss();
      }}
      onClose={() => {
        setClosing(false);
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLElement && e.target.closest('.cz-pfm-gallery')) return;
        if (e.key === 'ArrowRight' && n > 1) onIndex((index + 1) % n);
        if (e.key === 'ArrowLeft' && n > 1) onIndex((index - 1 + n) % n);
      }}
    >
      <div className="cz-pfm-head">
        <p className="cz-pfm-by">
          <span className="cz-pfm-logo" aria-hidden="true">
            <Image src="/brand/mark-white.png" alt="" width={20} height={20} />
          </span>
          Made by <b>{p.builtBy}</b>
        </p>
        <div className="cz-pfm-pager">
          <button
            type="button"
            aria-label="Previous project"
            disabled={n < 2}
            onClick={() => {
              onIndex((index - 1 + n) % n);
            }}
          >
            <Icon name="arrowL" size={18} />
          </button>
          <span aria-live="polite">
            {index + 1} of {n}
          </span>
          <button
            type="button"
            aria-label="Next project"
            disabled={n < 2}
            onClick={() => {
              onIndex((index + 1) % n);
            }}
          >
            <Icon name="arrowR" size={18} />
          </button>
        </div>
        <button type="button" className="cz-pfm-close" aria-label="Close" onClick={dismiss}>
          <Icon name="x" size={22} />
        </button>
      </div>
      <div
        className="cz-pfm-body"
        key={p.id}
        onScroll={(e) => {
          if (!full && e.currentTarget.scrollTop > EXPAND_AFTER_PX) setFull(true);
        }}
      >
        <div className="cz-pfm-titlebar">
          <div>
            <p className="cz-pf-from">From: {p.from}</p>
            <h2 className="cz-pfm-title" id="pfm-title">
              {p.title}
            </h2>
          </div>
          <Link className="cz-pfm-contact" href={contactHref}>
            Contact
          </Link>
        </div>
        <Gallery key={`${p.id}:${String(startImage)}`} p={p} start={startImage} />
        <p className="cz-pfm-lead">{p.summary}</p>
        <div className="cz-pfm-details">{details[index]}</div>
        {p.tags.length ? (
          <ul className="cz-pf-tags" aria-label="Tags">
            {p.tags.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : null}
        <Stats p={p} />
        {p.url ? (
          <a className="cz-link cz-pfm-live" href={p.url} target="_blank" rel="noopener noreferrer">
            Visit the project <Icon name="ext" size={16} />
          </a>
        ) : null}
      </div>
    </dialog>
  );
}

/* The open project lives in the URL (?project=<id>), read through a tiny external store so it works the same in
   development and production, on first load (shared links) and with the Back button. */
const URL_EVENT = 'cf:project-url';
function subscribeUrl(cb: () => void) {
  window.addEventListener('popstate', cb);
  window.addEventListener(URL_EVENT, cb);
  return () => {
    window.removeEventListener('popstate', cb);
    window.removeEventListener(URL_EVENT, cb);
  };
}
const readProject = () => new URLSearchParams(window.location.search).get('project');
const noProject = () => null;
/** True when the current history entry was added by opening a project here (so Back closes the dialog). */
function openedHere() {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null && 'cfProject' in state;
}
function writeProject(id: string | null, mode: 'push' | 'replace') {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('project', id);
  else url.searchParams.delete('project');
  const next = url.pathname + url.search + url.hash;
  if (mode === 'push') window.history.pushState({ cfProject: true }, '', next);
  else window.history.replaceState(openedHere() && id ? { cfProject: true } : {}, '', next);
  window.dispatchEvent(new Event(URL_EVENT));
}

/** All project sections plus the shared detail dialog. */
export function PortfolioProjects({
  projects,
  details,
  contactHref,
}: {
  projects: ProjectView[];
  details: ReactNode[];
  contactHref: string;
}) {
  const openId = useSyncExternalStore(subscribeUrl, readProject, noProject);
  const openIndex = openId ? projects.findIndex((p) => p.id === openId) : -1;
  const [startImage, setStartImage] = useState(0);

  const open = (i: number, image: number) => {
    const target = projects[i];
    if (!target) return;
    setStartImage(image);
    // Opening adds a history entry (Back closes the dialog); switching projects inside it replaces that entry.
    writeProject(target.id, readProject() === null ? 'push' : 'replace');
  };
  const close = () => {
    if (readProject() === null) return;
    if (openedHere()) window.history.back();
    else writeProject(null, 'replace');
  };

  return (
    <>
      <div className="cz-pf-list">
        {projects.map((p, i) => (
          <ProjectSection
            key={p.id}
            p={p}
            priority={i === 0}
            onOpen={(image) => {
              open(i, image);
            }}
          />
        ))}
      </div>
      {openIndex >= 0 ? (
        <ProjectDialog
          projects={projects}
          details={details}
          index={openIndex}
          startImage={startImage}
          onIndex={(i) => {
            open(i, 0);
          }}
          onClose={close}
          contactHref={contactHref}
        />
      ) : null}
    </>
  );
}

/* ---------------- Reviews ---------------- */

export interface ReviewView {
  id: string;
  name: string;
  country: string;
  flag: string;
  avatar: ImageRef | null;
  avatarColor: string;
  rating: number;
  date: string;
  dateLabel: string;
  dateFull: string;
  body: string;
  priceRange: string;
  duration: string;
  projectTitle: string;
  ongoing: boolean;
  sourceLabel: string;
  sourceUrl: string | null;
  response: string;
  responseBy: string;
}

export function Stars({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <span className="cz-stars" role="img" aria-label={`Rated ${String(value)} out of 5`}>
      {[1, 2, 3, 4, 5].map((s) => (
        <svg
          key={s}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          focusable="false"
          className={s <= value ? 'on' : undefined}
        >
          <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.2 1.2-6.5-4.8-4.6 6.6-.9z" />
        </svg>
      ))}
    </span>
  );
}

const VOTES_KEY = 'cf-review-votes';
type Votes = Record<string, 'yes' | 'no'>;
function readVotes(): Votes {
  try {
    return JSON.parse(window.localStorage.getItem(VOTES_KEY) ?? '{}') as Votes;
  } catch {
    return {};
  }
}
const noop = () => () => undefined;

function Helpful({ id }: { id: string }) {
  const remembered = useSyncExternalStore(
    noop,
    () => readVotes()[id] ?? null,
    () => null,
  );
  const [vote, setVote] = useState<'yes' | 'no' | null>(null);
  const [msg, setMsg] = useState('');
  const current = vote ?? remembered;
  const send = async (v: 'yes' | 'no') => {
    setVote(v);
    try {
      const r = await fetch(`/api/v1/public/reviews/${id}/helpful`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ helpful: v === 'yes' }),
      });
      if (!r.ok && r.status !== 429) throw new Error(String(r.status));
      try {
        window.localStorage.setItem(VOTES_KEY, JSON.stringify({ ...readVotes(), [id]: v }));
      } catch {
        /* storage blocked: the vote still counted */
      }
      setMsg('Thanks for your feedback.');
    } catch {
      setVote(null);
      setMsg('Couldn’t record that - please try again.');
    }
  };
  return (
    <div className="cz-rv-helpful">
      <span id={`rv-helpful-${id}`}>Helpful?</span>
      <button
        type="button"
        aria-describedby={`rv-helpful-${id}`}
        aria-pressed={current === 'yes'}
        disabled={current !== null}
        onClick={() => {
          void send('yes');
        }}
      >
        <Icon name="thumbUp" size={18} /> Yes
      </button>
      <button
        type="button"
        aria-describedby={`rv-helpful-${id}`}
        aria-pressed={current === 'no'}
        disabled={current !== null}
        onClick={() => {
          void send('no');
        }}
      >
        <Icon name="thumbDown" size={18} /> No
      </button>
      <span className="cz-rv-helpful__msg" role="status">
        {msg}
      </span>
    </div>
  );
}

function ReviewCard({ r }: { r: ReviewView }) {
  return (
    <li className="cz-rv-item">
      <article className="cz-rv" aria-labelledby={`rv-${r.id}`}>
        <header className="cz-rv-head">
          {r.avatar ? (
            <CmsImage image={{ ...r.avatar, decorative: true }} width={56} height={56} sizes="56px" className="cz-rv-avatar" />
          ) : (
            <span className="cz-rv-avatar" style={{ background: r.avatarColor }} aria-hidden="true">
              {r.name.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="cz-rv-who">
            <h3 id={`rv-${r.id}`} tabIndex={-1}>
              {r.name}
            </h3>
            {r.country ? (
              <p>
                {r.flag ? <span aria-hidden="true">{r.flag} </span> : null}
                {r.country}
              </p>
            ) : null}
          </div>
          {r.ongoing ? <span className="cz-rv-badge">Ongoing collaboration</span> : null}
        </header>
        <div className="cz-rv-meta">
          <Stars value={r.rating} />
          <b aria-hidden="true">{r.rating}</b>
          <span aria-hidden="true">•</span>
          <time dateTime={r.date} title={r.dateFull}>
            {r.dateLabel}
          </time>
        </div>
        {r.projectTitle ? <p className="cz-rv-project">Project: {r.projectTitle}</p> : null}
        <p className="cz-rv-body">{r.body}</p>
        {r.priceRange || r.duration ? (
          <dl className="cz-rv-stats">
            {r.priceRange ? (
              <div>
                <dd>{r.priceRange}</dd>
                <dt>Price</dt>
              </div>
            ) : null}
            {r.duration ? (
              <div>
                <dd>{r.duration}</dd>
                <dt>Duration</dt>
              </div>
            ) : null}
          </dl>
        ) : null}
        {r.sourceUrl ? (
          <a className="cz-rv-source" href={r.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">
            View the original review{r.sourceLabel ? ` on ${r.sourceLabel}` : ''} <Icon name="ext" size={14} />
          </a>
        ) : null}
        {r.response ? (
          <details className="cz-rv-resp">
            <summary>
              <span className="cz-pfm-logo" aria-hidden="true">
                <Image src="/brand/mark-white.png" alt="" width={18} height={18} />
              </span>
              <b>{r.responseBy}’s response</b>
              <Icon name="down" size={20} className="cz-rv-resp__chev" />
            </summary>
            <p>{r.response}</p>
          </details>
        ) : null}
      </article>
      <Helpful id={r.id} />
    </li>
  );
}

export function ReviewList({ reviews, pageSize = 6 }: { reviews: ReviewView[]; pageSize?: number }) {
  const [shown, setShown] = useState(pageSize);
  const listRef = useRef<HTMLUListElement>(null);
  const more = () => {
    const first = shown;
    setShown(shown + pageSize);
    // Move focus to the first newly revealed review so keyboard and screen-reader users land on new content.
    requestAnimationFrame(() => {
      listRef.current?.querySelectorAll<HTMLElement>('.cz-rv')[first]?.querySelector<HTMLElement>('h3')?.focus();
    });
  };
  return (
    <>
      <ul className="cz-rv-list" ref={listRef}>
        {reviews.slice(0, shown).map((r) => (
          <ReviewCard key={r.id} r={r} />
        ))}
      </ul>
      {shown < reviews.length ? (
        <div className="cz-rv-more">
          <button type="button" className="cz-btn cz-btn--ghost" onClick={more}>
            Show more reviews ({reviews.length - shown})
          </button>
        </div>
      ) : null}
    </>
  );
}
