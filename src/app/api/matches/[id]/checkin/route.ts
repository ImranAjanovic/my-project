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

  const body = (await req.json().catch(() => null)) as { status?: unknown } | null;
  const status = body?.status;
  if (status !== 'coming' && status !== 'cant_play') {
    return NextResponse.json({ error: 'Status must be coming or cant_play' }, { status: 400 });
  }

  try {
    await withUserContext(auth.user.id, async (tx) => {
      await tx.query(
        `
        INSERT INTO public.checkins (match_id, player_id, status, updated_at)
        VALUES ($1, $2, $3, now())
        ON CONFLICT (match_id, player_id)
        DO UPDATE SET status = EXCLUDED.status, updated_at = now()
        `,
        [id, auth.user.id, status]
      );
    });
    return NextResponse.json({ ok: true, status });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Check-in failed';
    if (message.includes('row-level security')) {
      return NextResponse.json(
        { error: 'Check-in is closed after kickoff or for non-scheduled matches' },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
