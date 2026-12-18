'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import type { AuthUser } from '@/lib/types';

export type AppTheme = 'neutral' | 'white' | 'black';

interface AppContextValue {
  gateUnlocked: boolean;
  setGateUnlocked: (unlocked: boolean) => void;
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  theme: AppTheme;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({
  children,
  initialGateUnlocked,
  initialUser,
}: {
  children: React.ReactNode;
  initialGateUnlocked: boolean;
  initialUser: AuthUser | null;
}) {
  const [gateUnlocked, setGateUnlocked] = useState(initialGateUnlocked);
  const [user, setUser] = useState<AuthUser | null>(initialUser);

  const theme: AppTheme = user
    ? user.team === 'White'
      ? 'white'
      : 'black'
    : 'neutral';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch('/api/me', { cache: 'no-store' });
      if (res.status === 401) {
        setGateUnlocked(false);
        setUser(null);
        return null;
      }
      if (!res.ok) return null;
      const data = (await res.json()) as { user: AuthUser | null };
      setUser(data.user);
      return data.user;
    } catch {
      return null;
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    setUser(null);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <AppContext.Provider
        value={{
          gateUnlocked,
          setGateUnlocked,
          user,
          setUser,
          refreshUser,
          logout,
          theme,
        }}
      >
        {children}
      </AppContext.Provider>
    </MotionConfig>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProviders');
  return ctx;
}
