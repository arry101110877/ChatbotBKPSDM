'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  Cpu,
  FileCheck2,
  Filter,
  Layers,
  Lock,
  Search,
} from 'lucide-react';
import type { IndexedDocumentMeta, UserRole } from '@/types/knowledge';

interface KnowledgeDashboardClientProps {
  role: UserRole;
  documents: IndexedDocumentMeta[];
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  buildMode: 'full' | 'public-only';
  totalChunksAccessible: number;
}

export function KnowledgeDashboardClient({
  role,
  documents,
  generatedAt,
  embeddingModel,
  embeddingDimensions,
  buildMode,
  totalChunksAccessible,
}: KnowledgeDashboardClientProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'ALL' | 'PUBLIC' | 'INTERNAL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Published' | 'Draft' | 'Archived'>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (modeFilter !== 'ALL' && doc.accessMode !== modeFilter) return false;
      if (statusFilter !== 'ALL' && doc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.documentId.toLowerCase().includes(q) ||
        doc.documentNumber.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        doc.unit.toLowerCase().includes(q)
      );
    });
  }, [documents, modeFilter, query, statusFilter]);

  const publishedCount = documents.filter((d) => d.status === 'Published').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0b2447]">
            Dashboard Knowledge Base
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inventaris dokumen resmi, metadata, versi, status publikasi, dan statistik chunk embedding.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/processing"
            className="inline-flex items-center gap-2 rounded-xl border border-[#0b2447]/20 bg-white px-4 py-2 text-xs font-semibold text-[#0b2447] hover:bg-blue-50 transition-colors"
          >
            <Cpu className="h-4 w-4" />
            <span>Status Pemrosesan</span>
          </Link>
        </div>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Dokumen Terlihat ({role})</span>
            <BookOpen className="h-4 w-4 text-[#0b2447]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#0b2447]">
            {documents.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {publishedCount} berstatus Published
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Chunks Aktif</span>
            <Layers className="h-4 w-4 text-[#0b2447]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#0b2447]">
            {totalChunksAccessible}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Mode indeks: {buildMode}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Model Embedding</span>
            <FileCheck2 className="h-4 w-4 text-[#0b2447]" />
          </div>
          <div className="mt-2 text-base font-bold text-[#0b2447] truncate">
            {embeddingModel}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Dimensi vektor: {embeddingDimensions}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pembaruan Terakhir</span>
            <Clock className="h-4 w-4 text-[#0b2447]" />
          </div>
          <div className="mt-2 text-sm font-bold text-[#0b2447]">
            {new Date(generatedAt).toLocaleString('id-ID', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Sumber: src/generated/kb-index.json
          </div>
        </div>
      </div>

      {role === 'PUBLIC' && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-xs text-[#0b2447] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Anda melihat katalog dokumen <strong>PUBLIC (Published)</strong>. Dokumen{' '}
              <strong>INTERNAL</strong> dan rancangan hanya terlihat setelah login ASN/Admin.
            </span>
          </div>
          <Link href="/login" className="font-semibold underline shrink-0">
            Login ASN / Admin &rarr;
          </Link>
        </div>
      )}

      {/* Filter & Pencarian */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul, ID dokumen, nomor surat, kategori, atau unit kerja..."
            className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2 text-sm focus:border-[#0b2447] focus:outline-none focus:ring-2 focus:ring-[#0b2447]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-slate-500 hidden sm:block" />
          <select
            value={modeFilter}
            onChange={(e) =>
              setModeFilter(e.target.value as 'ALL' | 'PUBLIC' | 'INTERNAL')
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0b2447] focus:outline-none"
          >
            <option value="ALL">Semua Akses</option>
            <option value="PUBLIC">PUBLIC</option>
            {role !== 'PUBLIC' && <option value="INTERNAL">INTERNAL</option>}
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as 'ALL' | 'Published' | 'Draft' | 'Archived'
              )
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0b2447] focus:outline-none"
          >
            <option value="ALL">Semua Status</option>
            <option value="Published">Published</option>
            {role === 'ADMIN' && (
              <>
                <option value="Draft">Draft</option>
                <option value="Archived">Archived</option>
              </>
            )}
          </select>
        </div>
      </div>

      {/* Tabel Inventaris Dokumen */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {documents.length === 0
              ? 'Belum ada dokumen terindeks di src/generated/kb-index.json. Jalankan "npm run kb:build" untuk memproses dokumen.'
              : 'Tidak ada dokumen yang cocok dengan filter pencarian.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3">Dokumen &amp; Nomor</th>
                  <th className="px-4 py-3">Kategori &amp; Unit</th>
                  <th className="px-4 py-3">Akses</th>
                  <th className="px-4 py-3">Versi &amp; Status</th>
                  <th className="px-4 py-3 text-right">Chunks</th>
                  <th className="px-4 py-3">Diperbarui</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((doc) => (
                  <tr key={doc.documentId} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3.5 max-w-xs">
                      <div className="font-semibold text-[#0b2447]">{doc.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {doc.documentId} &bull; {doc.documentNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <div className="text-slate-800 font-medium">{doc.category}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{doc.unit}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          doc.accessMode === 'INTERNAL'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-blue-100 text-[#0b2447]'
                        }`}
                      >
                        {doc.accessMode}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-xs font-medium text-slate-700">
                        v{doc.version} ({doc.effectiveDate})
                      </div>
                      <span
                        className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          doc.status === 'Published'
                            ? 'bg-emerald-100 text-emerald-800'
                            : doc.status === 'Draft'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {doc.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-800">
                      {doc.chunkCount}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(doc.processedAt).toLocaleDateString('id-ID')}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <Link
                        href={`/documents/${doc.documentId}`}
                        className="inline-flex items-center rounded-lg bg-[#0b2447] hover:bg-[#19376d] text-white px-3 py-1.5 text-xs font-semibold transition-colors"
                      >
                        Detail
                      </Link>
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
