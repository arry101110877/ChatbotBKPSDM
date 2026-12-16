import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import {
  canAccessChatMode,
  isChunkAccessibleForChat,
  isDocumentVisibleToRole,
} from '@/lib/access-control';
import {
  createSessionToken,
  verifySessionToken,
} from '@/lib/auth';
import { ChatAccessError, chatRequestSchema, processChatTurn } from '@/lib/chat-engine';
import { chunkExtractedDocument, estimateTokenCount } from '@/lib/chunking';
import { cleanExtractedText, parseDocumentFile, parseStructuredText } from '@/lib/document-parser';
import { normalizeVector } from '@/lib/embedding';
import { mapGeminiError } from '@/lib/gemini';
import { getDocumentDetailForRole, getVisibleDocumentsForRole } from '@/lib/knowledge-engine';
import { checkRateLimit, resetRateLimitStore } from '@/lib/rate-limit';
import { cosineSimilarity, retrieveRelevantChunks } from '@/lib/retrieval';
import type { DocumentChunk, KnowledgeIndex, ManifestDocument } from '@/types/knowledge';

function makeUnitVec(dim: number, hotIndex: number): number[] {
  const arr = new Array<number>(dim).fill(0);
  arr[hotIndex] = 1;
  return arr;
}

function makeMockIndex(): KnowledgeIndex {
  const pubChunk1: DocumentChunk = {
    chunkId: 'PUB-1#chunk-0',
    documentId: 'PUB-1',
    title: 'Standar Pelayanan Kenaikan Pangkat',
    category: 'Pelayanan Publik',
    accessMode: 'PUBLIC',
    documentNumber: '800/001/PUB/2026',
    version: '3.0',
    effectiveDate: '2026-01-10',
    status: 'Published',
    unit: 'Loket Layanan',
    pageNumber: 1,
    section: 'Persyaratan Berkas',
    chunkIndex: 0,
    tokenCount: 55,
    content: 'Persyaratan kenaikan pangkat reguler meliputi surat pengantar OPD, SK pangkat terakhir, dan SKP 2 tahun terakhir.',
    embedding: makeUnitVec(768, 0),
  };

  const intChunk1: DocumentChunk = {
    chunkId: 'INT-1#chunk-0',
    documentId: 'INT-1',
    title: 'SOP Cuti ASN Internal',
    category: 'SOP',
    accessMode: 'INTERNAL',
    documentNumber: '800/014/INT/2026',
    version: '2.1',
    effectiveDate: '2026-01-15',
    status: 'Published',
    unit: 'Bidang Pembinaan ASN',
    pageNumber: 2,
    section: 'Pasal 3 Alur Cuti',
    chunkIndex: 0,
    tokenCount: 60,
    content: 'Pengajuan cuti tahunan ASN dilakukan melalui portal E-Kepegawaian paling lambat 7 hari kerja sebelum cuti.',
    embedding: makeUnitVec(768, 0),
  };

  const draftChunk: DocumentChunk = {
    chunkId: 'INT-DRAFT#chunk-0',
    documentId: 'INT-DRAFT',
    title: 'Rancangan Mutasi 2027',
    category: 'SOP',
    accessMode: 'INTERNAL',
    documentNumber: '800/DRAFT/2026',
    version: '0.4',
    effectiveDate: '2027-01-01',
    status: 'Draft',
    unit: 'Bidang Mutasi',
    pageNumber: 1,
    section: 'Rancangan',
    chunkIndex: 0,
    tokenCount: 25,
    content: 'Dokumen rancangan yang belum berlaku.',
    embedding: makeUnitVec(768, 0),
  };

  return {
    schemaVersion: '1.0.0',
    generatedAt: '2026-12-01T08:00:00.000Z',
    embeddingModel: 'gemini-embedding-001',
    embeddingDimensions: 768,
    chunkTargetTokens: 700,
    chunkOverlapTokens: 100,
    buildMode: 'full',
    totals: {
      totalInManifest: 3,
      publishedDocuments: 2,
      indexedDocuments: 2,
      failedDocuments: 0,
      skippedDocuments: 1,
      totalChunks: 3,
    },
    documents: [
      {
        documentId: 'PUB-1',
        title: 'Standar Pelayanan Kenaikan Pangkat',
        category: 'Pelayanan Publik',
        accessMode: 'PUBLIC',
        documentNumber: '800/001/PUB/2026',
        version: '3.0',
        effectiveDate: '2026-01-10',
        status: 'Published',
        unit: 'Loket Layanan',
        filePath: 'public/pelayanan/kp.md',
        format: 'markdown',
        chunkCount: 1,
        ocrApplied: false,
        processedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        documentId: 'INT-1',
        title: 'SOP Cuti ASN Internal',
        category: 'SOP',
        accessMode: 'INTERNAL',
        documentNumber: '800/014/INT/2026',
        version: '2.1',
        effectiveDate: '2026-01-15',
        status: 'Published',
        unit: 'Bidang Pembinaan ASN',
        filePath: 'internal/sop/cuti.md',
        format: 'markdown',
        chunkCount: 1,
        ocrApplied: false,
        processedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        documentId: 'INT-DRAFT',
        title: 'Rancangan Mutasi 2027',
        category: 'SOP',
        accessMode: 'INTERNAL',
        documentNumber: '800/DRAFT/2026',
        version: '0.4',
        effectiveDate: '2027-01-01',
        status: 'Draft',
        unit: 'Bidang Mutasi',
        filePath: 'internal/sop/draft.md',
        format: 'markdown',
        chunkCount: 0,
        ocrApplied: false,
        processedAt: '2026-12-01T08:00:00.000Z',
      },
    ],
    processingReport: [],
    chunks: [pubChunk1, intChunk1, draftChunk],
  };
}

