import { GoogleGenAI, type Interactions } from '@google/genai';
import { getServerConfig, requireGeminiApiKey } from '@/lib/env';
import { buildSystemPrompt } from '@/lib/system-prompt';
import type { ChatHistoryItem, ChatMode } from '@/types/chat';

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 502, code = 'GEMINI_API_ERROR') {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = requireGeminiApiKey();
  return new GoogleGenAI({ apiKey });
}

export function mapGeminiError(error: unknown): GeminiServiceError {
  if (error instanceof GeminiServiceError) {
    return error;
  }

  const errObj = error as {
    status?: number;
    statusCode?: number;
    message?: string;
    code?: string;
  };

  const status = errObj?.status ?? errObj?.statusCode ?? 502;
  const rawMessage = errObj?.message ?? 'Terjadi kesalahan pada layanan Gemini.';

  if (
    rawMessage.includes('GEMINI_API_KEY belum dikonfigurasi') ||
    status === 401 ||
    status === 403
  ) {
    return new GeminiServiceError(
      'Konfigurasi autentikasi Gemini API tidak valid atau belum diatur di server.',
      503,
      'GEMINI_AUTH_ERROR'
    );
  }

  if (status === 429) {
    return new GeminiServiceError(
      'Batas permintaan ke layanan AI sedang penuh. Silakan coba kembali beberapa saat lagi.',
      429,
      'GEMINI_RATE_LIMITED'
    );
  }

  if (status >= 500) {
    return new GeminiServiceError(
      'Layanan Gemini AI sedang mengalami gangguan sementara. Silakan coba kembali.',
      502,
      'GEMINI_UPSTREAM_ERROR'
    );
  }

  return new GeminiServiceError(
    'Gagal memproses permintaan ke layanan Gemini AI.',
    502,
    'GEMINI_REQUEST_FAILED'
  );
}

function extractInteractionText(interaction: Interactions.Interaction): string {
  const direct = (interaction as { output_text?: string | null }).output_text;
  if (typeof direct === 'string' && direct.trim().length > 0) {
    return direct.trim();
  }

  const steps = interaction.steps ?? [];
  const textParts: string[] = [];

  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (!step || step.type !== 'model_output') {
      if (textParts.length > 0) break;
      continue;
    }
    const content = step.content ?? [];
    const stepTexts: string[] = [];
    for (const part of content) {
      if (part && part.type === 'text' && typeof part.text === 'string') {
        stepTexts.push(part.text);
      }
    }
    if (stepTexts.length > 0) {
      textParts.unshift(stepTexts.join(''));
    }
  }

  return textParts.join('\n').trim();
}

export function buildConversationSteps(
  history: ChatHistoryItem[],
  userPromptWithContext: string
): Interactions.Step[] {
  const maxHistoryItems = 6; // Maksimal 3 putaran percakapan sebelumnya
  const trimmedHistory = history.slice(-maxHistoryItems);

  const steps: Interactions.Step[] = trimmedHistory.map((item) => ({
    type: item.role === 'user' ? 'user_input' : 'model_output',
    content: [
      {
        type: 'text',
        text: item.content.slice(0, 2000),
      },
    ],
  }));

  steps.push({
    type: 'user_input',
    content: [
      {
        type: 'text',
        text: userPromptWithContext,
      },
    ],
  });

  return steps;
}

export async function generateChatResponse(params: {
  mode: ChatMode;
  history: ChatHistoryItem[];
  promptWithContext: string;
  client?: GoogleGenAI;
}): Promise<{ answer: string; model: string }> {
  const config = getServerConfig();
  const client = params.client ?? createGeminiClient();
  const systemInstruction = buildSystemPrompt(params.mode);
  const inputSteps = buildConversationSteps(
    params.history,
    params.promptWithContext
  );

  try {
    const interaction = await client.interactions.create({
      model: config.chatModel as Interactions.Model,
      store: false,
      system_instruction: systemInstruction,
      input: inputSteps,
      generation_config: {
        temperature: 0.2,
        max_output_tokens: 1500,
      },
    });

    const answer = extractInteractionText(interaction);
    if (!answer) {
      throw new GeminiServiceError(
        'Model tidak mengembalikan teks jawaban.',
        502,
        'GEMINI_EMPTY_RESPONSE'
      );
    }

    return {
      answer,
      model: config.chatModel,
    };
  } catch (error) {
    throw mapGeminiError(error);
  }
}
