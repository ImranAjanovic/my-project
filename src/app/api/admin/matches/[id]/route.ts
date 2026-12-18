import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { withUserContext } from '@/lib/db';
import { isUuid } from '@/lib/validation';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as {
    action?: unknown;
    startsAt?: unknown;
    whiteGoals?: unknown;
    blackGoals?: unknown;
  } | null;

  const action = body?.action;

  try {
    if (action === 'edit') {
      const startsAtRaw = typeof body?.startsAt === 'string' ? body.startsAt : '';
      const parsed = new Date(startsAtRaw);
      if (!startsAtRaw || Number.isNaN(parsed.getTime())) {
        return NextResponse.json({ error: 'Valid kickoff date and time are required' }, { status: 400 });
      }
      const updated = await withUserContext(admin.user.id, async (tx) => {
        const res = await tx.query<{ id: string }>(
          `
          UPDATE public.matches
          SET starts_at = $1
          WHERE id = $2 AND status = 'scheduled'
          RETURNING id
          `,
          [parsed.toISOString(), id]
        );
        return res.rows[0] ?? null;
      });
      if (!updated) {
        return NextResponse.json({ error: 'Scheduled match not found' }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'cancel') {
      const updated = await withUserContext(admin.user.id, async (tx) => {
        const res = await tx.query<{ id: string }>(
          `
          UPDATE public.matches
          SET status = 'cancelled', white_goals = NULL, black_goals = NULL, voting_status = 'not_open', mvp_player_id = NULL
          WHERE id = $1 AND status = 'scheduled'
          RETURNING id
          `,
          [id]
        );
        return res.rows[0] ?? null;
      });
      if (!updated) {
        return NextResponse.json({ error: 'Scheduled match not found' }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'score') {
      const wg = Number(body?.whiteGoals);
      const bg = Number(body?.blackGoals);
      if (
        !Number.isInteger(wg) ||
        !Number.isInteger(bg) ||
        wg < 0 ||
        bg < 0 ||
        wg > 99 ||
        bg > 99
      ) {
        return NextResponse.json(
          { error: 'Goals must be whole numbers between 0 and 99' },
          { status: 400 }
        );
      }

      const updated = await withUserContext(admin.user.id, async (tx) => {
        const res = await tx.query<{ id: string }>(
          `
          UPDATE public.matches
          SET status = 'completed',
              white_goals = $1,
              black_goals = $2,
              voting_status = 'open',
              mvp_player_id = NULL
          WHERE id = $3 AND status IN ('scheduled', 'completed')
          RETURNING id
          `,
          [wg, bg, id]
        );
        return res.rows[0] ?? null;
      });
      if (!updated) {
        return NextResponse.json({ error: 'Match not found or cancelled' }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Match update failed';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
