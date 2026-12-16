import fs from 'node:fs/promises';
import path from 'node:path';
import { loadLocalEnv } from './load-env';
import {
  chunkExtractedDocument,
  DEFAULT_CHUNK_OVERLAP_TOKENS,
  DEFAULT_CHUNK_TARGET_TOKENS,
} from '../lib/chunking';
import { parseDocumentFile } from '../lib/document-parser';
import { loadManifest, resolveKnowledgeBaseFile } from '../lib/manifest';
import type { DocumentChunk, ProcessingDocumentResult } from '../types/knowledge';

loadLocalEnv();

async function main() {
  const cwd = process.cwd();
  const kbRoot = path.join(cwd, 'knowledge-base');
  const outPath = path.join(cwd, 'src', 'generated', 'kb-extracted.json');

  console.log('=== BKPSDM Document Extraction Pipeline ===');
  const manifest = await loadManifest(kbRoot);
  console.log(`Manifest dimuat: ${manifest.documents.length} dokumen terdaftar.`);

  const extractedChunks: Array<Omit<DocumentChunk, 'embedding'>> = [];
  const report: ProcessingDocumentResult[] = [];

  for (const doc of manifest.documents) {
    const now = new Date().toISOString();
    if (doc.status !== 'Published') {
      console.log(`[SKIP] ${doc.documentId} (${doc.status}) - bukan Published`);
      report.push({
        documentId: doc.documentId,
        title: doc.title,
        accessMode: doc.accessMode,
        status: doc.status,
        format: doc.format,
        version: doc.version,
        chunkCount: 0,
        processingStatus: 'skipped_unpublished',
        ocrApplied: false,
        processedAt: now,
      });
      continue;
    }

    try {
      const absPath = resolveKnowledgeBaseFile(kbRoot, doc.filePath);
      const extracted = await parseDocumentFile(absPath, doc);
      const chunks = chunkExtractedDocument(extracted, {
        targetTokens: DEFAULT_CHUNK_TARGET_TOKENS,
        overlapTokens: DEFAULT_CHUNK_OVERLAP_TOKENS,
      });

      extractedChunks.push(...chunks);
      console.log(
        `[OK]   ${doc.documentId} (${doc.accessMode}) -> ${chunks.length} chunks${extracted.ocrApplied ? ' [OCR]' : ''}`
      );

      report.push({
        documentId: doc.documentId,
        title: doc.title,
        accessMode: doc.accessMode,
        status: doc.status,
        format: doc.format,
        version: doc.version,
        chunkCount: chunks.length,
        processingStatus: 'processed',
        ocrApplied: extracted.ocrApplied,
        processedAt: now,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[FAIL] ${doc.documentId}: ${message}`);
      report.push({
        documentId: doc.documentId,
        title: doc.title,
        accessMode: doc.accessMode,
        status: doc.status,
        format: doc.format,
        version: doc.version,
        chunkCount: 0,
        processingStatus: 'failed',
        ocrApplied: false,
        error: message,
        processedAt: now,
      });
    }
  }

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(
    outPath,
    JSON.stringify(
      {
        extractedAt: new Date().toISOString(),
        chunkTargetTokens: DEFAULT_CHUNK_TARGET_TOKENS,
        chunkOverlapTokens: DEFAULT_CHUNK_OVERLAP_TOKENS,
        totalChunks: extractedChunks.length,
        report,
        chunks: extractedChunks,
      },
      null,
      2
    ),
    'utf8'
  );

  const failed = report.filter((r) => r.processingStatus === 'failed');
  console.log(`\nHasil ekstraksi disimpan ke ${path.relative(cwd, outPath)}`);
  console.log(`Total chunks terekstrak: ${extractedChunks.length}`);
  if (failed.length > 0) {
    console.error(`Dokumen gagal diproses (${failed.length}):`);
    for (const item of failed) {
      console.error(` - ${item.documentId}: ${item.error}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Ekstraksi gagal:', err);
  process.exit(1);
});
