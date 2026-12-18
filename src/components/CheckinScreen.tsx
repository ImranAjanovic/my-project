'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Lock,
  MapPin,
  X,
} from 'lucide-react';
import { useApp } from './AppProviders';
import { Avatar } from './ui/Avatar';
import { PageTransition } from './ui/PageTransition';
import { formatHeroMatchLabel } from '@/lib/dates';
import type { CheckinStatus, MatchStatus, Team, VotingStatus } from '@/lib/types';

interface RosterPlayer {
  id: string;
  name: string;
  team: Team;
  avatarUrl: string | null;
  status: CheckinStatus | 'no_answer';
}

interface MatchDetailPayload {
  match: {
    id: string;
    startsAt: string;
    stadium: string;
    status: MatchStatus;
    whiteGoals: number | null;
    blackGoals: number | null;
    votingStatus: VotingStatus;
    mvpPlayerId: string | null;
    isBeforeKickoff: boolean;
  };
  myStatus: CheckinStatus | 'no_answer';
  players: RosterPlayer[];
}

export function CheckinScreen({ matchId }: { matchId: string }) {
  const { user, setGateUnlocked } = useApp();
  const [data, setData] = useState<MatchDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<Team>(user?.team ?? 'White');

  useEffect(() => {
    if (user?.team) {
      setMobileTab(user.team);
    }
  }, [user?.team]);

  const loadMatch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}`, { cache: 'no-store' });
      if (res.status === 401) {
        setGateUnlocked(false);
        return;
      }
      const body = (await res.json().catch(() => ({}))) as MatchDetailPayload & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Could not load match');
      }
      setData(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load check-in');
    } finally {
      setLoading(false);
    }
  }, [matchId, setGateUnlocked]);

  useEffect(() => {
    void loadMatch();
  }, [loadMatch]);

  async function handleCheckin(status: CheckinStatus) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(body.error || 'Could not update check-in');
        return;
      }
      await loadMatch();
    } catch {
      setError('Network error while saving check-in');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <p className="text-sm font-semibold text-red-500">{error || 'Match not found'}</p>
        <Link
          href="/"
          className="focus-ring mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back Home
        </Link>
      </div>
    );
  }

  const { match, myStatus, players } = data;
  const canCheckIn = match.status === 'scheduled' && match.isBeforeKickoff;
  const whitePlayers = players.filter((p) => p.team === 'White');
  const blackPlayers = players.filter((p) => p.team === 'Black');

  function renderTeamColumn(team: Team, list: RosterPlayer[], mobileOnlyHide = false) {
    const comingCount = list.filter((p) => p.status === 'coming').length;
    const isMyTeam = user?.team === team;

    return (
      <section
        aria-label={`${team} team roster`}
        className={`rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 ${
          mobileOnlyHide ? 'hidden md:block' : 'block'
        }`}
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
              {team}
            </h2>
          </div>
          <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-bold">
            {comingCount}/6 coming
          </span>
        </div>

        {/* Own-team check-in buttons ONLY */}
        {isMyTeam && (
          <div className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            {canCheckIn ? (
              <div className="grid grid-cols-2 gap-2">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCheckin('coming')}
                  className={`focus-ring flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors ${
                    myStatus === 'coming'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  I can play
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCheckin('cant_play')}
                  className={`focus-ring flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors ${
                    myStatus === 'cant_play'
                      ? 'bg-red-600 text-white'
                      : 'border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-red-500'
                  }`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  I can&apos;t play
                </motion.button>
              </div>
            ) : (
              <p className="flex items-center justify-center gap-1.5 py-1 text-xs font-semibold text-[var(--text-muted)]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {match.status === 'cancelled'
                  ? 'Match cancelled'
                  : match.status === 'completed'
                    ? 'Match completed'
                    : 'Kickoff passed — check-in locked'}
              </p>
            )}
          </div>
        )}

        {list.length === 0 ? (
          <p className="py-6 text-center text-xs font-medium text-[var(--text-muted)]">
            No players registered in {team} yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {list.map((player) => {
              const badge =
                player.status === 'coming'
                  ? {
                      text: 'Coming',
                      cls: 'bg-[var(--accent)] text-[var(--accent-fg)]',
                    }
                  : player.status === 'cant_play'
                    ? {
                        text: "Can't play",
                        cls: 'bg-red-500/15 text-red-600 border border-red-500/30',
                      }
                    : {
                        text: 'No answer',
                        cls: 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
                      };

              return (
                <li
                  key={player.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
                >
                  <Link
                    href={`/players/${player.id}`}
                    className="focus-ring flex min-w-0 items-center gap-2.5 rounded-lg"
                  >
                    <Avatar
                      name={player.name}
                      avatarUrl={player.avatarUrl}
                      team={player.team}
                      size="sm"
                    />
                    <span className="truncate text-sm font-bold">
                      {player.name}
                      {player.id === user?.id ? ' (You)' : ''}
                    </span>
                  </Link>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                  >
                    {badge.text}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <PageTransition className="space-y-4">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="focus-ring inline-flex items-center gap-1.5 rounded-lg text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Home
        </Link>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-0.5 font-display text-xs font-extrabold uppercase tracking-wider text-[var(--accent-fg)]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {match.status}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {match.stadium}
          </span>
          {canCheckIn && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Open until kickoff
            </span>
          )}
        </div>
        <h1 className="mt-2 font-display text-2xl font-extrabold uppercase tracking-wide sm:text-3xl">
          {formatHeroMatchLabel(match.startsAt, match.stadium)}
        </h1>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-600"
        >
          {error}
        </p>
      )}

      {/* Mobile tabs */}
      <div
        role="tablist"
        aria-label="Team roster tabs"
        className="grid grid-cols-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 md:hidden"
      >
        {(['White', 'Black'] as Team[]).map((t) => {
          const count = (t === 'White' ? whitePlayers : blackPlayers).filter(
            (p) => p.status === 'coming'
          ).length;
          return (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={mobileTab === t}
              onClick={() => setMobileTab(t)}
              className={`focus-ring rounded-lg py-2 text-xs font-bold transition-colors ${
                mobileTab === t
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              {t} ({count}/6)
            </button>
          );
        })}
      </div>

      {/* Mobile single active tab */}
      <div className="md:hidden">
        {mobileTab === 'White'
          ? renderTeamColumn('White', whitePlayers)
          : renderTeamColumn('Black', blackPlayers)}
      </div>

      {/* Desktop two columns */}
      <div className="hidden gap-4 md:grid md:grid-cols-2">
        {renderTeamColumn('White', whitePlayers)}
        {renderTeamColumn('Black', blackPlayers)}
      </div>
    </PageTransition>
  );
}
