import { isGateUnlocked } from '@/lib/auth';
import { withSystemContext } from '@/lib/db';
import { AdminSetupScreen } from '@/components/AdminSetupScreen';
import { GateScreen } from '@/components/GateScreen';

export const dynamic = 'force-dynamic';

export default async function AdminSetupPage() {
  const unlocked = await isGateUnlocked();
  if (!unlocked) {
    return <GateScreen />;
  }

  const initialized = await withSystemContext(async (tx) => {
    const res = await tx.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM public.user_roles WHERE role = 'admin'`
    );
    return (res.rows[0]?.count ?? 0) > 0;
  });

  return <AdminSetupScreen initialized={initialized} />;
}
