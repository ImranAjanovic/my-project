import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { toSignedAvatarUrl } from '@/lib/storage';
import type { PlayerSummary, Team } from '@/lib/types';

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const players = await withUserContext(auth.user.id, async (tx) => {
    const res = await tx.query<{
      id: string;
      name: string;
      team: Team;
      bio: string;
      avatar_path: string | null;
      games_played: number;
      mvp_count: number;
    }>(
      `
      SELECT
        p.id,
        p.name,
        p.team,
        p.bio,
        p.avatar_path,
        ps.games_played,
        ps.mvp_count
      FROM public.profiles p
      JOIN public.player_stats ps ON ps.player_id = p.id
      ORDER BY p.team ASC, p.name ASC
      `
    );

    return res.rows.map(
      (r): PlayerSummary => ({
        id: r.id,
        name: r.name,
        team: r.team,
        bio: r.bio,
        avatarUrl: toSignedAvatarUrl(r.avatar_path),
        gamesPlayed: r.games_played,
        mvpCount: r.mvp_count,
      })
    );
  });

  return NextResponse.json({ players });
}
