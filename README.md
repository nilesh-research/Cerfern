# Cerfern (Vercel edition)

Company website + CMS for **Cerfern** as a single Next.js app that deploys to **Vercel** in one step: the public site, the
admin dashboard (including **Invoices & quotations**) and the REST API ship together as one Vercel project, backed by one
MongoDB Atlas database. Uploaded images and CVs are stored in the same database (GridFS), so there is nothing else to set up.

This is the same application as the `cerfern-platform` monorepo (kept unchanged in its own folder for container hosting),
restructured for serverless hosting. Architecture and trade-offs: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/DECISIONS.md](docs/DECISIONS.md) (D32 onwards).

| Part         | Tech                                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| `src/app`    | Next.js 16 App Router · React 19 · Tailwind 4 · TanStack Query/Table · RHF (site + admin)             |
| `src/server` | Express 5 API inside one Vercel function · Mongoose 9 · argon2id · jose · GridFS or S3 storage · pino |
| `src/shared` | zod 4 schemas shared by the UI and the API (`@cerfern/shared`)                                        |
| Tooling      | pnpm · TypeScript strict · ESLint 10 · Prettier · Vitest · Playwright + axe · Lighthouse CI           |

## Deploy to Vercel

You need a free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) cluster and a Vercel account. Full walkthrough
with screenshots-level detail: **[docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md)**.

1. Push this folder to a new GitHub (or GitLab / Bitbucket) repository.
2. In Vercel: **Add New → Project → Import** that repository. Everything is detected automatically (`vercel.json`).
3. Add the environment variables and click **Deploy**:

| Variable         | Value                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| `MONGODB_URI`    | Your Atlas connection string, e.g. `mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/cerfern` |
| `APP_SECRET`     | 32+ random characters: `openssl rand -base64 48` (all keys are derived from it)                 |
| `ADMIN_EMAIL`    | Email of the first admin                                                                        |
| `ADMIN_PASSWORD` | A temporary password (12+ characters); you change it at first sign-in                           |
| `CRON_SECRET`    | Any random string (lets Vercel Cron run the daily retention job)                                |

The build creates the database indexes, starter content and the first admin. Open `https://<your-project>.vercel.app/admin`,
sign in, set your own password and enable 2FA. Email (`RESEND_API_KEY`) and bot protection (Turnstile keys) are optional
extras you can add any time; see `.env.example`.

After the repository is on GitHub you can also offer a **Deploy** button (replace `YOUR-ORG/YOUR-REPO`):

```md
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYOUR-ORG%2FYOUR-REPO&project-name=cerfern&repository-name=cerfern&env=MONGODB_URI,APP_SECRET,ADMIN_EMAIL,ADMIN_PASSWORD,CRON_SECRET&envDescription=MongoDB%20Atlas%20connection%20string%2C%20a%2032%2B%20character%20secret%20and%20the%20first%20admin%20account&envLink=https%3A%2F%2Fgithub.com%2FYOUR-ORG%2FYOUR-REPO%2Fblob%2Fmain%2F.env.example)
```

## Local development

Requirements: Node 22, pnpm 10 (`corepack enable`), a MongoDB (local `mongod`, Docker `mongo:8`, or an Atlas dev database).

```bash
pnpm install
pnpm env:init        # writes .env.local with a fresh APP_SECRET and a first-admin login (never overwrites)
pnpm dev             # http://localhost:3000 - the database is set up on first request (or run: pnpm db:setup)
```

Admin: <http://localhost:3000/admin> with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env.local` (temporary password).
Without a mail provider, emails are queued but not sent (logged as a warning).

## Scripts

| Command                          | What it does                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| `pnpm dev` / `pnpm build`        | Next.js dev server / production build (needs no database)                            |
| `pnpm vercel-build`              | What Vercel runs: database setup (never fails the build), then `next build`          |
| `pnpm start`                     | Serve the production build (`ALLOW_INSECURE_LOCAL=true` for plain http on localhost) |
| `pnpm db:setup`                  | Migrations + starter content (empty collections only) + first admin, idempotent      |
| `pnpm seed [-- --force]`         | Starter content only (`--force` overwrites settings/pages and seeded collections)    |
| `pnpm admin:create [-- --reset]` | Create an admin, or reset an admin's password (forces a change at sign-in)           |
| `pnpm lint` / `pnpm typecheck`   | ESLint (type-aware, jsx-a11y, React hooks) / `tsc --noEmit`                          |
| `pnpm test`                      | Vitest: shared, server (API) and web suites                                          |
| `pnpm test:e2e`                  | Playwright E2E + axe (WCAG 2.2 AA) + SEO against a running app                       |
| `pnpm lhci`                      | Lighthouse CI budgets (`lighthouserc.json`)                                          |
| `pnpm format` / `format:check`   | Prettier                                                                             |

