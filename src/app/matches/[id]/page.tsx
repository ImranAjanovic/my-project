import { getAuthenticatedUser, isGateUnlocked } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { AuthScreen } from '@/components/AuthScreen';
import { CheckinScreen } from '@/components/CheckinScreen';
import { GateScreen } from '@/components/GateScreen';

export const dynamic = 'force-dynamic';

export default async function MatchCheckinPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const unlocked = await isGateUnlocked();
  if (!unlocked) {
    return <GateScreen />;
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return <AuthScreen />;
  }

  const { id } = await params;
  return (
    <AppShell>
      <CheckinScreen matchId={id} />
    </AppShell>
  );
}
