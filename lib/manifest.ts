import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import type { KnowledgeManifest, ManifestDocument } from '@/types/knowledge';

export const manifestDocumentSchema = z.object({
  documentId: z
    .string()
    .min(3)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/, 'documentId hanya boleh berisi huruf, angka, _ atau -'),
  title: z.string().min(3).max(240),
  category: z.string().min(2).max(100),
  accessMode: z.enum(['PUBLIC', 'INTERNAL']),
  documentNumber: z.string().min(2).max(120),
  version: z.string().min(1).max(32),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'effectiveDate harus berformat YYYY-MM-DD'),
  status: z.enum(['Published', 'Draft', 'Archived']),
  unit: z.string().min(2).max(120),
  filePath: z.string().min(3).max(300),
  format: z.enum(['markdown', 'txt', 'pdf', 'docx', 'xlsx']),
  ocr: z.boolean().optional(),
  updatedAt: z.string().optional(),
  summary: z.string().max(500).optional(),
});

export const knowledgeManifestSchema = z.object({
  schemaVersion: z.string().min(1),
  updatedAt: z.string().min(1),
  documents: z.array(manifestDocumentSchema).min(1),
});

export function resolveKnowledgeBaseFile(
  kbRoot: string,
  relativePath: string
): string {
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const resolved = path.resolve(kbRoot, normalized);
  const rootResolved = path.resolve(kbRoot);
  if (!resolved.startsWith(rootResolved + path.sep)) {
    throw new Error(`Path file di luar direktori knowledge-base: ${relativePath}`);
  }
  return resolved;
}

export async function validateManifestData(
  manifest: unknown,
  kbRoot: string
): Promise<{
  valid: boolean;
  errors: string[];
  warnings: string[];
  manifest?: KnowledgeManifest;
}> {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = knowledgeManifestSchema.safeParse(manifest);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`${issue.path.join('.')}: ${issue.message}`);
    }
    return { valid: false, errors, warnings };
  }

  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();

  for (const doc of parsed.data.documents) {
    if (seenIds.has(doc.documentId)) {
      errors.push(`Duplikasi documentId ditemukan: ${doc.documentId}`);
    }
    seenIds.add(doc.documentId);

    const normalizedRel = doc.filePath.replace(/\\/g, '/');
    if (seenPaths.has(normalizedRel)) {
      warnings.push(`Path file dipakai lebih dari satu entri: ${normalizedRel}`);
    }
    seenPaths.add(normalizedRel);

    if (doc.accessMode === 'INTERNAL' && !normalizedRel.startsWith('internal/')) {
      errors.push(
        `Dokumen INTERNAL ${doc.documentId} harus berada di dalam folder internal/ (saat ini: ${normalizedRel})`
      );
    }
    if (doc.accessMode === 'PUBLIC' && !normalizedRel.startsWith('public/')) {
      errors.push(
        `Dokumen PUBLIC ${doc.documentId} harus berada di dalam folder public/ (saat ini: ${normalizedRel})`
      );
    }

    try {
      const absPath = resolveKnowledgeBaseFile(kbRoot, doc.filePath);
      await fs.access(absPath);
    } catch {
      errors.push(
        `File sumber tidak ditemukan untuk ${doc.documentId}: ${doc.filePath}`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    manifest: parsed.data,
  };
}

export async function loadManifest(
  kbRoot = path.join(process.cwd(), 'knowledge-base')
): Promise<KnowledgeManifest> {
  const manifestPath = path.join(kbRoot, 'manifest.json');
  const raw = await fs.readFile(manifestPath, 'utf8');
  const data = JSON.parse(raw) as unknown;
  const result = await validateManifestData(data, kbRoot);
  if (!result.valid || !result.manifest) {
    throw new Error(
      `Manifest knowledge-base tidak valid:\n- ${result.errors.join('\n- ')}`
    );
  }
  return result.manifest;
}

export function getPublishedDocuments(
  manifest: KnowledgeManifest
): ManifestDocument[] {
  return manifest.documents.filter((doc) => doc.status === 'Published');
}
