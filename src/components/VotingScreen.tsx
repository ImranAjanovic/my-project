'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Lock, Trophy, Vote } from 'lucide-react';
import { useApp } from './AppProviders';
import { Avatar } from './ui/Avatar';
import { PageTransition } from './ui/PageTransition';
import { formatMatchDate } from '@/lib/dates';
import { triggerOnceForMatch } from '@/lib/confetti';
import type { MatchRecord, Team, VoteTallyItem } from '@/lib/types';

interface Candidate {
  id: string;
  name: string;
  team: Team;
  avatarUrl: string | null;
}

interface VotingPayload {
  match: MatchRecord;
  hasVoted: boolean;
  myVoteCandidateId: string | null;
  canSeeTally: boolean;
  candidates: Candidate[];
  tally: VoteTallyItem[] | null;
}

export function VotingScreen({ matchId }: { matchId: string }) {
  const { user, setGateUnlocked } = useApp();
  const [data, setData] = useState<VotingPayload | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadVoting = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}/voting`, { cache: 'no-store' });
      if (res.status === 401) {
        setGateUnlocked(false);
        return;
      }
      const body = (await res.json().catch(() => ({}))) as VotingPayload & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Could not load voting');
      }
      setData(body);
      if (body.match.mvpPlayerId) {
        triggerOnceForMatch(
          `termin_confetti_mvp_${body.match.id}_${body.match.mvpPlayerId}`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load voting');
    } finally {
      setLoading(false);
    }
  }, [matchId, setGateUnlocked]);

  useEffect(() => {
    void loadVoting();
  }, [loadVoting]);

  async function handleVote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidateId: selectedId }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(body.error || 'Vote could not be submitted');
        return;
      }
      await loadVoting();
    } catch {
      setError('Network error while casting vote');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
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

  const { match, hasVoted, myVoteCandidateId, canSeeTally, candidates, tally } = data;
  const maxVotes = tally?.reduce((m, t) => Math.max(m, t.voteCount), 0) ?? 0;

  return (
    <PageTransition className="space-y-4">
      <Link
        href="/"
        className="focus-ring inline-flex items-center gap-1.5 rounded-lg text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Home
      </Link>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {formatMatchDate(match.startsAt)} • {match.stadium}
          </span>
          <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-bold uppercase">
            Voting {match.votingStatus === 'open' ? 'Open' : match.votingStatus === 'closed' ? 'Closed' : 'Not Open'}
          </span>
        </div>

        <h1 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-wide">
          White {match.whiteGoals ?? 0} – {match.blackGoals ?? 0} Black
        </h1>
        <p className="mt-1 text-xs font-medium text-[var(--text-muted)]">
          Player of the Match Ballot
        </p>
      </div>

      {match.votingStatus === 'closed' && (
        <div className="rounded-2xl border border-[var(--accent)] bg-[var(--surface-elevated)] p-5">
          {match.mvpName ? (
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)]">
                <Trophy className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
                  Player of the Match
                </span>
                <div className="mt-1 flex items-center gap-2.5">
                  <Avatar
                    name={match.mvpName}
                    avatarUrl={match.mvpAvatarUrl}
                    team={match.mvpTeam ?? 'White'}
                    size="sm"
                  />
                  <Link
                    href={`/players/${match.mvpPlayerId}`}
                    className="focus-ring truncate font-display text-2xl font-extrabold uppercase hover:underline"
                  >
                    {match.mvpName}
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm font-semibold text-[var(--text-muted)]">
              Voting closed with no MVP selected (no votes were cast).
            </p>
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-600"
        >
          {error}
        </p>
      )}

      {/* BALLOT BEFORE VOTING */}
      {match.votingStatus === 'open' && !hasVoted && (
        <form
          onSubmit={handleVote}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
              Cast Your Vote
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Counts hidden until you vote
            </span>
          </div>

          {candidates.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-center text-xs font-medium text-[var(--text-muted)]">
              No players checked in as coming for this match.
            </p>
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="MVP candidates">
                {candidates.map((c) => {
                  const isSelf = c.id === user?.id;
                  const isSelected = selectedId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={isSelf}
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedId(c.id)}
                      className={`focus-ring flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                        isSelf
                          ? 'cursor-not-allowed border-[var(--border)] bg-[var(--surface)] opacity-55'
                          : isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15'
                            : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          name={c.name}
                          avatarUrl={c.avatarUrl}
                          team={c.team}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-bold">
                            {c.name}
                          </span>
                          <span className="block text-[11px] font-semibold text-[var(--text-muted)]">
                            {isSelf ? 'Cannot vote for yourself' : `${c.team} Team`}
                          </span>
                        </div>
                      </div>
                      {isSelected && (
                        <CheckCircle2
                          className="h-5 w-5 shrink-0 text-[var(--text)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={submitting || !selectedId}
                className="focus-ring mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-bold text-[var(--accent-fg)] transition-opacity disabled:opacity-45"
              >
                <Vote className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Submitting vote...' : 'Submit Vote (Final)'}
              </motion.button>
            </>
          )}
        </form>
      )}

      {/* TALLY AFTER VOTING OR WHEN CLOSED */}
      {canSeeTally && tally && (
        <section
          aria-labelledby="tally-heading"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5"
        >
          <h2
            id="tally-heading"
            className="mb-3 font-display text-xl font-extrabold uppercase tracking-wide"
          >
            {match.votingStatus === 'open' ? 'Live Vote Counts' : 'Final Vote Counts'}
          </h2>

          {tally.length === 0 ? (
            <p className="text-xs font-medium text-[var(--text-muted)]">
              No eligible candidates found.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {tally.map((item) => {
                const pct = maxVotes > 0 ? Math.round((item.voteCount / maxVotes) * 100) : 0;
                const isMyPick = item.candidateId === myVoteCandidateId;
                return (
                  <li
                    key={item.candidateId}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          name={item.candidateName}
                          avatarUrl={item.candidateAvatarUrl}
                          team={item.candidateTeam}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className="truncate text-sm font-bold">
                            {item.candidateName}
                          </span>
                          {isMyPick && (
                            <span className="ml-2 rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-[var(--accent-fg)]">
                              Your vote
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-display text-xl font-extrabold">
                        {item.voteCount}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </PageTransition>
  );
}
