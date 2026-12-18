'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Home, LogOut, Shield, User, Users } from 'lucide-react';
import { useApp } from './AppProviders';
import { Avatar } from './ui/Avatar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useApp();
  const pathname = usePathname();
  const router = useRouter();

  if (!user) return <>{children}</>;

  const navItems = [
    { href: '/', label: 'Home', icon: Home, active: pathname === '/' || pathname.startsWith('/matches/') },
    { href: '/players', label: 'Players', icon: Users, active: pathname === '/players' },
    {
      href: `/players/${user.id}`,
      label: 'Profile',
      icon: User,
      active: pathname === `/players/${user.id}`,
    },
    ...(user.isAdmin
      ? [{ href: '/admin', label: 'Admin', icon: Shield, active: pathname === '/admin' }]
      : []),
  ];

  async function handleLogout() {
    await logout();
    router.push('/');
    router.refresh();
  }

  return (
    <div className="min-h-screen pb-24 sm:pb-10">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link
            href="/"
            className="focus-ring flex items-center gap-2.5 rounded-lg"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] font-display text-lg font-extrabold text-[var(--accent-fg)]">
              T
            </span>
            <div className="leading-tight">
              <span className="font-display text-xl font-extrabold uppercase tracking-wide">
                Termin
              </span>
              <span className="block text-[11px] font-medium uppercase tracking-widest text-[var(--text-muted)]">
                Kod Šabe
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 sm:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`focus-ring relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                    item.active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href={`/players/${user.id}`}
              className="focus-ring flex items-center gap-2 rounded-full pr-1"
              title={`${user.name} (${user.team})`}
            >
              <Avatar name={user.name} avatarUrl={user.avatarUrl} team={user.team} size="sm" />
              <div className="hidden text-left leading-tight md:block">
                <span className="block text-xs font-bold">{user.name}</span>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {user.team} Team
                </span>
              </div>
            </Link>
            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={handleLogout}
              aria-label="Log out"
              className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </motion.button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-5">{children}</main>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md sm:hidden"
      >
        <div
          className={`mx-auto grid max-w-md ${
            navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`focus-ring flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
                  item.active
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                    item.active ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : ''
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
