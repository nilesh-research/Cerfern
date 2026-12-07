/**
 * Database setup: migrations, starter content and the first admin (see src/server/setup.ts).
 *   pnpm db:setup            local / manual run, fails loudly
 *   tsx scripts/setup-db.ts --build   used by `vercel-build`: never fails the deployment, the app retries at runtime
 */
import { disconnectDb } from '../src/server/db/connect';
import { logger } from '../src/server/lib/logger';
import { runSetup } from '../src/server/setup';

const duringBuild = process.argv.includes('--build');

async function main(): Promise<void> {
  if (!process.env.MONGODB_URI) {
    const msg = 'MONGODB_URI is not set: skipping database setup';
    if (duringBuild) {
      logger.warn(msg);
      return;
    }
    throw new Error(msg);
  }
  const result = await runSetup();
  logger.info(result, 'database setup complete');
}

main()
  .catch((err: unknown) => {
    const reason = err instanceof Error ? err.message : String(err);
    if (duringBuild) logger.warn({ reason }, 'database setup skipped during build; it will run on first request');
    else {
      logger.error({ reason }, 'database setup failed');
      process.exitCode = 1;
    }
  })
  .finally(() => void disconnectDb());
