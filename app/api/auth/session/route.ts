import { NextResponse } from 'next/server';
import {
  getAllowedAccessModesForRole,
  isInternalModeAllowed,
} from '@/lib/access-control';
import { getServerSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  const user = await getServerSession();
  return NextResponse.json({
    user,
    allowedModes: getAllowedAccessModesForRole(user.role),
    internalModeEnabled: isInternalModeAllowed(),
  });
}
