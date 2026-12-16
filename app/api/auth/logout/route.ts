import { NextResponse } from 'next/server';
import { getSessionCookieOptions } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  const cookieOpts = getSessionCookieOptions();
  response.cookies.set(cookieOpts.name, '', {
    ...cookieOpts,
    maxAge: 0,
  });
  return response;
}
