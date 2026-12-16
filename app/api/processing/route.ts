import { NextResponse } from 'next/server';
import { canViewProcessingDiagnostics } from '@/lib/access-control';
import { getServerSession } from '@/lib/auth';
import { getProcessingStatusForRole } from '@/lib/knowledge-engine';
import { jsonError } from '@/lib/request-helpers';

export const runtime = 'nodejs';

export async function GET() {
  const session = await getServerSession();
  if (!canViewProcessingDiagnostics(session.role)) {
    return jsonError(
      'Autentikasi ASN atau Administrator diperlukan untuk mengakses detail status pemrosesan.',
      401
    );
  }

  const data = getProcessingStatusForRole(session.role);
  return NextResponse.json({
    role: session.role,
    ...data,
  });
}
