import type { NextFunction, Request, Response } from 'express';

const MAGIC_BYTES: Record<string, (buf: Buffer) => boolean> = {
  'image/png': (b) =>
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a,
  'image/jpeg': (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) =>
    b.length >= 12 &&
    b.subarray(0, 4).toString('ascii') === 'RIFF' &&
    b.subarray(8, 12).toString('ascii') === 'WEBP',
  'application/pdf': (b) => b.length >= 5 && b.subarray(0, 5).toString('ascii') === '%PDF-',
};

/**
 * Verifies decoded file magic bytes match the declared safe MIME type to reject
 * disguised executables, SVGs, or HTML payloads.
 */
export function validateBase64UploadMagicBytes(
  mimeType: string,
  dataBase64: string
): { ok: true } | { ok: false; error: string } {
  const normalizedMime = mimeType.trim().toLowerCase();
  const checker = MAGIC_BYTES[normalizedMime];
  if (!checker) {
    return { ok: false, error: 'Unsupported file format. Only PNG, JPG, WEBP, and PDF are allowed.' };
  }
  const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',')[1] ?? '' : dataBase64;
  if (!cleanB64 || cleanB64.length < 8) {
    return { ok: false, error: 'Uploaded file is empty or corrupted.' };
  }

  try {
    const headerSlice = Buffer.from(cleanB64.slice(0, 32), 'base64');
    if (!checker(headerSlice)) {
      return {
        ok: false,
        error: `File contents do not match declared ${normalizedMime} signature.`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Uploaded file encoding is invalid base64.' };
  }
}

export function applySecurityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), geolocation=(), payment=(self)'
  );
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com",
      "frame-ancestors 'self'",
    ].join('; ')
  );
  next();
}
