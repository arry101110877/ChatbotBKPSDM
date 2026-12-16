import { z } from 'zod';
import type { GoogleGenAI } from '@google/genai';
import { canAccessChatMode } from '@/lib/access-control';
import { embedSearchQuery } from '@/lib/embedding';
import { getServerConfig } from '@/lib/env';
import { generateChatResponse } from '@/lib/gemini';
import { countAccessibleChunks, retrieveRelevantChunks } from '@/lib/retrieval';
import type { ChatRequest, ChatResponse } from '@/types/chat';
import type { KnowledgeIndex, UserRole } from '@/types/knowledge';

export const chatRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Pertanyaan minimal 2 karakter.')
    .max(1500, 'Pertanyaan maksimal 1500 karakter.'),
  mode: z.enum(['PUBLIC', 'INTERNAL']).default('PUBLIC'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(2000),
      })
    )
    .max(10, 'Riwayat percakapan dibatasi maksimal 10 pesan.')
    .optional()
    .default([]),
});

export class ChatAccessError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = 'ChatAccessError';
    this.statusCode = statusCode;
  }
}

export function formatContextForPrompt(
  matches: ReturnType<typeof retrieveRelevantChunks>['matches']
): string {
  const blocks = matches.map(({ chunk, score }, idx) => {
    const pageInfo =
      chunk.pageNumber !== null ? `Halaman ${chunk.pageNumber}` : 'Halaman tidak tercantum';
    return [
      `[SUMBER ${idx + 1}]`,
      `ID Dokumen: ${chunk.documentId}`,
      `Nama Dokumen: ${chunk.title}`,
      `Nomor Dokumen: ${chunk.documentNumber}`,
      `Versi: ${chunk.version} | Berlaku: ${chunk.effectiveDate}`,
      `Unit Kerja: ${chunk.unit}`,
      `Mode Akses: ${chunk.accessMode}`,
      `Bagian/Pasal: ${chunk.section} | ${pageInfo}`,
      `Skor Relevansi: ${score.toFixed(4)}`,
      `Isi Kutipan:`,
      chunk.content,
    ].join('\n');
  });

  return `<retrieved_documents>\n${blocks.join('\n\n---\n\n')}\n</retrieved_documents>`;
}

export async function processChatTurn(params: {
  input: ChatRequest;
  role: UserRole;
  index?: KnowledgeIndex;
  client?: GoogleGenAI;
}): Promise<ChatResponse> {
  const { input, role, index, client } = params;
  const config = getServerConfig();

  const accessCheck = canAccessChatMode(role, input.mode);
  if (!accessCheck.allowed) {
    throw new ChatAccessError(
      accessCheck.reason ?? 'Akses ke mode ini tidak diizinkan.',
      403
    );
  }

  const accessibleCount = countAccessibleChunks({
    mode: input.mode,
    role,
    index,
  });

  if (accessibleCount === 0) {
    return {
      answer:
        'Basis pengetahuan untuk mode layanan ini belum memiliki indeks dokumen aktif (Published). Administrator perlu menjalankan proses build index terlebih dahulu (`npm run kb:build`).',
      mode: input.mode,
      references: [],
      model: config.chatModel,
      noRelevantSource: true,
      timestamp: new Date().toISOString(),
    };
  }

  const queryEmbedding = await embedSearchQuery(input.question, client);
  const { matches, references } = retrieveRelevantChunks({
    queryEmbedding,
    mode: input.mode,
    role,
    topK: 5,
    index,
  });

  if (matches.length === 0) {
    return {
      answer:
        'Informasi belum ditemukan dalam basis pengetahuan resmi BKPSDM yang tersedia pada mode ini. Silakan periksa kembali kata kunci pertanyaan Anda atau hubungi loket layanan resmi BKPSDM.',
      mode: input.mode,
      references: [],
      model: config.chatModel,
      noRelevantSource: true,
      timestamp: new Date().toISOString(),
    };
  }

  const contextBlock = formatContextForPrompt(matches);
  const promptWithContext = `${contextBlock}\n\nPertanyaan Pengguna:\n${input.question}`;

  const { answer, model } = await generateChatResponse({
    mode: input.mode,
    history: input.history ?? [],
    promptWithContext,
    client,
  });

  return {
    answer,
    mode: input.mode,
    references,
    model,
    noRelevantSource: false,
    timestamp: new Date().toISOString(),
  };
}
