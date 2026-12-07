'use client';

import { loginInput, PASSWORD_MIN, resetConfirmInput, resetRequestInput } from '@cerfern/shared';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, api, hardNavigate } from '@/lib/admin/api';
import { safeNext } from '@/lib/admin/safe-next';
import { Icon } from '@/lib/icons';

function AuthFrame({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <main className="admin-auth auth-wrapper">
      <div className="adm-login-logo">
        <Image
          src="/brand/logo-white.png"
          alt="Cerfern"
          width={160}
          height={34}
          priority
          style={{ height: 34, width: 'auto', margin: '0 auto', display: 'block' }}
        />
      </div>
      <div className="auth-card">
        <div className="view active">
          <h1 className="auth-title">{title}</h1>
          {sub ? <span className="auth-sub">{sub}</span> : null}
          {children}
        </div>
      </div>
    </main>
  );
}

function Alert({ message }: { message: string }) {
  return message ? (
    <div className="auth-alert" role="alert">
      <Icon name="x" size={16} />
      <span>{message}</span>
    </div>
  ) : null;
}

export function LoginForm({ next }: { next: string | null }) {
  const [mode, setMode] = useState<'login' | 'totp' | 'forgot' | 'sent'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    firstRef.current?.focus();
  }, [mode]);

  const login = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr('');
    const p = loginInput.safeParse({ email: email.trim(), password, ...(mode === 'totp' ? { totp: totp.trim() } : {}) });
    if (!p.success) {
      setErr(
        mode === 'totp' ? 'Enter the 6-digit code or a recovery code (xxxxx-xxxxx).' : 'Enter your email address and password.',
      );
      return;
    }
    setBusy(true);
    try {
      const { data } = await api<{ mustChangePassword: boolean }>('/auth/login', { method: 'POST', body: p.data, retry: false });
      hardNavigate(data.mustChangePassword ? '/admin/account?forced=1' : safeNext(next));
    } catch (e2) {
      if (e2 instanceof ApiError && e2.code === 'TOTP_REQUIRED') {
        setMode('totp');
        setErr('');
      } else
        setErr(
          e2 instanceof ApiError
            ? e2.code === 'RATE_LIMITED'
              ? 'Too many attempts. Please wait a few minutes and try again.'
              : e2.message
            : 'Network error - check your connection.',
        );
    } finally {
      setBusy(false);
    }
  };
  const forgot = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const p = resetRequestInput.safeParse({ email: email.trim() });
    if (!p.success) {
      setErr('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      await api('/auth/password-reset/request', { method: 'POST', body: p.data, retry: false });
      setMode('sent');
    } catch (e2) {
      setErr(
        e2 instanceof ApiError && e2.code === 'RATE_LIMITED'
          ? 'Too many requests. Please try again later.'
          : 'Could not send the email. Try again shortly.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'sent') {
    return (
      <AuthFrame
        title="Check your email"
        sub="If an account exists for that address, we’ve sent a link to reset the password. It expires in 30 minutes."
      >
        <button
          type="button"
          className="btn-secondary btn-block"
          onClick={() => {
            setMode('login');
          }}
        >
          Back to sign in
        </button>
      </AuthFrame>
    );
  }
  if (mode === 'forgot') {
    return (
      <AuthFrame title="Reset your password" sub="We’ll email you a link to choose a new password.">
        <Alert message={err} />
        <form
          onSubmit={(e) => {
            void forgot(e);
          }}
          noValidate
        >
          <div className="field">
            <label htmlFor="fe">Email</label>
            <div className="input-wrap">
              <Icon name="mail" size={16} className="aic lead" />
              <input
                ref={firstRef}
                className="p-input"
                id="fe"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
                required
              />
            </div>
          </div>
          <button className="btn-primary btn-block admin-auth__submit" type="submit" disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
        <div className="auth-foot" style={{ marginTop: 14, textAlign: 'center' }}>
          <button
            type="button"
            className="link"
            onClick={() => {
              setErr('');
              setMode('login');
            }}
          >
            Back to sign in
          </button>
        </div>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      title={mode === 'totp' ? 'Two-step verification' : 'Sign in'}
      sub={
        mode === 'totp'
          ? 'Enter the code from your authenticator app, or one of your recovery codes.'
          : 'Manage your website content, leads and jobs.'
      }
    >
      <Alert message={err} />
      <form
        onSubmit={(e) => {
          void login(e);
        }}
        noValidate
      >
        {mode === 'login' ? (
          <>
            <div className="field">
              <label htmlFor="lu">Email</label>
              <div className="input-wrap">
                <Icon name="users" size={16} className="aic lead" />
                <input
                  ref={firstRef}
                  className="p-input"
                  id="lu"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                  }}
                  required
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="lp">Password</label>
              <div className="input-wrap has-eye">
                <Icon name="lock" size={16} className="aic lead" />
                <input
                  className="p-input"
                  id="lp"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                  }}
                  required
                />
                <button
                  type="button"
                  className="eye-btn"
                  aria-label={show ? 'Hide password' : 'Show password'}
                  aria-pressed={show}
                  onClick={() => {
                    setShow((s) => !s);
                  }}
                >
                  <Icon name={show ? 'eyeOff' : 'eye'} size={16} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="field">
            <label htmlFor="lt">Verification code</label>
            <div className="input-wrap">
              <Icon name="shield" size={16} className="aic lead" />
              <input
                ref={firstRef}
                className="p-input"
                id="lt"
                autoComplete="one-time-code"
                inputMode="text"
                maxLength={11}
                value={totp}
                onChange={(e) => {
                  setTotp(e.target.value);
                }}
                required
              />
            </div>
          </div>
        )}
        <button className="btn-primary btn-block admin-auth__submit" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : mode === 'totp' ? 'Verify' : 'Sign in'}
        </button>
      </form>
      <div className="auth-foot" style={{ marginTop: 14, textAlign: 'center', display: 'flex', justifyContent: 'space-between' }}>
        <Link className="link" href="/">
          ← Back to website
        </Link>
        {mode === 'login' ? (
          <button
            type="button"
            className="link"
            onClick={() => {
              setErr('');
              setMode('forgot');
            }}
          >
            Forgot password?
          </button>
        ) : (
          <button
            type="button"
            className="link"
            onClick={() => {
              setErr('');
              setTotp('');
              setMode('login');
            }}
          >
            Use a different account
          </button>
        )}
      </div>
    </AuthFrame>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Take the token out of the address bar immediately so it can't leak via history, screenshots or Referer.
    if (window.location.search) window.history.replaceState(null, '', '/admin/reset-password');
  }, []);
  const submit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr('');
    if (pw !== confirm) {
      setErr('The passwords don’t match.');
      return;
    }
    const p = resetConfirmInput.safeParse({ token, newPassword: pw });
    if (!p.success) {
      setErr(
        p.error.issues.find((i) => i.path[0] === 'newPassword')?.message ?? 'This reset link is invalid. Request a new one.',
      );
      return;
    }
    setBusy(true);
    try {
      await api('/auth/password-reset/confirm', { method: 'POST', body: p.data, retry: false });
      setDone(true);
    } catch (e2) {
      setErr(e2 instanceof ApiError ? (e2.fields.newPassword ?? e2.message) : 'Network error - check your connection.');
    } finally {
      setBusy(false);
    }
  };
  if (done) {
    return (
      <AuthFrame title="Password updated" sub="All other sessions were signed out. Sign in with your new password.">
        <Link className="btn-primary btn-block" href="/admin/login">
          Sign in
        </Link>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame title="Choose a new password" sub={`Use at least ${String(PASSWORD_MIN)} characters - a long passphrase is best.`}>
      <Alert message={err} />
      <form
        onSubmit={(e) => {
          void submit(e);
        }}
        noValidate
      >
        <div className="field">
          <label htmlFor="np">New password</label>
          <div className="input-wrap">
            <Icon name="lock" size={16} className="aic lead" />
            <input
              className="p-input"
              id="np"
              type="password"
              autoComplete="new-password"
              value={pw}
              onChange={(e) => {
                setPw(e.target.value);
              }}
              required
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="cp">Confirm new password</label>
          <div className="input-wrap">
            <Icon name="lock" size={16} className="aic lead" />
            <input
              className="p-input"
              id="cp"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
              }}
              required
            />
          </div>
        </div>
        <button className="btn-primary btn-block admin-auth__submit" type="submit" disabled={busy || !token}>
          {busy ? 'Saving…' : 'Set new password'}
        </button>
        {!token ? (
          <p className="afield__hint" style={{ marginTop: 10 }}>
            This page needs the link from your reset email.{' '}
            <Link className="link" href="/admin/login">
              Request a new link
            </Link>
            .
          </p>
        ) : null}
      </form>
    </AuthFrame>
  );
}
