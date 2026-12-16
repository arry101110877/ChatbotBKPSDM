'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  FileText,
  Globe,
  Loader2,
  Lock,
  PlusCircle,
  Send,
  Sparkles,
} from 'lucide-react';
import type { ChatMode, ChatResponse, SessionUser, SourceReference } from '@/types/chat';

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: ChatMode;
  references?: SourceReference[];
  model?: string;
  noRelevantSource?: boolean;
  timestamp: string;
}

interface ChatInterfaceProps {
  session: SessionUser;
  internalModeEnabled: boolean;
  totalIndexedChunks: number;
}

const PUBLIC_SUGGESTIONS = [
  'Apa saja persyaratan berkas kenaikan pangkat reguler?',
  'Apakah layanan di BKPSDM dikenakan biaya?',
  'Kapan jam buka loket pelayanan dan apa kontak resmi BKPSDM?',
  'Berapa lama waktu penyelesaian legalisasi SK kepegawaian?',
];

const INTERNAL_SUGGESTIONS = [
  'Bagaimana alur pengajuan cuti tahunan ASN melalui E-Kepegawaian?',
  'Kapan batas waktu penyusunan SKP dan verifikasi laporan kinerja bulanan?',
  'Bagaimana ketentuan jam kerja reguler ASN dan presensi dinas luar?',
  'Apa saja kelengkapan nota dinas pengantar usul cuti ASN?',
];

