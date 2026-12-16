# BKPSDM Smart Assistant

Aplikasi Web Asisten Cerdas **BKPSDM (Badan Kepegawaian dan Pengembangan Sumber Daya Manusia)** berbasis **Next.js App Router + TypeScript + Google Gemini API (`@google/genai`) + File-Based Knowledge Base**.

Dirancang **tanpa Supabase atau database eksternal** (tanpa PostgreSQL, MongoDB, SQLite, Firebase, maupun Pinecone), serta kompatibel penuh untuk deployment serverless di **Vercel**.

---

## Arsitektur Sistem

Aplikasi dibagi menjadi 4 subsistem utama:

1. **Chat Engine** (`lib/chat-engine.ts`, `app/api/chat/route.ts`)
   - Validasi pertanyaan, riwayat percakapan (maksimal 10 pesan), dan rate limiting.
   - Verifikasi mode (`PUBLIC` vs `INTERNAL`) di server.
   - Embedding pertanyaan dengan `gemini-embedding-001` (`768` dimensi, L2 normalized).
   - Mengirim Top-5 potongan dokumen relevan ke Gemini dengan prompt berbasis sumber resmi dan proteksi prompt-injection.

2. **Knowledge Engine** (`lib/knowledge-engine.ts`, `lib/retrieval.ts`, `lib/access-control.ts`)
   - Membaca `src/generated/kb-index.json` yang dibundel bersama aplikasi.
   - Menghitung **Cosine Similarity** di TypeScript.
   - Memfilter akses secara ketat di server (dokumen `INTERNAL` tidak pernah bocor ke mode `PUBLIC`; hanya dokumen berstatus `Published` yang digunakan untuk RAG).

3. **Knowledge Management** (`app/dashboard/page.tsx`, `app/documents/[id]/page.tsx`, `app/processing/page.tsx`)
   - Dashboard inventaris dokumen, metadata, versi, status publikasi, dan jumlah chunks.
   - Halaman detail dokumen dan preview chunks.
   - Halaman diagnostik status pemrosesan (dilindungi autentikasi ASN/Admin).

4. **Gemini Engine** (`lib/gemini.ts`, `lib/embedding.ts`)
   - Menggunakan `@google/genai` SDK terbaru:
     - Chat generation: `gemini-4-hydrogen` (`ai.interactions.create`, `store: false`)
     - Text embedding: `gemini-embedding-001` (`outputDimensionality: 768`, L2 normalization)

---

## Struktur Folder

```text
├── app/
│   ├── api/
│   │   ├── auth/login/route.ts
│   │   ├── auth/logout/route.ts
│   │   ├── auth/session/route.ts
│   │   ├── chat/route.ts
│   │   ├── documents/route.ts
│   │   ├── documents/[id]/route.ts
│   │   ├── health/route.ts
│   │   └── processing/route.ts
│   ├── dashboard/page.tsx
│   ├── documents/[id]/page.tsx
│   ├── login/page.tsx
│   ├── processing/page.tsx
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── ChatInterface.tsx
│   ├── KnowledgeDashboardClient.tsx
│   └── Navbar.tsx
├── knowledge-base/
│   ├── manifest.json
│   ├── internal/
│   │   ├── administrasi/
│   │   ├── regulasi/
│   │   ├── sop/
│   │   └── template/
│   └── public/
│       ├── faq/
│       ├── pelayanan/
│       └── regulasi/
├── lib/
│   ├── access-control.ts
│   ├── auth.ts
│   ├── chat-engine.ts
│   ├── chunking.ts
│   ├── document-parser.ts
│   ├── embedding.ts
│   ├── env.ts
│   ├── gemini.ts
│   ├── knowledge-engine.ts
│   ├── manifest.ts
│   ├── rate-limit.ts
│   ├── request-helpers.ts
│   ├── retrieval.ts
│   └── system-prompt.ts
├── scripts/
│   ├── build-knowledge-base.ts
│   ├── extract-documents.ts
│   ├── load-env.ts
│   └── validate-knowledge-base.ts
├── src/generated/
│   └── kb-index.json
├── tests/
│   └── rag-and-security.test.ts
├── types/
│   ├── chat.ts
│   └── knowledge.ts
├── .env.example
├── .vercelignore
├── next.config.ts
├── package.json
└── vercel.json
```

---

## Panduan Instalasi Lokal

