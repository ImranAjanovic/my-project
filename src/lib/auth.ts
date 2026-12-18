import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { withUserContext } from './db';
import {
  GATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  verifyGateCookieToken,
  verifySessionToken,
} from './security';
import { toSignedAvatarUrl } from './storage';
import type { AuthUser, Team } from './types';

export async function isGateUnlocked(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(GATE_COOKIE_NAME)?.value;
  return verifyGateCookieToken(token);
}

export async function getAuthenticatedUser(): Promise<AuthUser | null> {
  const unlocked = await isGateUnlocked();
  if (!unlocked) return null;

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(sessionToken);
  if (!payload) return null;

  try {
    const row = await withUserContext(payload.uid, async (tx) => {
      const res = await tx.query<{
        id: string;
        name: string;
        team: Team;
        bio: string;
        avatar_path: string | null;
        is_admin: boolean;
      }>(
        `
        SELECT
          p.id,
          p.name,
          p.team,
          p.bio,
          p.avatar_path,
          public.has_role('admin') AS is_admin
        FROM public.profiles p
        WHERE p.id = $1
        `,
        [payload.uid]
      );
      return res.rows[0] ?? null;
    });

    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      team: row.team,
      bio: row.bio,
      avatarUrl: toSignedAvatarUrl(row.avatar_path),
      isAdmin: row.is_admin,
    };
  } catch {
    return null;
  }
}

export async function requireGate(): Promise<NextResponse | null> {
  const unlocked = await isGateUnlocked();
  if (!unlocked) {
    return NextResponse.json({ error: 'Access gate locked' }, { status: 401 });
  }
  return null;
}

export async function requireAuth(): Promise<
  { user: AuthUser; error?: never } | { user?: never; error: NextResponse }
> {
  const gateError = await requireGate();
  if (gateError) return { error: gateError };

  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      error: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }
  return { user };
}

export async function requireAdmin(): Promise<
  { user: AuthUser; error?: never } | { user?: never; error: NextResponse }
> {
  const auth = await requireAuth();
  if (auth.error) return auth;
  if (!auth.user.isAdmin) {
    return {
      error: NextResponse.json({ error: 'Admin access required' }, { status: 403 }),
    };
  }
  return { user: auth.user };
}
