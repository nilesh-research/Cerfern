# Plan, phase reports and Definition of Done

Verification environment for these reports: Linux, Node 22.23, pnpm 10.28, MongoDB 8.x (local `mongod`), Chromium 1243.
Docker was **not available** in the build environment - see "Not verified here".

## Phases

| #   | Phase                                                                                                                                                                                                                                                                                                                                      | Status                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| 1   | Monorepo scaffold: pnpm + Turborepo, strict TS, ESLint (type-aware, a11y, hooks), Prettier, husky + lint-staged + Conventional Commits                                                                                                                                                                                                     | Done                         |
| 2   | Shared zod schemas + resource registry; API foundation (env validation, security middleware, error envelopes, logging)                                                                                                                                                                                                                     | Done                         |
| 3   | Auth & security: argon2id, JWT + rotating refresh with reuse detection, CSRF, lockout, TOTP + recovery codes, reset, RBAC, audit log                                                                                                                                                                                                       | Done                         |
| 4   | Content/API modules: generic CRUD + reorder + bulk, pages & visibility, settings, inbox (CSV, signed CV URLs), media pipeline, users, backup, data-subject tools, retention + outbox jobs, migrations, seed, `admin:create`                                                                                                                | Done                         |
| 5   | Public site: all routes ported from the prototype, nonce CSP, tagged-cache ISR, forms (Turnstile, honeypot, consent), SEO (metadata, OG images, sitemap, robots, JSON-LD), redirects                                                                                                                                                       | Done                         |
| 6   | Admin dashboard: shell, ⌘K palette, Suspense dashboard widgets, DataTable (server pagination/sort/search/filters/URL state/selection/bulk/column visibility/mobile cards), dnd-kit reorder, RHF + shared-zod forms, media library, page/SEO editors, inbox, users, audit, account (2FA, sessions), tools, skeleton `loading.tsx` per route | Done                         |
| 7   | SEO & performance polish, consent-gated analytics, Lighthouse budgets                                                                                                                                                                                                                                                                      | Done                         |
| 8   | Tests: unit/component, DB integration, Playwright E2E + axe, Lighthouse CI; GitHub Actions (CI, CodeQL, gitleaks, Dependabot)                                                                                                                                                                                                              | Done                         |
| 9   | Containers (multi-stage, non-root, read-only), docker-compose (web, api, mongo, minio, mailpit, optional clamav), docs                                                                                                                                                                                                                     | Done (images not built here) |

## Phase reports

### Phases 1–4 (foundation, auth, API)

- **Verify:** `pnpm lint && pnpm typecheck && MONGODB_TEST_URI=mongodb://localhost:27017/cerfern-test REQUIRE_DB_TESTS=1 pnpm test`
- **Results:** API 187/187 tests pass - including all 27 MongoDB integration tests (RBAC matrix signed in and out, refresh-token
  reuse detection, lockout, TOTP, reset, CSRF/Origin, NoSQL injection, list contract edge cases, uploads with real/fake PDFs,
  signed CV URLs + audit, retention purge, rate limits, privacy erase). Shared 29/29.
- **Bugs found and fixed by running the DB suite for real:** (1) admin-only guards in three routers leaked onto every later
  router, locking editors out of content - scoped to their paths + regression test; (2) mongoose `sanitizeFilter` neutralised
  server-built operator queries (retention, sessions, bulk ops) - wrapped with `op()`; (3) list filter `page` collided with
  pagination `page` - filters now use distinct parameter names + guard test; (4) rate-limit keys weren't IPv6-safe - now /56
  grouped; (5) saving page content could flip page visibility - visibility is now owned by its own endpoint.
- **Open risks:** HIBP fails open when unreachable (documented); MongoDB-backed rate-limit store adds a DB round trip per limited request.

### Phase 5 (public site) & 7 (SEO/performance)

- **Verify:** `pnpm build`, run the stack, `pnpm test:e2e`, `pnpm --filter @cerfern/web lhci`
- **Results:** E2E public suite 34/34 on desktop + mobile (Pixel 7): status 200, one `<h1>`, title ≤ 70 chars, meta description,
  absolute canonical, `og:image`, valid JSON-LD, every image has `alt`, **axe WCAG 2.2 AA: 0 violations on every page**, security
  headers + nonce CSP, robots/sitemap consistency, real 404 with `noindex`, client-side form validation, skip link, mobile menu.
  Lighthouse (desktop, 3 runs × 4 pages): Performance **1.00**, Accessibility **1.00**, SEO **1.00**, Best practices 1.00
  (contact 0.96 - the local plain-http run trips `upgrade-insecure-requests`); LCP ≤ 0.35 s, CLS 0, TBT ≤ 46 ms. All budgets pass.
