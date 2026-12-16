import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAllowedAccessModesForRole } from '@/lib/access-control';
import {
  createSessionToken,
  getSessionCookieOptions,
  verifyCredentials,
} from '@/lib/auth';
import { getServerConfig } from '@/lib/env';
import { checkRateLimit } from '@/lib/rate-limit';
import { getClientIp, jsonError } from '@/lib/request-helpers';

export const runtime = 'nodejs';

const loginSchema = z.object({
  username: z.string().trim().min(2, 'Username wajib diisi.').max(100),
  password: z.string().min(1, 'Kata sandi wajib diisi.').max(200),
});

export async function POST(request: NextRequest) {
  const config = getServerConfig();
  const ip = getClientIp(request);
  const rate = checkRateLimit(
    `auth:${ip}`,
    Math.min(config.rateLimitMaxRequests, 10),
    config.rateLimitWindowMs
  );

  if (!rate.allowed) {
    return jsonError(
      'Terlalu banyak percobaan login. Silakan tunggu beberapa saat.',
      429,
      undefined,
      { 'Retry-After': String(rate.retryAfterSeconds) }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('Format JSON tidak valid.', 400);
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? 'Input login tidak valid.',
      400
    );
  }

  const account = verifyCredentials(
    parsed.data.username,
    parsed.data.password
  );
  if (!account) {
    return jsonError('Username atau kata sandi tidak valid.', 401);
  }

  let token: string;
  try {
    token = createSessionToken(account);
  } catch (err) {
    return jsonError(
      err instanceof Error
        ? err.message
        : 'Konfigurasi autentikasi server belum lengkap.',
      503
    );
  }

  const response = NextResponse.json({
    user: {
      username: account.username,
      role: account.role,
      displayName: account.displayName,
      authenticated: true,
    },
    allowedModes: getAllowedAccessModesForRole(account.role),
  });

  const cookieOpts = getSessionCookieOptions();
  response.cookies.set(cookieOpts.name, token, cookieOpts);
  return response;
}
