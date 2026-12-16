import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { getDocumentDetailForRole } from '@/lib/knowledge-engine';
import { jsonError } from '@/lib/request-helpers';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9_-]{3,80}$/.test(id)) {
    return jsonError('ID dokumen tidak valid.', 400);
  }

  const session = await getServerSession();
  const detail = getDocumentDetailForRole(id, session.role);

  if (!detail.found) {
    return jsonError('Dokumen tidak ditemukan.', 404);
  }

  if (!detail.authorized) {
    return jsonError(
      'Anda tidak memiliki hak akses untuk melihat detail dokumen ini.',
      403
    );
  }

  return NextResponse.json({
    document: detail.document,
    chunks: detail.chunks,
    role: session.role,
  });
}
