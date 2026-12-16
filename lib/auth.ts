import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { SessionUser } from '@/types/chat';
import type { UserRole } from '@/types/knowledge';

export const SESSION_COOKIE_NAME = 'bkpsdm_session';
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 jam

interface TokenPayload {
  sub: string;
  role: UserRole;
  displayName: string;
  exp: number;
}

const globalForAuth = globalThis as typeof globalThis & {
  __bkpsdmDevAuthSecret?: string;
};

function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'AUTH_SECRET harus dikonfigurasi minimal 16 karakter pada environment production.'
    );
  }

  if (!globalForAuth.__bkpsdmDevAuthSecret) {
    globalForAuth.__bkpsdmDevAuthSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForAuth.__bkpsdmDevAuthSecret;
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
}

export function createSessionToken(user: {
  username: string;
  role: Exclude<UserRole, 'PUBLIC'>;
  displayName: string;
}): string {
  const secret = getAuthSecret();
  const payload: TokenPayload = {
    sub: user.username,
    role: user.role,
    displayName: user.displayName,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = signPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionUser {
  const guest: SessionUser = {
    username: 'public',
    role: 'PUBLIC',
    displayName: 'Pengguna Publik',
    authenticated: false,
  };

  if (!token) {
    return guest;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return guest;
  }

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) {
    return guest;
  }

  try {
    const secret = getAuthSecret();
    const expectedSig = signPayload(encodedPayload, secret);
    if (!timingSafeEqualString(signature, expectedSig)) {
      return guest;
    }

    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as TokenPayload;

    if (
      !decoded.sub ||
      !decoded.role ||
      typeof decoded.exp !== 'number' ||
      decoded.exp < Math.floor(Date.now() / 1000)
    ) {
      return guest;
    }

    if (decoded.role !== 'ADMIN' && decoded.role !== 'ASN') {
      return guest;
    }

    return {
      username: decoded.sub,
      role: decoded.role,
      displayName: decoded.displayName || decoded.sub,
      authenticated: true,
    };
  } catch {
    return guest;
  }
}

export function verifyCredentials(
  username: string,
  password: string
): { username: string; role: 'ADMIN' | 'ASN'; displayName: string } | null {
  const cleanUser = username.trim();
  const cleanPass = password;
  if (!cleanUser || !cleanPass) {
    return null;
  }

  const adminUser = process.env.ADMIN_USERNAME?.trim() || 'admin.bkpsdm';
  const adminPass = process.env.ADMIN_PASSWORD?.trim();
  const asnUser = process.env.ASN_USERNAME?.trim() || 'asn.bkpsdm';
  const asnCode = process.env.ASN_ACCESS_CODE?.trim();

  if (
    adminPass &&
    timingSafeEqualString(cleanUser, adminUser) &&
    timingSafeEqualString(cleanPass, adminPass)
  ) {
    return {
      username: adminUser,
      role: 'ADMIN',
      displayName: 'Administrator BKPSDM',
    };
  }

  if (
    asnCode &&
    timingSafeEqualString(cleanUser, asnUser) &&
    timingSafeEqualString(cleanPass, asnCode)
  ) {
    return {
      username: asnUser,
      role: 'ASN',
      displayName: 'ASN Internal BKPSDM',
    };
  }

  return null;
}

export async function getServerSession(): Promise<SessionUser> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(token);
  } catch {
    return {
      username: 'public',
      role: 'PUBLIC',
      displayName: 'Pengguna Publik',
      authenticated: false,
    };
  }
}

export function getSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}
