import { getAuthenticatedUser, isGateUnlocked } from '@/lib/auth';
import { AdminPanelScreen } from '@/components/AdminPanelScreen';
import { AppShell } from '@/components/AppShell';
import { AuthScreen } from '@/components/AuthScreen';
import { GateScreen } from '@/components/GateScreen';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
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
      <AdminPanelScreen />
    </AppShell>
  );
}
