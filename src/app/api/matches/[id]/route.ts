import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { toSignedAvatarUrl } from '@/lib/storage';
import { isUuid } from '@/lib/validation';
import type { CheckinStatus, MatchStatus, Team, VotingStatus } from '@/lib/types';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
  }

  const data = await withUserContext(auth.user.id, async (tx) => {
    const matchRes = await tx.query<{
      id: string;
      starts_at: Date | string;
      stadium: string;
      status: MatchStatus;
      white_goals: number | null;
      black_goals: number | null;
      voting_status: VotingStatus;
      mvp_player_id: string | null;
      is_before_kickoff: boolean;
    }>(
      `
      SELECT
        m.id,
        m.starts_at,
        m.stadium,
        m.status,
        m.white_goals,
        m.black_goals,
        m.voting_status,
        m.mvp_player_id,
        (now() < m.starts_at) AS is_before_kickoff
      FROM public.matches m
      WHERE m.id = $1
      `,
      [id]
    );

    const match = matchRes.rows[0];
    if (!match) return null;

    const rosterRes = await tx.query<{
      id: string;
      name: string;
      team: Team;
      avatar_path: string | null;
      checkin_status: CheckinStatus | null;
    }>(
      `
      SELECT
        p.id,
        p.name,
        p.team,
        p.avatar_path,
        c.status AS checkin_status
      FROM public.profiles p
      LEFT JOIN public.checkins c
        ON c.player_id = p.id
       AND c.match_id = $1
      ORDER BY p.name ASC
      `,
      [id]
    );

    const players = rosterRes.rows.map((r) => ({
      id: r.id,
      name: r.name,
      team: r.team,
      avatarUrl: toSignedAvatarUrl(r.avatar_path),
      status: (r.checkin_status ?? 'no_answer') as CheckinStatus | 'no_answer',
    }));

    const myEntry = players.find((p) => p.id === auth.user.id);

    return {
      match: {
        id: match.id,
        startsAt: new Date(match.starts_at).toISOString(),
        stadium: match.stadium,
        status: match.status,
        whiteGoals: match.white_goals,
        blackGoals: match.black_goals,
        votingStatus: match.voting_status,
        mvpPlayerId: match.mvp_player_id,
        isBeforeKickoff: match.is_before_kickoff,
      },
      myStatus: myEntry?.status ?? 'no_answer',
      players,
    };
  });

  if (!data) {
    return NextResponse.json({ error: 'Match not found' }, { status: 404 });
  }

  return NextResponse.json(data);
}
