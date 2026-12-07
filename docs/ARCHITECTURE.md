# Architecture

```
Browser ──► Vercel edge (CDN, TLS) ──► one Next.js app (single Vercel project)
                                         │
              proxy.ts: nonce CSP, canonical host, CMS redirects, admin session gate
                                         │
     ┌───────────────────────────────────┼──────────────────────────────────────────┐
     │ app/(site), app/admin             │ pages/api/v1/[...path]                   │ app/api/cron/[job]
     │ React Server Components read      │ the Express API (src/server) as one      │ Vercel Cron: retention
     │ content in-process through the    │ serverless function: auth, admin CRUD,   │ purge + email outbox
     │ tagged Data Cache                 │ forms, uploads, /media from GridFS       │
     └──────────────┬────────────────────┴──────────────┬───────────────────────────┘
                    │                                    ├─► MongoDB Atlas (content, users, files in GridFS)
                    └◄─ signed POST /api/revalidate ◄────┤   after every content change
                                                         ├─► Resend / SMTP (outbox), Turnstile, HIBP (k-anon)
                                                         └─► S3 / R2 instead of GridFS (optional)
```

## Layout

One package, one `package.json`, deployable to Vercel with zero configuration:

- **`src/shared`** - zod 4 schemas for every boundary: content collections, page documents, site settings, public forms,
  auth payloads, the list/pagination contract and the **resource registry** (`RESOURCES`) that drives both the API's generic
  content endpoints and the admin's generic list/editor screens (fields, columns, sortable keys, filters, revalidation tags).
  Imported as `@cerfern/shared` (a TypeScript path alias).
- **`src/server`** - the Express 5 API, unchanged in structure: `config/env.ts` (validated, with hosting defaults from
  `config/platform.ts`) → `middleware` (request id, helmet, CORS allowlist, rate limits with a MongoDB store, CSRF,
  Origin/Fetch-Metadata, NoSQL-operator rejection, parameter-pollution guard) → `modules/*` (routes → services → models) →
  `lib` (crypto, storage port with GridFS and S3 adapters, file sniffing, image pipeline, external services). `setup.ts` runs
  migrations (`db/migrations.ts`), starter content and the first-admin bootstrap; `jobs/` holds the daily maintenance.
- **`src/pages/api/v1/[...path].ts`** - the only Pages Router file: it hands every `/api/v1/*` request to Express (body parsing
  off, Next's helper properties removed so Express's own request/response API applies) after making sure the database is
  connected and set up. `/media/*` is answered here directly from GridFS.
- **`src/app`** - Next.js App Router with **two root layouts**: `app/(site)` (public site, site CSS) and `app/admin`
  (dashboard, admin CSS), plus route handlers for revalidation and cron. The admin is a client-rendered app on TanStack Query;
  the public site is server-rendered.

## Serverless specifics

- **Connections**: one cached Mongoose connection per function instance (`ensureDb`), small pools (`MONGODB_MAX_POOL=5` on
  Vercel) and `attachDatabasePool` so Fluid compute closes idle sockets before an instance is suspended. Models tolerate being
  registered from several route bundles in one process (`defineModel`).
