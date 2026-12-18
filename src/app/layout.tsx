import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AppProviders } from '@/components/AppProviders';
import { getAuthenticatedUser, isGateUnlocked } from '@/lib/auth';

const displayFont = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const sansFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Termin — Kod Šabe',
  description: 'Friday 6-a-side football at Kod Šabe — White vs Black.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const gateUnlocked = await isGateUnlocked();
  const initialUser = gateUnlocked ? await getAuthenticatedUser() : null;
  const initialTheme = initialUser
    ? initialUser.team === 'White'
      ? 'white'
      : 'black'
    : 'neutral';

  return (
    <html
      lang="en"
      data-theme={initialTheme}
      className={`${displayFont.variable} ${sansFont.variable}`}
      suppressHydrationWarning
    >
      <body className="pitch-bg min-h-screen antialiased selection:bg-[var(--accent)] selection:text-[var(--accent-fg)]">
        <AppProviders initialGateUnlocked={gateUnlocked} initialUser={initialUser}>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
