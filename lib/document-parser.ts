import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  ExtractedDocument,
  ExtractedSection,
  ManifestDocument,
} from '@/types/knowledge';

const execFileAsync = promisify(execFile);

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const HEADING_OR_PASAL_REGEX =
  /^(#{1,6}\s+.+|(?:BAB\s+[IVXLC0-9]+(?:\s*[-–:]\s*.+)?)|(?:Bagian\s+(?:Kesatu|Kedua|Ketiga|Keempat|Kelima|Keenam|Ketujuh|Kedelapan|Kesembilan|Kesepuluh|[A-Z0-9]+).*)|(?:Pasal\s+\d+[A-Za-z]?))$/i;

const PAGE_MARKER_REGEX =
  /^(?:<!--\s*page:\s*(\d+)\s*-->|\[HALAMAN\s+(\d+)\]|={3,}\s*HALAMAN\s+(\d+)\s*={3,})$/i;

export function parseStructuredText(
  text: string,
  defaultSection = 'Isi Dokumen',
  initialPage: number | null = 1
): ExtractedSection[] {
  const cleaned = cleanExtractedText(text);
  if (!cleaned) return [];

  const lines = cleaned.split('\n');
  const sections: ExtractedSection[] = [];
  let currentPage: number | null = initialPage;
  let currentSection = defaultSection;
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (content) {
      sections.push({
        pageNumber: currentPage,
        section: currentSection,
        content,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    const pageMatch = trimmed.match(PAGE_MARKER_REGEX);
    if (pageMatch) {
      flush();
      const pageStr = pageMatch[1] ?? pageMatch[2] ?? pageMatch[3];
      currentPage = pageStr ? Number(pageStr) : currentPage;
      continue;
    }

    const headingMatch = trimmed.match(HEADING_OR_PASAL_REGEX);
    if (headingMatch) {
      flush();
      currentSection = trimmed.replace(/^#{1,6}\s+/, '').trim();
      buffer.push(currentSection);
      continue;
    }

    buffer.push(line);
  }

  flush();
  return sections;
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<td[^>]*>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

function parseDocxHtmlSections(html: string): ExtractedSection[] {
  const tokens = html.split(/(<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>)/gi);
  const sections: ExtractedSection[] = [];
  let currentSection = 'Isi Dokumen';

  for (const token of tokens) {
    const trimmed = token.trim();
    if (!trimmed) continue;

    if (/^<h[1-6][^>]*>/i.test(trimmed)) {
      const headingText = cleanExtractedText(stripHtmlTags(trimmed));
      if (headingText) {
        currentSection = headingText;
      }
      continue;
    }

    const plain = cleanExtractedText(stripHtmlTags(trimmed));
    if (plain) {
      const nested = parseStructuredText(plain, currentSection, null);
      sections.push(...nested);
    }
  }

  return sections;
}

async function runOfflineOcrOnPdf(filePath: string): Promise<{
  pages: Array<{ pageNumber: number; text: string }>;
}> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bkpsdm-ocr-'));
  const outputPrefix = path.join(tempDir, 'page');

  try {
    try {
      await execFileAsync('pdftoppm', ['-png', '-r', '200', filePath, outputPrefix], {
        timeout: 60000,
      });
    } catch {
      throw new Error(
        'PDF hasil scan terdeteksi, tetapi utilitas offline "pdftoppm" (Poppler) tidak ditemukan di sistem untuk merender halaman PDF ke gambar OCR.'
      );
    }

    const files = (await fs.readdir(tempDir))
      .filter((f) => f.startsWith('page-') && f.endsWith('.png'))
      .sort();

    if (files.length === 0) {
      throw new Error('Gagal merender halaman PDF menjadi gambar untuk OCR.');
    }

    const { createWorker } = await import('tesseract.js');
    const ocrLang = process.env.OCR_LANG || 'ind+eng';
    let worker;
    try {
      worker = await createWorker(ocrLang);
    } catch {
      worker = await createWorker('eng');
    }

    const pages: Array<{ pageNumber: number; text: string }> = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const imgPath = path.join(tempDir, files[i]!);
        const { data } = await worker.recognize(imgPath);
        pages.push({
          pageNumber: i + 1,
          text: cleanExtractedText(data.text),
        });
      }
    } finally {
      await worker.terminate();
    }

    return { pages };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

async function parsePdfFile(
  filePath: string,
  meta: ManifestDocument
): Promise<{ rawText: string; sections: ExtractedSection[]; ocrApplied: boolean }> {
  const buffer = await fs.readFile(filePath);
  const pdfParseModule = await import('pdf-parse/lib/pdf-parse.js');
  const pdfParse = pdfParseModule.default ?? pdfParseModule;

  const pageTexts: Array<{ pageNumber: number; text: string }> = [];
  let pageCounter = 0;

  const parsed = await pdfParse(buffer, {
    pagerender: async (pageData: {
      getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
    }) => {
      pageCounter++;
      const textContent = await pageData.getTextContent();
      const text = textContent.items
        .map((item) => item.str ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      pageTexts.push({ pageNumber: pageCounter, text });
      return text;
    },
  });

  const nonEmptyChars = pageTexts.reduce((sum, p) => sum + p.text.length, 0);
  const needsOcr =
    Boolean(meta.ocr) ||
    (parsed.numpages > 0 && nonEmptyChars / parsed.numpages < 30);

  if (needsOcr) {
    const ocrResult = await runOfflineOcrOnPdf(filePath);
    const sections: ExtractedSection[] = [];
    const rawParts: string[] = [];
    for (const p of ocrResult.pages) {
      rawParts.push(`[HALAMAN ${p.pageNumber}]\n${p.text}`);
      sections.push(...parseStructuredText(p.text, 'Isi Dokumen', p.pageNumber));
    }
    return {
      rawText: rawParts.join('\n\n'),
      sections,
      ocrApplied: true,
    };
  }

  const sections: ExtractedSection[] = [];
  const rawParts: string[] = [];
  for (const p of pageTexts) {
    rawParts.push(`[HALAMAN ${p.pageNumber}]\n${p.text}`);
    sections.push(...parseStructuredText(p.text, 'Isi Dokumen', p.pageNumber));
  }

  return {
    rawText: rawParts.join('\n\n'),
    sections,
    ocrApplied: false,
  };
}

async function parseDocxFile(
  filePath: string
): Promise<{ rawText: string; sections: ExtractedSection[] }> {
  const buffer = await fs.readFile(filePath);
  const mammoth = await import('mammoth');
  const htmlResult = await mammoth.convertToHtml({ buffer });
  const rawResult = await mammoth.extractRawText({ buffer });

  const sections = parseDocxHtmlSections(htmlResult.value);
  if (sections.length === 0 && rawResult.value.trim()) {
    return {
      rawText: rawResult.value,
      sections: parseStructuredText(rawResult.value, 'Isi Dokumen', null),
    };
  }

  return {
    rawText: rawResult.value,
    sections,
  };
}

async function parseXlsxFile(
  filePath: string
): Promise<{ rawText: string; sections: ExtractedSection[] }> {
  const buffer = await fs.readFile(filePath);
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'buffer' });

  const sections: ExtractedSection[] = [];
  const rawParts: string[] = [];

  for (let idx = 0; idx < workbook.SheetNames.length; idx++) {
    const sheetName = workbook.SheetNames[idx]!;
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, {
      header: 1,
      defval: '',
    });

    const formattedRows = rows
      .map((row) =>
        row
          .map((cell) => String(cell ?? '').trim())
          .filter((v, i, arr) => v !== '' || arr.some((x) => x !== ''))
      )
      .filter((row) => row.some((cell) => cell !== ''))
      .map((row) => row.join(' | '));

    const content = formattedRows.join('\n').trim();
    if (content) {
      rawParts.push(`Sheet: ${sheetName}\n${content}`);
      sections.push({
        pageNumber: idx + 1,
        section: `Lembar Kerja: ${sheetName}`,
        content,
      });
    }
  }

  return {
    rawText: rawParts.join('\n\n'),
    sections,
  };
}

export async function parseDocumentFile(
  filePath: string,
  meta: ManifestDocument
): Promise<ExtractedDocument> {
  let rawText = '';
  let sections: ExtractedSection[] = [];
  let ocrApplied = false;

  switch (meta.format) {
    case 'markdown':
    case 'txt': {
      rawText = await fs.readFile(filePath, 'utf8');
      sections = parseStructuredText(rawText, meta.title, 1);
      break;
    }
    case 'pdf': {
      const pdfRes = await parsePdfFile(filePath, meta);
      rawText = pdfRes.rawText;
      sections = pdfRes.sections;
      ocrApplied = pdfRes.ocrApplied;
      break;
    }
    case 'docx': {
      const docxRes = await parseDocxFile(filePath);
      rawText = docxRes.rawText;
      sections = docxRes.sections;
      break;
    }
    case 'xlsx': {
      const xlsxRes = await parseXlsxFile(filePath);
      rawText = xlsxRes.rawText;
      sections = xlsxRes.sections;
      break;
    }
    default: {
      throw new Error(`Format dokumen tidak didukung: ${String(meta.format)}`);
    }
  }

  const cleanedText = cleanExtractedText(rawText);
  if (!cleanedText || sections.length === 0) {
    throw new Error(
      `Ekstraksi menghasilkan teks kosong untuk dokumen ${meta.documentId}.`
    );
  }

  return {
    meta,
    rawText,
    cleanedText,
    sections,
    ocrApplied,
    extractedAt: new Date().toISOString(),
  };
}