- **Fixed during verification:** server→client function prop crashed `/services` (500); colour-contrast of initials avatars
  and testimonial roles; reveal animation ignored `prefers-reduced-motion` transitions; heading order on Services.
- **Open risks:** Satoshi replaced by Plus Jakarta Sans (D7); `style-src 'unsafe-inline'` (D6).

### Phase 6 (admin)

- **Verify:** `pnpm --filter @cerfern/web test`, E2E `admin-flow.spec.ts`
- **Results:** web unit/component 51/51 (DataTable sorting/paging/selection/"select all N"/debounced search/empty+error states,
  skeleton a11y, zod resolver + form↔schema contract for every resource, open-redirect guard, Markdown sanitiser, SEO helpers,
  analytics consent). Admin E2E 5/5: sign-in redirect with `next`, generic error on wrong password, **forced password change on
  first sign-in**, create → search (URL state) → optimistic hide → confirm-delete a FAQ, unsaved-changes guard, keyboard
  reorder, ⌘K palette, sign-out ends the session; axe 0 violations on sign-in, dashboard, pages editor and leads.
- **Fixed during verification:** hydration mismatch from role-dependent text (user data now withheld until hydration);
  `safeNext` imported from a client module into a server page; search button accessible-name mismatch; chart label contrast.
- **Open risks:** media uploads were exercised by API tests (sharp pipeline + in-memory storage) but not end-to-end against
  MinIO/R2 here.

### Phase 8–9 (CI, containers, docs)

- **Verify:** push to GitHub (CI runs lint, typecheck, tests with a Mongo service and `REQUIRE_DB_TESTS=1`, build, audit,
  gitleaks, E2E + Lighthouse on a composed stack, image builds); `docker compose --profile app up -d --build` locally.
- **Results here:** `pnpm audit` - no known vulnerabilities (two transitive advisories fixed via pinned overrides);
  `prettier --check` clean; workflows and Dockerfiles written but **not executed** (no Docker / GitHub runner available).
- **Open risks:** image tags pinned without registry verification (D21); compose/MinIO path untested here.

### Addendum - Portfolio page with client reviews (2026-11-17)

- **Scope:** new public route `/portfolio` (featured project card + thumbnail strip + shareable detail dialog, rating summary,
  review cards with flags, ongoing-collaboration badge, price/duration, source link, collapsible response, “Helpful?” votes,
  show-more paging, CTA); new admin resources _Portfolio projects_ and _Client reviews_; Portfolio tab in the page editor;
  page visibility toggle; nav, sitemap, migration `20261117000000-portfolio-indexes`; seed samples.
- **Verify:** `pnpm migrate && pnpm seed` (adds the page and samples to an existing database without touching your content),
  then `pnpm lint && pnpm typecheck && pnpm test`, `pnpm test:e2e`, `pnpm --filter @cerfern/web lhci`.
- **Results:** shared 29, API 204 (incl. 32 DB tests: bundle shape, counters hidden publicly, country-code and URL validation,
  counters not editable, vote Origin check / 404 for hidden reviews / one-vote limit, page hiding + sitemap), web 63; E2E 47/47
  incl. axe WCAG 2.2 AA on `/portfolio` with the dialog open (desktop + mobile); Lighthouse on `/portfolio`: 1.00 in every
  category, CLS 0.
- **Open risks:** emoji flags render as two letters on Windows (e.g. “US”); the country name is always shown beside it.
- **Update - one section per project:** every project now has its own section (card + a strip of that project's
  screenshots; a thumbnail swaps the card image; more than six screenshots collapse into a “+N” tile that opens the gallery
  there). “View project details” is a real link (`?project=<id>`) that opens the popup; opening adds a history entry so Back
  closes it. Fixed: the popup closed itself straight away in `next dev` (React runs effects twice in development and the
  old effect cleanup closed the dialog). Five seeded sample projects with 5-9 placeholder screenshots each.
  Verified: web 68 tests, E2E 49/49 (incl. the popup in `next dev`), Lighthouse `/portfolio` 1.00 in every category.
