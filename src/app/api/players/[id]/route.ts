import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { toSignedAvatarUrl } from '@/lib/storage';
import { isUuid } from '@/lib/validation';
import type { Team } from '@/lib/types';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid player ID' }, { status: 400 });
  }

  const player = await withUserContext(auth.user.id, async (tx) => {
    const res = await tx.query<{
      id: string;
      name: string;
      team: Team;
      bio: string;
      avatar_path: string | null;
      games_played: number;
      mvp_count: number;
      created_at: Date | string;
    }>(
      `
      SELECT
        p.id,
        p.name,
        p.team,
        p.bio,
        p.avatar_path,
        ps.games_played,
        ps.mvp_count,
        p.created_at
      FROM public.profiles p
      JOIN public.player_stats ps ON ps.player_id = p.id
      WHERE p.id = $1
      `,
      [id]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      team: r.team,
      bio: r.bio,
      avatarUrl: toSignedAvatarUrl(r.avatar_path),
      gamesPlayed: r.games_played,
      mvpCount: r.mvp_count,
      createdAt: new Date(r.created_at).toISOString(),
    };
  });

  if (!player) {
    return NextResponse.json({ error: 'Player not found' }, { status: 404 });
  }

  return NextResponse.json({ player });
}
