import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Terminal,
  XCircle,
} from 'lucide-react';
import { canViewProcessingDiagnostics } from '@/lib/access-control';
import { getServerSession } from '@/lib/auth';
import { getProcessingStatusForRole } from '@/lib/knowledge-engine';

export const dynamic = 'force-dynamic';

export default async function ProcessingPage() {
  const session = await getServerSession();

  if (!canViewProcessingDiagnostics(session.role)) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
        <div className="h-12 w-12 rounded-2xl bg-[#0b2447] text-white flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-[#0b2447]">
          Status Pemrosesan Knowledge Base
        </h1>
        <p className="text-sm text-slate-600">
          Detail diagnostik pipeline pemrosesan dokumen dan log kegagalan hanya tersedia
          untuk ASN atau Administrator BKPSDM yang telah terautentikasi.
        </p>
        <div className="pt-2">
          <Link
            href="/login"
            className="inline-flex items-center rounded-xl bg-[#0b2447] hover:bg-[#19376d] text-white px-5 py-2.5 text-xs font-semibold transition-colors"
          >
            Masuk sebagai ASN / Admin
          </Link>
        </div>
      </div>
    );
  }

  const data = getProcessingStatusForRole(session.role);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b2447]">
          Status Pemrosesan Dokumen
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Laporan hasil ekstraksi, chunking, dan pembuatan embedding lokal sebelum deployment ke Vercel.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">Dokumen Terindeks</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {data.totals.indexedDocuments} / {data.totals.totalInManifest}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Published: {data.totals.publishedDocuments}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">Dokumen Dilewati / Gagal</div>
          <div className="text-2xl font-bold text-[#0b2447] mt-1">
            {data.totals.skippedDocuments} /{' '}
            <span className={data.totals.failedDocuments > 0 ? 'text-rose-600' : ''}>
              {data.totals.failedDocuments}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Dilewati: Draft / Archived
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">Konfigurasi Chunking</div>
          <div className="text-lg font-bold text-[#0b2447] mt-1">
            ~{data.chunkTargetTokens} Token
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Overlap ~{data.chunkOverlapTokens} token &bull; {data.totals.totalChunks} chunks
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">Embedding &amp; Build Mode</div>
          <div className="text-sm font-bold text-[#0b2447] mt-1">
            {data.embeddingModel} ({data.embeddingDimensions}d)
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Mode: {data.buildMode} &bull; Internal: {data.internalModeEnabled ? 'Aktif' : 'Nonaktif'}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0b2447]">
          <Terminal className="h-4 w-4" />
          <span>Perintah Pipeline Pemrosesan Lokal</span>
        </div>
        <p className="text-xs text-slate-600">
          Sesuai arsitektur serverless Vercel, seluruh ekstraksi dokumen dan embedding Gemini dijalankan
          secara lokal sebelum commit &amp; deploy ulang melalui Git:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
          <div className="rounded-xl bg-slate-900 text-blue-100 p-3">
            <div className="text-slate-400 mb-1"># 1. Validasi manifest &amp; index</div>
            <div>npm run kb:validate</div>
          </div>
          <div className="rounded-xl bg-slate-900 text-blue-100 p-3">
            <div className="text-slate-400 mb-1"># 2. Ekstrak teks &amp; chunking</div>
            <div>npm run kb:extract</div>
          </div>
          <div className="rounded-xl bg-slate-900 text-blue-100 p-3">
            <div className="text-slate-400 mb-1"># 3. Bangun embedding Gemini</div>
            <div>npm run kb:build</div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0b2447] flex items-center gap-2">
            <Activity className="h-4 w-4" />
            <span>Log Hasil Pemrosesan Per Dokumen</span>
          </h2>
          <span className="text-xs text-slate-500">
            Terakhir dibangun: {new Date(data.generatedAt).toLocaleString('id-ID')}
          </span>
        </div>

        {data.report.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada riwayat pemrosesan. Jalankan <code>npm run kb:build</code> secara lokal untuk menghasilkan laporan pemrosesan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">ID &amp; Dokumen</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Akses</th>
                  <th className="px-4 py-3">Status Dokumen</th>
                  <th className="px-4 py-3">Hasil Pipeline</th>
                  <th className="px-4 py-3 text-right">Chunks</th>
                  <th className="px-4 py-3">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.report.map((item) => (
                  <tr key={item.documentId}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0b2447]">{item.title}</div>
                      <div className="text-xs text-slate-500">
                        {item.documentId} &bull; v{item.version}
                      </div>
                    </td>
                    <td className="px-4 py-3 uppercase text-xs font-medium text-slate-700">
                      {item.format} {item.ocrApplied ? '(OCR)' : ''}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {item.accessMode}
                    </td>
                    <td className="px-4 py-3 text-xs">{item.status}</td>
                    <td className="px-4 py-3">
                      {item.processingStatus === 'processed' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Berhasil</span>
                        </span>
                      )}
                      {item.processingStatus === 'skipped_unpublished' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Dilewati (Non-Published)</span>
                        </span>
                      )}
                      {item.processingStatus === 'failed' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Gagal</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{item.chunkCount}</td>
                    <td className="px-4 py-3 text-xs text-rose-700">
                      {item.error ?? '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
