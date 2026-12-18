import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { toSignedAvatarUrl } from '@/lib/storage';
import { isUuid } from '@/lib/validation';
import type { MatchStatus, Team, VotingStatus } from '@/lib/types';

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
      WHERE m.id = $1
      `,
      [id]
    );
    const match = matchRes.rows[0];
    if (!match) return null;

    const myVoteRes = await tx.query<{ candidate_id: string }>(
      `SELECT candidate_id FROM public.votes WHERE match_id = $1 AND voter_id = $2`,
      [id, auth.user.id]
    );
    const myVoteCandidateId = myVoteRes.rows[0]?.candidate_id ?? null;
    const hasVoted = myVoteCandidateId !== null;

    const candidatesRes = await tx.query<{
      id: string;
      name: string;
      team: Team;
      avatar_path: string | null;
    }>(
      `
      SELECT p.id, p.name, p.team, p.avatar_path
      FROM public.checkins c
      JOIN public.profiles p ON p.id = c.player_id
      WHERE c.match_id = $1
        AND c.status = 'coming'
      ORDER BY p.team ASC, p.name ASC
      `,
      [id]
    );

    const canSeeTally =
      match.status === 'completed' &&
      match.voting_status !== 'not_open' &&
      (hasVoted || match.voting_status === 'closed' || auth.user.isAdmin);

    let tally: Array<{
      candidateId: string;
      candidateName: string;
      candidateTeam: Team;
      candidateAvatarUrl: string | null;
      voteCount: number;
    }> | null = null;

    if (canSeeTally) {
      const tallyRes = await tx.query<{
        candidate_id: string;
        candidate_name: string;
        candidate_team: Team;
        candidate_avatar_path: string | null;
        vote_count: string | number;
      }>(`SELECT * FROM public.get_match_vote_tally($1)`, [id]);

      tally = tallyRes.rows.map((r) => ({
        candidateId: r.candidate_id,
        candidateName: r.candidate_name,
        candidateTeam: r.candidate_team,
        candidateAvatarUrl: toSignedAvatarUrl(r.candidate_avatar_path),
        voteCount: Number(r.vote_count),
      }));
    }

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
        mvpName: match.mvp_name,
        mvpTeam: match.mvp_team,
        mvpAvatarUrl: toSignedAvatarUrl(match.mvp_avatar_path),
      },
      hasVoted,
      myVoteCandidateId,
      canSeeTally,
      candidates: candidatesRes.rows.map((c) => ({
        id: c.id,
        name: c.name,
        team: c.team,
        avatarUrl: toSignedAvatarUrl(c.avatar_path),
      })),
      tally,
    };
  });

  if (!data) {
    return NextResponse.json({ error: 'Match not found' }, { status: 404 });
  }

  return NextResponse.json(data);
}
