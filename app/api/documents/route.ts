import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { getVisibleDocumentsForRole } from '@/lib/knowledge-engine';

export const runtime = 'nodejs';

export async function GET() {
  const session = await getServerSession();
  const data = getVisibleDocumentsForRole(session.role);

  return NextResponse.json({
    role: session.role,
    authenticated: session.authenticated,
    ...data,
  });
}
