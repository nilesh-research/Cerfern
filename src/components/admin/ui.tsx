'use client';

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/lib/icons';

/* ---------- Skeleton ---------- */
export function Skeleton({
  w = '100%',
  h = 14,
  r = 6,
  style,
}: {
  w?: number | string;
  h?: number | string;
  r?: number;
  style?: React.CSSProperties;
}) {
  return (
    <span
      className="skel"
      aria-hidden="true"
      style={{ width: w, height: h, borderRadius: r, display: 'inline-block', ...style }}
    />
  );
}
export function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="cz-sr-only adm-sr">{label}</span>
      {children}
    </div>
  );
}

/* ---------- Toasts ---------- */
interface ToastMsg {
  id: number;
  text: string;
  icon: string;
  tone: 'ok' | 'error';
}
const ToastCtx = createContext<(text: string, opts?: { icon?: string; tone?: 'ok' | 'error' }) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((text: string, opts: { icon?: string; tone?: 'ok' | 'error' } = {}) => {
    clearTimeout(timer.current);
    setMsg({ id: Date.now(), text, icon: opts.icon ?? (opts.tone === 'error' ? 'x' : 'check'), tone: opts.tone ?? 'ok' });
    timer.current = setTimeout(
      () => {
        setMsg(null);
      },
      opts.tone === 'error' ? 5000 : 2600,
    );
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div
        className={`toast ${msg ? 'show' : ''}`}
        role={msg?.tone === 'error' ? 'alert' : 'status'}
        aria-live={msg?.tone === 'error' ? 'assertive' : 'polite'}
      >
        {msg ? (
          <>
            <Icon name={msg.icon} size={16} />
            <span>{msg.text}</span>
          </>
        ) : null}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Dialog with focus trap ---------- */
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
export function Dialog({
  title,
  onClose,
  children,
  footer,
  width = 640,
  labelledBy,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key !== 'Tab' || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const a = items[0];
      const z = items[items.length - 1];
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z?.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a?.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = '';
      prev?.focus();
    };
  }, [onClose]);
  return createPortal(
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- backdrop click is a mouse-only shortcut; keyboard users close with Escape
    <div
      className="backdrop backdrop--center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? id}
        style={{ maxWidth: width }}
      >
        <div className="modal__head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Close dialog">
            <Icon name="x" size={17} />
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Confirm ---------- */
interface ConfirmReq {
  message: string;
  label: string;
  resolve: (ok: boolean) => void;
}
const ConfirmCtx = createContext<(message: string, label?: string) => Promise<boolean>>(() => Promise.resolve(false));
export const useConfirm = () => useContext(ConfirmCtx);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<ConfirmReq | null>(null);
  const ask = useCallback(
    (message: string, label = 'Delete') =>
      new Promise<boolean>((resolve) => {
        setReq({ message, label, resolve });
      }),
    [],
  );
  const close = (ok: boolean) => {
    req?.resolve(ok);
    setReq(null);
  };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      {req ? (
        <Dialog
          title="Are you sure?"
          width={440}
          onClose={() => {
            close(false);
          }}
          footer={
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  close(false);
                }}
                data-autofocus
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary btn-critical"
                onClick={() => {
                  close(true);
                }}
              >
                {req.label}
              </button>
            </>
          }
        >
          <p>{req.message}</p>
        </Dialog>
      ) : null}
    </ConfirmCtx.Provider>
  );
}

/* ---------- Status badge ---------- */
const TONES: Record<string, string> = {
  new: 'info',
  contacted: 'caution',
  qualified: 'warning',
  won: 'success',
  lost: 'critical',
  reviewing: 'caution',
  interview: 'warning',
  offer: 'success',
  hired: 'success',
  rejected: 'critical',
  withdrawn: 'neutral',
  open: 'success',
  closed: 'neutral',
  draft: 'caution',
  admin: 'info',
  editor: 'neutral',
  sent: 'info',
  paid: 'success',
  overdue: 'critical',
  cancelled: 'neutral',
  accepted: 'success',
  declined: 'critical',
  expired: 'neutral',
};
export function Badge({ value }: { value: string }) {
  return <span className={`badge badge-${TONES[value] ?? 'neutral'}`}>{value}</span>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="empty" role="alert">
      <Icon name="help" size={30} className="empty__icon aic" />
      <b>Couldn’t load this</b>
      <p>{message}</p>
      <div className="cta">
        <button type="button" className="btn-secondary" onClick={onRetry}>
          <Icon name="refresh" size={15} /> Try again
        </button>
      </div>
    </div>
  );
}
export function EmptyState({ icon, title, text, action }: { icon: string; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={30} className="empty__icon aic" />
      <b>{title}</b>
      <p>{text}</p>
      {action ? <div className="cta">{action}</div> : null}
    </div>
  );
}

export function PageHead({
  title,
  icon,
  desc,
  actions,
  crumbs,
}: {
  title: string;
  icon: string;
  desc?: ReactNode;
  actions?: ReactNode;
  crumbs?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div className="page-head__row">
        <div className="page-head__titles">
          {crumbs}
          <h1 className="ph-title">
            <Icon name={icon} size={22} className="ph-icon aic" />
            <span className="ph-text">{title}</span>
          </h1>
          {desc ? <p className="page-desc">{desc}</p> : null}
        </div>
        {actions ? <div className="page-actions">{actions}</div> : null}
      </div>
    </div>
  );
}
