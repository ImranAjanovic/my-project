import { getAuthenticatedUser, isGateUnlocked } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { AuthScreen } from '@/components/AuthScreen';
import { GateScreen } from '@/components/GateScreen';
import { PlayersDirectoryScreen } from '@/components/PlayersDirectoryScreen';

export const dynamic = 'force-dynamic';

export default async function PlayersPage() {
  const unlocked = await isGateUnlocked();
  if (!unlocked) {
    return <GateScreen />;
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return <AuthScreen />;
  }

  return (
    <AppShell>
      <PlayersDirectoryScreen />
    </AppShell>
  );
}
