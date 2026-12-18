'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Calendar,
  ChevronRight,
  MapPin,
  Trophy,
  Vote,
  AlertCircle,
} from 'lucide-react';
import { useApp } from './AppProviders';
import { AnimatedNumber } from './ui/AnimatedNumber';
import { PageTransition } from './ui/PageTransition';
import { formatHeroMatchLabel, formatMatchDate } from '@/lib/dates';
import { triggerOnceForMatch } from '@/lib/confetti';
import type { MatchRecord, MatchStats } from '@/lib/types';

interface HomePayload {
  stats: MatchStats;
  nextMatch: MatchRecord | null;
  nextMatchCheckinStatus: 'coming' | 'cant_play' | 'no_answer' | null;
  nextMatchComingCounts: { white: number; black: number };
  openVotingMatch: (MatchRecord & { hasVoted: boolean }) | null;
  previousResults: MatchRecord[];
}

export function HomeScreen() {
  const { user, setGateUnlocked } = useApp();
  const [data, setData] = useState<HomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHome = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/home', { cache: 'no-store' });
      if (res.status === 401) {
        setGateUnlocked(false);
        return;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Failed to load match hub');
      }
      const payload = (await res.json()) as HomePayload;
      setData(payload);

      // Fire confetti once per newly seen completed result or newly announced MVP
      const latestResult = payload.previousResults[0];
      if (latestResult) {
        const firedResult = triggerOnceForMatch(`termin_confetti_result_${latestResult.id}`);
        if (!firedResult && latestResult.mvpPlayerId) {
          triggerOnceForMatch(
            `termin_confetti_mvp_${latestResult.id}_${latestResult.mvpPlayerId}`
          );
        } else if (latestResult.mvpPlayerId) {
          try {
            localStorage.setItem(
              `termin_confetti_mvp_${latestResult.id}_${latestResult.mvpPlayerId}`,
              '1'
            );
          } catch {
            // Ignore
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [setGateUnlocked]);

  useEffect(() => {
    void loadHome();
  }, [loadHome]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-32 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-48 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <AlertCircle className="mx-auto mb-2 h-8 w-8 text-red-500" aria-hidden="true" />
        <p className="text-sm font-semibold">{error || 'Unable to load home screen'}</p>
        <button
          type="button"
          onClick={() => void loadHome()}
          className="focus-ring mt-3 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)]"
        >
          Retry
        </button>
      </div>
    );
  }

  const { stats, nextMatch, nextMatchCheckinStatus, nextMatchComingCounts, openVotingMatch, previousResults } =
    data;

  const statusLabel =
    nextMatchCheckinStatus === 'coming'
      ? 'You are Coming'
      : nextMatchCheckinStatus === 'cant_play'
        ? "You can't play"
        : 'Tap to check in';

  return (
    <PageTransition className="space-y-5">
      {/* HERO: NEXT SCHEDULED GAME */}
      {nextMatch ? (
        <motion.div whileTap={{ scale: 0.99 }}>
          <Link
            href={`/matches/${nextMatch.id}`}
            className="focus-ring group block overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 shadow-xs transition-colors hover:border-[var(--accent)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 font-display text-xs font-extrabold uppercase tracking-wider text-[var(--accent-fg)]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Incoming Game
              </span>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-bold">
                {statusLabel}
              </span>
            </div>

            <h1 className="mt-3 font-display text-2xl font-extrabold uppercase tracking-wide sm:text-4xl">
              INCOMING GAME{' '}
              <span className="block text-[var(--text-muted)] sm:inline">
                {formatHeroMatchLabel(nextMatch.startsAt, nextMatch.stadium)}
              </span>
            </h1>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-xs font-semibold text-[var(--text-muted)]">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[var(--team-white-border)] bg-[var(--team-white-bg)]" />
                  White {nextMatchComingCounts.white}/6
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-[var(--team-black-border)] bg-[var(--team-black-bg)]" />
                  Black {nextMatchComingCounts.black}/6
                </span>
                <span className="hidden items-center gap-1 sm:inline-flex">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {nextMatch.stadium}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-bold text-[var(--text)] group-hover:translate-x-0.5 transition-transform">
                Open Check-In
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
          </Link>
        </motion.div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <Calendar className="mx-auto mb-2 h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide">
            No game scheduled yet
          </h1>
          <p className="mt-1 text-xs font-medium text-[var(--text-muted)]">
            Fridays 7:00 PM at Kod Šabe. Check back once the organizer sets the next match.
          </p>
          {user?.isAdmin && (
            <Link
              href="/admin"
              className="focus-ring mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)]"
            >
              Schedule Next Match
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {/* OPEN VOTING CTA */}
      {openVotingMatch && (
        <motion.div whileTap={{ scale: 0.99 }}>
          <Link
            href={`/matches/${openVotingMatch.id}/vote`}
            className="focus-ring flex items-center justify-between gap-4 rounded-2xl border border-[var(--accent)] bg-[var(--accent)] p-4 text-[var(--accent-fg)] shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fg)] text-[var(--accent)]">
                <Vote className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-lg font-extrabold uppercase leading-none tracking-wide">
                  {openVotingMatch.hasVoted
                    ? 'You Voted • Live Tally Ready'
                    : 'Vote now — Player of the Match'}
                </p>
                <p className="mt-1 text-xs font-semibold opacity-85">
                  {formatMatchDate(openVotingMatch.startsAt)} • White{' '}
                  {openVotingMatch.whiteGoals} – {openVotingMatch.blackGoals} Black
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
          </Link>
        </motion.div>
      )}

      {/* SCOREBOARD (COMPUTED IN SQL match_stats VIEW) */}
      <section aria-labelledby="scoreboard-heading" className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="scoreboard-heading"
            className="font-display text-xl font-extrabold uppercase tracking-wide"
          >
            All-Time Scoreboard
          </h2>
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <AnimatedNumber value={stats.gamesPlayed} /> Games Played
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl border border-[var(--team-white-border)] bg-[var(--team-white-bg)] p-3 text-[var(--team-white-fg)]">
            <span className="block text-[11px] font-bold uppercase tracking-wider opacity-70">
              White Wins
            </span>
            <AnimatedNumber
              value={stats.whiteWins}
              className="mt-1 block font-display text-3xl font-extrabold sm:text-4xl"
            />
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Draws
            </span>
            <AnimatedNumber
              value={stats.draws}
              className="mt-1 block font-display text-3xl font-extrabold sm:text-4xl"
            />
          </div>

          <div className="rounded-xl border border-[var(--team-black-border)] bg-[var(--team-black-bg)] p-3 text-[var(--team-black-fg)]">
            <span className="block text-[11px] font-bold uppercase tracking-wider opacity-75">
              Black Wins
            </span>
            <AnimatedNumber
              value={stats.blackWins}
              className="mt-1 block font-display text-3xl font-extrabold sm:text-4xl"
            />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2.5 border-t border-[var(--border)] pt-3 text-center text-xs font-semibold text-[var(--text-muted)]">
          <div>
            White Goals:{' '}
            <strong className="text-[var(--text)]">
              <AnimatedNumber value={stats.whiteGoals} />
            </strong>
          </div>
          <div>
            Total Goals:{' '}
            <strong className="text-[var(--text)]">
              <AnimatedNumber value={stats.totalGoals} />
            </strong>
          </div>
          <div>
            Black Goals:{' '}
            <strong className="text-[var(--text)]">
              <AnimatedNumber value={stats.blackGoals} />
            </strong>
          </div>
        </div>
      </section>

      {/* PREVIOUS RESULTS */}
      <section aria-labelledby="results-heading" className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5">
        <h2
          id="results-heading"
          className="mb-3 font-display text-xl font-extrabold uppercase tracking-wide"
        >
          Previous Results
        </h2>

        {previousResults.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-center text-xs font-medium text-[var(--text-muted)]">
            No completed matches recorded yet.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {previousResults.map((match) => {
              const wg = match.whiteGoals ?? 0;
              const bg = match.blackGoals ?? 0;
              const outcome =
                wg > bg ? 'White Win' : bg > wg ? 'Black Win' : 'Draw';
              return (
                <li key={match.id}>
                  <Link
                    href={`/matches/${match.id}/vote`}
                    className="focus-ring flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 transition-colors hover:border-[var(--accent)]"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--text-muted)]">
                          {formatMatchDate(match.startsAt)}
                        </span>
                        <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                          {outcome}
                        </span>
                      </div>
                      <p className="mt-1 font-display text-2xl font-extrabold tracking-wide">
                        White {wg} <span className="text-[var(--text-muted)]">–</span> {bg} Black
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-right">
                      {match.mvpName ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-xs font-bold">
                          <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                          <span>{match.mvpName}</span>
                        </span>
                      ) : match.votingStatus === 'open' ? (
                        <span className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-bold text-[var(--accent-fg)]">
                          Vote open
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-[var(--text-muted)]">
                          No MVP
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </PageTransition>
  );
}
