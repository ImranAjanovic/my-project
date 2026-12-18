import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireGate } from '@/lib/auth';
import { withSystemContext } from '@/lib/db';
import { hashPassword, nameToInternalEmail } from '@/lib/security';
import { removePrivateAvatar, savePrivateAvatar } from '@/lib/storage';
import { validateBio, validateName, validatePassword, validateTeam } from '@/lib/validation';

export async function POST(req: Request) {
  const gateError = await requireGate();
  if (gateError) return gateError;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid form submission' }, { status: 400 });
  }

  const nameRes = validateName(form.get('name'));
  if (!nameRes.ok) {
    return NextResponse.json({ error: nameRes.error }, { status: 400 });
  }
  const passRes = validatePassword(form.get('password'));
  if (!passRes.ok) {
    return NextResponse.json({ error: passRes.error }, { status: 400 });
  }
  if (form.get('confirmPassword') !== passRes.value) {
    return NextResponse.json({ error: 'Passwords do not match' }, { status: 400 });
  }
  const teamRes = validateTeam(form.get('team'));
  if (!teamRes.ok) {
    return NextResponse.json({ error: teamRes.error }, { status: 400 });
  }
  const bioRes = validateBio(form.get('bio'));
  if (!bioRes.ok) {
    return NextResponse.json({ error: bioRes.error }, { status: 400 });
  }

  const avatarEntry = form.get('avatar');
  const avatarFile = avatarEntry instanceof File && avatarEntry.size > 0 ? avatarEntry : null;

  const uid = crypto.randomUUID();
  let savedAvatarPath: string | null = null;

  try {
    if (avatarFile) {
      savedAvatarPath = await savePrivateAvatar(uid, avatarFile);
    }

    const result = await withSystemContext(async (tx) => {
      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM public.profiles WHERE lower(trim(name)) = lower(trim($1))`,
        [nameRes.value]
      );
      if (existing.rows.length > 0) {
        return { conflict: 'That player name is already taken' as const };
      }

      const email = nameToInternalEmail(nameRes.value);
      const passwordHash = hashPassword(passRes.value);

      await tx.query(
        `INSERT INTO public.auth_users (id, email, password_hash) VALUES ($1, $2, $3)`,
        [uid, email, passwordHash]
      );
      await tx.query(
        `INSERT INTO public.profiles (id, name, team, bio, avatar_path) VALUES ($1, $2, $3, $4, $5)`,
        [uid, nameRes.value, teamRes.value, bioRes.value, savedAvatarPath]
      );

      return { ok: true as const };
    });

    if ('conflict' in result) {
      await removePrivateAvatar(savedAvatarPath);
      return NextResponse.json({ error: result.conflict }, { status: 409 });
    }

    return NextResponse.json({
      ok: true,
      name: nameRes.value,
      team: teamRes.value,
    });
  } catch (err) {
    await removePrivateAvatar(savedAvatarPath);
    const message = err instanceof Error ? err.message : 'Registration failed';
    const status = message.includes('3 MB') || message.includes('image') || message.includes('Unsupported') ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