1. **Prasyarat**
   - Node.js `>= 20.0.0`
   - Kunci API Google Gemini dari Google AI Studio (`GEMINI_API_KEY`)
   - *(Opsional untuk PDF hasil scan)*: Utilitas `pdftoppm` (Poppler) terpasang di `PATH` sistem untuk proses OCR offline dengan `tesseract.js`.

2. **Install Dependensi**
   ```bash
   npm install
   ```

3. **Konfigurasi Environment Variables**
   Salin `.env.example` menjadi `.env.local` dan lengkapi nilainya:
   ```bash
   cp .env.example .env.local
   ```
   Isi variabel berikut:
   - `GEMINI_API_KEY`: API key Gemini (jangan pernah gunakan prefix `NEXT_PUBLIC_`).
   - `AUTH_SECRET`: String acak minimal 32 karakter untuk tanda tangan cookie sesi HMAC-SHA256.
   - `ADMIN_USERNAME` & `ADMIN_PASSWORD`: Akun Administrator BKPSDM.
   - `ASN_USERNAME` & `ASN_ACCESS_CODE`: Akun ASN internal.
   - `ENABLE_INTERNAL_MODE`: `true` untuk portal internal+publik, atau `false` untuk deployment publik murni.

4. **Validasi & Build Knowledge Base (Lokal)**
   ```bash
   npm run kb:validate
   npm run kb:extract
   npm run kb:build
   ```
   *(Gunakan `npm run kb:build:public` jika ingin membangun index khusus dokumen `PUBLIC` untuk deployment publik terpisah).*

5. **Jalankan Pengembangan & Pengujian**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   npm run dev
   ```

---

## Panduan Pengelolaan Dokumen

1. Tempatkan dokumen sumber pada folder yang sesuai:
   - Dokumen internal ASN: `knowledge-base/internal/{sop,regulasi,administrasi,template}/`
   - Dokumen publik: `knowledge-base/public/{pelayanan,regulasi,faq}/`
2. Format yang didukung oleh `lib/document-parser.ts`:
   - `markdown` (`.md`), `txt` (`.txt`), `pdf` (`.pdf`), `docx` (`.docx`), `xlsx` (`.xlsx`).
   - Untuk PDF hasil scan, set `"ocr": true` pada entri `manifest.json` atau sistem akan mendeteksi otomatis jika teks per halaman sangat minim dan menjalankan OCR offline (`pdftoppm` + `tesseract.js`).
3. Daftarkan metadata dokumen pada `knowledge-base/manifest.json`:
   - `documentId`, `title`, `category`, `accessMode` (`PUBLIC` | `INTERNAL`), `documentNumber`, `version`, `effectiveDate` (`YYYY-MM-DD`), `status` (`Published` | `Draft` | `Archived`), `unit`, `filePath`, `format`.
4. Hanya dokumen berstatus `Published` yang akan diproses ke `src/generated/kb-index.json` dan dipakai oleh RAG engine.
5. Jalankan ulang `npm run kb:validate` dan `npm run kb:build`, lalu commit `src/generated/kb-index.json` ke Git dan deploy ulang ke Vercel.

---

## Panduan Deployment Vercel

1. **Keamanan Deployment Publik**:
   - `.vercelignore` dan `next.config.ts` (`outputFileTracingExcludes`) mengecualikan folder mentah `knowledge-base/internal/**` dari bundle runtime.
   - Jika deploy sebagai portal publik murni, jalankan `npm run kb:build:public` sebelum push agar index `src/generated/kb-index.json` hanya memuat dokumen `PUBLIC`, dan set `ENABLE_INTERNAL_MODE=false` di Vercel Environment Variables.
2. **Environment Variables di Vercel**:
   Tambahkan pada Project Settings &rarr; Environment Variables:
   - `GEMINI_API_KEY`
   - `AUTH_SECRET`
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`
   - `ASN_USERNAME`, `ASN_ACCESS_CODE`
   - `ENABLE_INTERNAL_MODE` (`true` atau `false`)
3. **Build & Runtime**:
   - Framework Preset: `Next.js`
   - Build Command: `npm run build`
   - Runtime: `Node.js` (tidak menulis ke filesystem runtime, tidak memakai SQLite atau `/tmp` permanen).
4. **Pembaruan Konten**:
   - Karena tidak ada database eksternal maupun upload permanen di runtime serverless, pembaruan Knowledge Base dilakukan melalui proses build lokal (`npm run kb:build`) &rarr; `git push` &rarr; redeploy otomatis di Vercel.
