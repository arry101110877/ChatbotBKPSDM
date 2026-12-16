import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, FileText, Layers, Lock, ShieldAlert } from 'lucide-react';
import { getServerSession } from '@/lib/auth';
import { getDocumentDetailForRole } from '@/lib/knowledge-engine';

export const dynamic = 'force-dynamic';

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getServerSession();
  const detail = getDocumentDetailForRole(id, session.role);

  if (!detail.found) {
    notFound();
  }

  if (!detail.authorized || !detail.document) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-4 shadow-sm">
        <div className="h-12 w-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Akses Dokumen Dibatasi</h1>
        <p className="text-sm text-slate-600">
          Dokumen ini tidak berstatus Published atau memerlukan hak akses Administrator / ASN.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href="/dashboard"
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Kembali ke Dashboard
          </Link>
          <Link
            href="/login"
            className="rounded-xl bg-[#0b2447] px-4 py-2 text-xs font-semibold text-white hover:bg-[#19376d]"
          >
            Login ASN / Admin
          </Link>
        </div>
      </div>
    );
  }

  const doc = detail.document;
  const chunks = detail.chunks ?? [];

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0b2447] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Kembali ke Dashboard Knowledge Base</span>
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#0b2447] text-white px-2.5 py-0.5 text-xs font-semibold">
                {doc.documentId}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  doc.accessMode === 'INTERNAL'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-blue-100 text-[#0b2447]'
                }`}
              >
                {doc.accessMode}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  doc.status === 'Published'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {doc.status}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0b2447]">
              {doc.title}
            </h1>
            {doc.summary && (
              <p className="text-sm text-slate-600">{doc.summary}</p>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
          <div>
            <dt className="text-slate-500">Nomor Dokumen</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">{doc.documentNumber}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Versi &amp; Tanggal Berlaku</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              v{doc.version} &bull; {doc.effectiveDate}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Unit Kerja</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">{doc.unit}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Format &amp; Pemrosesan</dt>
            <dd className="font-semibold text-slate-900 mt-0.5 uppercase">
              {doc.format} {doc.ocrApplied ? '(OCR)' : ''} &bull; {doc.chunkCount} Chunks
            </dd>
          </div>
        </dl>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0b2447] flex items-center gap-2">
            <Layers className="h-4 w-4" />
            <span>Daftar Potongan Konteks (Chunks) ({chunks.length})</span>
          </h2>
          {doc.accessMode === 'INTERNAL' && (
            <span className="inline-flex items-center gap-1 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
              <Lock className="h-3.5 w-3.5" />
              <span>Hanya ASN/Admin</span>
            </span>
          )}
        </div>

        {chunks.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Dokumen ini tidak memiliki chunk aktif pada indeks (misalnya berstatus Draft atau gagal diproses).
          </p>
        ) : (
          <div className="space-y-3">
            {chunks.map((chunk) => (
              <div
                key={chunk.chunkId}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[#0b2447]">
                    <FileText className="h-3.5 w-3.5" />
                    <span>
                      Chunk #{chunk.chunkIndex + 1} &bull; {chunk.section}
                    </span>
                  </div>
                  <div className="text-slate-500">
                    {chunk.pageNumber !== null ? `Hal. ${chunk.pageNumber} • ` : ''}
                    ~{chunk.tokenCount} token
                  </div>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {chunk.content}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
