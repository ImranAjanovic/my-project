'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarPlus,
  KeyRound,
  Shield,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useApp } from './AppProviders';
import { Avatar } from './ui/Avatar';
import { PageTransition } from './ui/PageTransition';
import { formatMatchDate, formatMatchTime, getNextFridayAt19 } from '@/lib/dates';
import type { MatchRecord, PlayerSummary, Team, VoteTallyItem } from '@/lib/types';

interface AdminOverviewPayload {
  matches: MatchRecord[];
  openTallies: Record<string, VoteTallyItem[]>;
  players: (PlayerSummary & { isAdmin: boolean })[];
}

export function AdminPanelScreen() {
  const { user, setGateUnlocked } = useApp();
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create match form
  const [newDate, setNewDate] = useState(getNextFridayAt19);
  const [newTime, setNewTime] = useState('19:00');
  const [creating, setCreating] = useState(false);

  // Match inline states
  const [editMatchId, setEditMatchId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('19:00');

  const [scoreMatchId, setScoreMatchId] = useState<string | null>(null);
  const [whiteGoals, setWhiteGoals] = useState('0');
  const [blackGoals, setBlackGoals] = useState('0');

  // Tie breaker state
  const [tieMatchId, setTieMatchId] = useState<string | null>(null);
  const [tieLeaders, setTieLeaders] = useState<VoteTallyItem[]>([]);

  // Player management states
  const [resetPasswords, setResetPasswords] = useState<Record<string, string>>({});
  const [teamDrafts, setTeamDrafts] = useState<Record<string, Team>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' });
      if (res.status === 401) {
        setGateUnlocked(false);
        return;
      }
      const body = (await res.json().catch(() => ({}))) as AdminOverviewPayload & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Failed to load admin overview');
      }
      setData(body);
      const drafts: Record<string, Team> = {};
      for (const p of body.players) {
        drafts[p.id] = p.team;
      }
      setTeamDrafts(drafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin load failed');
    } finally {
      setLoading(false);
    }
  }, [setGateUnlocked]);

  useEffect(() => {
    if (user?.isAdmin) {
      void loadOverview();
    } else {
      setLoading(false);
    }
  }, [user?.isAdmin, loadOverview]);

  if (!user?.isAdmin) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <Shield className="mx-auto mb-2 h-8 w-8 text-red-500" aria-hidden="true" />
        <h1 className="font-display text-2xl font-extrabold uppercase">Admin Only</h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          You do not have permission to access the owner admin panel.
        </p>
      </div>
    );
  }

  async function handleCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const startsAt = new Date(`${newDate}T${newTime}:00`).toISOString();
      const res = await fetch('/api/admin/matches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startsAt }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(body.error || 'Could not create match');
        return;
      }
      setNotice('Upcoming match scheduled at Kod Šabe');
      await loadOverview();
    } catch {
      setError('Network error creating match');
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEdit(matchId: string) {
    setError(null);
    setNotice(null);
    const startsAt = new Date(`${editDate}T${editTime}:00`).toISOString();
    const res = await fetch(`/api/admin/matches/${matchId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'edit', startsAt }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(body.error || 'Could not update match');
      return;
    }
    setEditMatchId(null);
    setNotice('Match kickoff updated');
    await loadOverview();
  }

  async function handleCancelMatch(matchId: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/matches/${matchId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel' }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(body.error || 'Could not cancel match');
      return;
    }
    setNotice('Match cancelled');
    await loadOverview();
  }

  async function handleSubmitScore(matchId: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/matches/${matchId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'score',
        whiteGoals: Number(whiteGoals),
        blackGoals: Number(blackGoals),
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(body.error || 'Could not save score');
      return;
    }
    setScoreMatchId(null);
    setNotice('Final score recorded & Player of the Match voting opened');
    await loadOverview();
  }

  async function handleCloseVoting(matchId: string, mvpPlayerId?: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/matches/${matchId}/close-voting`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mvpPlayerId ? { mvpPlayerId } : {}),
    });
    const body = (await res.json().catch(() => ({}))) as {
      tie?: boolean;
      leaders?: VoteTallyItem[];
      mvpName?: string | null;
      error?: string;
    };
    if (res.status === 409 && body.tie && body.leaders) {
      setTieMatchId(matchId);
      setTieLeaders(body.leaders);
      return;
    }
    if (!res.ok) {
      setError(body.error || 'Could not close voting');
      return;
    }
    setTieMatchId(null);
    setTieLeaders([]);
    setNotice(
      body.mvpName
        ? `Voting closed! MVP: ${body.mvpName}`
        : 'Voting closed with no MVP (0 votes cast)'
    );
    await loadOverview();
  }

  async function handleUpdateTeam(playerId: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/players/${playerId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team: teamDrafts[playerId] }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(body.error || 'Could not change team');
      return;
    }
    setNotice('Player team updated');
    await loadOverview();
  }

  async function handleResetPassword(playerId: string) {
    setError(null);
    setNotice(null);
    const pw = resetPasswords[playerId] ?? '';
    if (pw.length < 6) {
      setError('New password must be at least 6 characters');
      return;
    }
    const res = await fetch(`/api/admin/players/${playerId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword: pw }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(body.error || 'Could not reset password');
      return;
    }
    setResetPasswords((prev) => ({ ...prev, [playerId]: '' }));
    setNotice('Player password reset');
  }

  async function handleRemovePlayer(playerId: string, playerName: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/players/${playerId}`, {
      method: 'DELETE',
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(body.error || 'Could not remove player');
      return;
    }
    setNotice(`Removed player ${playerName}`);
    await loadOverview();
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  return (
    <PageTransition className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide">
            Admin Panel
          </h1>
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Match scheduling, results, MVP voting, and squad management
          </p>
        </div>
        <Shield className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-600"
        >
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-600">
          {notice}
        </p>
      )}

      {/* SCHEDULE UPCOMING MATCH */}
      <form
        onSubmit={handleCreateMatch}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <CalendarPlus className="h-5 w-5" aria-hidden="true" />
          <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
            Schedule Upcoming Match
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="match-date"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Date
            </label>
            <input
              id="match-date"
              type="date"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium"
            />
          </div>
          <div>
            <label
              htmlFor="match-time"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Kickoff Time
            </label>
            <input
              id="match-time"
              type="time"
              required
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="focus-ring w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium"
            />
          </div>
          <div>
            <label
              htmlFor="match-stadium"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Stadium (Fixed)
            </label>
            <input
              id="match-stadium"
              type="text"
              readOnly
              value="Kod Šabe"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm font-semibold text-[var(--text-muted)]"
            />
          </div>
        </div>

        <motion.button
          whileTap={{ scale: 0.98 }}
          type="submit"
          disabled={creating}
          className="focus-ring rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--accent-fg)] disabled:opacity-50"
        >
          {creating ? 'Scheduling...' : 'Create Match'}
        </motion.button>
      </form>

      {/* MATCHES LIST */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 space-y-3">
        <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
          Matches
        </h2>

        {!data || data.matches.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-center text-xs font-medium text-[var(--text-muted)]">
            No matches created yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {data.matches.map((m) => {
              const tallies = data.openTallies[m.id] ?? [];
              const totalVotes = tallies.reduce((sum, t) => sum + t.voteCount, 0);
              return (
                <li
                  key={m.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        {formatMatchDate(m.startsAt)} • {formatMatchTime(m.startsAt)} • {m.stadium}
                      </span>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-bold uppercase">
                          {m.status}
                        </span>
                        {m.status === 'completed' && (
                          <span className="font-display text-xl font-extrabold">
                            White {m.whiteGoals} – {m.blackGoals} Black
                          </span>
                        )}
                        {m.mvpName && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold">
                            <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                            {m.mvpName}
                          </span>
                        )}
                      </div>
                    </div>

                    {m.status === 'scheduled' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date(m.startsAt);
                            setEditMatchId(m.id);
                            setEditDate(d.toISOString().slice(0, 10));
                            setEditTime(
                              `${String(d.getHours()).padStart(2, '0')}:${String(
                                d.getMinutes()
                              ).padStart(2, '0')}`
                            );
                          }}
                          className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-bold"
                        >
                          Edit Time
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScoreMatchId(m.id);
                            setWhiteGoals('0');
                            setBlackGoals('0');
                          }}
                          className="focus-ring rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-[var(--accent-fg)]"
                        >
                          Enter Final Score
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCancelMatch(m.id)}
                          className="focus-ring inline-flex items-center gap-1 rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-bold text-red-600"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                      </div>
                    )}

                    {m.status === 'completed' && m.votingStatus === 'open' && (
                      <button
                        type="button"
                        onClick={() => void handleCloseVoting(m.id)}
                        className="focus-ring rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-bold text-[var(--accent-fg)]"
                      >
                        Close Voting ({totalVotes} {totalVotes === 1 ? 'vote' : 'votes'})
                      </button>
                    )}
                  </div>

                  {/* EDIT TIME FORM */}
                  {editMatchId === m.id && (
                    <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase text-[var(--text-muted)]">
                          Date
                        </label>
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase text-[var(--text-muted)]">
                          Time
                        </label>
                        <input
                          type="time"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(m.id)}
                        className="focus-ring rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-[var(--accent-fg)]"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditMatchId(null)}
                        className="focus-ring rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* ENTER SCORE FORM */}
                  {scoreMatchId === m.id && (
                    <div className="flex flex-wrap items-end gap-3 border-t border-[var(--border)] pt-3">
                      <div>
                        <label
                          htmlFor={`wg-${m.id}`}
                          className="mb-1 block text-[11px] font-bold uppercase text-[var(--text-muted)]"
                        >
                          White Goals
                        </label>
                        <input
                          id={`wg-${m.id}`}
                          type="number"
                          min={0}
                          max={99}
                          value={whiteGoals}
                          onChange={(e) => setWhiteGoals(e.target.value)}
                          className="focus-ring w-20 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`bg-${m.id}`}
                          className="mb-1 block text-[11px] font-bold uppercase text-[var(--text-muted)]"
                        >
                          Black Goals
                        </label>
                        <input
                          id={`bg-${m.id}`}
                          type="number"
                          min={0}
                          max={99}
                          value={blackGoals}
                          onChange={(e) => setBlackGoals(e.target.value)}
                          className="focus-ring w-20 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-sm font-bold"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSubmitScore(m.id)}
                        className="focus-ring rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-bold text-[var(--accent-fg)]"
                      >
                        Save Score & Open Voting
                      </button>
                      <button
                        type="button"
                        onClick={() => setScoreMatchId(null)}
                        className="focus-ring rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* TIE BREAKER SELECTION */}
                  {tieMatchId === m.id && tieLeaders.length > 1 && (
                    <div className="rounded-xl border border-[var(--accent)] bg-[var(--surface-elevated)] p-3 space-y-2">
                      <p className="text-xs font-bold">
                        Tie detected ({tieLeaders[0].voteCount} votes each). Choose Player of the Match:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {tieLeaders.map((leader) => (
                          <button
                            key={leader.candidateId}
                            type="button"
                            onClick={() => void handleCloseVoting(m.id, leader.candidateId)}
                            className="focus-ring flex items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-[var(--accent-fg)]"
                          >
                            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                            Pick {leader.candidateName}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* PLAYERS MANAGEMENT */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 space-y-3">
        <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
          Manage Players
        </h2>

        {!data || data.players.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No players found.</p>
        ) : (
          <ul className="space-y-2.5">
            {data.players.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={p.name} avatarUrl={p.avatarUrl} team={p.team} size="sm" />
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-bold">
                      {p.name}
                      {p.isAdmin ? ' (Admin)' : ''}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {p.gamesPlayed} games • {p.mvpCount} MVP
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Team for ${p.name}`}
                    value={teamDrafts[p.id] ?? p.team}
                    onChange={(e) =>
                      setTeamDrafts((prev) => ({
                        ...prev,
                        [p.id]: e.target.value as Team,
                      }))
                    }
                    className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-bold"
                  >
                    <option value="White">White</option>
                    <option value="Black">Black</option>
                  </select>
                  <button
                    type="button"
                    disabled={(teamDrafts[p.id] ?? p.team) === p.team}
                    onClick={() => void handleUpdateTeam(p.id)}
                    className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-bold disabled:opacity-40"
                  >
                    Set Team
                  </button>

                  <div className="flex items-center gap-1">
                    <input
                      type="password"
                      aria-label={`New password for ${p.name}`}
                      placeholder="New pw (6+)"
                      value={resetPasswords[p.id] ?? ''}
                      onChange={(e) =>
                        setResetPasswords((prev) => ({
                          ...prev,
                          [p.id]: e.target.value,
                        }))
                      }
                      className="focus-ring w-28 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleResetPassword(p.id)}
                      title="Reset password"
                      className="focus-ring inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-bold"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset
                    </button>
                  </div>

                  {!p.isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleRemovePlayer(p.id, p.name)}
                      aria-label={`Remove ${p.name}`}
                      className="focus-ring inline-flex items-center gap-1 rounded-lg border border-red-500/40 px-2.5 py-1.5 text-xs font-bold text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageTransition>
  );
}
