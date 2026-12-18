'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle2, Shield } from 'lucide-react';
import { useApp } from './AppProviders';
import type { AuthUser, Team } from '@/lib/types';

export function AdminSetupScreen({ initialized }: { initialized: boolean }) {
  const { setUser } = useApp();
  const router = useRouter();

  const [done, setDone] = useState(initialized);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [team, setTeam] = useState<Team>('White');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (done) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 text-center shadow-sm">
          <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-500" aria-hidden="true" />
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide">
            Admin is already set up
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Only one owner account is allowed for Termin.
          </p>
          <Link
            href="/"
            className="focus-ring mt-5 inline-flex items-center justify-center rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--accent-fg)]"
          >
            Go to Termin
          </Link>
        </div>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2 || name.trim().length > 24) {
      setError('Name must be between 2 and 24 characters');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/admin-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          password,
          confirmPassword,
          team,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (res.status === 409 && data.error === 'Admin is already set up') {
        setDone(true);
        return;
      }
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not complete admin setup');
        return;
      }
      try {
        localStorage.setItem('termin_remembered_name', data.user.name);
      } catch {
        // Ignore
      }
      setUser(data.user);
      router.push('/admin');
      router.refresh();
    } catch {
      setError('Network error during admin setup');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-sm"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)]">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide">
              Owner Admin Setup
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              First-run setup for Termin • Kod Šabe
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-name"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Owner Name (2–24 chars)
            </label>
            <input
              id="admin-name"
              type="text"
              required
              minLength={2}
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Organizer name"
              className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium"
            />
          </div>

          <div>
            <label
              htmlFor="admin-team"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Team
            </label>
            <select
              id="admin-team"
              value={team}
              onChange={(e) => setTeam(e.target.value as Team)}
              className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-semibold"
            >
              <option value="White">White</option>
              <option value="Black">Black</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Password (min 6)
            </label>
            <input
              id="admin-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium"
            />
          </div>

          <div>
            <label
              htmlFor="admin-confirm"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Confirm Password
            </label>
            <input
              id="admin-confirm"
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••"
              className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium"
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
            disabled={loading}
            className="focus-ring w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--accent-fg)] disabled:opacity-50"
          >
            {loading ? 'Creating admin...' : 'Complete Admin Setup'}
          </motion.button>
        </form>
      </motion.div>
    </div>
  );
}
