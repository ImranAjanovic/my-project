import { getAuthenticatedUser, isGateUnlocked } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { AuthScreen } from '@/components/AuthScreen';
import { GateScreen } from '@/components/GateScreen';
import { VotingScreen } from '@/components/VotingScreen';

export const dynamic = 'force-dynamic';

export default async function MatchVotingPage({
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
      <VotingScreen matchId={id} />
    </AppShell>
  );
}
