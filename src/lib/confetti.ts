'use client';

import confetti from 'canvas-confetti';

export function fireCelebrationConfetti() {
  if (typeof window === 'undefined') return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  confetti({
    particleCount: 70,
    spread: 68,
    origin: { y: 0.65 },
    colors: ['#b8ff2b', '#ffffff', '#14171c', '#d9ff80'],
  });
}

export function triggerOnceForMatch(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (localStorage.getItem(key) === '1') {
      return false;
    }
    localStorage.setItem(key, '1');
    fireCelebrationConfetti();
    return true;
  } catch {
    return false;
  }
}