describe('Vector Similarity & Embedding Normalization', () => {
  it('menghitung L2 normalization dan cosine similarity dengan benar', () => {
    const normed = normalizeVector([3, 4]);
    expect(normed[0]).toBeCloseTo(0.6, 5);
    expect(normed[1]).toBeCloseTo(0.8, 5);
    expect(cosineSimilarity(normed, normed)).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([], [])).toBe(0);
  });
});

describe('Access Control & RBAC Server-Side', () => {
  it('mencegah dokumen INTERNAL masuk ke mode PUBLIC', () => {
    const index = makeMockIndex();
    const queryVec = makeUnitVec(768, 0);

    const publicRes = retrieveRelevantChunks({
      queryEmbedding: queryVec,
      mode: 'PUBLIC',
      role: 'ADMIN',
      index,
    });

    expect(publicRes.matches).toHaveLength(1);
    expect(publicRes.matches[0]?.chunk.documentId).toBe('PUB-1');
    expect(publicRes.references[0]?.accessMode).toBe('PUBLIC');
  });

  it('tidak mengizinkan dokumen Draft/Archived masuk ke hasil retrieval', () => {
    const index = makeMockIndex();
    const queryVec = makeUnitVec(768, 0);

    const internalRes = retrieveRelevantChunks({
      queryEmbedding: queryVec,
      mode: 'INTERNAL',
      role: 'ASN',
      index,
    });

    const ids = internalRes.matches.map((m) => m.chunk.documentId);
    expect(ids).toContain('INT-1');
    expect(ids).toContain('PUB-1');
    expect(ids).not.toContain('INT-DRAFT');
  });

  it('menolak mode INTERNAL bagi pengguna PUBLIC', () => {
    expect(canAccessChatMode('PUBLIC', 'INTERNAL').allowed).toBe(false);
    expect(isChunkAccessibleForChat({ accessMode: 'INTERNAL', status: 'Published' }, 'INTERNAL', 'PUBLIC')).toBe(false);
  });

  it('menyembunyikan dokumen INTERNAL dan Draft dari pengguna PUBLIC di dashboard & detail', () => {
    const index = makeMockIndex();
    const publicDocs = getVisibleDocumentsForRole('PUBLIC', index);
    expect(publicDocs.documents.map((d) => d.documentId)).toEqual(['PUB-1']);

    const internalDetailForPublic = getDocumentDetailForRole('INT-1', 'PUBLIC', index);
    expect(internalDetailForPublic.found).toBe(false);
    expect(internalDetailForPublic.authorized).toBe(false);

    const draftDetailForAsn = getDocumentDetailForRole('INT-DRAFT', 'ASN', index);
    expect(draftDetailForAsn.found).toBe(true);
    expect(draftDetailForAsn.authorized).toBe(false);

    const draftDetailForAdmin = getDocumentDetailForRole('INT-DRAFT', 'ADMIN', index);
    expect(draftDetailForAdmin.authorized).toBe(true);
    expect(isDocumentVisibleToRole({ accessMode: 'INTERNAL', status: 'Draft' }, 'ADMIN')).toBe(true);
  });
});

