import { getServerSession } from '@/lib/auth';
import { getVisibleDocumentsForRole } from '@/lib/knowledge-engine';
import { KnowledgeDashboardClient } from '@/components/KnowledgeDashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getServerSession();
  const data = getVisibleDocumentsForRole(session.role);

  return (
    <KnowledgeDashboardClient
      role={session.role}
      documents={data.documents}
      generatedAt={data.generatedAt}
      embeddingModel={data.embeddingModel}
      embeddingDimensions={data.embeddingDimensions}
      buildMode={data.buildMode}
      totalChunksAccessible={data.totalChunksAccessible}
    />
  );
}
