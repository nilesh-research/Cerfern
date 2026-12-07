'use client';

import { changePasswordInput, PASSWORD_MIN, totpVerifyInput } from '@cerfern/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from '@/lib/navigation';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { ApiError, api, get, hardNavigate, send } from '@/lib/admin/api';
import { fmtDate, qk, useMe } from '@/lib/admin/hooks';
import { Icon } from '@/lib/icons';
import { Dialog, ErrorState, PageHead, Skeleton, useConfirm, useToast } from './ui';

interface SessionRow {
  id: string;
  userAgent: string;
  lastUsedAt: string;
  createdAt: string;
  current: boolean;
}

function describeAgent(ua: string): string {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS X/.test(ua)
      ? 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Unknown OS';
  return `${browser} on ${os}`;
}

function PasswordPanel({ forced }: { forced: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const parsed = changePasswordInput.safeParse({ currentPassword: v.currentPassword, newPassword: v.newPassword });
    if (!parsed.success) for (const i of parsed.error.issues) errs[String(i.path[0])] ??= i.message;
    if (v.newPassword !== v.confirm) errs.confirm = 'The passwords don’t match';
    setErrors(errs);
    if (Object.keys(errs).length || !parsed.success) return;
    setBusy(true);
    try {
      await api('/auth/password', { method: 'POST', body: parsed.data });
      setV({ currentPassword: '', newPassword: '', confirm: '' });
      await qc.invalidateQueries({ queryKey: qk.me });
      toast('Password changed - other sessions were signed out');
      if (forced) hardNavigate('/admin');
    } catch (err) {
      if (err instanceof ApiError) setErrors({ ...err.fields, ...(Object.keys(err.fields).length ? {} : { form: err.message }) });
      else setErrors({ form: 'Something went wrong' });
    } finally {
      setBusy(false);
    }
  };
  const field = (k: 'currentPassword' | 'newPassword' | 'confirm', label: string, auto: string, hint?: string) => (
    <div className="afield">
      <label htmlFor={`pw-${k}`}>{label}</label>
      <input
        id={`pw-${k}`}
        type="password"
        autoComplete={auto}
        value={v[k]}
        onChange={(e) => {
          setV({ ...v, [k]: e.target.value });
        }}
        aria-invalid={errors[k] ? true : undefined}
        aria-describedby={errors[k] ? `pw-${k}-err` : hint ? `pw-${k}-hint` : undefined}
      />
      {hint ? (
        <p className="afield__hint" id={`pw-${k}-hint`}>
          {hint}
        </p>
      ) : null}
      {errors[k] ? (
        <p className="afield__error" id={`pw-${k}-err`} role="alert">
          {errors[k]}
        </p>
      ) : null}
    </div>
  );
  return (
    <section className="panel" aria-labelledby="pw-title">
      <h2 className="adm-sec-title" id="pw-title">
        <Icon name="lock" size={16} /> Change password
      </h2>
      <form
        onSubmit={(e) => {
          void submit(e);
        }}
        noValidate
      >
        {errors.form ? (
          <div className="notice notice--critical" role="alert">
            <span>{errors.form}</span>
          </div>
        ) : null}
        {field('currentPassword', 'Current password', 'current-password')}
        {field(
          'newPassword',
          'New password',
          'new-password',
          `At least ${String(PASSWORD_MIN)} characters. A long passphrase is best; passwords found in known data breaches are rejected.`,
        )}
        {field('confirm', 'Confirm new password', 'new-password')}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </section>
  );
}

