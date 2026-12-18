import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { isUuid } from '@/lib/validation';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as { candidateId?: unknown } | null;
  const candidateId = typeof body?.candidateId === 'string' ? body.candidateId : '';
  if (!isUuid(candidateId)) {
    return NextResponse.json({ error: 'Valid candidate is required' }, { status: 400 });
  }

  if (candidateId === auth.user.id) {
    return NextResponse.json({ error: 'You cannot vote for yourself' }, { status: 400 });
  }

  try {
    await withUserContext(auth.user.id, async (tx) => {
      await tx.query(
        `
        INSERT INTO public.votes (match_id, voter_id, candidate_id)
        VALUES ($1, $2, $3)
        `,
        [id, auth.user.id, candidateId]
      );
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to cast vote';
    if (message.includes('duplicate key') || message.includes('votes_pkey')) {
      return NextResponse.json({ error: 'You have already voted for this match' }, { status: 409 });
    }
    if (message.includes('voter_id <> candidate_id') || message.includes('check')) {
      return NextResponse.json({ error: 'You cannot vote for yourself' }, { status: 400 });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
