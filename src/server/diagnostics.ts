import { envIssues } from './config/env';
import { ensureDb } from './db/connect';

/**
 * Explains why the site cannot serve pages, in terms a site owner can act on in the Vercel and Atlas dashboards.
 * Reports setting names and error categories only, never values, connection strings or raw driver messages.
 */
export interface SetupProblem {
  area: 'settings' | 'database';
  problem: string;
  fix: string;
}
export interface SetupStatus {
  ok: boolean;
  problems: SetupProblem[];
}

const ENV_FIX = 'Vercel → your project → Settings → Environment Variables. After saving, redeploy (Deployments → ⋯ → Redeploy).';

/** Map a MongoDB driver error to an actionable explanation. */
export function explainDbError(err: unknown): SetupProblem {
  const name = err instanceof Error ? err.name : '';
  const cause = err instanceof Error && err.cause instanceof Error ? err.cause.message : '';
  const msg = err instanceof Error ? `${err.message} ${cause}` : String(err);
  if (/bad auth|authentication failed|auth.*fail/i.test(msg))
    return {
      area: 'database',
      problem: 'MongoDB rejected the username or password in MONGODB_URI.',
      fix: 'Atlas → Database Access: check the database user and its password. If the password has symbols such as @ : / ? # %, URL-encode them in MONGODB_URI (or use a password with letters and numbers only).',
    };
  if (name === 'MongoParseError' || /Invalid scheme|URI must include|Password contains unescaped/i.test(msg))
    return {
      area: 'database',
      problem: 'MONGODB_URI is not a valid MongoDB connection string.',
      fix: 'Copy it again from Atlas → Connect → Drivers, put your password in and URL-encode any symbols in it.',
    };
  if (/querySrv|ENOTFOUND|ENODATA|getaddrinfo/i.test(msg))
    return {
      area: 'database',
      problem: 'The cluster address in MONGODB_URI could not be found.',
      fix: 'Copy the connection string again from Atlas → Connect → Drivers (the part after @ must match your cluster).',
    };
  if (
    /whitelist|IP address|not allowed to access|Server selection timed out|ECONNREFUSED|ETIMEDOUT|ReplicaSetNoPrimary/i.test(
      msg,
    ) ||
    name === 'MongoServerSelectionError'
  )
    return {
      area: 'database',
      problem: 'The database did not accept the connection (usually the Atlas IP access list).',
      fix: 'Atlas → Network Access → Add IP Address → "Allow access from anywhere" (0.0.0.0/0). Vercel servers have no fixed IP. Also check the cluster is not paused.',
    };
  return {
    area: 'database',
    problem: `Connecting to MongoDB failed (${name || 'unknown error'}).`,
    fix: 'Check MONGODB_URI and the cluster status in Atlas; the Vercel runtime logs show the full error.',
  };
}

/** Keys derived from APP_SECRET (config/platform.ts): reported once, as APP_SECRET. */
const DERIVED = new Set(['ACCESS_TOKEN_SECRET', 'FIELD_ENCRYPTION_KEY', 'IP_HASH_SALT', 'REVALIDATE_SECRET']);

let last: { at: number; status: SetupStatus } | undefined;

export async function checkSetup(): Promise<SetupStatus> {
  if (last && Date.now() - last.at < 10_000) return last.status;
  const issues = envIssues();
  const derived = issues.filter((i) => DERIVED.has(i.setting));
  const problems: SetupProblem[] = issues
    .filter((i) => !DERIVED.has(i.setting))
    .map((i) => ({ area: 'settings' as const, problem: `${i.setting}: ${i.message}`, fix: ENV_FIX }));
  if (derived.length)
    problems.push({
      area: 'settings',
      problem: 'APP_SECRET is missing or shorter than 32 characters.',
      fix: `Generate one with "openssl rand -base64 48" (or 48 random characters from a password manager). ${ENV_FIX}`,
    });
  if (problems.length === 0) {
    try {
      await ensureDb();
    } catch (err) {
      problems.push(explainDbError(err));
    }
  }
  const status = { ok: problems.length === 0, problems };
  last = { at: Date.now(), status };
  return status;
}
