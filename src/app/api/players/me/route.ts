import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { removePrivateAvatar, savePrivateAvatar, toSignedAvatarUrl } from '@/lib/storage';
import { validateBio } from '@/lib/validation';
import type { Team } from '@/lib/types';

export async function PATCH(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const contentType = req.headers.get('content-type') || '';
  let bioInput: unknown;
  let avatarFile: File | null = null;
  let removeAvatar = false;

  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData().catch(() => null);
    if (!form) {
      return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
    }
    bioInput = form.get('bio');
    removeAvatar = form.get('removeAvatar') === 'true';
    const fileEntry = form.get('avatar');
    if (fileEntry instanceof File && fileEntry.size > 0) {
      avatarFile = fileEntry;
    }
  } else {
    const body = (await req.json().catch(() => null)) as {
      bio?: unknown;
      removeAvatar?: unknown;
    } | null;
    bioInput = body?.bio;
    removeAvatar = body?.removeAvatar === true;
  }

  const bioRes = validateBio(bioInput);
  if (!bioRes.ok) {
    return NextResponse.json({ error: bioRes.error }, { status: 400 });
  }

  let newAvatarPath: string | null = null;
  try {
    if (avatarFile) {
      newAvatarPath = await savePrivateAvatar(auth.user.id, avatarFile);
    }

    const updated = await withUserContext(auth.user.id, async (tx) => {
      const currentRes = await tx.query<{ avatar_path: string | null }>(
        `SELECT avatar_path FROM public.profiles WHERE id = $1`,
        [auth.user.id]
      );
      const oldAvatarPath = currentRes.rows[0]?.avatar_path ?? null;

      let nextAvatarPath = oldAvatarPath;
      if (newAvatarPath) {
        nextAvatarPath = newAvatarPath;
      } else if (removeAvatar) {
        nextAvatarPath = null;
      }

      const res = await tx.query<{
        id: string;
        name: string;
        team: Team;
        bio: string;
        avatar_path: string | null;
      }>(
        `
        UPDATE public.profiles
        SET bio = $1, avatar_path = $2
        WHERE id = $3
        RETURNING id, name, team, bio, avatar_path
        `,
        [bioRes.value, nextAvatarPath, auth.user.id]
      );

      return { row: res.rows[0], oldAvatarPath, nextAvatarPath };
    });

    if (
      updated.oldAvatarPath &&
      updated.oldAvatarPath !== updated.nextAvatarPath
    ) {
      await removePrivateAvatar(updated.oldAvatarPath);
    }

    return NextResponse.json({
      user: {
        id: updated.row.id,
        name: updated.row.name,
        team: updated.row.team,
        bio: updated.row.bio,
        avatarUrl: toSignedAvatarUrl(updated.row.avatar_path),
        isAdmin: auth.user.isAdmin,
      },
    });
  } catch (err) {
    await removePrivateAvatar(newAvatarPath);
    const message = err instanceof Error ? err.message : 'Failed to update profile';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
