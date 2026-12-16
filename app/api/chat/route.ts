import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import {
  ChatAccessError,
  chatRequestSchema,
  processChatTurn,
} from '@/lib/chat-engine';
import { getServerConfig } from '@/lib/env';
import { GeminiServiceError } from '@/lib/gemini';
import { checkRateLimit } from '@/lib/rate-limit';
import { getClientIp, jsonError } from '@/lib/request-helpers';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const config = getServerConfig();
  const ip = getClientIp(request);

  const rate = checkRateLimit(
    `chat:${ip}`,
    config.rateLimitMaxRequests,
    config.rateLimitWindowMs
  );

  if (!rate.allowed) {
    return jsonError(
      'Batas frekuensi pertanyaan tercapai. Silakan tunggu sebentar sebelum mengirim pertanyaan lagi.',
      429,
      undefined,
      { 'Retry-After': String(rate.retryAfterSeconds) }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('Payload JSON tidak valid.', 400);
  }

  const parsed = chatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? 'Input pertanyaan tidak valid.',
      400,
      {
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      }
    );
  }

  const session = await getServerSession();

  try {
    const result = await processChatTurn({
      input: parsed.data,
      role: session.role,
    });

    return NextResponse.json(result, {
      headers: {
        'X-RateLimit-Remaining': String(rate.remaining),
      },
    });
  } catch (error) {
    if (error instanceof ChatAccessError) {
      return jsonError(error.message, error.statusCode);
    }
    if (error instanceof GeminiServiceError) {
      return jsonError(error.message, error.statusCode, {
        code: error.code,
      });
    }
    return jsonError('Terjadi kesalahan internal saat memproses pertanyaan.', 500);
  }
}
