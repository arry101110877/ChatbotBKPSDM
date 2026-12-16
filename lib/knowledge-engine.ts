import bundledIndex from '@/src/generated/kb-index.json';
import {
  canViewFullProcessingReport,
  filterVisibleDocuments,
  isDocumentVisibleToRole,
  isInternalModeAllowed,
} from '@/lib/access-control';
import type {
  DocumentChunk,
  IndexedDocumentMeta,
  KnowledgeIndex,
  ProcessingDocumentResult,
  UserRole,
} from '@/types/knowledge';

export interface PublicChunkView {
  chunkId: string;
  pageNumber: number | null;
  section: string;
  chunkIndex: number;
  tokenCount: number;
  content: string;
}

export function getKnowledgeIndex(overrideIndex?: KnowledgeIndex): KnowledgeIndex {
  if (overrideIndex) {
    return overrideIndex;
  }
  return bundledIndex as unknown as KnowledgeIndex;
}

export function getVisibleDocumentsForRole(
  role: UserRole,
  overrideIndex?: KnowledgeIndex
): {
  documents: IndexedDocumentMeta[];
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  buildMode: KnowledgeIndex['buildMode'];
  totalChunksAccessible: number;
} {
  const index = getKnowledgeIndex(overrideIndex);
  const documents = filterVisibleDocuments(index.documents, role);
  const visibleIds = new Set(documents.map((d) => d.documentId));
  const totalChunksAccessible = index.chunks.filter((c) =>
    visibleIds.has(c.documentId)
  ).length;

  return {
    documents,
    generatedAt: index.generatedAt,
    embeddingModel: index.embeddingModel,
    embeddingDimensions: index.embeddingDimensions,
    buildMode: index.buildMode,
    totalChunksAccessible,
  };
}

export function getDocumentDetailForRole(
  documentId: string,
  role: UserRole,
  overrideIndex?: KnowledgeIndex
): {
  found: boolean;
  authorized: boolean;
  document?: IndexedDocumentMeta;
  chunks?: PublicChunkView[];
} {
  const index = getKnowledgeIndex(overrideIndex);
  const doc = index.documents.find((d) => d.documentId === documentId);

  if (!doc) {
    return { found: false, authorized: false };
  }

  if (!isDocumentVisibleToRole(doc, role)) {
    // Jangan membocorkan keberadaan dokumen INTERNAL kepada pengguna PUBLIC
    if (doc.accessMode === 'INTERNAL' && role === 'PUBLIC') {
      return { found: false, authorized: false };
    }
    return { found: true, authorized: false };
  }

  const chunks: PublicChunkView[] = index.chunks
    .filter((c: DocumentChunk) => c.documentId === documentId)
    .sort((a, b) => a.chunkIndex - b.chunkIndex)
    .map((c) => ({
      chunkId: c.chunkId,
      pageNumber: c.pageNumber,
      section: c.section,
      chunkIndex: c.chunkIndex,
      tokenCount: c.tokenCount,
      content: c.content,
    }));

  return {
    found: true,
    authorized: true,
    document: doc,
    chunks,
  };
}

export function getProcessingStatusForRole(
  role: UserRole,
  overrideIndex?: KnowledgeIndex
): {
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  chunkTargetTokens: number;
  chunkOverlapTokens: number;
  buildMode: KnowledgeIndex['buildMode'];
  internalModeEnabled: boolean;
  totals: KnowledgeIndex['totals'];
  report: ProcessingDocumentResult[];
} {
  const index = getKnowledgeIndex(overrideIndex);
  const fullAccess = canViewFullProcessingReport(role);

  const visibleReport = index.processingReport.filter((item) => {
    if (item.accessMode === 'INTERNAL' && !isInternalModeAllowed()) {
      return false;
    }
    if (fullAccess) return true;
    if (role === 'ASN') return item.status === 'Published';
    return item.accessMode === 'PUBLIC' && item.status === 'Published';
  });

  return {
    generatedAt: index.generatedAt,
    embeddingModel: index.embeddingModel,
    embeddingDimensions: index.embeddingDimensions,
    chunkTargetTokens: index.chunkTargetTokens,
    chunkOverlapTokens: index.chunkOverlapTokens,
    buildMode: index.buildMode,
    internalModeEnabled: isInternalModeAllowed(),
    totals: fullAccess
      ? index.totals
      : {
          totalInManifest: visibleReport.length,
          publishedDocuments: visibleReport.filter((r) => r.status === 'Published')
            .length,
          indexedDocuments: visibleReport.filter(
            (r) => r.processingStatus === 'processed'
          ).length,
          failedDocuments: 0,
          skippedDocuments: 0,
          totalChunks: visibleReport.reduce((sum, r) => sum + r.chunkCount, 0),
        },
    report: visibleReport,
  };
}
