'use client';

import Link from 'next/link';
import { useCallback, useRef, useState, type DragEvent, type SyntheticEvent } from 'react';
import { applicationSubmission, CV_ALLOWED_EXT, CV_MAX_BYTES_DEFAULT } from '@cerfern/shared';
import { Icon } from '@/lib/icons';
import { Turnstile } from './Turnstile';

type Errors = Partial<
  Record<'name' | 'email' | 'phone' | 'linkedin' | 'portfolio' | 'message' | 'consent' | 'cv' | 'turnstileToken', string>
>;

function checkFile(f: File | null): string | undefined {
  if (!f) return 'Please attach your CV';
  const ext = f.name.toLowerCase().split('.').pop() ?? '';
  if (!(CV_ALLOWED_EXT as readonly string[]).includes(ext)) return 'Please upload a PDF, DOC or DOCX file';
  if (f.size > CV_MAX_BYTES_DEFAULT) return 'That file is over 2 MB - please upload a smaller file';
  return undefined;
}

interface ApiErr {
  error?: { message?: string; fields?: Errors };
}
function parseError(text: string): ApiErr | null {
  try {
    return JSON.parse(text) as ApiErr;
  } catch {
    return null;
  }
}

/** Job application with drag & drop CV, inline errors, upload progress and a success state. */
export function ApplyForm({
  jobId,
  privacyHref,
  turnstileSiteKey,
}: {
  jobId: string;
  privacyHref: string | null;
  turnstileSiteKey: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const onToken = useCallback((t: string) => {
    setToken(t);
  }, []);

  const pick = (f: File | null) => {
    setFile(f);
    setErrors((e) => ({ ...e, cv: f ? checkFile(f) : undefined }));
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    pick(e.dataTransfer.files[0] ?? null);
  };

  const submit = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError('');
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => {
      const v = fd.get(k);
      return typeof v === 'string' ? v : '';
    };
    const fields = {
      jobId,
      name: s('name'),
      email: s('email'),
      phone: s('phone'),
      linkedin: s('linkedin'),
      portfolio: s('portfolio'),
      message: s('message'),
      consent: fd.get('consent') === 'on' ? 'true' : 'false',
      website: s('website'),
      turnstileToken: token,
    };
    const parsed = applicationSubmission.safeParse(fields);
    const next: Errors = {};
    if (!parsed.success) for (const i of parsed.error.issues) next[i.path[0] as keyof Errors] ??= i.message;
    const fileErr = checkFile(file);
    if (fileErr) next.cv = fileErr;
    setErrors(next);
    if (Object.keys(next).length || !file) {
      const first = Object.keys(next)[0];
      if (first) document.getElementById(`apply-${first}`)?.focus();
      return;
    }
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    body.append('cv', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/v1/public/applications');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) setProgress(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onload = () => {
      setProgress(null);
      if (xhr.status >= 200 && xhr.status < 300) {
        setDone(true);
        return;
      }
      const json = parseError(xhr.responseText);
      setErrors((x) => ({ ...x, ...(json?.error?.fields ?? {}) }));
      setServerError(
        xhr.status === 429
          ? 'Too many attempts - please try again later.'
          : (json?.error?.message ?? 'Upload failed. Please try again.'),
      );
      setResetKey((k) => k + 1);
    };
    xhr.onerror = () => {
      setProgress(null);
      setServerError('Network error - please check your connection and try again.');
    };
    setProgress(0);
    xhr.send(body);
  };

  if (done)
    return (
      <div className="cz-success" role="status" style={{ marginTop: 20 }}>
        <Icon name="check" /> Application received - thank you! Our team will be in touch.
      </div>
    );
  const err = (k: keyof Errors) =>
    errors[k] ? (
      <span className="cz-field-error" id={`apply-${k}-err`}>
        {errors[k]}
      </span>
    ) : null;
  const a = (k: keyof Errors) => ({
    id: `apply-${k}`,
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `apply-${k}-err` : undefined,
    className: errors[k] ? 'err' : '',
  });

  return (
    <form className="cz-form" onSubmit={submit} noValidate style={{ marginTop: 20 }}>
      <p className="full" style={{ margin: 0 }}>
        Fields marked <i style={{ color: 'var(--cz-coral)', fontStyle: 'normal' }}>*</i> are required.
      </p>
      <div>
        <label htmlFor="apply-name">
          Full name <i>*</i>
        </label>
        <input name="name" autoComplete="name" required {...a('name')} />
        {err('name')}
      </div>
      <div>
        <label htmlFor="apply-email">
          Email <i>*</i>
        </label>
        <input name="email" type="email" autoComplete="email" required {...a('email')} />
        {err('email')}
      </div>
      <div>
        <label htmlFor="apply-phone">Phone</label>
        <input name="phone" type="tel" autoComplete="tel" {...a('phone')} />
        {err('phone')}
      </div>
      <div>
        <label htmlFor="apply-linkedin">LinkedIn profile</label>
        <input name="linkedin" type="url" placeholder="https://linkedin.com/in/…" {...a('linkedin')} />
        {err('linkedin')}
      </div>
      <div className="full">
        <label htmlFor="apply-portfolio">Portfolio / website / GitHub</label>
        <input name="portfolio" type="url" placeholder="https://" {...a('portfolio')} />
        {err('portfolio')}
      </div>
      <div className="full">
        <label htmlFor="apply-cv">
          CV / résumé <i>*</i>
        </label>
        <div
          className={`cz-file ${file ? 'has-file' : ''} ${drag ? 'is-drag' : ''} ${errors.cv ? 'err' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => {
            setDrag(false);
          }}
          onDrop={onDrop}
        >
          <input
            ref={inputRef}
            id="apply-cv"
            type="file"
            name="cv"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            aria-invalid={errors.cv ? true : undefined}
            aria-describedby={errors.cv ? 'apply-cv-err' : 'apply-cv-hint'}
            onChange={(e) => {
              pick(e.target.files?.[0] ?? null);
            }}
          />
          <span className="cz-file__ico" aria-hidden="true">
            <Icon name="upload" size={22} />
          </span>
          <span className="cz-file__txt" id="apply-cv-hint">
            {file ? (
              <>
                <b>{file.name}</b>
                <small>{(file.size / 1024 / 1024).toFixed(2)} MB · click or drop to change</small>
              </>
            ) : (
              <>
                <b>Upload or drop your CV</b>
                <small>PDF, DOC or DOCX · max 2 MB</small>
              </>
            )}
          </span>
        </div>
        {err('cv')}
      </div>
      <div className="full">
        <label htmlFor="apply-message">Cover note</label>
        <textarea name="message" placeholder="Tell us a little about yourself and why this role fits you" {...a('message')} />
        {err('message')}
      </div>
      <input className="cz-hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <div className="full">
        <label className="cz-consent">
          <input type="checkbox" name="consent" {...a('consent')} />
          <span>
            I agree to the{' '}
            {privacyHref ? (
              <Link className="cz-link" href={privacyHref} target="_blank">
                Recruitment Privacy Notice
              </Link>
            ) : (
              'Recruitment Privacy Notice'
            )}
            . <i>*</i>
          </span>
        </label>
        {err('consent')}
      </div>
      <div className="full">
        <Turnstile siteKey={turnstileSiteKey} onToken={onToken} resetKey={resetKey} />
        {err('turnstileToken')}
      </div>
      {serverError ? (
        <p className="full cz-field-error" role="alert">
          {serverError}
        </p>
      ) : null}
      <div className="full">
        <button className="cz-btn cz-btn--lg" type="submit" disabled={progress !== null} aria-busy={progress !== null}>
          {progress !== null ? `Uploading… ${String(progress)}%` : 'Submit application'}
        </button>
        {progress !== null ? (
          <div
            className="cz-progress"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Upload progress"
          >
            <i style={{ width: `${String(progress)}%` }} />
          </div>
        ) : null}
      </div>
    </form>
  );
}
