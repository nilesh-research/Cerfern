# Deploying to Vercel

About 15 minutes the first time. You need a GitHub account (or GitLab / Bitbucket), a Vercel account and a MongoDB Atlas
account. Free tiers of all three are enough to start.

## 1. Create the database (MongoDB Atlas)

1. Sign in at <https://cloud.mongodb.com> and create a **free M0 cluster**. Pick the region closest to your visitors; for
   Australia choose **AWS / Sydney (ap-southeast-2)**.
2. **Database Access → Add New Database User**: username + a generated password, role _Read and write to any database_.
3. **Network Access → Add IP Address → Allow access from anywhere** (`0.0.0.0/0`). Vercel functions have no fixed IP
   addresses; access is still protected by the user/password and TLS. (Paid Vercel plans can use Secure Compute instead.)
4. **Database → Connect → Drivers** and copy the connection string. Put your password in and add the database name
   `cerfern` before the `?`:

   ```
   mongodb+srv://cerfern-app:<password>@cluster0.abcde.mongodb.net/cerfern?retryWrites=true&w=majority
   ```

Alternative: in Vercel, **Storage / Marketplace → MongoDB Atlas** creates the cluster and adds `MONGODB_URI` to the project
for you.

## 2. Put the code on GitHub

From the `cerfern-vercel` folder (it is already a Git repository with one commit):

```bash
git remote add origin https://github.com/<you>/cerfern.git     # create the empty private repo on GitHub first
git push -u origin main
```

## 3. Import into Vercel

1. <https://vercel.com/new> → **Import** the repository. Framework, install and build commands come from `vercel.json`;
   leave them as they are.
2. Open **Environment Variables** and add:

   | Name             | Value                                                                        |
   | ---------------- | ---------------------------------------------------------------------------- |
   | `MONGODB_URI`    | the connection string from step 1                                            |
   | `APP_SECRET`     | `openssl rand -base64 48` (or 48+ random characters from a password manager) |
   | `ADMIN_EMAIL`    | your email                                                                   |
   | `ADMIN_PASSWORD` | a temporary password, 12+ characters, not containing your name               |
   | `CRON_SECRET`    | any random string (for the daily privacy-retention job)                      |

3. Click **Deploy**. The build log shows `database setup complete` with the applied migrations and `admin: "created"`.
   If it says `database setup skipped`, the build could not reach Atlas (check Network Access); the site still deploys and
   finishes the setup on the first visit.

## 4. First sign-in

1. Open `https://<project>.vercel.app/admin`, sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
2. You are asked to choose a new password. Then **Account → Two-factor authentication** and enable it.
3. In Vercel, delete the `ADMIN_PASSWORD` variable (it is only used while the database has no users).
4. Replace the placeholders (README → Placeholders), review the privacy pages, fill in your invoice defaults.

## 5. Recommended extras

- **Custom domain**: Vercel → _Settings → Domains_. Sign-in, emails and cookies follow the production domain automatically.
  Then update **Admin → Settings → Public site URL** (used for canonical links, the sitemap and social previews; it was set to the
  first deployment's address). To redirect every other host (www, `*.vercel.app`) to it, set `CANONICAL_HOST=cerfern.com`.
- **Function region**: _Settings → Functions → Function Region_: pick the one next to your Atlas cluster (`syd1` for Sydney).
- **Email** (password resets, form notifications): create a [Resend](https://resend.com) account, verify your domain, then set
  `RESEND_API_KEY` and `MAIL_FROM="Cerfern <no-reply@your-domain>"`. Or use SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASS`, `SMTP_SECURE`). Notifications go to `MAIL_TEAM_TO` (defaults to `ADMIN_EMAIL`).
- **Bot protection**: create a Cloudflare Turnstile widget for your domain, set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and
  `TURNSTILE_SECRET_KEY`, then redeploy (the site key is built into the page).
- **Preview deployments**: scope `MONGODB_URI` per environment in Vercel so previews use a separate database (for example
  `.../cerfern-preview`). If Deployment Protection is on for previews, enable _Protection Bypass for Automation_.
- **Backups**: Atlas M0 has no automated backups; upgrade to M10+ for continuous backups, or schedule `mongodump` (OPERATIONS).

After changing environment variables, **redeploy** (Deployments → … → Redeploy) so they take effect.

## Deploying without Git (CLI)

```bash
npm i -g vercel
vercel link
vercel env add MONGODB_URI production     # repeat for APP_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, CRON_SECRET
vercel deploy --prod
```

`vercel env pull .env.local` downloads the variables for local scripts such as `pnpm admin:create -- --reset`.

## Limits worth knowing

| Limit                 | Value                                 | What it means here                                                                 |
| --------------------- | ------------------------------------- | ---------------------------------------------------------------------------------- |
| Request body (Vercel) | 4.5 MB                                | Images up to 4 MB, CVs up to 2 MB, invoice documents up to 2 MB                    |
| Atlas M0 storage      | 512 MB                                | Includes uploaded images; switch to R2/S3 (`STORAGE_DRIVER=s3`) or M10 as it fills |
| Vercel Cron on Hobby  | once a day                            | The daily job retries queued email too; new emails are sent instantly              |
| Function duration     | 30 s API, 60 s cron (set in the code) | Plenty for uploads and exports                                                     |

## Troubleshooting

When the site can't start, its error page lists what is wrong (missing settings, or why the database refused the
connection) and how to fix it. The same check is at `https://<your-site>/api/setup-status`.

| Symptom                                             | Fix                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every API call returns 503 "starting up"            | Vercel → _Logs_: an `Invalid environment configuration` list, or Atlas refusing the connection (Network Access, password)                                                                                                                                                                                                               |
| Site shows the error page, admin login fails        | Same as above: the database is not reachable                                                                                                                                                                                                                                                                                            |
| Can't sign in with `ADMIN_PASSWORD`                 | The admin is only created while there are no users. Run `pnpm admin:create -- --reset` locally with `vercel env pull`                                                                                                                                                                                                                   |
| "Your authenticator codes can no longer be checked" | `APP_SECRET` changed after 2FA was set up (or differs between Production and Preview). Put the old value back, or add it to `PREVIOUS_APP_SECRETS` and redeploy; or sign in with a recovery code and re-enrol 2FA. Locked out without codes: set `ADMIN_RESET=true`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` in Vercel and redeploy (see below) |
| Content edits don't appear on the site              | Check the logs for `revalidation rejected`; with preview protection on, enable Protection Bypass for Automation                                                                                                                                                                                                                         |
| Upload fails with "Request Entity Too Large"        | The file is over Vercel's 4.5 MB limit: export the image smaller (about 2000 px wide)                                                                                                                                                                                                                                                   |
| No emails                                           | Set `RESEND_API_KEY` (or `SMTP_*`) and redeploy; queued emails are sent by the next daily job                                                                                                                                                                                                                                           |

### Locked out of the admin

Add these in Vercel → Settings → Environment Variables (Production), then redeploy:

| Name             | Value                                    |
| ---------------- | ---------------------------------------- |
| `ADMIN_RESET`    | `true`                                   |
| `ADMIN_EMAIL`    | the admin's email (created if it is new) |
| `ADMIN_PASSWORD` | a temporary password, 12+ characters     |

The deployment sets that password, unlocks the account, turns its two-factor off and signs it out everywhere (once per
email + password pair). Sign in, choose a new password, set up two-factor again and save the recovery codes. Then delete
`ADMIN_RESET` and `ADMIN_PASSWORD` from Vercel.
