import { NextResponse } from 'next/server';
import { isGateUnlocked } from '@/lib/auth';
import {
  computeGateCookieToken,
  GATE_COOKIE_NAME,
  GATE_MAX_AGE_SECONDS,
  isSecureRequest,
  verifyAccessPassword,
} from '@/lib/security';

export async function GET() {
  try {
    const unlocked = await isGateUnlocked();
    return NextResponse.json({ unlocked });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server configuration error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password) {
      return NextResponse.json({ error: 'Password is required' }, { status: 400 });
    }
    if (!verifyAccessPassword(password)) {
      return NextResponse.json({ error: 'Incorrect group password' }, { status: 401 });
    }
    const token = computeGateCookieToken();
    const res = NextResponse.json({ unlocked: true });
    res.cookies.set(GATE_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: GATE_MAX_AGE_SECONDS,
      secure: isSecureRequest(req),
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to verify password';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
