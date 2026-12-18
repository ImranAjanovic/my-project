import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { toSignedAvatarUrl } from '@/lib/storage';
import { isUuid } from '@/lib/validation';
import type { Team } from '@/lib/types';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as { mvpPlayerId?: unknown } | null;
  const chosenMvpId = typeof body?.mvpPlayerId === 'string' ? body.mvpPlayerId : null;
  if (chosenMvpId && !isUuid(chosenMvpId)) {
    return NextResponse.json({ error: 'Invalid MVP player ID' }, { status: 400 });
  }

  try {
    const outcome = await withUserContext(admin.user.id, async (tx) => {
      const matchRes = await tx.query<{ status: string; voting_status: string }>(
        `SELECT status, voting_status FROM public.matches WHERE id = $1`,
        [id]
      );
      const match = matchRes.rows[0];
      if (!match) {
        return { kind: 'not_found' as const };
      }
      if (match.status !== 'completed' || match.voting_status !== 'open') {
        return { kind: 'invalid_state' as const };
      }

      const tallyRes = await tx.query<{
        candidate_id: string;
        candidate_name: string;
        candidate_team: Team;
        candidate_avatar_path: string | null;
        vote_count: string | number;
      }>(`SELECT * FROM public.get_match_vote_tally($1)`, [id]);

      const rows = tallyRes.rows.map((r) => ({
        candidateId: r.candidate_id,
        candidateName: r.candidate_name,
        candidateTeam: r.candidate_team,
        candidateAvatarUrl: toSignedAvatarUrl(r.candidate_avatar_path),
        voteCount: Number(r.vote_count),
      }));

      const maxVotes = rows.reduce((max, r) => Math.max(max, r.voteCount), 0);

      if (maxVotes === 0) {
        await tx.query(
          `
          UPDATE public.matches
          SET voting_status = 'closed', mvp_player_id = NULL
          WHERE id = $1
          `,
          [id]
        );
        return { kind: 'closed' as const, mvpPlayerId: null, mvpName: null };
      }

      const leaders = rows.filter((r) => r.voteCount === maxVotes);
      if (leaders.length === 1) {
        const winner = leaders[0];
        await tx.query(
          `
          UPDATE public.matches
          SET voting_status = 'closed', mvp_player_id = $1
          WHERE id = $2
          `,
          [winner.candidateId, id]
        );
        return {
          kind: 'closed' as const,
          mvpPlayerId: winner.candidateId,
          mvpName: winner.candidateName,
        };
      }

      // Tie among leaders
      if (!chosenMvpId) {
        return { kind: 'tie' as const, leaders };
      }

      const picked = leaders.find((l) => l.candidateId === chosenMvpId);
      if (!picked) {
        return { kind: 'invalid_tie_choice' as const, leaders };
      }

      await tx.query(
        `
        UPDATE public.matches
        SET voting_status = 'closed', mvp_player_id = $1
        WHERE id = $2
        `,
        [picked.candidateId, id]
      );

      return {
        kind: 'closed' as const,
        mvpPlayerId: picked.candidateId,
        mvpName: picked.candidateName,
      };
    });

    if (outcome.kind === 'not_found') {
      return NextResponse.json({ error: 'Match not found' }, { status: 404 });
    }
    if (outcome.kind === 'invalid_state') {
      return NextResponse.json({ error: 'Voting is not open for this match' }, { status: 400 });
    }
    if (outcome.kind === 'tie' || outcome.kind === 'invalid_tie_choice') {
      return NextResponse.json(
        {
          tie: true,
          error:
            outcome.kind === 'invalid_tie_choice'
              ? 'Selected player must be one of the tied leaders'
              : 'There is a tie for Player of the Match. Please select the winner.',
          leaders: outcome.leaders,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      ok: true,
      mvpPlayerId: outcome.mvpPlayerId,
      mvpName: outcome.mvpName,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to close voting';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
