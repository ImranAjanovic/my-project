'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, UserPlus, LogIn } from 'lucide-react';
import { useApp } from './AppProviders';
import type { AuthUser, Team } from '@/lib/types';

const REMEMBERED_NAME_KEY = 'termin_remembered_name';
const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

export function AuthScreen() {
  const { setUser, setGateUnlocked } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState<'login' | 'register'>('login');

  // Login state
  const [loginName, setLoginName] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginRemember, setLoginRemember] = useState(true);

  // Register state
  const [regName, setRegName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regTeam, setRegTeam] = useState<Team>('White');
  const [regBio, setRegBio] = useState('');
  const [regRemember, setRegRemember] = useState(true);
  const [regAvatar, setRegAvatar] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const remembered = localStorage.getItem(REMEMBERED_NAME_KEY);
      if (remembered) {
        setLoginName(remembered);
        setLoginRemember(true);
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setRegAvatar(null);
      setAvatarPreview(null);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setError('Profile picture must be an image file');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError('Profile picture must be 3 MB or smaller');
      e.target.value = '';
      return;
    }
    setError(null);
    setRegAvatar(file);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: loginName,
          password: loginPassword,
          remember: loginRemember,
        }),
      });
      if (res.status === 401) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (data.error === 'Access gate locked') {
          setGateUnlocked(false);
          router.refresh();
          return;
        }
        setError(data.error || 'Invalid name or password');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(data.error || 'Sign in failed');
        return;
      }
      try {
        if (loginRemember) {
          localStorage.setItem(REMEMBERED_NAME_KEY, data.user.name);
        } else {
          localStorage.removeItem(REMEMBERED_NAME_KEY);
        }
      } catch {
        // Ignore
      }
      setUser(data.user);
      router.refresh();
    } catch {
      setError('Network error while signing in');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (regName.trim().length < 2 || regName.trim().length > 24) {
      setError('Name must be between 2 and 24 characters');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (regPassword !== regConfirm) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.set('name', regName.trim());
      fd.set('password', regPassword);
      fd.set('confirmPassword', regConfirm);
      fd.set('team', regTeam);
      fd.set('bio', regBio.trim());
      if (regAvatar) {
        fd.set('avatar', regAvatar);
      }

      const regRes = await fetch('/api/auth/register', {
        method: 'POST',
        body: fd,
      });
      const regData = (await regRes.json().catch(() => ({}))) as {
        ok?: boolean;
        name?: string;
        error?: string;
      };
      if (!regRes.ok || !regData.ok) {
        if (regRes.status === 401 && regData.error === 'Access gate locked') {
          setGateUnlocked(false);
          router.refresh();
          return;
        }
        setError(regData.error || 'Registration failed');
        return;
      }

      // Sign in on the client after server account creation
      const loginRes = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regData.name ?? regName.trim(),
          password: regPassword,
          remember: regRemember,
        }),
      });
      const loginData = (await loginRes.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!loginRes.ok || !loginData.user) {
        setError(loginData.error || 'Account created, please sign in');
        setTab('login');
        setLoginName(regName.trim());
        return;
      }

      try {
        if (regRemember) {
          localStorage.setItem(REMEMBERED_NAME_KEY, loginData.user.name);
        } else {
          localStorage.removeItem(REMEMBERED_NAME_KEY);
        }
      } catch {
        // Ignore
      }
      setUser(loginData.user);
      router.refresh();
    } catch {
      setError('Network error during registration');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-sm"
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h1 className="font-display text-3xl font-extrabold uppercase leading-none tracking-wide">
              Termin
            </h1>
            <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Fridays 7:00 PM • Kod Šabe
            </p>
          </div>
          <span className="rounded-lg bg-[var(--accent)] px-2.5 py-1 font-display text-xs font-extrabold uppercase tracking-wider text-[var(--accent-fg)]">
            6-a-side
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Account mode"
          className="mb-5 grid grid-cols-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1"
        >
          <button
            role="tab"
            type="button"
            aria-selected={tab === 'login'}
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`focus-ring flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-bold transition-colors ${
              tab === 'login'
                ? 'bg-[var(--surface-elevated)] text-[var(--text)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Login
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === 'register'}
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`focus-ring flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-bold transition-colors ${
              tab === 'register'
                ? 'bg-[var(--surface-elevated)] text-[var(--text)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Register
          </button>
        </div>

        <AnimatePresence mode="wait">
          {tab === 'login' ? (
            <motion.form
              key="login"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleLogin}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="login-name"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Player Name
                </label>
                <input
                  id="login-name"
                  type="text"
                  required
                  autoComplete="username"
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  placeholder="Your name"
                  className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={loginRemember}
                  onChange={(e) => setLoginRemember(e.target.checked)}
                  className="h-4 w-4 accent-[var(--text)]"
                />
                <span>Remember me</span>
              </label>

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
                className="focus-ring w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--accent-fg)] transition-opacity disabled:opacity-50"
              >
                {loading ? 'Signing in...' : 'Sign in'}
              </motion.button>
            </motion.form>
          ) : (
            <motion.form
              key="register"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleRegister}
              className="space-y-3.5"
            >
              <div>
                <label
                  htmlFor="reg-name"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Name (2–24 chars)
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Marko"
                  className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    Password (min 6)
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-confirm"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="reg-confirm"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={regConfirm}
                    onChange={(e) => setRegConfirm(e.target.value)}
                    placeholder="••••••"
                    className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-team"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Team (Fixed after signup)
                </label>
                <select
                  id="reg-team"
                  value={regTeam}
                  onChange={(e) => setRegTeam(e.target.value as Team)}
                  className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-semibold"
                >
                  <option value="White">White</option>
                  <option value="Black">Black</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="reg-avatar"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Profile Picture (optional, max 3 MB)
                </label>
                <div className="flex items-center gap-3">
                  {avatarPreview && (
                    <img
                      src={avatarPreview}
                      alt="Selected avatar preview"
                      className="h-11 w-11 rounded-full border border-[var(--border)] object-cover"
                    />
                  )}
                  <label
                    htmlFor="reg-avatar"
                    className="focus-within:outline-2 focus-within:outline-[var(--accent)] flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>{regAvatar ? regAvatar.name : 'Choose image'}</span>
                    <input
                      id="reg-avatar"
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="reg-bio"
                    className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    Short Bio (optional)
                  </label>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {regBio.length}/180
                  </span>
                </div>
                <textarea
                  id="reg-bio"
                  rows={2}
                  maxLength={180}
                  value={regBio}
                  onChange={(e) => setRegBio(e.target.value)}
                  placeholder="Preferred position, left foot, etc."
                  className="focus-ring w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={regRemember}
                  onChange={(e) => setRegRemember(e.target.checked)}
                  className="h-4 w-4 accent-[var(--text)]"
                />
                <span>Remember me</span>
              </label>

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
                className="focus-ring w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--accent-fg)] transition-opacity disabled:opacity-50"
              >
                {loading ? 'Creating account...' : 'Create account'}
              </motion.button>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
