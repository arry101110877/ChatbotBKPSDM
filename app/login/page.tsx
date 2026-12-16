'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AlertCircle, KeyRound, Loader2, ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Login gagal. Periksa kembali kredensial Anda.');
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('Gagal menghubungi server autentikasi.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="bg-[#0b2447] px-6 py-5 text-white space-y-1">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-blue-200" />
          <h1 className="text-lg font-bold">Portal Masuk ASN &amp; Admin</h1>
        </div>
        <p className="text-xs text-blue-200">
          Autentikasi server-side untuk mengakses mode INTERNAL dan diagnostik Knowledge Base.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="username"
            className="block text-xs font-semibold text-slate-700"
          >
            Username
          </label>
          <input
            id="username"
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="asn.bkpsdm atau admin.bkpsdm"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0b2447] focus:outline-none focus:ring-2 focus:ring-[#0b2447]/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-xs font-semibold text-slate-700"
          >
            Kata Sandi / Kode Akses
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan kata sandi"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0b2447] focus:outline-none focus:ring-2 focus:ring-[#0b2447]/20"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0b2447] hover:bg-[#19376d] text-white py-2.5 text-sm font-semibold transition-colors disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <KeyRound className="h-4 w-4" />
          )}
          <span>{loading ? 'Memverifikasi...' : 'Masuk'}</span>
        </button>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 space-y-1">
          <div className="font-semibold text-slate-700">Catatan Keamanan:</div>
          <p>
            Kredensial dikonfigurasi melalui Environment Variables server (
            <code>ADMIN_PASSWORD</code>, <code>ASN_ACCESS_CODE</code>,{' '}
            <code>AUTH_SECRET</code>) dan sesi disimpan dalam cookie{' '}
            <code>HttpOnly</code> bertanda tangan HMAC-SHA256.
          </p>
        </div>
      </form>
    </div>
  );
}