describe('RAG Chat Engine (Mocked Gemini SDK)', () => {
  it('menghasilkan jawaban beserta referensi sumber dan versi dokumen', async () => {
    const index = makeMockIndex();
    const mockClient = {
      models: {
        embedContent: vi.fn().mockResolvedValue({
          embeddings: [{ values: makeUnitVec(768, 0) }],
        }),
      },
      interactions: {
        create: vi.fn().mockResolvedValue({
          output_text:
            'Fakta Dokumen Resmi: Berdasarkan Standar Pelayanan Kenaikan Pangkat (No. 800/001/PUB/2026 v3.0, Hal. 1), persyaratan meliputi surat pengantar OPD, SK pangkat terakhir, dan SKP 2 tahun terakhir.',
        }),
      },
    } as unknown as GoogleGenAI;

    const response = await processChatTurn({
      input: {
        question: 'Apa persyaratan kenaikan pangkat reguler?',
        mode: 'PUBLIC',
        history: [],
      },
      role: 'PUBLIC',
      index,
      client: mockClient,
    });

    expect(response.noRelevantSource).toBe(false);
    expect(response.references).toHaveLength(1);
    expect(response.references[0]?.documentNumber).toBe('800/001/PUB/2026');
    expect(response.references[0]?.version).toBe('3.0');
    expect(response.references[0]?.pageNumber).toBe(1);
    expect(response.answer).toContain('800/001/PUB/2026');
  });

  it('mengembalikan informasi belum ditemukan ketika tidak ada chunk relevan', async () => {
    const index = makeMockIndex();
    const mockClient = {
      models: {
        embedContent: vi.fn().mockResolvedValue({
          // Ortogonal dengan semua vektor dokumen di index
          embeddings: [{ values: makeUnitVec(768, 99) }],
        }),
      },
      interactions: {
        create: vi.fn(),
      },
    } as unknown as GoogleGenAI;

    const response = await processChatTurn({
      input: {
        question: 'Bagaimana prosedur pengadaan satelit luar angkasa?',
        mode: 'PUBLIC',
        history: [],
      },
      role: 'PUBLIC',
      index,
      client: mockClient,
    });

    expect(response.noRelevantSource).toBe(true);
    expect(response.references).toHaveLength(0);
    expect(response.answer.toLowerCase()).toContain('belum ditemukan');
  });

  it('menolak pengguna PUBLIC mengakses mode INTERNAL melalui processChatTurn', async () => {
    const index = makeMockIndex();
    await expect(
      processChatTurn({
        input: { question: 'Bagaimana SOP cuti ASN?', mode: 'INTERNAL', history: [] },
        role: 'PUBLIC',
        index,
      })
    ).rejects.toThrow(ChatAccessError);
  });
});

