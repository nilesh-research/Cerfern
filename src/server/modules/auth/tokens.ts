import { jwtVerify, SignJWT } from 'jose';
import type { Role } from '@cerfern/shared';
import { env } from '../../config/env';

const ISS = 'cerfern-api';
const AUD = 'cerfern-admin';
const key = () => new TextEncoder().encode(env().ACCESS_TOKEN_SECRET);

export interface AccessClaims {
  sub: string;
  role: Role;
  tv: number;
  sid: string;
}

export async function signAccessToken(c: AccessClaims): Promise<string> {
  return new SignJWT({ role: c.role, tv: c.tv, sid: c.sid })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(c.sub)
    .setIssuer(ISS)
    .setAudience(AUD)
    .setIssuedAt()
    .setExpirationTime(`${env().ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(key());
}

export async function verifyAccessToken(token: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: ISS, audience: AUD, algorithms: ['HS256'] });
    if (typeof payload.sub !== 'string' || typeof payload.tv !== 'number' || typeof payload.sid !== 'string') return null;
    if (payload.role !== 'admin' && payload.role !== 'editor') return null;
    return { sub: payload.sub, role: payload.role, tv: payload.tv, sid: payload.sid };
  } catch {
    return null;
  }
}
