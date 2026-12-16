import type { GoogleGenAI } from '@google/genai';
import { getServerConfig } from '@/lib/env';
import { createGeminiClient, GeminiServiceError, mapGeminiError } from '@/lib/gemini';

export type EmbeddingTaskType = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

/**
 * Normalisasi L2 wajib untuk gemini-embedding-001 pada dimensi < 3072 (misal 768)
 * agar cosine similarity akurat berdasarkan arah vektor.
 */
export function normalizeVector(vector: number[]): number[] {
  let sumSquares = 0;
  for (let i = 0; i < vector.length; i++) {
    const val = vector[i] ?? 0;
    sumSquares += val * val;
  }

  const norm = Math.sqrt(sumSquares);
  if (norm === 0 || !Number.isFinite(norm)) {
    return vector.map(() => 0);
  }

  return vector.map((val) => val / norm);
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateEmbedding(params: {
  text: string;
  taskType: EmbeddingTaskType;
  title?: string;
  client?: GoogleGenAI;
  maxRetries?: number;
}): Promise<number[]> {
  const config = getServerConfig();
  const client = params.client ?? createGeminiClient();
  const maxRetries = params.maxRetries ?? 2;

  const cleanText = params.text.trim();
  if (!cleanText) {
    throw new GeminiServiceError(
      'Teks untuk embedding tidak boleh kosong.',
      400,
      'EMPTY_EMBEDDING_INPUT'
    );
  }

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await client.models.embedContent({
        model: config.embeddingModel,
        contents: cleanText,
        config: {
          outputDimensionality: config.embeddingDimensions,
          taskType: params.taskType,
          ...(params.taskType === 'RETRIEVAL_DOCUMENT' && params.title
            ? { title: params.title }
            : {}),
        },
      });

      const values = response.embeddings?.[0]?.values;
      if (!Array.isArray(values) || values.length === 0) {
        throw new GeminiServiceError(
          'Respons embedding Gemini tidak mengandung nilai vektor.',
          502,
          'INVALID_EMBEDDING_RESPONSE'
        );
      }

      return normalizeVector(values);
    } catch (error) {
      lastError = error;
      const errStatus = (error as { status?: number })?.status;
      const retryable = errStatus === 429 || (errStatus !== undefined && errStatus >= 500);
      if (!retryable || attempt === maxRetries) {
        throw mapGeminiError(error);
      }
      await sleep(500 * Math.pow(2, attempt));
    }
  }

  throw mapGeminiError(lastError);
}

export async function embedDocumentChunk(
  text: string,
  title?: string,
  client?: GoogleGenAI
): Promise<number[]> {
  return generateEmbedding({
    text,
    taskType: 'RETRIEVAL_DOCUMENT',
    title,
    client,
  });
}

export async function embedSearchQuery(
  query: string,
  client?: GoogleGenAI
): Promise<number[]> {
  return generateEmbedding({
    text: query,
    taskType: 'RETRIEVAL_QUERY',
    client,
  });
}