export function ChatInterface({
  session,
  internalModeEnabled,
  totalIndexedChunks,
}: ChatInterfaceProps) {
  const canUseInternal =
    internalModeEnabled && (session.role === 'ASN' || session.role === 'ADMIN');

  const [mode, setMode] = useState<ChatMode>('PUBLIC');
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const listBottomRef = useRef<HTMLDivElement | null>(null);

  const suggestions = mode === 'INTERNAL' ? INTERNAL_SUGGESTIONS : PUBLIC_SUGGESTIONS;

  function handleNewConversation() {
    setMessages([]);
    setErrorMsg(null);
    setQuestion('');
  }

  function handleSwitchMode(nextMode: ChatMode) {
    if (nextMode === 'INTERNAL' && !canUseInternal) {
      setErrorMsg(
        internalModeEnabled
          ? 'Mode INTERNAL hanya tersedia untuk ASN atau Administrator yang telah login.'
          : 'Mode INTERNAL dinonaktifkan pada deployment publik ini.'
      );
      return;
    }
    setMode(nextMode);
    setMessages([]);
    setErrorMsg(null);
  }

  async function submitQuestion(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    if (trimmed.length < 2) {
      setErrorMsg('Pertanyaan minimal 2 karakter.');
      return;
    }

    setErrorMsg(null);
    const userMsg: UiMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      mode,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setQuestion('');
    setLoading(true);

    try {
      // Kirim maksimal 6 pesan riwayat sebelumnya untuk konteks sementara
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          mode,
          history: historyPayload,
        }),
      });

      const data = (await res.json()) as Partial<ChatResponse> & {
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(data.error || 'Terjadi kesalahan saat memproses pertanyaan.');
        return;
      }

      const assistantMsg: UiMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.answer || 'Tidak ada jawaban yang dihasilkan.',
        mode: data.mode ?? mode,
        references: data.references ?? [],
        model: data.model,
        noRelevantSource: data.noRelevantSource,
        timestamp: data.timestamp ?? new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setTimeout(() => {
        listBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } catch {
      setErrorMsg(
        'Gagal terhubung ke server. Periksa koneksi jaringan Anda dan coba lagi.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Sidebar Kontrol Mode & Informasi */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#0b2447]">
              Mode Asisten
            </h2>
            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#19376d] hover:text-[#0b2447] bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Percakapan Baru</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSwitchMode('PUBLIC')}
              className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all ${
                mode === 'PUBLIC'
                  ? 'border-[#0b2447] bg-[#0b2447] text-white shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Globe className="h-4 w-4" />
                <span>PUBLIC</span>
              </div>
              <span
                className={`text-[11px] ${
                  mode === 'PUBLIC' ? 'text-blue-100' : 'text-slate-500'
                }`}
              >
                Pelayanan Publik &amp; FAQ
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchMode('INTERNAL')}
              className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all ${
                mode === 'INTERNAL'
                  ? 'border-[#0b2447] bg-[#0b2447] text-white shadow-sm'
                  : canUseInternal
                  ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  : 'border-slate-200 bg-slate-100/80 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Lock className="h-4 w-4" />
                <span>INTERNAL</span>
              </div>
              <span
                className={`text-[11px] ${
                  mode === 'INTERNAL' ? 'text-blue-100' : 'text-slate-500'
                }`}
              >
                SOP &amp; Kedinasan ASN
              </span>
            </button>
          </div>

          {!canUseInternal && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-2">
              <p className="font-medium">
                {internalModeEnabled
                  ? 'Mode INTERNAL dilindungi hak akses server-side.'
                  : 'Mode INTERNAL sedang dinonaktifkan pada deployment ini.'}
              </p>
              {internalModeEnabled && (
                <Link
                  href="/login"
                  className="inline-flex items-center font-semibold text-[#0b2447] underline underline-offset-2"
                >
                  Login sebagai ASN / Administrator &rarr;
                </Link>
              )}
            </div>
          )}

          <div className="border-t border-slate-100 pt-3 text-xs text-slate-600 space-y-1.5">
            <div className="font-semibold text-slate-800">
              Cakupan Mode {mode}:
            </div>
            {mode === 'PUBLIC' ? (
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                <li>Informasi &amp; alur pelayanan publik</li>
                <li>Persyaratan berkas &amp; waktu layanan</li>
                <li>Ketentuan biaya layanan &amp; FAQ</li>
                <li>Kontak resmi &amp; jam loket instansi</li>
              </ul>
            ) : (
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                <li>Administrasi kepegawaian ASN</li>
                <li>SOP, prosedur, &amp; regulasi internal</li>
                <li>Petunjuk penyusunan laporan &amp; SKP</li>
                <li>Template administrasi &amp; nota dinas</li>
              </ul>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0b2447]">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <span>Contoh Pertanyaan</span>
          </div>
          <div className="space-y-2">
            {suggestions.map((item) => (
              <button
                key={item}
                type="button"
                disabled={loading}
                onClick={() => void submitQuestion(item)}
                className="w-full text-left text-xs rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 px-3 py-2.5 text-slate-700 transition-colors disabled:opacity-50"
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {totalIndexedChunks === 0 && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 space-y-1">
            <div className="font-semibold">Indeks Knowledge Base Kosong</div>
            <p>
              <code>src/generated/kb-index.json</code> belum berisi embedding dokumen.
              Jalankan <code>npm run kb:build</code> dengan <code>GEMINI_API_KEY</code>{' '}
              yang valid sebelum menggunakan fitur pencarian semantik.
            </p>
          </div>
        )}
      </aside>

      {/* Area Chat Utama */}
      <section className="lg:col-span-8 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm min-h-[620px] max-h-[78vh]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#0b2447] text-white rounded-t-2xl">
          <div>
            <h1 className="text-base font-semibold">
              Asisten Cerdas BKPSDM ({mode === 'INTERNAL' ? 'Mode Internal ASN' : 'Mode Pelayanan Publik'})
            </h1>
            <p className="text-xs text-blue-200">
              Jawaban terverifikasi berdasarkan dokumen resmi berstatus Published
            </p>
          </div>
          <span className="rounded-full bg-[#19376d] border border-blue-400/30 px-3 py-1 text-[11px] font-medium">
            Top-5 RAG Retrieval
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/50">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12 space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-[#0b2447] text-white flex items-center justify-center shadow-sm">
                <BookMarked className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">
                Selamat Datang di Asisten BKPSDM
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Ajukan pertanyaan seputar{' '}
                {mode === 'INTERNAL'
                  ? 'prosedur kerja internal, cuti ASN, disiplin, SKP, dan template administrasi.'
                  : 'layanan publik BKPSDM, syarat kenaikan pangkat, pensiun, biaya layanan, dan kontak resmi.'}{' '}
                Setiap jawaban disertai kutipan sumber dokumen resmi.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                    msg.role === 'user'
                      ? 'bg-[#0b2447] text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  <div className="whitespace-pre-wrap break-words">{msg.content}</div>

                  {msg.role === 'assistant' && msg.references && msg.references.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                      <div className="text-xs font-semibold text-[#0b2447] flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5" />
                        <span>Referensi Sumber Resmi ({msg.references.length})</span>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        {msg.references.map((ref) => (
                          <Link
                            key={ref.chunkId}
                            href={`/documents/${ref.documentId}`}
                            className="block rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50/70 hover:border-blue-300 p-2.5 transition-colors"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-[#0b2447]">
                                {ref.title}
                              </span>
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-100 text-[#0b2447]">
                                Skor {(ref.score * 100).toFixed(1)}%
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              No. {ref.documentNumber} &bull; v{ref.version} &bull;{' '}
                              {ref.section}
                              {ref.pageNumber !== null ? ` • Hal. ${ref.pageNumber}` : ''}
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <span className="mt-1 text-[10px] text-slate-400 px-1">
                  {msg.role === 'user' ? 'Anda' : 'Asisten BKPSDM'} &bull;{' '}
                  {new Date(msg.timestamp).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#0b2447] bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 w-fit">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Mencari dokumen resmi &amp; menyusun jawaban...</span>
            </div>
          )}

          <div ref={listBottomRef} />
        </div>

        {errorMsg && (
          <div className="mx-5 mb-2 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form
          onSubmit={handleFormSubmit}
          className="p-4 border-t border-slate-200 bg-white rounded-b-2xl"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                mode === 'INTERNAL'
                  ? 'Tanyakan prosedur internal, cuti, disiplin, SKP, atau template...'
                  : 'Tanyakan informasi pelayanan publik, persyaratan, biaya, atau kontak BKPSDM...'
              }
              maxLength={1500}
              disabled={loading}
              className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0b2447] focus:outline-none focus:ring-2 focus:ring-[#0b2447]/20 disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={loading || question.trim().length < 2}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0b2447] hover:bg-[#19376d] text-white px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>Kirim</span>
            </button>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            Riwayat percakapan bersifat sementara di sesi browser ini (maksimal 10 pesan)
            dan tidak disimpan permanen.
          </p>
        </form>
      </section>
    </div>
  );
}
