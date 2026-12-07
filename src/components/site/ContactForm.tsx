'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useForm } from 'react-hook-form';
import { CALL_TIMES, leadSubmission } from '@cerfern/shared';
import type { z } from 'zod';
import { Icon } from '@/lib/icons';
import { Turnstile } from './Turnstile';

type Input = z.input<typeof leadSubmission>;
type Output = z.output<typeof leadSubmission>;

export function ContactForm({
  needs,
  timeNote,
  privacyHref,
  turnstileSiteKey,
}: {
  needs: string[];
  timeNote: string;
  privacyHref: string | null;
  turnstileSiteKey: string;
}) {
  const [done, setDone] = useState<string | null>(null);
  const [serverError, setServerError] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Input, unknown, Output>({
    resolver: zodResolver(leadSubmission),
    defaultValues: {
      name: '',
      email: '',
      company: '',
      need: '',
      preferredDate: '',
      preferredTime: '',
      project: '',
      website: '',
      turnstileToken: '',
    },
    mode: 'onTouched',
  });
  const onToken = useCallback(
    (t: string) => {
      setValue('turnstileToken', t);
    },
    [setValue],
  );

  const onSubmit = handleSubmit(async (data) => {
    setServerError('');
    const res = await fetch('/api/v1/public/leads', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
      credentials: 'same-origin',
    });
    if (res.ok) {
      setDone(data.name.split(' ')[0] ?? data.name);
      return;
    }
    const json = (await res.json().catch(() => null)) as { error?: { message?: string; fields?: Record<string, string> } } | null;
    for (const [k, v] of Object.entries(json?.error?.fields ?? {})) setError(k as keyof Input, { message: v });
    setServerError(
      res.status === 429
        ? 'You’ve sent a few messages already - please try again later or email us.'
        : (json?.error?.message ?? 'Something went wrong. Please try again.'),
    );
    setResetKey((k) => k + 1);
  });

  if (done) {
    return (
      <div className="cz-form" role="status" aria-live="polite">
        <div className="cz-success">
          <Icon name="check" /> Thanks, {done}! Your message is with our founders - we’ll reply within 24 hours.
        </div>
      </div>
    );
  }
  const err = (k: keyof Input) =>
    errors[k]?.message ? (
      <span className="cz-field-error" id={`lead-${k}-err`}>
        {errors[k].message}
      </span>
    ) : null;
  const aria = (k: keyof Input) => ({
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `lead-${k}-err` : undefined,
  });

  return (
    <form
      className="cz-form"
      onSubmit={(e) => {
        void onSubmit(e);
      }}
      noValidate
      aria-describedby={serverError ? 'lead-server-err' : undefined}
    >
      <div>
        <label htmlFor="lead-name">
          Your name <i>*</i>
        </label>
        <input
          id="lead-name"
          autoComplete="name"
          placeholder="Enter your name"
          {...register('name')}
          {...aria('name')}
          className={errors.name ? 'err' : ''}
        />
        {err('name')}
      </div>
      <div>
        <label htmlFor="lead-email">
          Work email <i>*</i>
        </label>
        <input
          id="lead-email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          {...register('email')}
          {...aria('email')}
          className={errors.email ? 'err' : ''}
        />
        {err('email')}
      </div>
      <div>
        <label htmlFor="lead-company">Company</label>
        <input id="lead-company" autoComplete="organization" placeholder="Enter your company name" {...register('company')} />
      </div>
      <div>
        <label htmlFor="lead-need">
          What you need <i>*</i>
        </label>
        <select id="lead-need" {...register('need')} {...aria('need')} className={errors.need ? 'err' : ''}>
          <option value="">Select…</option>
          {needs.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        {err('need')}
      </div>
      <fieldset className="full" style={{ border: 0, padding: 0, margin: 0, display: 'contents' }}>
        <legend className="full" style={{ font: '600 15px/1 var(--cz-body)', color: 'var(--cz-brand)', gridColumn: '1/-1' }}>
          Preferred time for the call <small>(optional)</small>
        </legend>
        <div>
          <label htmlFor="lead-date">Date</label>
          <input id="lead-date" type="date" {...register('preferredDate')} {...aria('preferredDate')} />
          {err('preferredDate')}
        </div>
        <div>
          <label htmlFor="lead-time">Time</label>
          <select id="lead-time" {...register('preferredTime')}>
            <option value="">Select a time</option>
            {CALL_TIMES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
      <small className="full">{timeNote}</small>
      <div className="full">
        <label htmlFor="lead-project">
          What are you building? <i>*</i>
        </label>
        <textarea
          id="lead-project"
          placeholder="Briefly describe your project goals and requirements"
          {...register('project')}
          {...aria('project')}
          className={errors.project ? 'err' : ''}
        />
        {err('project')}
      </div>
      <input className="cz-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" {...register('website')} />
      <div className="full">
        <label className="cz-consent">
          <input type="checkbox" {...register('consent')} {...aria('consent')} />
          <span>
            I agree to the{' '}
            {privacyHref ? (
              <Link className="cz-link" href={privacyHref} target="_blank">
                privacy policy
              </Link>
            ) : (
              'privacy policy'
            )}{' '}
            and to being contacted about this enquiry. <i>*</i>
          </span>
        </label>
        {err('consent')}
      </div>
      <div className="full">
        <Turnstile siteKey={turnstileSiteKey} onToken={onToken} resetKey={resetKey} />
        {err('turnstileToken')}
      </div>
      {serverError ? (
        <p className="full cz-field-error" id="lead-server-err" role="alert">
          {serverError}
        </p>
      ) : null}
      <div className="full">
        <button className="cz-btn cz-btn--lg" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Send message'}
        </button>
        <p style={{ marginTop: 14, fontSize: 14 }}>
          We reply within 24 hours to confirm a time. We don’t add you to any mailing list.
        </p>
      </div>
    </form>
  );
}
