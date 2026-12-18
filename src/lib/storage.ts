import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { signAvatarPath } from './security';

export const AVATARS_DIR = path.join(process.cwd(), 'storage', 'avatars');
export const MAX_AVATAR_BYTES = 3 * 1024 * 1024; // 3 MB

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function detectImageType(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  // GIF: GIF87a / GIF89a
  const header6 = buf.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return { ext: '.gif', mime: 'image/gif' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

export async function savePrivateAvatar(
  userId: string,
  file: File
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Profile picture must be an image file');
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error('Profile picture must be 3 MB or smaller');
  }
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (buffer.byteLength > MAX_AVATAR_BYTES) {
    throw new Error('Profile picture must be 3 MB or smaller');
  }
  const detected = detectImageType(buffer);
  if (!detected) {
    throw new Error('Unsupported image format. Use JPEG, PNG, WebP, or GIF');
  }

  const userDir = path.join(AVATARS_DIR, userId);
  await fs.mkdir(userDir, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${detected.ext}`;
  const relativePath = `${userId}/${filename}`;
  await fs.writeFile(path.join(AVATARS_DIR, relativePath), buffer);
  return relativePath;
}

export async function removePrivateAvatar(avatarPath: string | null | undefined): Promise<void> {
  if (!avatarPath) return;
  if (!isValidAvatarPath(avatarPath)) return;
  const fullPath = path.join(AVATARS_DIR, avatarPath);
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing file
  }
}

export function isValidAvatarPath(avatarPath: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-zA-Z0-9._-]+$/i.test(
    avatarPath
  );
}

export async function readPrivateAvatar(
  avatarPath: string
): Promise<{ buffer: Buffer; mime: string } | null> {
  if (!isValidAvatarPath(avatarPath)) return null;
  const fullPath = path.join(AVATARS_DIR, avatarPath);
  const resolved = path.resolve(fullPath);
  const baseResolved = path.resolve(AVATARS_DIR);
  if (!resolved.startsWith(baseResolved + path.sep)) {
    return null;
  }
  try {
    const buffer = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const mime = MIME_BY_EXT[ext] ?? 'application/octet-stream';
    return { buffer, mime };
  } catch {
    return null;
  }
}

export function toSignedAvatarUrl(avatarPath: string | null | undefined): string | null {
  if (!avatarPath) return null;
  if (!isValidAvatarPath(avatarPath)) return null;
  return signAvatarPath(avatarPath);
}
