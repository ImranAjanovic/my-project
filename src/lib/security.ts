import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

export const GATE_COOKIE_NAME = 'termin_gate';
export const SESSION_COOKIE_NAME = 'termin_session';
export const GATE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const SESSION_REMEMBER_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const GATE_FIXED_PAYLOAD = 'termin-gate-unlocked-v1';

function getAccessPassword(): string {
  const pw = process.env.TERMIN_ACCESS_PASSWORD;
  if (!pw) {
    throw new Error('TERMIN_ACCESS_PASSWORD is not configured');
  }
  return pw;
}

function getAuthSecret(): string {
  return process.env.TERMIN_AUTH_SECRET || getAccessPassword();
}

export function isSecureRequest(req?: NextRequest | Request): boolean {
  if (!req) return false;
  const proto = req.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return req.url.startsWith('https://');
}

export function verifyAccessPassword(candidate: string): boolean {
  const expected = getAccessPassword();
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function computeGateCookieToken(): string {
  return crypto
    .createHmac('sha256', getAccessPassword())
    .update(GATE_FIXED_PAYLOAD)
    .digest('hex');
}

export function verifyGateCookieToken(token: string | undefined | null): boolean {
  if (!token) return false;
  try {
    const expected = computeGateCookieToken();
    const a = Buffer.from(token, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  uid: string;
  remember: boolean;
  iat: number;
  exp: number;
}

export function signSessionToken(uid: string, remember: boolean): string {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + (remember ? SESSION_REMEMBER_MAX_AGE_SECONDS : 60 * 60 * 24);
  const payload: SessionPayload = { uid, remember, iat: now, exp };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getAuthSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < now) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function nameToInternalEmail(name: string): string {
  const normalized = name.trim().toLowerCase();
  return `${Buffer.from(normalized, 'utf8').toString('hex')}@termin.local`;
}

export function signAvatarPath(avatarPath: string, ttlSeconds = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(`${avatarPath}:${exp}`)
    .digest('hex');
  return `/api/avatars?path=${encodeURIComponent(avatarPath)}&exp=${exp}&sig=${sig}`;
}

export function verifyAvatarSignature(
  avatarPath: string,
  expStr: string | null,
  sig: string | null
): boolean {
  if (!avatarPath || !expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  try {
    const expected = crypto
      .createHmac('sha256', getAuthSecret())
      .update(`${avatarPath}:${exp}`)
      .digest('hex');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