### Tests

- `pnpm test` runs the shared, server and web suites. Server **integration tests need MongoDB**: set
  `MONGODB_TEST_URI=mongodb://localhost:27017/cerfern-test` (or let `mongodb-memory-server` download a binary). Without
  either they are skipped; CI sets `REQUIRE_DB_TESTS=1` so they can never be silently skipped.
- E2E: `pnpm build && pnpm start` with `.env.local` loaded (fresh database), then
  `ADMIN_EMAIL=… ADMIN_PASSWORD=<temporary password> pnpm test:e2e`, or point `E2E_BASE_URL` at a preview deployment.

## Repository layout

```
src/app             Next.js App Router: (site) public pages, admin dashboard, api/revalidate, api/cron/[job]
src/pages/api/v1    the Express API mounted as one serverless function (+ /media from GridFS)
src/server          Express API: config, db (connection, migrations), lib, middleware, models, modules/*, jobs, setup.ts
src/shared          zod schemas: primitives, content, pages, forms, auth, api contract, resource registry, invoices
src/components      site and admin UI          public/   static assets, placeholders, brand, invoice fonts
scripts/            setup-db.ts (used by vercel-build), env-init.mjs
test/               shared, server and web unit/integration tests      e2e/   Playwright specs
docs/               DEPLOY-VERCEL · ARCHITECTURE · SECURITY · OPERATIONS · CONTENT-GUIDE · DECISIONS · PLAN
reference/          the original single-file prototype (read-only reference, not shipped)
```

## Placeholders - replace before launch

Nothing fake should ship by accident. All demo imagery is local, neutral SVG artwork in `public/placeholders/`, and
every seeded image's alt text starts with "Placeholder" or "Sample" so it is easy to spot in the admin.

| File                                       | Used by (seed)                             |
| ------------------------------------------ | ------------------------------------------ |
| `placeholders/hero.svg`                    | Home hero image                            |
| `placeholders/about.svg`                   | Culture → About image                      |
| `placeholders/contact.svg`                 | Contact hero image                         |
| `placeholders/gallery-1.svg` … `-6.svg`    | Culture gallery (6 images)                 |
| `placeholders/case-study-1.svg` … `-3.svg` | Case studies (3, seeded as sample content) |
| `placeholders/benefit-1.svg` … `-5.svg`    | Benefits (5)                               |
| `placeholders/client-1.svg` … `-5.svg`     | "Sample client" logos (5)                  |
| `placeholders/project-<name>-<n>.svg`      | Portfolio screenshots (5 sample projects)  |

Other seeded content to review: sample case studies, testimonials, client logos, **portfolio projects and client reviews** are
clearly labelled as samples (reviews must be replaced with genuine ones - see CONTENT-GUIDE → Portfolio); jobs are
seeded as **draft** and the Careers page is **hidden** until you publish roles; the blog list is empty. Brand assets in
`public/brand/` are the real Cerfern logos and icons supplied for the project.

Invoices start from the business defaults in _Invoices → ⋯ → Save as defaults_; until you save them they come from Site
settings and show **bracketed placeholders for bank details** (`[Bank name]`, `[Account number]` …) - fill these in on your first
invoice and save them as defaults. Fonts used by invoice PDFs and Word files are in `public/invoice-fonts/` (Inter,
Courier Prime, IBM Plex Mono - SIL OFL; Special Elite - Apache 2.0; licence files alongside).

## Documentation

- [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md) - step-by-step deployment, custom domain, email, Turnstile, troubleshooting
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) - how the pieces fit, serverless specifics, caching model, data model
- [docs/SECURITY.md](docs/SECURITY.md) - OWASP ASVS L2 mapping, threat notes, security checklist
- [docs/OPERATIONS.md](docs/OPERATIONS.md) - configuration, upgrades, backups, scheduled jobs, key rotation, runbooks
- [docs/CONTENT-GUIDE.md](docs/CONTENT-GUIDE.md) - for editors: using the dashboard
- [docs/DECISIONS.md](docs/DECISIONS.md) - decisions taken where the brief was ambiguous
- [docs/PLAN.md](docs/PLAN.md) - the original build plan and phase reports (monorepo era)
