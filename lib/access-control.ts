import { getServerConfig } from '@/lib/env';
import type {
  AccessMode,
  DocumentChunk,
  DocumentStatus,
  IndexedDocumentMeta,
  UserRole,
} from '@/types/knowledge';

export function isInternalModeAllowed(): boolean {
  return getServerConfig().enableInternalMode;
}

export function canAccessChatMode(
  role: UserRole,
  mode: AccessMode
): { allowed: boolean; reason?: string } {
  if (mode === 'PUBLIC') {
    return { allowed: true };
  }

  if (!isInternalModeAllowed()) {
    return {
      allowed: false,
      reason: 'Mode INTERNAL dinonaktifkan pada deployment publik ini.',
    };
  }

  if (role === 'ASN' || role === 'ADMIN') {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason:
      'Akses ditolak. Mode INTERNAL hanya dapat digunakan oleh ASN atau Administrator yang telah login.',
  };
}

/**
 * Filter chunk saat proses retrieval RAG.
 * - Hanya dokumen berstatus Published yang boleh masuk RAG.
 * - Mode PUBLIC tidak pernah menerima dokumen INTERNAL.
 * - Mode INTERNAL hanya boleh diakses oleh ASN/ADMIN saat internal mode aktif.
 */
export function isChunkAccessibleForChat(
  chunk: Pick<DocumentChunk, 'accessMode' | 'status'>,
  requestedMode: AccessMode,
  role: UserRole
): boolean {
  if (chunk.status !== 'Published') {
    return false;
  }

  if (requestedMode === 'PUBLIC') {
    return chunk.accessMode === 'PUBLIC';
  }

  if (!canAccessChatMode(role, 'INTERNAL').allowed) {
    return false;
  }

  // Pada mode INTERNAL, ASN/Admin dapat mengakses dokumen INTERNAL maupun PUBLIC yang Published
  return chunk.accessMode === 'INTERNAL' || chunk.accessMode === 'PUBLIC';
}

/**
 * Filter dokumen untuk halaman Knowledge Management & detail dokumen.
 */
export function isDocumentVisibleToRole(
  doc: Pick<IndexedDocumentMeta, 'accessMode' | 'status'>,
  role: UserRole
): boolean {
  if (doc.accessMode === 'INTERNAL' && !isInternalModeAllowed()) {
    return false;
  }

  if (role === 'ADMIN') {
    return true;
  }

  if (role === 'ASN') {
    return doc.status === 'Published';
  }

  return doc.accessMode === 'PUBLIC' && doc.status === 'Published';
}

export function canViewProcessingDiagnostics(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'ASN';
}

export function canViewFullProcessingReport(role: UserRole): boolean {
  return role === 'ADMIN';
}

export function filterVisibleDocuments(
  docs: IndexedDocumentMeta[],
  role: UserRole
): IndexedDocumentMeta[] {
  return docs.filter((doc) => isDocumentVisibleToRole(doc, role));
}

export function getAllowedAccessModesForRole(role: UserRole): AccessMode[] {
  if (
    (role === 'ASN' || role === 'ADMIN') &&
    isInternalModeAllowed()
  ) {
    return ['PUBLIC', 'INTERNAL'];
  }
  return ['PUBLIC'];
}

export function isPublishedStatus(status: DocumentStatus): boolean {
  return status === 'Published';
}