function TwoFactorPanel() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [disableOpen, setDisableOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!setup) return;
    // QR is generated locally in the browser - the secret never leaves this page.
    void QRCode.toDataURL(setup.uri, { margin: 1, width: 200 }).then(setQr);
  }, [setup]);

  const begin = async () => {
    setErr('');
    try {
      setSetup((await api<{ secret: string; uri: string }>('/auth/2fa/setup', { method: 'POST' })).data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not start setup');
    }
  };
  const enable = async () => {
    const p = totpVerifyInput.safeParse({ code: code.trim() });
    if (!p.success) {
      setErr(p.error.issues[0]?.message ?? 'Enter the 6-digit code');
      return;
    }
    setBusy(true);
    try {
      const { data } = await api<{ recoveryCodes: string[] }>('/auth/2fa/enable', { method: 'POST', body: p.data });
      setCodes(data.recoveryCodes);
      setSetup(null);
      setCode('');
      await qc.invalidateQueries({ queryKey: qk.me });
      toast('Two-factor authentication is on');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'That code is not valid');
    } finally {
      setBusy(false);
    }
  };
  const disable = async () => {
    setBusy(true);
    try {
      await send('POST', '/auth/2fa/disable', { password });
      setDisableOpen(false);
      setPassword('');
      await qc.invalidateQueries({ queryKey: qk.me });
      toast('Two-factor authentication is off');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not turn it off');
    } finally {
      setBusy(false);
    }
  };
  const downloadCodes = () => {
    if (!codes) return;
    const url = URL.createObjectURL(
      new Blob([`Cerfern admin recovery codes (${me.data?.email ?? ''})\nEach code works once.\n\n${codes.join('\n')}\n`], {
        type: 'text/plain',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cerfern-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="panel" aria-labelledby="tfa-title">
      <h2 className="adm-sec-title" id="tfa-title">
        <Icon name="shield" size={16} /> Two-factor authentication
      </h2>
      {!me.data ? (
        <Skeleton h={40} />
      ) : me.data.totpEnabled ? (
        <>
          <p style={{ marginBottom: 10 }}>
            <span className="badge badge-success">On</span> Sign-ins need a code from your authenticator app.
          </p>
          <button
            type="button"
            className="btn-secondary btn-danger"
            onClick={() => {
              setErr('');
              setDisableOpen(true);
            }}
          >
            Turn off
          </button>
        </>
      ) : setup ? (
        <>
          <ol className="muted" style={{ paddingLeft: 18, marginBottom: 10 }}>
            <li>Scan this code with an authenticator app (1Password, Google Authenticator, Authy…).</li>
            <li>Enter the 6-digit code it shows.</li>
          </ol>
          {qr ? (
            <img
              src={qr}
              alt="QR code for your authenticator app"
              width={200}
              height={200}
              style={{ borderRadius: 8, background: '#fff' }}
            />
          ) : (
            <Skeleton w={200} h={200} />
          )}
          <p className="muted small" style={{ margin: '8px 0' }}>
            Can’t scan? Enter this key manually: <code style={{ wordBreak: 'break-all' }}>{setup.secret}</code>
          </p>
          <div className="afield" style={{ maxWidth: 220 }}>
            <label htmlFor="tfa-code">6-digit code</label>
            <input
              id="tfa-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, ''));
              }}
            />
          </div>
          {err ? (
            <p className="afield__error" role="alert">
              {err}
            </p>
          ) : null}
          <div className="button-row">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSetup(null);
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => {
                void enable();
              }}
            >
              Verify &amp; turn on
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted" style={{ marginBottom: 10 }}>
            Add a second step to sign-in with an authenticator app. Strongly recommended for administrators.
          </p>
          {err ? (
            <p className="afield__error" role="alert">
              {err}
            </p>
          ) : null}
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              void begin();
            }}
          >
            Set up two-factor
          </button>
        </>
      )}
      {codes ? (
        <Dialog
          title="Save your recovery codes"
          onClose={() => {
            setCodes(null);
          }}
          footer={
            <>
              <button type="button" className="btn-secondary" onClick={downloadCodes}>
                <Icon name="download" size={15} /> Download
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setCodes(null);
                }}
              >
                I’ve saved them
              </button>
            </>
          }
        >
          <p style={{ marginBottom: 10 }}>
            If you lose your phone, each of these codes lets you sign in once. They won’t be shown again - store them somewhere
            safe.
          </p>
          <div className="adm-codes" aria-label="Recovery codes">
            {codes.map((c) => (
              <code key={c}>{c}</code>
            ))}
          </div>
        </Dialog>
      ) : null}
      {disableOpen ? (
        <Dialog
          title="Turn off two-factor?"
          width={440}
          onClose={() => {
            setDisableOpen(false);
          }}
          footer={
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setDisableOpen(false);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary btn-critical"
                disabled={busy || !password}
                onClick={() => {
                  void disable();
                }}
              >
                Turn off
              </button>
            </>
          }
        >
          <div className="afield">
            <label htmlFor="tfa-pw">Confirm with your password</label>
            <input
              id="tfa-pw"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
              data-autofocus
            />
          </div>
          {err ? (
            <p className="afield__error" role="alert">
              {err}
            </p>
          ) : null}
        </Dialog>
      ) : null}
    </section>
  );
}

function SessionsPanel() {
  const toast = useToast();
  const confirm = useConfirm();
  const s = useQuery({
    queryKey: ['sessions'],
    queryFn: async ({ signal }) => (await get<SessionRow[]>('/auth/sessions', signal)).data,
  });
  const revoke = async (id: string) => {
    try {
      await send('DELETE', `/auth/sessions/${id}`);
      toast('Session signed out');
      void s.refetch();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Failed', { tone: 'error' });
    }
  };
  const all = async () => {
    if (!(await confirm('Sign out everywhere, including this browser?', 'Sign out everywhere'))) return;
    await send('POST', '/auth/logout-all').catch(() => undefined);
    hardNavigate('/admin/login');
  };
  return (
    <section className="panel" aria-labelledby="ses-title">
      <h2 className="adm-sec-title" id="ses-title">
        <Icon name="globe" size={16} /> Active sessions
      </h2>
      {s.isError ? (
        <ErrorState
          message={s.error.message}
          onRetry={() => {
            void s.refetch();
          }}
        />
      ) : !s.data ? (
        <Skeleton h={80} />
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 10px' }}>
          {s.data.map((x) => (
            <li key={x.id} className="kv">
              <span>
                <strong>{describeAgent(x.userAgent)}</strong>
                {x.current ? (
                  <span className="badge badge-info" style={{ marginLeft: 6 }}>
                    This browser
                  </span>
                ) : null}
                <span className="muted small" style={{ display: 'block' }}>
                  Last active {fmtDate(x.lastUsedAt, true)}
                </span>
              </span>
              {x.current ? null : (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    void revoke(x.id);
                  }}
                >
                  Sign out
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="btn-secondary btn-danger"
        onClick={() => {
          void all();
        }}
      >
        <Icon name="logout" size={15} /> Sign out everywhere
      </button>
    </section>
  );
}

export function AccountView() {
  const params = useSearchParams();
  const me = useMe();
  const forced = params.get('forced') === '1' || me.data?.mustChangePassword === true;
  return (
    <>
      <PageHead
        title="Account & security"
        icon="key"
        desc={
          me.data ? `${me.data.name} · ${me.data.email} · ${me.data.role === 'admin' ? 'Administrator' : 'Editor'}` : undefined
        }
      />
      {forced ? (
        <div className="notice notice--caution" role="alert" style={{ marginBottom: 12 }}>
          <Icon name="lock" size={16} />
          <span>
            <b>Choose a new password to continue.</b> Your account was set up with a temporary password.
          </span>
        </div>
      ) : null}
      <div className="grid-2">
        <PasswordPanel forced={forced} />
        <div className="stack">
          <TwoFactorPanel />
          <SessionsPanel />
        </div>
      </div>
    </>
  );
}
