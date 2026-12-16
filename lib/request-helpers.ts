import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown-client';
}

export function jsonError(
  message: string,
  status: number,
  extra?: Record<string, unknown>,
  headers?: HeadersInit
) {
  return NextResponse.json(
    {
      error: message,
      ...extra,
    },
    { status, headers }
  );
}
