import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { email as emailSchema } from '@cerfern/shared';
import { connectDb, disconnectDb } from '../db/connect';
import { logger } from '../lib/logger';
import { UserModel } from '../models/system';
import { assertPasswordPolicy, hashPassword } from '../modules/auth/passwords';

/** Read a value from env or prompt (password input is masked). */
async function ask(question: string, envName: string, secret = false): Promise<string> {
  const fromEnv = process.env[envName];
  if (fromEnv) return fromEnv;
  const rl = createInterface({ input: stdin, output: stdout, terminal: true });
  if (secret) {
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    out._writeToOutput = (s: string) => {
      out.output.write(s.includes(question) ? s : '*');
    };
  }
  const answer = await rl.question(question);
  rl.close();
  if (secret) stdout.write('\n');
  return answer.trim();
}

async function main(): Promise<void> {
  const email = emailSchema.parse(await ask('Admin email: ', 'ADMIN_EMAIL'));
  const name = (await ask('Display name: ', 'ADMIN_NAME')) || 'Administrator';
  const password = await ask('Temporary password (min 12 chars): ', 'ADMIN_PASSWORD', true);
  await assertPasswordPolicy(password, [email.split('@')[0] ?? '', name]);
  await connectDb();
  const exists = await UserModel.exists({ email });
  if (exists && !process.argv.includes('--reset'))
    throw new Error('A user with that email already exists (use --reset to reset its password).');
  const passwordHash = await hashPassword(password);
  await UserModel.updateOne(
    { email },
    {
      $set: {
        email,
        name,
        role: 'admin',
        passwordHash,
        mustChangePassword: true,
        disabled: false,
        failedLogins: 0,
        lockedUntil: null,
        // Break-glass for a lost authenticator (or a changed APP_SECRET): `--disable-2fa` turns two-factor off.
        ...(process.argv.includes('--disable-2fa') ? { totpEnabled: false, totpSecret: null, recoveryCodes: [] } : {}),
      },
      $inc: { tokenVersion: 1 },
    },
    { upsert: true },
  );
  logger.info('admin account ready - you will be asked to change the password at first sign-in');
}

main()
  .catch((err: unknown) => {
    logger.error({ err: err instanceof Error ? err.message : err }, 'admin:create failed');
    process.exitCode = 1;
  })
  .finally(() => void disconnectDb());
