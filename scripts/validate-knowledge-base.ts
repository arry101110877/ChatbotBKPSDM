import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { loadLocalEnv } from './load-env';
import { validateManifestData } from '../lib/manifest';
import type { KnowledgeIndex } from '../types/knowledge';

loadLocalEnv();

const indexChunkSchema = z.object({
  chunkId: z.string().min(1),
  documentId: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  accessMode: z.enum(['PUBLIC', 'INTERNAL']),
  documentNumber: z.string().min(1),
  version: z.string().min(1),
  effectiveDate: z.string().min(1),
  status: z.enum(['Published', 'Draft', 'Archived']),
  unit: z.string().min(1),
  pageNumber: z.number().nullable(),
  section: z.string().min(1),
  chunkIndex: z.number().int().nonnegative(),
  tokenCount: z.number().int().positive(),
  content: z.string().min(1),
  embedding: z.array(z.number()),
});

const knowledgeIndexSchema = z.object({
  schemaVersion: z.string().min(1),
  generatedAt: z.string().min(1),
  embeddingModel: z.string().min(1),
  embeddingDimensions: z.number().int().positive(),
  chunkTargetTokens: z.number().int().positive(),
  chunkOverlapTokens: z.number().int().nonnegative(),
  buildMode: z.enum(['full', 'public-only']),
  totals: z.object({
    totalInManifest: z.number().int().nonnegative(),
    publishedDocuments: z.number().int().nonnegative(),
    indexedDocuments: z.number().int().nonnegative(),
    failedDocuments: z.number().int().nonnegative(),
    skippedDocuments: z.number().int().nonnegative(),
    totalChunks: z.number().int().nonnegative(),
  }),
  documents: z.array(z.any()),
  processingReport: z.array(z.any()),
  chunks: z.array(indexChunkSchema),
});

export function validateBuiltIndex(index: unknown): string[] {
  const errors: string[] = [];
  const parsed = knowledgeIndexSchema.safeParse(index);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`Index schema [${issue.path.join('.')}]: ${issue.message}`);
    }
    return errors;
  }

  const data = parsed.data as KnowledgeIndex;
  const seenChunkIds = new Set<string>();

  for (const chunk of data.chunks) {
    if (seenChunkIds.has(chunk.chunkId)) {
      errors.push(`Duplikasi chunkId pada index: ${chunk.chunkId}`);
    }
    seenChunkIds.add(chunk.chunkId);

    if (chunk.status !== 'Published') {
      errors.push(
        `Chunk non-Published ditemukan pada index (${chunk.chunkId}, status: ${chunk.status})`
      );
    }

    if (data.buildMode === 'public-only' && chunk.accessMode === 'INTERNAL') {
      errors.push(
        `Chunk INTERNAL ditemukan pada index public-only (${chunk.chunkId})`
      );
    }

    if (chunk.embedding.length !== data.embeddingDimensions) {
      errors.push(
        `Dimensi embedding tidak sesuai pada ${chunk.chunkId}: expected ${data.embeddingDimensions}, got ${chunk.embedding.length}`
      );
    }
  }

  return errors;
}

async function main() {
  const cwd = process.cwd();
  const kbRoot = path.join(cwd, 'knowledge-base');
  const manifestPath = path.join(kbRoot, 'manifest.json');
  const indexPath = path.join(cwd, 'src', 'generated', 'kb-index.json');

  console.log('=== BKPSDM Knowledge Base Validation ===');

  const manifestRaw = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as unknown;
  const manifestResult = await validateManifestData(manifestRaw, kbRoot);

  for (const w of manifestResult.warnings) {
    console.warn(`[WARN] ${w}`);
  }

  if (!manifestResult.valid || !manifestResult.manifest) {
    console.error('[ERROR] Validasi manifest gagal:');
    for (const err of manifestResult.errors) {
      console.error(` - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `[OK] Manifest valid (${manifestResult.manifest.documents.length} dokumen terdaftar).`
  );

  try {
    const indexRaw = JSON.parse(await fs.readFile(indexPath, 'utf8')) as unknown;
    const indexErrors = validateBuiltIndex(indexRaw);
    if (indexErrors.length > 0) {
      console.error('[ERROR] Validasi src/generated/kb-index.json gagal:');
      for (const err of indexErrors) {
        console.error(` - ${err}`);
      }
      process.exit(1);
    }
    const typedIndex = indexRaw as KnowledgeIndex;
    console.log(
      `[OK] Index valid: ${typedIndex.chunks.length} chunks, model=${typedIndex.embeddingModel}, dims=${typedIndex.embeddingDimensions}, buildMode=${typedIndex.buildMode}`
    );
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'ENOENT') {
      console.warn(
        '[WARN] src/generated/kb-index.json belum ditemukan. Jalankan "npm run kb:build" untuk membangun index embedding.'
      );
    } else {
      throw err;
    }
  }
}

main().catch((err) => {
  console.error('Validasi gagal:', err);
  process.exit(1);
});
