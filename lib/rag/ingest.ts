import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { getPool } from "@/lib/db/pool";
import { toPgVectorLiteral, vectorizeText } from "@/lib/rag/vectorizer";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface RagChunkInput {
  chunkIndex: number;
  pageNumber: number;
  sectionHeading: string | null;
  content: string;
}

export function cleanTitleFromFilename(filename: string): string {
  return filename
    .replace(/\.(pdf|txt)$/i, "")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectHeading(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 6)) {
    if (
      /^(ARTICLE|SECTION|CHAPTER|PART|SCHEDULE)\s+[0-9IVXLC]+/i.test(line) ||
      /^\d+[A-Z]?\.\s+[A-Z]/.test(line)
    ) {
      return line.slice(0, 140);
    }
  }
  return null;
}

export function chunkLawPages(pages: ExtractedPage[], title: string): RagChunkInput[] {
  const MAX_CHARS = 1100;
  const OVERLAP = 160;
  const chunks: RagChunkInput[] = [];
  let currentHeading: string | null = null;
  let chunkIndex = 0;

  for (const page of pages) {
    const cleaned = page.text
      .replace(/\u0000/g, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (cleaned.length < 30) continue;

    const pageHeading = detectHeading(cleaned);
    if (pageHeading) currentHeading = pageHeading;

    let start = 0;
    while (start < cleaned.length) {
      let end = Math.min(cleaned.length, start + MAX_CHARS);
      if (end < cleaned.length) {
        const paraBreak = cleaned.lastIndexOf("\n\n", end);
        const sentenceBreak = cleaned.lastIndexOf(". ", end);
        if (paraBreak > start + MAX_CHARS * 0.55) {
          end = paraBreak + 2;
        } else if (sentenceBreak > start + MAX_CHARS * 0.55) {
          end = sentenceBreak + 2;
        }
      }

      const slice = cleaned.slice(start, end).trim();
      if (slice.length >= 40) {
        const localHeading: string | null = detectHeading(slice) || currentHeading;
        if (localHeading) currentHeading = localHeading;

        chunks.push({
          chunkIndex: chunkIndex++,
          pageNumber: page.pageNumber,
          sectionHeading: localHeading,
          content: `[${title}${localHeading ? ` — ${localHeading}` : ""}]\n${slice}`,
        });
      }

      if (end >= cleaned.length) break;
      start = Math.max(start + 1, end - OVERLAP);
    }
  }

  return chunks;
}

export async function extractPdfBufferPages(buffer: Uint8Array): Promise<ExtractedPage[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const workerPath = path.join(
    process.cwd(),
    "node_modules",
    "pdfjs-dist",
    "legacy",
    "build",
    "pdf.worker.mjs"
  );
  if (fs.existsSync(workerPath) && pdfjs.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
  }

  const loadingTask = pdfjs.getDocument({
    data: buffer,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const doc = await loadingTask.promise;
  const pages: ExtractedPage[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = "";
    let lastY: number | null = null;

    for (const item of content.items as Array<{ str?: string; transform?: number[] }>) {
      const str = item.str ?? "";
      if (!str) continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        currentLine += (currentLine && !currentLine.endsWith(" ") ? " " : "") + str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pages.push({ pageNumber: p, text: lines.join("\n") });
  }

  if (typeof loadingTask.destroy === "function") {
    await loadingTask.destroy();
  }
  return pages;
}

export async function ingestLawFileToRag(params: {
  filename: string;
  buffer: Buffer;
  title?: string;
  category?: string;
  year?: number | null;
}): Promise<{
  id: string;
  title: string;
  filePath: string;
  category: string;
  year: number | null;
  pageCount: number;
  chunkCount: number;
  createdAt: string;
}> {
  const pool = getPool();
  if (!pool) {
    throw new Error("Database connection unavailable.");
  }

  const lowerName = params.filename.toLowerCase();
  const isPdf = lowerName.endsWith(".pdf");
  const isTxt = lowerName.endsWith(".txt");
  if (!isPdf && !isTxt) {
    throw new Error("Only .pdf and .txt law files are supported.");
  }

  const title = (params.title?.trim() || cleanTitleFromFilename(params.filename)).slice(0, 240);
  const category = (params.category?.trim() || "legislation").toLowerCase();
  const inferredYear = title.match(/\b(19\d{2}|20\d{2})\b/);
  const year =
    typeof params.year === "number" && Number.isFinite(params.year)
      ? params.year
      : inferredYear
        ? Number(inferredYear[1])
        : null;

  const pages: ExtractedPage[] = isPdf
    ? await extractPdfBufferPages(new Uint8Array(params.buffer))
    : [{ pageNumber: 1, text: params.buffer.toString("utf8") }];

  const chunks = chunkLawPages(pages, title);
  if (chunks.length === 0) {
    throw new Error(
      "No extractable text was found in this file. If it is a scanned image PDF, please upload a text-based PDF or TXT file."
    );
  }

  const safeSlug = params.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = `uploads/${Date.now()}-${safeSlug}`;

  const docRes = await pool.query<{ id: string; created_at: string }>(
    `INSERT INTO public.rag_documents (title, file_path, category, year, page_count, chunk_count)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, created_at`,
    [title, filePath, category, year, pages.length, chunks.length]
  );

  const documentId = docRes.rows[0].id;
  const createdAt = docRes.rows[0].created_at;

  const BATCH_SIZE = 40;
  for (let b = 0; b < chunks.length; b += BATCH_SIZE) {
    const batch = chunks.slice(b, b + BATCH_SIZE);
    const values: unknown[] = [];
    const placeholders: string[] = [];

    batch.forEach((ch, idx) => {
      const base = idx * 6;
      const vec = vectorizeText(`${title} ${ch.sectionHeading ?? ""} ${ch.content}`);
      placeholders.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}::extensions.vector)`
      );
      values.push(
        documentId,
        ch.chunkIndex,
        ch.pageNumber,
        ch.sectionHeading,
        ch.content,
        toPgVectorLiteral(vec)
      );
    });

    await pool.query(
      `INSERT INTO public.rag_chunks (document_id, chunk_index, page_number, section_heading, content, embedding)
       VALUES ${placeholders.join(", ")}`,
      values
    );
  }

  return {
    id: documentId,
    title,
    filePath,
    category,
    year,
    pageCount: pages.length,
    chunkCount: chunks.length,
    createdAt,
  };
}
