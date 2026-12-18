'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Trophy, Users } from 'lucide-react';
import { useApp } from './AppProviders';
import { Avatar } from './ui/Avatar';
import { PageTransition } from './ui/PageTransition';
import type { PlayerSummary, Team } from '@/lib/types';

export function PlayersDirectoryScreen() {
  const { setGateUnlocked } = useApp();
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/players', { cache: 'no-store' });
      if (res.status === 401) {
        setGateUnlocked(false);
        return;
      }
      const body = (await res.json().catch(() => ({}))) as {
        players?: PlayerSummary[];
        error?: string;
      };
      if (!res.ok || !body.players) {
        throw new Error(body.error || 'Failed to load players');
      }
      setPlayers(body.players);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load directory');
    } finally {
      setLoading(false);
    }
  }, [setGateUnlocked]);

  useEffect(() => {
    void loadPlayers();
  }, [loadPlayers]);

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <p className="text-sm font-semibold text-red-500">{error}</p>
        <button
          type="button"
          onClick={() => void loadPlayers()}
          className="focus-ring mt-3 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)]"
        >
          Retry
        </button>
      </div>
    );
  }

  const teams: Team[] = ['White', 'Black'];

  return (
    <PageTransition className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide">
            Squad Directory
          </h1>
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {players.length} registered {players.length === 1 ? 'player' : 'players'}
          </p>
        </div>
        <Users className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {teams.map((team) => {
          const members = players.filter((p) => p.team === team);
          return (
            <section
              key={team}
              aria-label={`${team} team players`}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4"
            >
              <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-3.5 w-3.5 rounded-full border ${
                      team === 'White'
                        ? 'border-[var(--team-white-border)] bg-[var(--team-white-bg)]'
                        : 'border-[var(--team-black-border)] bg-[var(--team-black-bg)]'
                    }`}
                  />
                  <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide">
                    {team} Team
                  </h2>
                </div>
                <span className="text-xs font-bold text-[var(--text-muted)]">
                  {members.length}
                </span>
              </div>

              {members.length === 0 ? (
                <p className="py-6 text-center text-xs font-medium text-[var(--text-muted)]">
                  No players in {team} yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {members.map((player) => (
                    <li key={player.id}>
                      <Link
                        href={`/players/${player.id}`}
                        className="focus-ring flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 transition-colors hover:border-[var(--accent)]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            name={player.name}
                            avatarUrl={player.avatarUrl}
                            team={player.team}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold">{player.name}</p>
                            <p className="truncate text-xs text-[var(--text-muted)]">
                              {player.bio || 'No bio yet'}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 text-xs font-bold">
                          <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5">
                            {player.gamesPlayed}G
                          </span>
                          {player.mvpCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-0.5 text-[var(--accent-fg)]">
                              <Trophy className="h-3 w-3" aria-hidden="true" />
                              {player.mvpCount}
                            </span>
                          )}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </PageTransition>
  );
}
