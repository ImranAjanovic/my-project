import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { withSystemContext, withUserContext } from '@/lib/db';
import { hashPassword, nameToInternalEmail } from '@/lib/security';
import { removePrivateAvatar } from '@/lib/storage';
import { isUuid, validateName, validatePassword, validateTeam } from '@/lib/validation';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid player ID' }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as {
    team?: unknown;
    name?: unknown;
    newPassword?: unknown;
  } | null;

  try {
    if (body?.team !== undefined) {
      const teamRes = validateTeam(body.team);
      if (!teamRes.ok) {
        return NextResponse.json({ error: teamRes.error }, { status: 400 });
      }
      const updated = await withUserContext(admin.user.id, async (tx) => {
        const res = await tx.query<{ id: string }>(
          `UPDATE public.profiles SET team = $1 WHERE id = $2 RETURNING id`,
          [teamRes.value, id]
        );
        return res.rows[0] ?? null;
      });
      if (!updated) {
        return NextResponse.json({ error: 'Player not found' }, { status: 404 });
      }
    }

    if (body?.name !== undefined) {
      const nameRes = validateName(body.name);
      if (!nameRes.ok) {
        return NextResponse.json({ error: nameRes.error }, { status: 400 });
      }
      // Verify admin inside RLS context, then update profile name and auth email
      const verified = await withUserContext(admin.user.id, async (tx) => {
        const dup = await tx.query<{ id: string }>(
          `SELECT id FROM public.profiles WHERE lower(trim(name)) = lower(trim($1)) AND id <> $2`,
          [nameRes.value, id]
        );
        if (dup.rows.length > 0) {
          throw new Error('Another player already has that name');
        }
        const res = await tx.query<{ id: string }>(
          `UPDATE public.profiles SET name = $1 WHERE id = $2 RETURNING id`,
          [nameRes.value, id]
        );
        return res.rows[0] ?? null;
      });
      if (!verified) {
        return NextResponse.json({ error: 'Player not found' }, { status: 404 });
      }
      const email = nameToInternalEmail(nameRes.value);
      await withSystemContext(async (tx) => {
        await tx.query(`UPDATE public.auth_users SET email = $1 WHERE id = $2`, [
          email,
          id,
        ]);
      });
    }

    if (body?.newPassword !== undefined) {
      const passRes = validatePassword(body.newPassword);
      if (!passRes.ok) {
        return NextResponse.json({ error: passRes.error }, { status: 400 });
      }
      // Ensure target player exists and caller is admin via RLS context
      const exists = await withUserContext(admin.user.id, async (tx) => {
        const r = await tx.query<{ id: string }>(
          `SELECT id FROM public.profiles WHERE id = $1`,
          [id]
        );
        return r.rows.length > 0;
      });
      if (!exists) {
        return NextResponse.json({ error: 'Player not found' }, { status: 404 });
      }
      const newHash = hashPassword(passRes.value);
      await withSystemContext(async (tx) => {
        await tx.query(`UPDATE public.auth_users SET password_hash = $1 WHERE id = $2`, [
          newHash,
          id,
        ]);
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Player update failed';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid player ID' }, { status: 400 });
  }

  if (id === admin.user.id) {
    return NextResponse.json(
      { error: 'Admin cannot remove their own account' },
      { status: 400 }
    );
  }

  try {
    const deleted = await withUserContext(admin.user.id, async (tx) => {
      const res = await tx.query<{ id: string; avatar_path: string | null }>(
        `DELETE FROM public.profiles WHERE id = $1 RETURNING id, avatar_path`,
        [id]
      );
      return res.rows[0] ?? null;
    });

    if (!deleted) {
      return NextResponse.json({ error: 'Player not found' }, { status: 404 });
    }

    await removePrivateAvatar(deleted.avatar_path);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to remove player';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
