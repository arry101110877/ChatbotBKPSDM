import { NextResponse } from 'next/server';
import { isInternalModeAllowed } from '@/lib/access-control';
import { getServerConfig } from '@/lib/env';
import { getKnowledgeIndex } from '@/lib/knowledge-engine';

export const runtime = 'nodejs';

export async function GET() {
  const config = getServerConfig();
  const index = getKnowledgeIndex();

  return NextResponse.json({
    status: 'ok',
    service: 'BKPSDM Smart Assistant',
    runtime: 'nodejs',
    internalModeEnabled: isInternalModeAllowed(),
    geminiConfigured: Boolean(
      config.geminiApiKey && config.geminiApiKey !== 'your_gemini_api_key_here'
    ),
    index: {
      generatedAt: index.generatedAt,
      embeddingModel: index.embeddingModel,
      embeddingDimensions: index.embeddingDimensions,
      totalChunks: index.chunks.length,
      buildMode: index.buildMode,
    },
  });
}