- **Setup without commands**: `pnpm vercel-build` runs `scripts/setup-db.ts` (idempotent migrations, seed of empty collections,
  first admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`) before `next build`. If the database is unreachable at build time the
  deployment still succeeds and the same setup runs on the first request (`ensureReady`, one small read per instance after that).
- **Work after the response** (email delivery, cache revalidation, the daily-maintenance check) is registered with `waitUntil`,
  so a function is not frozen half-way.
- **Uploads** (STORAGE_DRIVER=gridfs, the default) are stored in MongoDB GridFS: bucket `media` for public images, `private` for
  CVs. Images are served at `/media/<key>` with `Cache-Control: immutable` (keys are unique per upload) so Vercel's CDN and
  browsers keep them; CVs are reachable only through 60-second HMAC-signed links issued to signed-in staff. Request bodies are
  capped below Vercel's 4.5 MB function limit (images 4 MB, CVs 2 MB).
- **Scheduled jobs**: Vercel Cron calls `/api/cron/daily` (authorised by `CRON_SECRET`). As a fallback, each instance checks at
  most hourly whether the daily run is overdue and a conditional update lets exactly one instance claim it.

## Rendering and caching

Every HTML response carries a per-request CSP nonce, so pages cannot be prerendered to static HTML (`connection()` in the site
layout forces request-time rendering). Speed comes from the data layer instead: server components read public content
in-process (no HTTP hop) through `unstable_cache` entries tagged per page (`page:services`, `jobs`, `site`, `sitemap`, …), so
the database is read once per tag until it changes. When an editor saves, the API calls `/api/revalidate` on the same
deployment with an HMAC-signed, timestamped body, and exactly the affected tags expire. Result: fresh content within a second
of saving, near-static performance. `next build` never needs the database: if it is unreachable the build defers to runtime.

The browser only ever talks to one origin, so auth cookies are first-party and CORS is unnecessary. State-changing requests
must carry an Origin that matches the host they were sent to (or a configured origin), which covers the production domain,
`*.vercel.app` and preview URLs without listing them.

## Auth model

- Passwords: argon2id (19 MiB, t=2, p=1) with a dummy-hash path so unknown emails take the same time; 12+ chars; HIBP k-anon
  check (fails open with a warning if HIBP is unreachable) + local blocklist.
- Sessions: 15-minute HS256 access JWT (`__Host-cf_at`, HttpOnly, SameSite=Strict) + rotating opaque refresh token
  (`__Host-cf_rt`), stored hashed per session family. Reusing a rotated refresh token revokes the whole family and is audited.
  `tokenVersion` on the user invalidates every access token after password change, role change or disable.
- CSRF: double-submit token (`__Host-cf_csrf` cookie + `x-csrf-token` header) **and** strict Origin / Sec-Fetch-Site checks on
  every state-changing request. Lockout after repeated failures (exponential), TOTP 2FA (secret AES-256-GCM encrypted at rest)
  with one-time recovery codes, 30-minute single-use reset tokens. RBAC: `admin` and `editor`, enforced server-side per route.

## Data model (MongoDB)

| Collection                            | Notes                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings`                            | Single `site` document, validated by `siteSettingsInput`                                                                                                                                                                                                                                                                  |
| `pages`                               | One document per page key (`home`, `services`, `culture`, `careers`, `contact`, `privacy`)                                                                                                                                                                                                                                |
| 17 content collections                | services, capabilities, processsteps, projects, reviews (with server-side `helpfulYes/No` vote counters), casestudies, testimonials, clients, whyus, faqs, founders, offices, values, pledges, benefits, jobs (slug + `previousSlugs` for 301s), blogposts, redirects - all with `order`, `active`, `createdBy/updatedBy` |
| `leads`, `applications`               | Form submissions; `search` field for case-insensitive search; IP stored only as salted hash; CVs are private objects; `retainUntil` drives retention                                                                                                                                                                      |
| `media`                               | Uploaded images (re-encoded WebP + 480/960/1600 variants), alt text. File bytes live in GridFS (`media.files` / `media.chunks`, CVs in `private.*`) unless STORAGE_DRIVER=s3                                                                                                                                              |
| `users`, `sessions`, `passwordresets` | Secrets `select:false`; sessions and reset tokens expire via TTL indexes                                                                                                                                                                                                                                                  |
| `auditlogs`                           | Security/audit events, 12-month TTL                                                                                                                                                                                                                                                                                       |
| `invoices`, `counters`                | Invoices & quotations (admin only): kind, unique number per kind, status, client, ISO dates, server-computed total + currency, the typed document (`doc`), quotation ↔ invoice links; `counters` holds the numbering sequences. Business defaults live in `sitesettings` under key `invoices`                             |
| `outbox`                              | Transactional email queue with retry/backoff; sent items expire after 30 days                                                                                                                                                                                                                                             |
| `ratelimits`                          | Shared rate-limit counters (TTL) so limits hold across instances                                                                                                                                                                                                                                                          |
| `changelog`, `setupstate`             | Applied migrations (same shape as migrate-mongo) and setup / daily-maintenance markers                                                                                                                                                                                                                                    |

## API surface

`/api/v1/public/*` (site data, job by slug with redirect info, sitemap data, `POST leads`, `POST applications`, `POST reviews/:id/helpful`),
`/api/v1/auth/*`, `/api/v1/admin/*` (dashboard stats, nav counts, search, settings, pages + visibility, inbox with CSV export
and signed CV links, media, generic content CRUD + reorder + bulk, users, audit logs, backup export/import, data-subject
export/erase, invoices: list/stats/next-number/profile, CRUD, duplicate, convert, bulk). Envelopes: `{ data, meta }` / `{ error: { code, message, fields? } }`. Lists: `page`, `limit` (≤100), `sort`
(allow-listed), `q`, typed filters; out-of-range values fall back safely. OpenAPI JSON at `/api/v1/openapi.json` outside
production (`pnpm openapi` writes it to disk). Files: `/api/v1/files/media/*` (also at `/media/*`) and
`/api/v1/files/private/:token`. Health: `/api/v1/healthz` (process) and `/api/v1/readyz` (database).
