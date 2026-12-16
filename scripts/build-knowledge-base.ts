import fs from 'node:fs/promises';
import path from 'node:path';
import { loadLocalEnv } from './load-env';
import {
  chunkExtractedDocument,
  DEFAULT_CHUNK_OVERLAP_TOKENS,
  DEFAULT_CHUNK_TARGET_TOKENS,
} from '../lib/chunking';
import { parseDocumentFile } from '../lib/document-parser';
import { embedDocumentChunk } from '../lib/embedding';
import { getServerConfig, requireGeminiApiKey } from '../lib/env';
import { createGeminiClient } from '../lib/gemini';
import { loadManifest, resolveKnowledgeBaseFile } from '../lib/manifest';
import type {
  DocumentChunk,
  IndexedDocumentMeta,
  KnowledgeIndex,
  ProcessingDocumentResult,
} from '../types/knowledge';

loadLocalEnv();

async function main() {
  const args = new Set(process.argv.slice(2));
  const publicOnly = args.has('--public-only');
  const cwd = process.cwd();
  const kbRoot = path.join(cwd, 'knowledge-base');
  const outPath = path.join(cwd, 'src', 'generated', 'kb-index.json');

  console.log('=== BKPSDM Knowledge Base Build Pipeline ===');
  console.log(`Mode build: ${publicOnly ? 'public-only' : 'full'}`);

  // Pastikan GEMINI_API_KEY tersedia sebelum memproses embedding
  requireGeminiApiKey();
  const config = getServerConfig();
  const client = createGeminiClient();

  console.log(
    `Model embedding: ${config.embeddingModel} (${config.embeddingDimensions} dimensi)`
  );
  console.log(
    `Konfigurasi chunking: ~${DEFAULT_CHUNK_TARGET_TOKENS} token, overlap ~${DEFAULT_CHUNK_OVERLAP_TOKENS} token`
  );

  const manifest = await loadManifest(kbRoot);

  const indexedDocs: IndexedDocumentMeta[] = [];
  const processingReport: ProcessingDocumentResult[] = [];
  const allChunks: DocumentChunk[] = [];

  for (const doc of manifest.documents) {
    const processedAt = new Date().toISOString();

    if (publicOnly && doc.accessMode === 'INTERNAL') {
      console.log(`[SKIP] ${doc.documentId} (INTERNAL diabaikan pada mode public-only)`);
      continue;
    }

    if (doc.status !== 'Published') {
      console.log(`[SKIP] ${doc.documentId} (Status: ${doc.status})`);
      indexedDocs.push({
        ...doc,
        chunkCount: 0,
        ocrApplied: false,
        processedAt,
      });
      processingReport.push({
        documentId: doc.documentId,
        title: doc.title,
        accessMode: doc.accessMode,
        status: doc.status,
        format: doc.format,
        version: doc.version,
        chunkCount: 0,
        processingStatus: 'skipped_unpublished',
        ocrApplied: false,
        processedAt,
      });
      continue;
    }

    try {
      const absPath = resolveKnowledgeBaseFile(kbRoot, doc.filePath);
      const extracted = await parseDocumentFile(absPath, doc);
      const rawChunks = chunkExtractedDocument(extracted, {
        targetTokens: DEFAULT_CHUNK_TARGET_TOKENS,
        overlapTokens: DEFAULT_CHUNK_OVERLAP_TOKENS,
      });

      const embeddedChunks: DocumentChunk[] = [];
      for (const chunk of rawChunks) {
        const textForEmbedding = `${chunk.title}\nBagian: ${chunk.section}\n${chunk.content}`;
        const embedding = await embedDocumentChunk(
          textForEmbedding,
          chunk.title,
          client
        );

        embeddedChunks.push({
          ...chunk,
          embedding,
        });
      }

      allChunks.push(...embeddedChunks);

      indexedDocs.push({
        ...doc,
        chunkCount: embeddedChunks.length,
        ocrApplied: extracted.ocrApplied,
        processedAt,
      });

      processingReport.push({
        documentId: doc.documentId,
        title: doc.title,
        accessMode: doc.accessMode,
        status: doc.status,
        format: doc.format,
        version: doc.version,
        chunkCount: embeddedChunks.length,
        processingStatus: 'processed',
        ocrApplied: extracted.ocrApplied,
        processedAt,
      });

      console.log(
        `[OK]   ${doc.documentId} (${doc.accessMode}) -> ${embeddedChunks.length} chunks`
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[FAIL] ${doc.documentId}: ${message}`);

      indexedDocs.push({
        ...doc,
        chunkCount: 0,
        ocrApplied: false,
        processedAt,
      });

      processingReport.push({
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
        processedAt,
      });
    }
  }

  const publishedDocuments = processingReport.filter(
    (r) => r.status === 'Published'
  ).length;
  const indexedDocuments = processingReport.filter(
    (r) => r.processingStatus === 'processed'
  ).length;
  const failedDocuments = processingReport.filter(
    (r) => r.processingStatus === 'failed'
  ).length;
  const skippedDocuments = processingReport.filter(
    (r) => r.processingStatus === 'skipped_unpublished'
  ).length;

  const indexData: KnowledgeIndex = {
    schemaVersion: manifest.schemaVersion,
    generatedAt: new Date().toISOString(),
    embeddingModel: config.embeddingModel,
    embeddingDimensions: config.embeddingDimensions,
    chunkTargetTokens: DEFAULT_CHUNK_TARGET_TOKENS,
    chunkOverlapTokens: DEFAULT_CHUNK_OVERLAP_TOKENS,
    buildMode: publicOnly ? 'public-only' : 'full',
    totals: {
      totalInManifest: processingReport.length,
      publishedDocuments,
      indexedDocuments,
      failedDocuments,
      skippedDocuments,
      totalChunks: allChunks.length,
    },
    documents: indexedDocs,
    processingReport,
    chunks: allChunks,
  };

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(indexData, null, 2), 'utf8');

  console.log(`\nIndex tersimpan di: ${path.relative(cwd, outPath)}`);
  console.log(
    `Ringkasan: ${indexedDocuments} terindeks, ${skippedDocuments} dilewati (non-Published), ${failedDocuments} gagal, ${allChunks.length} total chunks.`
  );

  if (failedDocuments > 0) {
    console.error('\nDaftar dokumen gagal diproses:');
    for (const item of processingReport.filter(
      (r) => r.processingStatus === 'failed'
    )) {
      console.error(` - ${item.documentId}: ${item.error}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Build Knowledge Base gagal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
