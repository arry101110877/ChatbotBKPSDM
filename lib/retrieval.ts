import { isChunkAccessibleForChat } from '@/lib/access-control';
import { getKnowledgeIndex } from '@/lib/knowledge-engine';
import type { ChatMode, SourceReference } from '@/types/chat';
import type { DocumentChunk, KnowledgeIndex, UserRole } from '@/types/knowledge';

export const DEFAULT_TOP_K = 5;
export const DEFAULT_MIN_SIMILARITY_SCORE = 0.32;

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i] ?? 0;
    const b = vecB[i] ?? 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0 || !Number.isFinite(denom)) {
    return 0;
  }

  return dot / denom;
}

export interface RetrievedChunkMatch {
  chunk: DocumentChunk;
  score: number;
}

export function countAccessibleChunks(params: {
  mode: ChatMode;
  role: UserRole;
  index?: KnowledgeIndex;
}): number {
  const index = getKnowledgeIndex(params.index);
  return index.chunks.filter((chunk) =>
    isChunkAccessibleForChat(chunk, params.mode, params.role)
  ).length;
}

export function retrieveRelevantChunks(params: {
  queryEmbedding: number[];
  mode: ChatMode;
  role: UserRole;
  topK?: number;
  minScore?: number;
  index?: KnowledgeIndex;
}): {
  matches: RetrievedChunkMatch[];
  references: SourceReference[];
} {
  const index = getKnowledgeIndex(params.index);
  const topK = Math.min(params.topK ?? DEFAULT_TOP_K, 5);
  const minScore = params.minScore ?? DEFAULT_MIN_SIMILARITY_SCORE;

  const scored: RetrievedChunkMatch[] = [];

  for (const chunk of index.chunks) {
    if (!isChunkAccessibleForChat(chunk, params.mode, params.role)) {
      continue;
    }

    const score = cosineSimilarity(params.queryEmbedding, chunk.embedding);
    if (score >= minScore) {
      scored.push({ chunk, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const matches = scored.slice(0, topK);

  const references: SourceReference[] = matches.map(({ chunk, score }) => ({
    chunkId: chunk.chunkId,
    documentId: chunk.documentId,
    title: chunk.title,
    documentNumber: chunk.documentNumber,
    version: chunk.version,
    category: chunk.category,
    unit: chunk.unit,
    accessMode: chunk.accessMode,
    pageNumber: chunk.pageNumber,
    section: chunk.section,
    score: Number(score.toFixed(4)),
    excerpt:
      chunk.content.length > 260
        ? `${chunk.content.slice(0, 257).trimEnd()}...`
        : chunk.content,
  }));

  return { matches, references };
}
