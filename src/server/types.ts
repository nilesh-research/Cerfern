import type { SessionUser } from '@cerfern/shared';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express request augmentation requires the global namespace
  namespace Express {
    interface Request {
      user?: SessionUser & { sid: string };
    }
  }
}
export {};
