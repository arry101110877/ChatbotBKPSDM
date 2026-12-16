import type {
  DocumentChunk,
  ExtractedDocument,
  ExtractedSection,
} from '@/types/knowledge';

export const DEFAULT_CHUNK_TARGET_TOKENS = 700;
export const DEFAULT_CHUNK_OVERLAP_TOKENS = 100;

/**
 * Estimasi jumlah token yang konservatif untuk teks Bahasa Indonesia & istilah regulasi.
 */
export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const words = trimmed.split(/\s+/).length;
  const charEstimate = Math.ceil(trimmed.length / 4);
  const wordEstimate = Math.ceil(words * 1.35);
  return Math.max(charEstimate, wordEstimate);
}

function splitLongParagraph(paragraph: string, maxTokens: number): string[] {
  if (estimateTokenCount(paragraph) <= maxTokens) {
    return [paragraph];
  }

  const sentences = paragraph
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    // Fallback split by words if a single sentence has no punctuation
    const words = paragraph.split(/\s+/);
    const pieces: string[] = [];
    let currentWords: string[] = [];
    for (const word of words) {
      const candidate = [...currentWords, word].join(' ');
      if (currentWords.length > 0 && estimateTokenCount(candidate) > maxTokens) {
        pieces.push(currentWords.join(' '));
        currentWords = [word];
      } else {
        currentWords.push(word);
      }
    }
    if (currentWords.length > 0) {
      pieces.push(currentWords.join(' '));
    }
    return pieces;
  }

  const pieces: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (current && estimateTokenCount(candidate) > maxTokens) {
      pieces.push(current);
      current = sentence;
    } else {
      current = candidate;
    }
  }
  if (current) {
    pieces.push(current);
  }
  return pieces;
}

function buildOverlapTail(text: string, overlapTokens: number): string {
  if (overlapTokens <= 0) return '';
  const words = text.trim().split(/\s+/);
  if (words.length === 0) return '';

  const approxWords = Math.max(10, Math.floor(overlapTokens / 1.35));
  if (words.length <= approxWords) {
    return text.trim();
  }
  return words.slice(-approxWords).join(' ');
}

function chunkSectionText(
  section: ExtractedSection,
  targetTokens: number,
  overlapTokens: number
): string[] {
  const paragraphs = section.content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => splitLongParagraph(p, targetTokens));

  if (paragraphs.length === 0) {
    return [];
  }

  const chunks: string[] = [];
  let current = '';

  for (const paragraph of paragraphs) {
    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
    if (current && estimateTokenCount(candidate) > targetTokens) {
      chunks.push(current.trim());
      const overlap = buildOverlapTail(current, overlapTokens);
      const withOverlap = overlap ? `${overlap}\n\n${paragraph}` : paragraph;
      if (estimateTokenCount(withOverlap) <= targetTokens * 1.15) {
        current = withOverlap;
      } else {
        current = paragraph;
      }
    } else {
      current = candidate;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

export function chunkExtractedDocument(
  doc: ExtractedDocument,
  options?: {
    targetTokens?: number;
    overlapTokens?: number;
  }
): Omit<DocumentChunk, 'embedding'>[] {
  const targetTokens = options?.targetTokens ?? DEFAULT_CHUNK_TARGET_TOKENS;
  const overlapTokens = options?.overlapTokens ?? DEFAULT_CHUNK_OVERLAP_TOKENS;

  const result: Omit<DocumentChunk, 'embedding'>[] = [];
  let chunkIndex = 0;

  for (const section of doc.sections) {
    const pieces = chunkSectionText(section, targetTokens, overlapTokens);
    for (const piece of pieces) {
      const tokenCount = estimateTokenCount(piece);
      if (tokenCount < 5) continue;

      result.push({
        chunkId: `${doc.meta.documentId}#chunk-${chunkIndex}`,
        documentId: doc.meta.documentId,
        title: doc.meta.title,
        category: doc.meta.category,
        accessMode: doc.meta.accessMode,
        documentNumber: doc.meta.documentNumber,
        version: doc.meta.version,
        effectiveDate: doc.meta.effectiveDate,
        status: doc.meta.status,
        unit: doc.meta.unit,
        pageNumber: section.pageNumber,
        section: section.section,
        chunkIndex,
        tokenCount,
        content: piece,
      });
      chunkIndex++;
    }
  }

  return result;
}
