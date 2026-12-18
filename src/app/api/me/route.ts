import { NextResponse } from 'next/server';
import { getAuthenticatedUser, requireGate } from '@/lib/auth';

export async function GET() {
  const gateError = await requireGate();
  if (gateError) return gateError;

  const user = await getAuthenticatedUser();
  return NextResponse.json({ user });
}
