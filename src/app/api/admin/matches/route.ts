import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { withUserContext } from '@/lib/db';

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const body = (await req.json().catch(() => null)) as { startsAt?: unknown } | null;
  const startsAtRaw = typeof body?.startsAt === 'string' ? body.startsAt : '';
  const parsedDate = new Date(startsAtRaw);
  if (!startsAtRaw || Number.isNaN(parsedDate.getTime())) {
    return NextResponse.json({ error: 'Valid kickoff date and time are required' }, { status: 400 });
  }

  try {
    const match = await withUserContext(admin.user.id, async (tx) => {
      const res = await tx.query<{
        id: string;
        starts_at: Date | string;
        stadium: string;
        status: string;
      }>(
        `
        INSERT INTO public.matches (starts_at, stadium, status, voting_status)
        VALUES ($1, 'Kod Šabe', 'scheduled', 'not_open')
        RETURNING id, starts_at, stadium, status
        `,
        [parsedDate.toISOString()]
      );
      return res.rows[0];
    });

    return NextResponse.json({
      match: {
        id: match.id,
        startsAt: new Date(match.starts_at).toISOString(),
        stadium: match.stadium,
        status: match.status,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create match';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
