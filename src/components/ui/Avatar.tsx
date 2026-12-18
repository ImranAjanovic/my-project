'use client';

import React from 'react';
import type { Team } from '@/lib/types';

export function Avatar({
  name,
  avatarUrl,
  team,
  size = 'md',
}: {
  name: string;
  avatarUrl: string | null;
  team: Team;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const sizeClass = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-lg',
    xl: 'h-20 w-20 text-2xl',
  }[size];

  const ringClass =
    team === 'White'
      ? 'border-[var(--team-white-border)] bg-[var(--team-white-bg)] text-[var(--team-white-fg)]'
      : 'border-[var(--team-black-border)] bg-[var(--team-black-bg)] text-[var(--team-black-fg)]';

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={`${name}'s profile picture`}
        className={`${sizeClass} shrink-0 rounded-full border-2 object-cover ${ringClass}`}
      />
    );
  }

  return (
    <span
      aria-label={`${name} avatar`}
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full border-2 font-display font-bold uppercase tracking-wider ${ringClass}`}
    >
      {initials || '?'}
    </span>
  );
}
