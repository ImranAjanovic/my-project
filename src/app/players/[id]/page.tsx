import { getAuthenticatedUser, isGateUnlocked } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { AuthScreen } from '@/components/AuthScreen';
import { GateScreen } from '@/components/GateScreen';
import { PlayerProfileScreen } from '@/components/PlayerProfileScreen';

export const dynamic = 'force-dynamic';

export default async function PlayerDetailPage({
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
      <PlayerProfileScreen playerId={id} />
    </AppShell>
  );
}
