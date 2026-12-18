import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { toSignedAvatarUrl } from '@/lib/storage';
import type { MatchStatus, Team, VotingStatus } from '@/lib/types';

export async function GET() {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const data = await withUserContext(admin.user.id, async (tx) => {
    const matchesRes = await tx.query<{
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
    }>(
      `
      SELECT
        m.*,
        p.name AS mvp_name,
        p.team AS mvp_team,
        p.avatar_path AS mvp_avatar_path
      FROM public.matches m
      LEFT JOIN public.profiles p ON p.id = m.mvp_player_id
      ORDER BY m.starts_at DESC
      `
    );

    const openTallies: Record<
      string,
      Array<{
        candidateId: string;
        candidateName: string;
        candidateTeam: Team;
        candidateAvatarUrl: string | null;
        voteCount: number;
      }>
    > = {};

    for (const m of matchesRes.rows) {
      if (m.status === 'completed' && m.voting_status === 'open') {
        const tallyRes = await tx.query<{
          candidate_id: string;
          candidate_name: string;
          candidate_team: Team;
          candidate_avatar_path: string | null;
          vote_count: string | number;
        }>(`SELECT * FROM public.get_match_vote_tally($1)`, [m.id]);

        openTallies[m.id] = tallyRes.rows.map((r) => ({
          candidateId: r.candidate_id,
          candidateName: r.candidate_name,
          candidateTeam: r.candidate_team,
          candidateAvatarUrl: toSignedAvatarUrl(r.candidate_avatar_path),
          voteCount: Number(r.vote_count),
        }));
      }
    }

    const playersRes = await tx.query<{
      id: string;
      name: string;
      team: Team;
      bio: string;
      avatar_path: string | null;
      games_played: number;
      mvp_count: number;
      is_admin: boolean;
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
        public.has_user_role(p.id, 'admin') AS is_admin
      FROM public.profiles p
      JOIN public.player_stats ps ON ps.player_id = p.id
      ORDER BY p.team ASC, p.name ASC
      `
    );

    return {
      matches: matchesRes.rows.map((m) => ({
        id: m.id,
        startsAt: new Date(m.starts_at).toISOString(),
        stadium: m.stadium,
        status: m.status,
        whiteGoals: m.white_goals,
        blackGoals: m.black_goals,
        votingStatus: m.voting_status,
        mvpPlayerId: m.mvp_player_id,
        mvpName: m.mvp_name,
        mvpTeam: m.mvp_team,
        mvpAvatarUrl: toSignedAvatarUrl(m.mvp_avatar_path),
      })),
      openTallies,
      players: playersRes.rows.map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        bio: p.bio,
        avatarUrl: toSignedAvatarUrl(p.avatar_path),
        gamesPlayed: p.games_played,
        mvpCount: p.mvp_count,
        isAdmin: p.is_admin,
      })),
    };
  });

  return NextResponse.json(data);
}
