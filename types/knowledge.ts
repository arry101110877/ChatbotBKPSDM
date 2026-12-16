export type AccessMode = 'PUBLIC' | 'INTERNAL';

export type DocumentStatus = 'Published' | 'Draft' | 'Archived';

export type DocumentFormat = 'markdown' | 'txt' | 'pdf' | 'docx' | 'xlsx';

export type UserRole = 'PUBLIC' | 'ASN' | 'ADMIN';

export interface ManifestDocument {
  documentId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unit: string;
  filePath: string;
  format: DocumentFormat;
  ocr?: boolean;
  updatedAt?: string;
  summary?: string;
}

export interface KnowledgeManifest {
  schemaVersion: string;
  updatedAt: string;
  documents: ManifestDocument[];
}

export interface ExtractedSection {
  pageNumber: number | null;
  section: string;
  content: string;
}

export interface ExtractedDocument {
  meta: ManifestDocument;
  rawText: string;
  cleanedText: string;
  sections: ExtractedSection[];
  ocrApplied: boolean;
  extractedAt: string;
}

export interface DocumentChunk {
  chunkId: string;
  documentId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  unit: string;
  pageNumber: number | null;
  section: string;
  chunkIndex: number;
  tokenCount: number;
  content: string;
  embedding: number[];
}

export interface IndexedDocumentMeta extends ManifestDocument {
  chunkCount: number;
  ocrApplied: boolean;
  processedAt: string;
}

export type DocumentProcessingState =
  | 'processed'
  | 'skipped_unpublished'
  | 'skipped_public_only'
  | 'failed';

export interface ProcessingDocumentResult {
  documentId: string;
  title: string;
  accessMode: AccessMode;
  status: DocumentStatus;
  format: DocumentFormat;
  version: string;
  chunkCount: number;
  processingStatus: DocumentProcessingState;
  ocrApplied: boolean;
  error?: string;
  processedAt: string;
}

export interface KnowledgeIndexTotals {
  totalInManifest: number;
  publishedDocuments: number;
  indexedDocuments: number;
  failedDocuments: number;
  skippedDocuments: number;
  totalChunks: number;
}

export interface KnowledgeIndex {
  schemaVersion: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  chunkTargetTokens: number;
  chunkOverlapTokens: number;
  buildMode: 'full' | 'public-only';
  totals: KnowledgeIndexTotals;
  documents: IndexedDocumentMeta[];
  processingReport: ProcessingDocumentResult[];
  chunks: DocumentChunk[];
}
