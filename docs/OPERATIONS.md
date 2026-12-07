# Operations

## Topology

One Vercel project serves everything (site, admin, API); everything else is a managed service:

| Component | Hosting                                                    | Notes                                                                                           |
| --------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| App       | Vercel (Next.js preset, Node.js 22 functions)              | Health: `GET /api/v1/healthz` (process), `GET /api/v1/readyz` (database)                        |
| MongoDB   | MongoDB Atlas (free M0 to start; M10+ for backups / scale) | Holds content, users, submissions, audit **and uploaded files** (GridFS)                        |
| Email     | Resend (`RESEND_API_KEY`) or any SMTP relay                | Optional. SPF, DKIM and DMARC for the sending domain                                            |
| Bot check | Cloudflare Turnstile                                       | Optional but recommended for the public forms                                                   |
| Files     | GridFS in MongoDB (default) or Cloudflare R2 / AWS S3      | Switch with `STORAGE_DRIVER=s3` + `S3_*` when media volume grows (Atlas M0 has 512 MB in total) |

Put the Atlas cluster and the Vercel function region close together (for Australia: Atlas on AWS `ap-southeast-2` Sydney and
Vercel _Settings → Functions → Region_ `syd1`). The step-by-step first deployment is in [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md).

## Configuration

All configuration is environment variables (Vercel _Settings → Environment Variables_), validated on first use; a
misconfigured deployment answers `503` and logs the list of problems. See `.env.example` for every variable with comments.

Required: `MONGODB_URI` and `APP_SECRET` (32+ random characters, `openssl rand -base64 48`). Everything else has a default
(`src/server/config/platform.ts`):

| Setting                                                                            | Default on Vercel                                                                                   |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `SITE_URL` / `WEB_ORIGIN`                                                          | Production: `VERCEL_PROJECT_PRODUCTION_URL` (your custom domain once added); previews: `VERCEL_URL` |
| `ACCESS_TOKEN_SECRET`, `FIELD_ENCRYPTION_KEY`, `IP_HASH_SALT`, `REVALIDATE_SECRET` | Derived from `APP_SECRET` with HKDF-SHA256, one purpose each. Set any of them to override           |
| `STORAGE_DRIVER`                                                                   | `gridfs` (`s3` when `S3_MEDIA_BUCKET` and `S3_ACCESS_KEY_ID` are set)                               |
| `MAIL_PROVIDER`                                                                    | `resend` with `RESEND_API_KEY`, `smtp` with `SMTP_HOST`, otherwise `none` (email off)               |
| `MAIL_TEAM_TO`                                                                     | `ADMIN_EMAIL`                                                                                       |
| `TURNSTILE_REQUIRED`                                                               | `true` when `TURNSTILE_SECRET_KEY` is set                                                           |
| `TRUST_PROXY`, `MONGODB_MAX_POOL`, `COOKIE_SECURE`                                 | `1`, `5`, `true`                                                                                    |

Preview deployments use the same variables as production unless you scope them: give previews their own `MONGODB_URI`
(another Atlas database) so testing never touches live data. With Vercel Deployment Protection on previews, enable
_Protection Bypass for Automation_ so server-to-self requests (cache revalidation, CMS redirects) can pass.

## First deployment

