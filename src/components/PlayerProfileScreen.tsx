'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowLeft, Check, Trash2, Trophy, Upload } from 'lucide-react';
import { useApp } from './AppProviders';
import { Avatar } from './ui/Avatar';
import { PageTransition } from './ui/PageTransition';
import type { AuthUser, Team } from '@/lib/types';

interface PlayerProfileData {
  id: string;
  name: string;
  team: Team;
  bio: string;
  avatarUrl: string | null;
  gamesPlayed: number;
  mvpCount: number;
}

const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

export function PlayerProfileScreen({ playerId }: { playerId: string }) {
  const { user, setUser, setGateUnlocked } = useApp();
  const [player, setPlayer] = useState<PlayerProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bio, setBio] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const isOwn = user?.id === playerId;

  const loadPlayer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/players/${playerId}`, { cache: 'no-store' });
      if (res.status === 401) {
        setGateUnlocked(false);
        return;
      }
      const body = (await res.json().catch(() => ({}))) as {
        player?: PlayerProfileData;
        error?: string;
      };
      if (!res.ok || !body.player) {
        throw new Error(body.error || 'Player not found');
      }
      setPlayer(body.player);
      setBio(body.player.bio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [playerId, setGateUnlocked]);

  useEffect(() => {
    void loadPlayer();
  }, [loadPlayer]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setAvatarFile(null);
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
    setAvatarFile(file);
    setRemoveAvatar(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const fd = new FormData();
      fd.set('bio', bio.trim());
      fd.set('removeAvatar', removeAvatar ? 'true' : 'false');
      if (avatarFile) {
        fd.set('avatar', avatarFile);
      }
      const res = await fetch('/api/players/me', {
        method: 'PATCH',
        body: fd,
      });
      const body = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !body.user) {
        setError(body.error || 'Could not update profile');
        return;
      }
      setUser(body.user);
      setAvatarFile(null);
      setRemoveAvatar(false);
      setSavedMsg('Profile updated');
      await loadPlayer();
    } catch {
      setError('Network error while saving profile');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
    );
  }

  if (!player) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <p className="text-sm font-semibold text-red-500">{error || 'Player not found'}</p>
        <Link
          href="/players"
          className="focus-ring mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Players Directory
        </Link>
      </div>
    );
  }

  return (
    <PageTransition className="space-y-4">
      <Link
        href="/players"
        className="focus-ring inline-flex items-center gap-1.5 rounded-lg text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Players
      </Link>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <Avatar
            name={player.name}
            avatarUrl={player.avatarUrl}
            team={player.team}
            size="xl"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide">
                {player.name}
              </h1>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  player.team === 'White'
                    ? 'border-[var(--team-white-border)] bg-[var(--team-white-bg)] text-[var(--team-white-fg)]'
                    : 'border-[var(--team-black-border)] bg-[var(--team-black-bg)] text-[var(--team-black-fg)]'
                }`}
              >
                {player.team} Team
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              {player.bio || 'No bio added yet.'}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
            <span className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Games Played
            </span>
            <span className="mt-1 block font-display text-4xl font-extrabold">
              {player.gamesPlayed}
            </span>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
            <span className="flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              MVP Awards
            </span>
            <span className="mt-1 block font-display text-4xl font-extrabold">
              {player.mvpCount}
            </span>
          </div>
        </div>
      </div>

      {isOwn && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
              Edit Your Profile
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Name and team can only be changed by the admin.
            </p>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="profile-bio"
                className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Bio
              </label>
              <span className="text-[11px] text-[var(--text-muted)]">{bio.length}/180</span>
            </div>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={180}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Write a short bio..."
              className="focus-ring w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium"
            />
          </div>

          <div>
            <label
              htmlFor="profile-avatar"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Profile Picture (max 3 MB)
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="profile-avatar"
                className="focus-within:outline-2 focus-within:outline-[var(--accent)] inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{avatarFile ? avatarFile.name : 'Upload new image'}</span>
                <input
                  id="profile-avatar"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              {player.avatarUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setRemoveAvatar((v) => !v);
                    setAvatarFile(null);
                  }}
                  className={`focus-ring inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                    removeAvatar
                      ? 'border-red-500 bg-red-500/10 text-red-600'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {removeAvatar ? 'Will remove picture' : 'Remove picture'}
                </button>
              )}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600"
            >
              {error}
            </p>
          )}
          {savedMsg && (
            <p className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-600">
              <Check className="h-4 w-4" aria-hidden="true" />
              {savedMsg}
            </p>
          )}

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={saving}
            className="focus-ring rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--accent-fg)] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </motion.button>
        </form>
      )}
    </PageTransition>
  );
}