describe('Validasi Input, Keamanan Token, Rate Limiting & Error Handling', () => {
  it('memvalidasi batas panjang pertanyaan dan riwayat percakapan', () => {
    expect(chatRequestSchema.safeParse({ question: 'a', mode: 'PUBLIC' }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ question: 'Apa syarat cuti?', mode: 'INVALID' }).success).toBe(false);
    expect(
      chatRequestSchema.safeParse({
        question: 'Apa syarat cuti?',
        mode: 'PUBLIC',
        history: new Array(11).fill({ role: 'user', content: 'halo' }),
      }).success
    ).toBe(false);
  });

  it('memverifikasi session token bertanda tangan HMAC', () => {
    const token = createSessionToken({
      username: 'asn.bkpsdm',
      role: 'ASN',
      displayName: 'ASN Internal',
    });
    const verified = verifySessionToken(token);
    expect(verified.authenticated).toBe(true);
    expect(verified.role).toBe('ASN');

    const tampered = verifySessionToken(`${token}x`);
    expect(tampered.authenticated).toBe(false);
    expect(tampered.role).toBe('PUBLIC');
  });

  it('menerapkan rate limiting berbasis sliding window', () => {
    resetRateLimitStore();
    const key = 'test-ip';
    expect(checkRateLimit(key, 2, 60000, 1000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60000, 1001).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60000, 1002);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('memetakan kesalahan Gemini API dengan aman tanpa membocorkan detail internal', () => {
    const authErr = mapGeminiError({ status: 401, message: 'API key invalid AIza123' });
    expect(authErr.statusCode).toBe(503);
    expect(authErr.message).not.toContain('AIza123');

    const quotaErr = mapGeminiError({ status: 429, message: 'Resource exhausted' });
    expect(quotaErr.statusCode).toBe(429);
  });
});

describe('Document Parser & Chunking Pipeline', () => {
  it('membersihkan teks dan mempertahankan struktur halaman serta pasal', () => {
    const sample = '<!-- page: 2 -->\r\n## Pasal 5 Ketentuan Cuti\r\nCuti tahunan diberikan 12 hari kerja.\r\n\r\n\r\n';
    expect(cleanExtractedText(sample)).not.toContain('\r');
    const sections = parseStructuredText(sample);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.pageNumber).toBe(2);
    expect(sections[0]?.section).toContain('Pasal 5');
  });

  it('memecah dokumen panjang sesuai target chunk dan overlap', () => {
    const longParagraph = new Array(250).fill('Ketentuan administrasi kepegawaian ASN BKPSDM berlaku resmi.').join(' ');
    const chunks = chunkExtractedDocument(
      {
        meta: {
          documentId: 'TEST-1',
          title: 'Dokumen Uji',
          category: 'Uji',
          accessMode: 'PUBLIC',
          documentNumber: '001/TEST',
          version: '1.0',
          effectiveDate: '2026-01-01',
          status: 'Published',
          unit: 'Unit Uji',
          filePath: 'public/test.md',
          format: 'markdown',
        },
        rawText: longParagraph,
        cleanedText: longParagraph,
        sections: [{ pageNumber: 1, section: 'Bagian 1', content: longParagraph }],
        ocrApplied: false,
        extractedAt: new Date().toISOString(),
      },
      { targetTokens: 700, overlapTokens: 100 }
    );

    expect(chunks.length).toBeGreaterThan(1);
    expect(estimateTokenCount(chunks[0]!.content)).toBeLessThanOrEqual(820);
  });

  it('mem-parsing file XLSX menjadi section terstruktur', async () => {
    const XLSX = await import('xlsx');
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bkpsdm-xlsx-'));
    const xlsxPath = path.join(tmpDir, 'layanan.xlsx');
    try {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([
        ['Jenis Layanan', 'Biaya', 'Waktu'],
        ['Kenaikan Pangkat', 'Rp0', '3 Hari Kerja'],
      ]);
      XLSX.utils.book_append_sheet(wb, ws, 'StandarBiaya');
      XLSX.writeFile(wb, xlsxPath);

      const meta: ManifestDocument = {
        documentId: 'XLS-1',
        title: 'Tabel Standar Biaya',
        category: 'Pelayanan Publik',
        accessMode: 'PUBLIC',
        documentNumber: '002/XLS',
        version: '1.0',
        effectiveDate: '2026-01-01',
        status: 'Published',
        unit: 'Loket',
        filePath: 'public/layanan.xlsx',
        format: 'xlsx',
      };

      const extracted = await parseDocumentFile(xlsxPath, meta);
      expect(extracted.sections[0]?.section).toContain('StandarBiaya');
      expect(extracted.cleanedText).toContain('Kenaikan Pangkat');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
