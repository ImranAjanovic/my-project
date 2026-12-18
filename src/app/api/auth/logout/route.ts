import { NextResponse } from 'next/server';
import { requireGate } from '@/lib/auth';
import { isSecureRequest, SESSION_COOKIE_NAME } from '@/lib/security';

export async function POST(req: Request) {
  const gateError = await requireGate();
  if (gateError) return gateError;

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: isSecureRequest(req),
  });
  return res;
}
