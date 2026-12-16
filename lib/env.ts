export interface ServerConfig {
  geminiApiKey: string | undefined;
  chatModel: string;
  embeddingModel: string;
  embeddingDimensions: number;
  enableInternalMode: boolean;
  rateLimitMaxRequests: number;
  rateLimitWindowMs: number;
}

export function getServerConfig(): ServerConfig {
  const dimsRaw = Number(process.env.GEMINI_EMBEDDING_DIMENSIONS ?? '768');
  const rateMaxRaw = Number(process.env.RATE_LIMIT_MAX_REQUESTS ?? '20');
  const rateWinRaw = Number(process.env.RATE_LIMIT_WINDOW_MS ?? '60000');

  const isProd = process.env.NODE_ENV === 'production';
  const internalEnv = process.env.ENABLE_INTERNAL_MODE;
  const enableInternalMode = isProd
    ? internalEnv === 'true'
    : internalEnv !== 'false';

  return {
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
    chatModel: process.env.GEMINI_CHAT_MODEL?.trim() || 'gemini-4-hydrogen',
    embeddingModel:
      process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001',
    embeddingDimensions:
      Number.isFinite(dimsRaw) && dimsRaw > 0 ? Math.floor(dimsRaw) : 768,
    enableInternalMode,
    rateLimitMaxRequests:
      Number.isFinite(rateMaxRaw) && rateMaxRaw > 0 ? Math.floor(rateMaxRaw) : 20,
    rateLimitWindowMs:
      Number.isFinite(rateWinRaw) && rateWinRaw > 0 ? Math.floor(rateWinRaw) : 60000,
  };
}

export function requireGeminiApiKey(): string {
  const { geminiApiKey } = getServerConfig();
  if (!geminiApiKey || geminiApiKey === 'your_gemini_api_key_here') {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi pada environment variable server.'
    );
  }
  return geminiApiKey;
}
