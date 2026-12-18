import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { verifyAvatarSignature } from '@/lib/security';
import { readPrivateAvatar } from '@/lib/storage';

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const url = new URL(req.url);
  const avatarPath = url.searchParams.get('path') ?? '';
  const exp = url.searchParams.get('exp');
  const sig = url.searchParams.get('sig');

  if (!verifyAvatarSignature(avatarPath, exp, sig)) {
    return NextResponse.json({ error: 'Invalid or expired avatar link' }, { status: 403 });
  }

  const file = await readPrivateAvatar(avatarPath);
  if (!file) {
    return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      'Content-Type': file.mime,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
