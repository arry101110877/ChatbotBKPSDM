import { isInternalModeAllowed } from '@/lib/access-control';
import { getServerSession } from '@/lib/auth';
import { getKnowledgeIndex } from '@/lib/knowledge-engine';
import { ChatInterface } from '@/components/ChatInterface';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getServerSession();
  const index = getKnowledgeIndex();

  return (
    <ChatInterface
      session={session}
      internalModeEnabled={isInternalModeAllowed()}
      totalIndexedChunks={index.chunks.length}
    />
  );
}
