import type { Team } from './types';

export function validateName(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Name is required' };
  }
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 24) {
    return { ok: false, error: 'Name must be between 2 and 24 characters' };
  }
  return { ok: true, value: trimmed };
}

export function validatePassword(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters' };
  }
  return { ok: true, value: raw };
}

export function validateTeam(raw: unknown): { ok: true; value: Team } | { ok: false; error: string } {
  if (raw !== 'White' && raw !== 'Black') {
    return { ok: false, error: 'Team must be White or Black' };
  }
  return { ok: true, value: raw };
}

export function validateBio(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Invalid bio' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 180) {
    return { ok: false, error: 'Bio must be 180 characters or fewer' };
  }
  return { ok: true, value: trimmed };
}

export function isUuid(raw: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
}
