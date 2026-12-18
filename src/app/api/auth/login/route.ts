import { NextResponse } from 'next/server';
import { requireGate } from '@/lib/auth';
import { withSystemContext } from '@/lib/db';
import {
  isSecureRequest,
  nameToInternalEmail,
  SESSION_COOKIE_NAME,
  SESSION_REMEMBER_MAX_AGE_SECONDS,
  signSessionToken,
  verifyPassword,
} from '@/lib/security';
import { toSignedAvatarUrl } from '@/lib/storage';
import type { Team } from '@/lib/types';

export async function POST(req: Request) {
  const gateError = await requireGate();
  if (gateError) return gateError;

  const body = (await req.json().catch(() => null)) as {
    name?: unknown;
    password?: unknown;
    remember?: unknown;
  } | null;

  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const remember = body?.remember === true;

  if (!name || !password) {
    return NextResponse.json({ error: 'Name and password are required' }, { status: 400 });
  }

  const email = nameToInternalEmail(name);

  const row = await withSystemContext(async (tx) => {
    const res = await tx.query<{
      id: string;
      password_hash: string;
      name: string;
      team: Team;
      bio: string;
      avatar_path: string | null;
      is_admin: boolean;
    }>(
      `
      SELECT
        u.id,
        u.password_hash,
        p.name,
        p.team,
        p.bio,
        p.avatar_path,
        EXISTS (
          SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'admin'
        ) AS is_admin
      FROM public.auth_users u
      JOIN public.profiles p ON p.id = u.id
      WHERE u.email = $1
      `,
      [email]
    );
    return res.rows[0] ?? null;
  });

  if (!row || !verifyPassword(password, row.password_hash)) {
    return NextResponse.json({ error: 'Invalid name or password' }, { status: 401 });
  }

  const token = signSessionToken(row.id, remember);
  const res = NextResponse.json({
    user: {
      id: row.id,
      name: row.name,
      team: row.team,
      bio: row.bio,
      avatarUrl: toSignedAvatarUrl(row.avatar_path),
      isAdmin: row.is_admin,
    },
  });

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecureRequest(req),
    ...(remember ? { maxAge: SESSION_REMEMBER_MAX_AGE_SECONDS } : {}),
  });

  return res;
}
