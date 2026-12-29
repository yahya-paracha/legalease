import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import dotenv from "dotenv";
import { vectorizeText, toPgVectorLiteral } from "../lib/rag/vectorizer";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

interface ExtractedPage {
  pageNumber: number;
  text: string;
}

interface TextChunk {
  chunkIndex: number;
  pageNumber: number;
  sectionHeading: string | null;
  content: string;
}

function walkPdfs(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkPdfs(full));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".pdf")) {
      results.push(full);
    }
  }
  return results.sort();
}

function cleanTitleFromFilename(filename: string): string {
  return filename
    .replace(/\.pdf$/i, "")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectCategoryAndYear(relPath: string, title: string): { category: string; year: number | null } {
  const normalized = relPath.replace(/\\/g, "/").toLowerCase();
  const category = normalized.startsWith("constitution/") ? "constitution" : "legislation";
  const pathYear = normalized.match(/\/(19\d{2}|20\d{2})\//);
  const titleYear = title.match(/\b(19\d{2}|20\d{2})\b/);
  const year = pathYear
    ? Number(pathYear[1])
    : titleYear
      ? Number(titleYear[1])
      : category === "constitution"
        ? 1973
        : null;
  return { category, year };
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

function chunkPages(pages: ExtractedPage[], title: string): TextChunk[] {
  const MAX_CHARS = 1100;
  const OVERLAP = 160;
  const chunks: TextChunk[] = [];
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

async function extractPdfPages(filePath: string): Promise<ExtractedPage[]> {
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

  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = pdfjs.getDocument({
    data,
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

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL is not set in .env.local or .env");
    process.exit(1);
  }

  const kbRoot = path.resolve(process.cwd(), "Knowledgebase");
  const pdfFiles = walkPdfs(kbRoot);
  if (pdfFiles.length === 0) {
    console.error(`No PDF files found in ${kbRoot}`);
    process.exit(1);
  }

  console.log(`Found ${pdfFiles.length} PDF files in ${kbRoot}`);

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  let ingestedDocs = 0;
  let totalChunks = 0;
  let failedDocs = 0;

  for (let i = 0; i < pdfFiles.length; i++) {
    const fullPath = pdfFiles[i];
    const relPath = path.relative(kbRoot, fullPath).replace(/\\/g, "/");
    const title = cleanTitleFromFilename(path.basename(fullPath));
    const { category, year } = detectCategoryAndYear(relPath, title);

    try {
      const pages = await extractPdfPages(fullPath);
      const chunks = chunkPages(pages, title);

      if (chunks.length === 0) {
        console.warn(`[${i + 1}/${pdfFiles.length}] SKIP (no extractable text): ${relPath}`);
        continue;
      }

      const docRes = await client.query<{ id: string }>(
        `INSERT INTO public.rag_documents (title, file_path, category, year, page_count, chunk_count)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (file_path) DO UPDATE
           SET title = EXCLUDED.title,
               category = EXCLUDED.category,
               year = EXCLUDED.year,
               page_count = EXCLUDED.page_count,
               chunk_count = EXCLUDED.chunk_count
         RETURNING id`,
        [title, relPath, category, year, pages.length, chunks.length]
      );

      const documentId = docRes.rows[0].id;
      await client.query(`DELETE FROM public.rag_chunks WHERE document_id = $1`, [documentId]);

      const BATCH_SIZE = 40;
      for (let b = 0; b < chunks.length; b += BATCH_SIZE) {
        const batch = chunks.slice(b, b + BATCH_SIZE);
        const values6: unknown[] = [];
        const placeholders6: string[] = [];
        batch.forEach((ch, idx) => {
          const base = idx * 6;
          const vec = vectorizeText(`${title} ${ch.sectionHeading ?? ""} ${ch.content}`);
          placeholders6.push(
            `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}::extensions.vector)`
          );
          values6.push(
            documentId,
            ch.chunkIndex,
            ch.pageNumber,
            ch.sectionHeading,
            ch.content,
            toPgVectorLiteral(vec)
          );
        });

        await client.query(
          `INSERT INTO public.rag_chunks (document_id, chunk_index, page_number, section_heading, content, embedding)
           VALUES ${placeholders6.join(", ")}`,
          values6
        );
      }

      ingestedDocs++;
      totalChunks += chunks.length;
      if ((i + 1) % 10 === 0 || i === pdfFiles.length - 1) {
        console.log(
          `[${i + 1}/${pdfFiles.length}] Vectorized ${ingestedDocs} docs (${totalChunks} chunks so far) — latest: ${title}`
        );
      }
    } catch (err) {
      failedDocs++;
      console.error(
        `[${i + 1}/${pdfFiles.length}] FAILED ${relPath}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  await client.query("ANALYZE public.rag_documents; ANALYZE public.rag_chunks;");
  await client.end();

  console.log(
    `\nDONE! Vectorized ${ingestedDocs}/${pdfFiles.length} PDFs into ${totalChunks} pgvector chunks (${failedDocs} failed).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
