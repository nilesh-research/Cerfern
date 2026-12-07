// Creates .env.local for local development with a fresh APP_SECRET. Never overwrites an existing file.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = '.env.local';
if (existsSync(target)) {
  process.stdout.write(`${target} already exists - leaving it unchanged.\n`);
  process.exit(0);
}
const template = readFileSync('.env.example', 'utf8');
const out = template
  .replace(/^APP_SECRET=.*$/m, `APP_SECRET=${randomBytes(48).toString('base64url')}`)
  .replace(/^MONGODB_URI=.*$/m, `MONGODB_URI=${process.env.MONGODB_URI ?? 'mongodb://localhost:27017/cerfern'}`)
  .replace(/^ADMIN_EMAIL=.*$/m, 'ADMIN_EMAIL=admin@cerfern.local')
  .replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD=${randomBytes(18).toString('base64url')}`);
writeFileSync(target, out, { mode: 0o600 });
process.stdout.write(`Wrote ${target}. First admin: admin@cerfern.local (temporary password inside the file).\n`);