- **Update - details drawer:** the project details popup is now a bottom drawer covering 75% of the viewport. It slides up
  on open and down on close (Escape, close button, backdrop click); no animation with reduced motion; the page behind does
  not scroll. Verified: E2E checks the drawer sits at the bottom at 75% height and slides away on Escape (desktop + mobile,
  production and `next dev`), axe clean with it open, Lighthouse `/portfolio` 1.00.
- **Update - full screen while reading:** scrolling the drawer's details expands it from 75% to full screen (smooth height
  change, square corners) and it keeps scrolling inside; it stays full screen until closed. E2E checks 75% → 100% on scroll.

### Addendum - Invoices & quotations (2026-11-21)

- **Scope:** the single-file "Invoice Studio" ported into the admin as an admin-only module styled with the dashboard's own
  components: list (search, type/status/date filters, bulk status/delete, outstanding/paid/open-quote cards), studio (details
  strip bound to the record, Content/Style panels, click-to-edit A4 preview with page guides, undo, Ctrl S), automatic
  numbering, quotation → invoice conversion with links both ways, duplicate, business defaults ("Save as defaults", first
  defaults from Site settings and the site logo), JSON import/export compatible with the original tool, PDF (searchable text
  layer) and Word (Inter embedded) downloads. Badge text colour now adapts to the badge colour (the yellow Cerfern theme and
  the amber default were white-on-light).
- **Verify:** `pnpm migrate` (indexes for `invoices`), then `pnpm lint && pnpm typecheck && pnpm test`, `pnpm test:e2e`.
- **Results:** shared 40, API 207 (incl. 35 DB tests: admin-only, document validation incl. SVG/script images and operator keys,
  2 MB documents accepted only on invoice routes, numbering incl. hand-typed numbers and conflicts, server-side totals,
  conversion + double-conversion guard, bulk status per kind, unlinking on delete, defaults), web 75 (rendering escapes, bound
  values, legacy JSON import, studio editing/undo/sections, prototype-pollution guard); E2E admin flow 6/6 incl. writing a
  quotation, click-to-edit, PDF + Word downloads, conversion and axe on the list and the studio; the generated PDF and Word
  files were checked visually (Word via LibreOffice).
- **Update - typed amount:** Totals can be added up from the items or entered by hand (items then need no prices). In both
  modes the Sub total, Discount, Tax, Total and Amount-in-words rows can be shown or hidden and renamed; discount, tax and
  extra lines apply to a typed amount when shown, otherwise it is the total. The typed amount is editable on the page and
  the API stores the resulting total. Older documents keep adding up their items. Tests: shared 41, web 77, API 207, admin
  E2E 6/6.
- **Open risks:** Word layout uses width estimates for the title and badge (as in the original tool) - very long titles can
  wrap in Word; fonts other than Inter/Arial show in Word only if installed.

## Not verified here (run these once on a machine with Docker / in CI)

1. `docker compose up -d` + `pnpm env:init` flow, and `docker compose --profile app up --build` (both Dockerfiles).
2. The GitHub Actions workflows themselves (first push will exercise them).
3. Image uploads and CV downloads against real S3-compatible storage (MinIO locally, R2/S3 in production).
4. Email delivery through Mailpit / a real provider; Turnstile with real keys.

## Definition of Done

- [x] `pnpm lint && pnpm typecheck && pnpm test` pass (shared 40, api 207 incl. 35 DB, web 75)
- [x] Zero `any`, zero `@ts-ignore`, zero TODO/FIXME, zero `console.log` (enforced by lint rules)
- [x] Every eslint-disable carries a written justification
- [x] `pnpm audit` clean
- [x] No secrets or default credentials in the repo; env validated at boot; `admin:create` with forced password change
- [x] Prototype flaws removed: hard-coded admin, client-side auth, localStorage DB, base64 CVs, hash routing, hot-linked images
- [x] Public routes match the reference; real URLs; SEO metadata, OG images, sitemap, robots, JSON-LD, slug 301s, CMS redirects
- [x] Admin: every prototype feature ported; skeletons per route; server-side tables; reorder; validation with shared schemas
- [x] WCAG 2.2 AA: axe clean on all public pages (desktop + mobile) and key admin screens; keyboard paths tested
- [x] Lighthouse budgets pass locally (perf/a11y/SEO 1.00)
- [x] Placeholders only, listed in README
- [x] Docs: README, ARCHITECTURE, SECURITY (ASVS L2 map), OPERATIONS, CONTENT-GUIDE, DECISIONS, PLAN
- [ ] Docker images and compose stack built and run (needs Docker - see above)
- [ ] CI green on GitHub (needs first push)
