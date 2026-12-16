import type { Metadata } from 'next';
import './globals.css';
import { getAllowedAccessModesForRole, isInternalModeAllowed } from '@/lib/access-control';
import { getServerSession } from '@/lib/auth';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'BKPSDM Smart Assistant | Asisten ASN & Pelayanan Publik',
  description:
    'Sistem Asisten Cerdas berbasis Next.js, Gemini API, dan File-Based RAG untuk dukungan administrasi ASN dan informasi pelayanan publik BKPSDM.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getServerSession();
  const allowedModes = getAllowedAccessModesForRole(session.role);
  const internalModeEnabled = isInternalModeAllowed();

  return (
    <html lang="id">
      <body className="min-h-screen flex flex-col bg-[#f4f7fb] text-slate-900 antialiased">
        <Navbar
          initialUser={session}
          allowedModes={allowedModes}
          internalModeEnabled={internalModeEnabled}
        />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
        <footer className="border-t border-slate-200 bg-white py-4 mt-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              BKPSDM Smart Assistant &bull; Arsitektur File-Based RAG (Next.js + Gemini API)
            </span>
            <span>
              Seluruh jawaban didasarkan pada dokumen resmi berstatus Published.
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
