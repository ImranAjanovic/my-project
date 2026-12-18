'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Lock, ArrowRight } from 'lucide-react';
import { useApp } from './AppProviders';

export function GateScreen() {
  const { setGateUnlocked } = useApp();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        unlocked?: boolean;
        error?: string;
      };
      if (!res.ok || !data.unlocked) {
        setError(data.error || 'Incorrect password');
        return;
      }
      try {
        localStorage.setItem('termin_gate_unlocked', '1');
      } catch {
        // Ignore storage restrictions
      }
      setGateUnlocked(true);
      router.refresh();
    } catch {
      setError('Could not verify password. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-sm"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-extrabold uppercase leading-none tracking-wide">
              Termin
            </h1>
            <p className="mt-1 text-xs font-medium uppercase tracking-widest text-[var(--text-muted)]">
              Private Squad Access
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="gate-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Group Password
            </label>
            <input
              id="gate-password"
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter shared password"
              className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--text)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600"
            >
              {error}
            </p>
          )}

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={loading || !password}
            className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--accent-fg)] transition-opacity disabled:opacity-50"
          >
            <span>{loading ? 'Unlocking...' : 'Unlock Termin'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </motion.button>
        </form>
      </motion.div>
    </div>
  );
}
