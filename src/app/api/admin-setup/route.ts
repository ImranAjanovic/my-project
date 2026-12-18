import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireGate } from '@/lib/auth';
import { withSystemContext } from '@/lib/db';
import {
  hashPassword,
  isSecureRequest,
  nameToInternalEmail,
  SESSION_COOKIE_NAME,
  SESSION_REMEMBER_MAX_AGE_SECONDS,
  signSessionToken,
} from '@/lib/security';
import { validateName, validatePassword, validateTeam } from '@/lib/validation';

export async function GET() {
  const gateError = await requireGate();
  if (gateError) return gateError;

  const initialized = await withSystemContext(async (tx) => {
    const res = await tx.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM public.user_roles WHERE role = 'admin'`
    );
    return (res.rows[0]?.count ?? 0) > 0;
  });

  return NextResponse.json({ initialized });
}

export async function POST(req: Request) {
  const gateError = await requireGate();
  if (gateError) return gateError;

  const body = (await req.json().catch(() => null)) as {
    name?: unknown;
    password?: unknown;
    confirmPassword?: unknown;
    team?: unknown;
  } | null;

  const nameRes = validateName(body?.name);
  if (!nameRes.ok) {
    return NextResponse.json({ error: nameRes.error }, { status: 400 });
  }
  const passRes = validatePassword(body?.password);
  if (!passRes.ok) {
    return NextResponse.json({ error: passRes.error }, { status: 400 });
  }
  if (body?.confirmPassword !== passRes.value) {
    return NextResponse.json({ error: 'Passwords do not match' }, { status: 400 });
  }
  const teamRes = validateTeam(body?.team ?? 'White');
  if (!teamRes.ok) {
    return NextResponse.json({ error: teamRes.error }, { status: 400 });
  }

  try {
    const created = await withSystemContext(async (tx) => {
      const existingAdmin = await tx.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM public.user_roles WHERE role = 'admin'`
      );
      if ((existingAdmin.rows[0]?.count ?? 0) > 0) {
        return { conflict: 'Admin is already set up' as const };
      }

      const existingName = await tx.query<{ id: string }>(
        `SELECT id FROM public.profiles WHERE lower(trim(name)) = lower(trim($1))`,
        [nameRes.value]
      );
      if (existingName.rows.length > 0) {
        return { conflict: 'A player with that name already exists' as const };
      }

      const uid = crypto.randomUUID();
      const email = nameToInternalEmail(nameRes.value);
      const passwordHash = hashPassword(passRes.value);

      await tx.query(
        `INSERT INTO public.auth_users (id, email, password_hash) VALUES ($1, $2, $3)`,
        [uid, email, passwordHash]
      );
      await tx.query(
        `INSERT INTO public.profiles (id, name, team, bio) VALUES ($1, $2, $3, '')`,
        [uid, nameRes.value, teamRes.value]
      );
      await tx.query(
        `INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin')`,
        [uid]
      );

      return { uid };
    });

    if ('conflict' in created) {
      return NextResponse.json({ error: created.conflict }, { status: 409 });
    }

    const token = signSessionToken(created.uid, true);
    const res = NextResponse.json({
      ok: true,
      user: {
        id: created.uid,
        name: nameRes.value,
        team: teamRes.value,
        bio: '',
        avatarUrl: null,
        isAdmin: true,
      },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_REMEMBER_MAX_AGE_SECONDS,
      secure: isSecureRequest(req),
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create admin';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
