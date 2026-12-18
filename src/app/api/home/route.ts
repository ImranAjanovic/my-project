import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { toSignedAvatarUrl } from '@/lib/storage';
import type { MatchRecord, MatchStats, MatchStatus, Team, VotingStatus } from '@/lib/types';

interface MatchDbRow {
  id: string;
  starts_at: Date | string;
  stadium: string;
  status: MatchStatus;
  white_goals: number | null;
  black_goals: number | null;
  voting_status: VotingStatus;
  mvp_player_id: string | null;
  mvp_name: string | null;
  mvp_team: Team | null;
  mvp_avatar_path: string | null;
}

function mapMatch(row: MatchDbRow): MatchRecord {
  return {
    id: row.id,
    startsAt: new Date(row.starts_at).toISOString(),
    stadium: row.stadium,
    status: row.status,
    whiteGoals: row.white_goals,
    blackGoals: row.black_goals,
    votingStatus: row.voting_status,
    mvpPlayerId: row.mvp_player_id,
    mvpName: row.mvp_name,
    mvpTeam: row.mvp_team,
    mvpAvatarUrl: toSignedAvatarUrl(row.mvp_avatar_path),
  };
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const data = await withUserContext(auth.user.id, async (tx) => {
    const statsRes = await tx.query<{
      games_played: number;
      white_wins: number;
      black_wins: number;
      draws: number;
      white_goals: number;
      black_goals: number;
      total_goals: number;
    }>(`SELECT * FROM public.match_stats`);

    const s = statsRes.rows[0] ?? {
      games_played: 0,
      white_wins: 0,
      black_wins: 0,
      draws: 0,
      white_goals: 0,
      black_goals: 0,
      total_goals: 0,
    };

    const stats: MatchStats = {
      gamesPlayed: s.games_played,
      whiteWins: s.white_wins,
      blackWins: s.black_wins,
      draws: s.draws,
      whiteGoals: s.white_goals,
      blackGoals: s.black_goals,
      totalGoals: s.total_goals,
    };

    const nextRes = await tx.query<MatchDbRow>(
      `
      SELECT m.*, NULL::text AS mvp_name, NULL::text AS mvp_team, NULL::text AS mvp_avatar_path
      FROM public.matches m
      WHERE m.status = 'scheduled'
      ORDER BY m.starts_at ASC
      LIMIT 1
      `
    );

    const openVotingRes = await tx.query<MatchDbRow & { has_voted: boolean }>(
      `
      SELECT
        m.*,
        p.name AS mvp_name,
        p.team AS mvp_team,
        p.avatar_path AS mvp_avatar_path,
        EXISTS (
          SELECT 1 FROM public.votes v
          WHERE v.match_id = m.id AND v.voter_id = $1
        ) AS has_voted
      FROM public.matches m
      LEFT JOIN public.profiles p ON p.id = m.mvp_player_id
      WHERE m.status = 'completed'
        AND m.voting_status = 'open'
      ORDER BY m.starts_at DESC
      LIMIT 1
      `,
      [auth.user.id]
    );

    const resultsRes = await tx.query<MatchDbRow>(
      `
      SELECT
        m.*,
        p.name AS mvp_name,
        p.team AS mvp_team,
        p.avatar_path AS mvp_avatar_path
      FROM public.matches m
      LEFT JOIN public.profiles p ON p.id = m.mvp_player_id
      WHERE m.status = 'completed'
      ORDER BY m.starts_at DESC
      LIMIT 25
      `
    );

    let nextMatchCheckinStatus: 'coming' | 'cant_play' | 'no_answer' | null = null;
    let nextMatchComingCounts = { white: 0, black: 0 };
    const nextRow = nextRes.rows[0];
    if (nextRow) {
      const myCheckin = await tx.query<{ status: 'coming' | 'cant_play' }>(
        `SELECT status FROM public.checkins WHERE match_id = $1 AND player_id = $2`,
        [nextRow.id, auth.user.id]
      );
      nextMatchCheckinStatus = myCheckin.rows[0]?.status ?? 'no_answer';

      const countsRes = await tx.query<{ team: Team; count: number }>(
        `
        SELECT p.team, COUNT(*)::int AS count
        FROM public.checkins c
        JOIN public.profiles p ON p.id = c.player_id
        WHERE c.match_id = $1 AND c.status = 'coming'
        GROUP BY p.team
        `,
        [nextRow.id]
      );
      for (const r of countsRes.rows) {
        if (r.team === 'White') nextMatchComingCounts.white = r.count;
        if (r.team === 'Black') nextMatchComingCounts.black = r.count;
      }
    }

    return {
      stats,
      nextMatch: nextRow ? mapMatch(nextRow) : null,
      nextMatchCheckinStatus,
      nextMatchComingCounts,
      openVotingMatch: openVotingRes.rows[0]
        ? {
            ...mapMatch(openVotingRes.rows[0]),
            hasVoted: openVotingRes.rows[0].has_voted,
          }
        : null,
      previousResults: resultsRes.rows.map(mapMatch),
    };
  });

  return NextResponse.json(data);
}