See [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md). In short: push this folder to a Git repository, import it in Vercel, set
`MONGODB_URI`, `APP_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (and ideally `CRON_SECRET`), deploy. The build creates indexes,
starter content and the first admin; sign in at `/admin`, change the temporary password, enable 2FA, then remove
`ADMIN_PASSWORD` from Vercel. Replace placeholders and review legal pages (README → Placeholders), then un-hide Careers when
roles are open.

## Upgrades

Push to the production branch: Vercel builds, `vercel-build` applies new migrations (idempotent) before `next build`, and the
new deployment goes live atomically. Roll back instantly with _Deployments → … → Instant Rollback_ (migrations are additive, so an
older build keeps working). Content caches revalidate automatically.

## Backups and restore

- **MongoDB** is the source of truth (content, users, submissions, audit). Use Atlas continuous backups, or nightly
  `mongodump --uri "$MONGODB_URI" --gzip --archive=cerfern-$(date +%F).gz` to encrypted, access-controlled storage with 30-day
  retention. Test a restore quarterly: `mongorestore --gzip --archive=… --nsInclude='cerfern.*'` into a scratch database.
- **Uploaded files** are in the same database (GridFS collections `media.*` and `private.*`), so database backups include them.
  With `STORAGE_DRIVER=s3`, enable bucket versioning (media) and lifecycle rules. CVs follow the same retention as applications
  and are deleted by the purge job either way.
- **Invoices & quotations** are financial records: they are only in the database backups (not in the admin JSON export) and
  are not removed by data-subject erase. Keep them for as long as your tax rules require.
- The admin's _Backup & data requests → Export JSON_ is a **content** backup (pages, lists, settings) for moving content between
  environments. It deliberately excludes personal data and users; it is not a disaster-recovery backup.

## Scheduled jobs

| Job               | Schedule                                                       | What                                                                                          |
| ----------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Daily maintenance | Vercel Cron `17 3 * * *` UTC → `/api/cron/daily` (vercel.json) | Retention purge: deletes applications (and CVs) past `retainUntil`; then retries queued email |
| Email delivery    | Right after each email is queued                               | Sends immediately (kept alive with `waitUntil`); failures back off and are retried daily      |
| TTL indexes       | MongoDB                                                        | Sessions, reset tokens, rate-limit counters, audit (12 months), sent mail (30 days)           |

Vercel signs cron calls with `CRON_SECRET`; without it the cron route refuses them and a fallback takes over (the first API
request more than a day after the last run performs it). On the Pro plan you can add `{ "path": "/api/cron/outbox",
"schedule": "*/10 * * * *" }` to `vercel.json` for faster email retries. Run a job by hand with
`curl -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron/daily`.

Leads have no automatic expiry; review and delete stale leads periodically or add a retention rule (see DECISIONS).

## Key and credential rotation

| Secret               | How to rotate                                                                                                                                                                                                                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_SECRET`         | Set the new value and put the old one in `PREVIOUS_APP_SECRETS`, then redeploy. Two-factor codes keep working and each admin's secret moves to the new key at their next sign-in. Remove the old value afterwards. Without `PREVIOUS_APP_SECRETS`, admins with 2FA must sign in with a recovery code and re-enrol |
| One derived key      | Set it explicitly (e.g. `IP_HASH_SALT`) to rotate just that key; explicit values always win over derived ones                                                                                                                                                                                                     |
| `CRON_SECRET`        | Change in Vercel and redeploy                                                                                                                                                                                                                                                                                     |
| Database / S3 / mail | Create new credentials, update the variables, redeploy, then revoke the old ones                                                                                                                                                                                                                                  |
| Admin passwords      | _Forgot password_ on the sign-in page (needs email), or `ADMIN_RESET=true` + `ADMIN_EMAIL` + `ADMIN_PASSWORD` in Vercel and redeploy (also turns 2FA off; see DEPLOY-VERCEL), or locally `pnpm admin:create -- --reset [--disable-2fa]`                                                                           |

## Monitoring

- Logs are JSON (pino) on stdout with `requestId` (also returned as `x-request-id`), visible in Vercel _Logs_ (add a log drain
  for retention); alert on 5xx rate, `auth.locked`, `auth.refresh_reuse` and `privacy.erase` audit events.
- Uptime checks on `/api/v1/readyz` and `/`. Vercel Speed Insights or your analytics for Core Web Vitals.

## Incident runbook (short)

1. **Suspected account compromise** - Users → open the user → _Sign out all their sessions_, disable the account, reset the
   password with `pnpm admin:create -- --reset` (see the rotation table), review the Audit log for the account's actions.
2. **Leaked secret** - rotate per the table above; for `ACCESS_TOKEN_SECRET` also bump every user's `tokenVersion`
   (sign out everywhere) if refresh tokens may be affected.
3. **Data-subject request** - Backup & data requests → export or erase by email (both audited). Respond within the statutory deadline.
4. **Spam wave** - confirm Turnstile is configured; lower `RATE_LIMIT_GLOBAL_PER_MIN` temporarily; bulk-delete junk leads.
