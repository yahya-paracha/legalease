import crypto from "crypto";
import fs from "node:fs";
import https from "node:https";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "zlib";
import * as XLSX from "xlsx";
import { query, queryOne, withTransaction } from "@/lib/db/pool";
import {
  streamParseRemoteXlsxAtl,
  streamParseXlsxAtlFile,
} from "@/lib/services/atl-stream-parser";

function httpsRequest(
  urlStr: string,
  headers: Record<string, string>,
  timeoutMs = 45_000
): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const mod = parsed.protocol === "http:" ? http : https;
    const req = mod.get(
      parsed,
      { headers: { Connection: "close", ...headers }, agent: false, timeout: timeoutMs },
      (res) => resolve(res)
    );
    req.on("timeout", () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.on("error", reject);
  });
}

async function probeRemoteFileMetadata(urlStr: string, ua: string): Promise<{
  etag: string | null;
  lastModified: string | null;
  contentLength: number | null;
  acceptsRanges: boolean;
}> {
  let lastErr: Error | null = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await httpsRequest(urlStr, { "User-Agent": ua, Range: "bytes=0-0" }, 15_000);
      const etag = res.headers.etag?.toString().replace(/"/g, "").trim() || null;
      const lastModified = res.headers["last-modified"]?.toString().trim() || null;
      const contentRange = res.headers["content-range"]?.toString() || "";
      const totalMatch = contentRange.match(/\/(\d+)$/);
      let contentLength: number | null = totalMatch ? Number(totalMatch[1]) : null;
      if (!contentLength && res.headers["content-length"]) {
        const cl = Number(res.headers["content-length"]);
        if (Number.isFinite(cl) && cl > 1) contentLength = cl;
      }
      const acceptsRanges =
        res.statusCode === 206 ||
        res.headers["accept-ranges"]?.toString().toLowerCase() === "bytes";
      res.resume();
      return { etag, lastModified, contentLength, acceptsRanges };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      if (attempt < 4) await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  throw lastErr ?? new Error("Failed probing FBR ATL file metadata.");
}

/**
 * Downloads a large official FBR file reliably using resumable 8 MB Range chunks
 * with automatic per-chunk retries (immune to IIS connection drops & undici timeouts).
 */
async function downloadFileResumable(params: {
  url: string;
  destPath: string;
  contentLength: number | null;
  acceptsRanges: boolean;
  onProgress?: (msg: string) => void;
}): Promise<{ bytes: number; sha256: string }> {
  const ua =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const hash = crypto.createHash("sha256");

  if (params.acceptsRanges && params.contentLength && params.contentLength > 0) {
    const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB per ranged request
    const CONCURRENCY = 4;
    const total = params.contentLength;
    const ranges: Array<{ start: number; end: number }> = [];
    for (let s = 0; s < total; s += CHUNK_SIZE) {
      ranges.push({ start: s, end: Math.min(total - 1, s + CHUNK_SIZE - 1) });
    }

    const fd = fs.openSync(params.destPath, "w");
    let nextIdx = 0;
    let downloadedBytes = 0;

    try {
      const worker = async () => {
        while (true) {
          const idx = nextIdx++;
          if (idx >= ranges.length) return;
          const { start, end } = ranges[idx];
          let chunkBuf: Buffer | null = null;
          let lastErr: Error | null = null;

          for (let attempt = 1; attempt <= 4; attempt++) {
            try {
              const res = await httpsRequest(
                params.url,
                { "User-Agent": ua, Range: `bytes=${start}-${end}` },
                90_000
              );
              if (res.statusCode !== 206 && res.statusCode !== 200) {
                res.destroy();
                throw new Error(`HTTP ${res.statusCode} on range ${start}-${end}`);
              }
              const parts: Buffer[] = [];
              await new Promise<void>((resolve, reject) => {
                res.on("data", (d: Buffer) => parts.push(d));
                res.on("end", () => resolve());
                res.on("error", reject);
              });
              chunkBuf = Buffer.concat(parts);
              break;
            } catch (err) {
              lastErr = err instanceof Error ? err : new Error(String(err));
              if (attempt < 4) {
                await new Promise((r) => setTimeout(r, 1500 * attempt));
              }
            }
          }

          if (!chunkBuf) {
            throw lastErr ?? new Error(`Failed downloading range ${start}-${end}`);
          }

          fs.writeSync(fd, chunkBuf, 0, chunkBuf.length, start);
          downloadedBytes += chunkBuf.length;

          const pct = Math.min(100, Math.round((downloadedBytes / total) * 100));
          params.onProgress?.(
            `Downloading FBR ATL: ${(downloadedBytes / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB (${pct}%)`
          );
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ranges.length) }, () => worker()));
    } finally {
      fs.closeSync(fd);
    }

    return { bytes: downloadedBytes, sha256: hash.update(`${params.url}:${total}`).digest("hex") };
  }

  // Fallback single-stream HTTPS download for servers without Range support
  const res = await httpsRequest(params.url, { "User-Agent": ua }, 120_000);
  if (!res.statusCode || res.statusCode >= 400) {
    res.destroy();
    throw new Error(`FBR ATL download returned HTTP ${res.statusCode}`);
  }
  let bytes = 0;
  const ws = fs.createWriteStream(params.destPath);
  await new Promise<void>((resolve, reject) => {
    res.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      hash.update(chunk);
    });
    res.pipe(ws);
    ws.on("finish", resolve);
    ws.on("error", reject);
    res.on("error", reject);
  });

  return { bytes, sha256: hash.digest("hex") };
}

export const FBR_ATL_DOWNLOAD_PAGE_URL = "https://fbr.gov.pk/download-atl/132041";
export const FBR_ATL_PORTAL_URL = "https://e.fbr.gov.pk/atl/";
export const ATL_ADVISORY_LOCK_KEY = 84729104;

export type TaxpayerType = "INDIVIDUAL" | "COMPANY" | "AOP" | "UNKNOWN";
export type TaxStatus = "FILER" | "NON_FILER" | "UNKNOWN";
export type TaxpayerSource = "FBR_ATL" | "FBR_VERIFICATION";

export interface ParsedTaxpayerRecord {
  taxpayerIdentifier: string;
  taxpayerName: string | null;
  taxpayerType: TaxpayerType;
  taxYear: string | null;
}

export interface AtlSyncResult {
  ok: boolean;
  skippedDuplicate?: boolean;
  logId?: string;
  status: "SUCCESS" | "FAILED";
  sourceUrl?: string;
  fileHash?: string;
  totalDownloaded: number;
  totalProcessed: number;
  totalInserted: number;
  totalUpdated: number;
  totalRemoved: number;
  error?: string;
}

export interface AtlSyncMetadataRow {
  id: number;
  last_successful_sync: string | null;
  next_scheduled_sync: string | null;
  latest_source_update: string | null;
  total_filers: number;
  total_non_filers: number;
  total_unknown: number;
  sync_status: "IDLE" | "IN_PROGRESS" | "SUCCESS" | "FAILED";
  last_file_hash: string | null;
  updated_at: string;
}

export interface AtlSyncLogRow {
  id: string;
  started_at: string;
  completed_at: string | null;
  status: "SUCCESS" | "FAILED" | "IN_PROGRESS";
  total_downloaded: number;
  total_processed: number;
  total_inserted: number;
  total_updated: number;
  total_removed: number;
  source_url: string | null;
  file_hash: string | null;
  error_message: string | null;
  triggered_by: string | null;
}

export interface TaxpayerLookupResult {
  taxStatus: TaxStatus;
  isFiler: boolean;
  active: boolean;
  identifier: string;
  maskedIdentifier: string;
  taxpayerName: string | null;
  taxpayerType: TaxpayerType;
  source: string;
  taxYear: string | null;
  lastVerifiedAt: string | null;
  effectiveDate: string | null;
  datasetName: string | null;
  officialVerificationUrl: string;
  statusNote: string;
}

/**
 * Normalizes a Pakistani CNIC (13 digits) or NTN (7-15 digits) by stripping hyphens/spaces.
 * Returns null if the identifier does not match a valid CNIC/NTN digit range.
 */
export function normalizeTaxpayerIdentifier(raw: string): string | null {
  const digits = String(raw || "").replace(/[^0-9]/g, "");
  if (digits.length >= 7 && digits.length <= 15) {
    return digits;
  }
  return null;
}

/**
 * Masks CNIC/NTN for safe server logging (never logs full taxpayer identifiers).
 */
export function maskIdentifier(identifier: string): string {
  const digits = identifier.replace(/[^0-9]/g, "");
  if (digits.length <= 4) return "****";
  return `${digits.slice(0, 3)}${"*".repeat(Math.max(2, digits.length - 5))}${digits.slice(-2)}`;
}

/**
 * Infers taxpayer type from identifier length and name keywords.
 */
export function inferTaxpayerType(identifier: string, name: string | null): TaxpayerType {
  const upper = (name || "").toUpperCase();
  if (
    /\b(PVT|PRIVATE|LIMITED|LTD|INC|CORP|CORPORATION|BANK|MODARABA|HOLDINGS|ENTERPRISES)\b/.test(
      upper
    )
  ) {
    return "COMPANY";
  }
  if (/\b(AOP|ASSOCIATES|PARTNERS|PARTNERSHIP|TRADERS|BROTHERS|SONS|CO\.|& CO)\b/.test(upper)) {
    return "AOP";
  }
  if (identifier.length === 13) {
    return "INDIVIDUAL";
  }
  return "UNKNOWN";
}

/**
 * Computes the next 7-day scheduled sync timestamp aligned to 02:00 AM Asia/Karachi (UTC+5).
 */
export function computeNextKarachiSyncDate(fromDate = new Date()): Date {
  // Asia/Karachi is fixed UTC+5 (no DST)
  const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;
  const pktNow = new Date(fromDate.getTime() + PKT_OFFSET_MS);
  const nextPkt = new Date(pktNow.getTime() + 7 * 24 * 60 * 60 * 1000);
  nextPkt.setUTCHours(2, 0, 0, 0);
  return new Date(nextPkt.getTime() - PKT_OFFSET_MS);
}

/**
 * Computes SHA-256 hex digest of a downloaded file buffer.
 */
export function sha256Buffer(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/**
 * Extracts the largest CSV/TXT/XLS/XLSX entry from a ZIP archive buffer using Node built-in zlib.
 */
export function extractFileFromZip(
  zipBuffer: Buffer
): { fileName: string; content: Buffer } | null {
  // Verify PK\x03\x04 local file header signature
  if (zipBuffer.length < 30 || zipBuffer.readUInt32LE(0) !== 0x04034b50) {
    return null;
  }

  let offset = 0;
  let best: { fileName: string; content: Buffer } | null = null;

  while (offset + 30 <= zipBuffer.length) {
    const sig = zipBuffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;

    const compressionMethod = zipBuffer.readUInt16LE(offset + 8);
    const compressedSize = zipBuffer.readUInt32LE(offset + 18);
    const fileNameLen = zipBuffer.readUInt16LE(offset + 26);
    const extraLen = zipBuffer.readUInt16LE(offset + 28);

    const nameStart = offset + 30;
    const nameEnd = nameStart + fileNameLen;
    const dataStart = nameEnd + extraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > zipBuffer.length) break;

    const fileName = zipBuffer.subarray(nameStart, nameEnd).toString("utf8");
    const lower = fileName.toLowerCase();

    if (
      !fileName.endsWith("/") &&
      (lower.endsWith(".csv") ||
        lower.endsWith(".txt") ||
        lower.endsWith(".xlsx") ||
        lower.endsWith(".xls"))
    ) {
      const compressed = zipBuffer.subarray(dataStart, dataEnd);
      let content: Buffer | null = null;
      if (compressionMethod === 0) {
        content = Buffer.from(compressed);
      } else if (compressionMethod === 8) {
        content = zlib.inflateRawSync(compressed);
      }
      if (content && (!best || content.length > best.content.length)) {
        best = { fileName, content };
      }
    }

    offset = dataEnd;
  }

  return best;
}

/**
 * Parses an FBR ATL CSV, TXT, XLS, XLSX, or ZIP buffer into validated, deduplicated taxpayer records.
 */
export function parseFbrAtlFile(
  rawBuffer: Buffer,
  fileName: string,
  defaultTaxYear?: string | null
): {
  records: ParsedTaxpayerRecord[];
  totalRows: number;
  invalidRows: number;
  duplicateRows: number;
} {
  let workingBuffer = rawBuffer;
  let workingName = fileName;

  if (
    workingName.toLowerCase().endsWith(".zip") ||
    (workingBuffer.length >= 4 && workingBuffer.readUInt32LE(0) === 0x04034b50)
  ) {
    const extracted = extractFileFromZip(workingBuffer);
    if (!extracted) {
      throw new Error("ZIP archive did not contain a readable CSV, TXT, XLS, or XLSX ATL file.");
    }
    workingBuffer = extracted.content;
    workingName = extracted.fileName;
  }

  const lower = workingName.toLowerCase();
  const seen = new Map<string, ParsedTaxpayerRecord>();
  let totalRows = 0;
  let invalidRows = 0;
  let duplicateRows = 0;

  const ingestRow = (rawId: string, rawName?: string | null, rawYear?: string | null) => {
    totalRows++;
    const identifier = normalizeTaxpayerIdentifier(rawId);
    if (!identifier) {
      invalidRows++;
      return;
    }
    if (seen.has(identifier)) {
      duplicateRows++;
      return;
    }
    const cleanName = rawName ? String(rawName).trim() || null : null;
    const taxYear = (rawYear ? String(rawYear).trim() : null) || defaultTaxYear || null;
    seen.set(identifier, {
      taxpayerIdentifier: identifier,
      taxpayerName: cleanName,
      taxpayerType: inferTaxpayerType(identifier, cleanName),
      taxYear,
    });
  };

  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const workbook = XLSX.read(workingBuffer, { type: "buffer" });
    if (!workbook.SheetNames.length) {
      throw new Error("Downloaded Excel workbook has no sheets.");
    }
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      for (const row of rows) {
        const keys = Object.keys(row);
        if (keys.length === 0) continue;
        const idKey =
          keys.find((k) => /ntn|cnic|reg|registration|identifier/i.test(k)) || keys[1] || keys[0];
        const nameKey = keys.find((k) => /name|taxpayer|business/i.test(k));
        const yearKey = keys.find((k) => /tax.?year|year/i.test(k));
        ingestRow(
          String(row[idKey] ?? ""),
          nameKey ? String(row[nameKey] ?? "") : null,
          yearKey ? String(row[yearKey] ?? "") : null
        );
      }
    }
  } else {
    // CSV / TXT line parser
    const text = workingBuffer.toString("utf8");
    const lines = text.split(/\r?\n/);
    let idColIdx = -1;
    let nameColIdx = -1;
    let yearColIdx = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const delimiter = line.includes("\t") ? "\t" : line.includes("|") ? "|" : ",";
      const parts = line.split(delimiter).map((p) => p.replace(/^"|"$/g, "").trim());

      if (i === 0 && parts.some((p) => /ntn|cnic|name|sr|registration/i.test(p))) {
        idColIdx = parts.findIndex((p) => /ntn|cnic|reg|identifier/i.test(p));
        nameColIdx = parts.findIndex((p) => /name|taxpayer|business/i.test(p));
        yearColIdx = parts.findIndex((p) => /tax.?year|year/i.test(p));
        continue;
      }

      const candidateId =
        idColIdx >= 0 && parts[idColIdx]
          ? parts[idColIdx]
          : parts.find((p) => normalizeTaxpayerIdentifier(p) !== null) || parts[0] || "";
      const candidateName =
        nameColIdx >= 0 && parts[nameColIdx]
          ? parts[nameColIdx]
          : parts.length > 2
            ? parts[2]
            : parts[1] || null;
      const candidateYear = yearColIdx >= 0 ? parts[yearColIdx] : null;

      ingestRow(candidateId, candidateName, candidateYear);
    }
  }

  return {
    records: [...seen.values()],
    totalRows,
    invalidRows,
    duplicateRows,
  };
}

/**
 * Visits the official FBR ATL download page (`https://fbr.gov.pk/download-atl/132041`),
 * extracts the latest Income Tax ATL download link (`/Downloads/?id=...&Type=Docs` or direct file),
 * resolves any 301/302 redirect (e.g. `https://download.fbr.gov.pk/IT/ATL_IT.xlsx`),
 * and probes `ETag` / `Last-Modified` / `Content-Length` via a 1-byte Range request.
 */
export async function discoverLatestFbrAtlUrl(): Promise<{
  downloadUrl: string;
  fileName: string;
  taxYear: string | null;
  sourceUpdatedAt: string | null;
  remoteSignature: string | null;
  contentLength: number | null;
  acceptsRanges: boolean;
}> {
  const ua =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const res = await fetch(FBR_ATL_DOWNLOAD_PAGE_URL, {
      signal: controller.signal,
      headers: {
        "User-Agent": ua,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Official FBR ATL page returned HTTP ${res.status}`);
    }

    const html = await res.text();

    // Parse all <a> tags to match both FBR's `/Downloads/?id=...&Type=Docs` and direct file links
    const anchors = [
      ...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi),
    ].map((m) => ({
      href: m[1].replace(/&amp;/g, "&").trim(),
      text: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    }));

    const prioritized =
      anchors.find(
        (a) =>
          /\/downloads\/\?id=\d+/i.test(a.href) &&
          /active\s+taxpayer\s+list/i.test(a.text) &&
          /income\s+tax/i.test(a.text)
      ) ||
      anchors.find((a) => /\/downloads\/\?id=\d+/i.test(a.href) && /atl|taxpayer/i.test(a.text)) ||
      anchors.find((a) => /\.(?:xlsx|xls|csv|txt|zip)(?:\?|$)/i.test(a.href) && /atl|income.?tax/i.test(a.href + " " + a.text)) ||
      anchors.find((a) => /\.(?:xlsx|xls|csv|txt|zip)(?:\?|$)/i.test(a.href));

    if (!prioritized) {
      throw new Error(
        "No downloadable Income Tax ATL file link was detected on the official FBR page."
      );
    }

    let resolvedUrl = new URL(prioritized.href, FBR_ATL_DOWNLOAD_PAGE_URL).toString();

    // Follow 301/302 redirect manually to get canonical download.fbr.gov.pk URL
    const redirectProbe = await fetch(resolvedUrl, {
      method: "GET",
      headers: { "User-Agent": ua },
      redirect: "manual",
      signal: controller.signal,
      cache: "no-store",
    });
    const loc = redirectProbe.headers.get("location");
    if (loc) {
      resolvedUrl = new URL(loc, resolvedUrl).toString();
    }

    // Probe file metadata (ETag, Last-Modified, total size) using native HTTPS Range request
    let remoteSignature: string | null = null;
    let contentLength: number | null = null;
    let sourceUpdatedAt: string | null = null;
    let acceptsRanges = false;

    try {
      const probed = await probeRemoteFileMetadata(resolvedUrl, ua);
      contentLength = probed.contentLength;
      acceptsRanges = probed.acceptsRanges;
      if (probed.lastModified) {
        const parsedDate = new Date(probed.lastModified);
        if (!Number.isNaN(parsedDate.getTime())) {
          sourceUpdatedAt = parsedDate.toISOString();
        }
      }
      if (probed.etag || probed.lastModified) {
        remoteSignature = `fbr:${probed.etag || "noetag"}:${probed.lastModified || "nolm"}:${contentLength ?? 0}`;
      }
    } catch {
      // Non-fatal; download step will still proceed
    }

    if (!sourceUpdatedAt) {
      const dateMatch = prioritized.text.match(/Updated\s+on\s+([0-9]{1,2}\s+[A-Za-z]{3,9}\s+20[0-9]{2})/i);
      if (dateMatch) {
        const parsed = new Date(dateMatch[1]);
        if (!Number.isNaN(parsed.getTime())) sourceUpdatedAt = parsed.toISOString();
      }
    }

    const urlPath = new URL(resolvedUrl).pathname;
    const fileName = urlPath.split("/").pop() || "ATL_IT.xlsx";
    const yearMatch = (prioritized.text + " " + fileName).match(/\b(202[4-9](?:-202[5-9])?)\b/);

    return {
      downloadUrl: resolvedUrl,
      fileName,
      taxYear: yearMatch ? yearMatch[1] : String(new Date().getFullYear()),
      sourceUpdatedAt: sourceUpdatedAt ?? new Date().toISOString(),
      remoteSignature,
      contentLength,
      acceptsRanges,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Safe transactional replacement of official FBR_ATL records in `public.taxpayers`.
 * Uses a staging table inside a single PostgreSQL transaction so existing data
 * is never lost if validation or import fails.
 */
export async function replaceAtlTaxpayersTransactionally(params: {
  records: ParsedTaxpayerRecord[];
  sourceUrl: string;
  fileHash: string;
  sourceUpdatedAt?: string | null;
  logId?: string;
}): Promise<{
  totalInserted: number;
  totalUpdated: number;
  totalRemoved: number;
  totalFilers: number;
}> {
  if (params.records.length === 0) {
    throw new Error("Validation failed: parsed ATL dataset contains 0 valid taxpayer records.");
  }

  return withTransaction(async (client) => {
    await client.query(`
      CREATE TEMP TABLE _atl_staging (
        taxpayer_identifier TEXT PRIMARY KEY,
        taxpayer_name TEXT,
        taxpayer_type TEXT NOT NULL,
        tax_year TEXT
      ) ON COMMIT DROP
    `);

    const BATCH_SIZE = 1000;
    for (let i = 0; i < params.records.length; i += BATCH_SIZE) {
      const batch = params.records.slice(i, i + BATCH_SIZE);
      const ids: string[] = [];
      const names: (string | null)[] = [];
      const types: string[] = [];
      const years: (string | null)[] = [];

      for (const r of batch) {
        ids.push(r.taxpayerIdentifier);
        names.push(r.taxpayerName);
        types.push(r.taxpayerType);
        years.push(r.taxYear);
      }

      await client.query(
        `INSERT INTO _atl_staging (taxpayer_identifier, taxpayer_name, taxpayer_type, tax_year)
         SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[])
         ON CONFLICT (taxpayer_identifier) DO NOTHING`,
        [ids, names, types, years]
      );
    }

    // Compute exact diff counts before applying
    const diffRes = await client.query<{
      to_insert: number;
      to_update: number;
      to_remove: number;
    }>(`
      SELECT
        (SELECT COUNT(*)::int FROM _atl_staging s
         WHERE NOT EXISTS (
           SELECT 1 FROM public.taxpayers t WHERE t.taxpayer_identifier = s.taxpayer_identifier
         )) AS to_insert,
        (SELECT COUNT(*)::int FROM _atl_staging s
         JOIN public.taxpayers t ON t.taxpayer_identifier = s.taxpayer_identifier
         WHERE t.tax_status <> 'FILER'
            OR COALESCE(t.taxpayer_name, '') <> COALESCE(s.taxpayer_name, '')
            OR COALESCE(t.tax_year, '') <> COALESCE(s.tax_year, '')
            OR t.source <> 'FBR_ATL') AS to_update,
        (SELECT COUNT(*)::int FROM public.taxpayers t
         WHERE t.source = 'FBR_ATL'
           AND NOT EXISTS (
             SELECT 1 FROM _atl_staging s WHERE s.taxpayer_identifier = t.taxpayer_identifier
           )) AS to_remove
    `);

    const totalInserted = diffRes.rows[0]?.to_insert ?? 0;
    const totalUpdated = diffRes.rows[0]?.to_update ?? 0;
    const totalRemoved = diffRes.rows[0]?.to_remove ?? 0;

    // 1. Remove stale FBR_ATL records not in the new verified dataset
    //    (preserves explicitly verified FBR_VERIFICATION NON_FILER records!)
    await client.query(`
      DELETE FROM public.taxpayers t
      WHERE t.source = 'FBR_ATL'
        AND NOT EXISTS (
          SELECT 1 FROM _atl_staging s WHERE s.taxpayer_identifier = t.taxpayer_identifier
        )
    `);

    // 2. Upsert all validated FILER records
    await client.query(`
      INSERT INTO public.taxpayers (
        taxpayer_identifier,
        taxpayer_name,
        taxpayer_type,
        tax_status,
        source,
        tax_year,
        last_verified_at,
        updated_at
      )
      SELECT
        s.taxpayer_identifier,
        s.taxpayer_name,
        s.taxpayer_type,
        'FILER',
        'FBR_ATL',
        s.tax_year,
        now(),
        now()
      FROM _atl_staging s
      ON CONFLICT (taxpayer_identifier) DO UPDATE SET
        taxpayer_name = COALESCE(EXCLUDED.taxpayer_name, public.taxpayers.taxpayer_name),
        taxpayer_type = CASE
          WHEN EXCLUDED.taxpayer_type <> 'UNKNOWN' THEN EXCLUDED.taxpayer_type
          ELSE public.taxpayers.taxpayer_type
        END,
        tax_status = 'FILER',
        source = 'FBR_ATL',
        tax_year = COALESCE(EXCLUDED.tax_year, public.taxpayers.tax_year),
        last_verified_at = now(),
        updated_at = now()
    `);

    // 3. Recompute aggregate counts & update atl_sync_metadata
    const countsRes = await client.query<{
      filers: number;
      non_filers: number;
      unknowns: number;
    }>(`
      SELECT
        COUNT(*) FILTER (WHERE tax_status = 'FILER')::int AS filers,
        COUNT(*) FILTER (WHERE tax_status = 'NON_FILER')::int AS non_filers,
        COUNT(*) FILTER (WHERE tax_status = 'UNKNOWN')::int AS unknowns
      FROM public.taxpayers
    `);

    const totalFilers = countsRes.rows[0]?.filers ?? 0;
    const totalNonFilers = countsRes.rows[0]?.non_filers ?? 0;
    const totalUnknown = countsRes.rows[0]?.unknowns ?? 0;
    const nextSync = computeNextKarachiSyncDate().toISOString();

    await client.query(
      `
      INSERT INTO public.atl_sync_metadata (
        id, last_successful_sync, next_scheduled_sync, latest_source_update,
        total_filers, total_non_filers, total_unknown, sync_status, last_file_hash, updated_at
      )
      VALUES (1, now(), $1::timestamptz, COALESCE($2::timestamptz, now()), $3, $4, $5, 'SUCCESS', $6, now())
      ON CONFLICT (id) DO UPDATE SET
        last_successful_sync = now(),
        next_scheduled_sync = EXCLUDED.next_scheduled_sync,
        latest_source_update = EXCLUDED.latest_source_update,
        total_filers = EXCLUDED.total_filers,
        total_non_filers = EXCLUDED.total_non_filers,
        total_unknown = EXCLUDED.total_unknown,
        sync_status = 'SUCCESS',
        last_file_hash = EXCLUDED.last_file_hash,
        updated_at = now()
      `,
      [nextSync, params.sourceUpdatedAt ?? null, totalFilers, totalNonFilers, totalUnknown, params.fileHash]
    );

    if (params.logId) {
      await client.query(
        `UPDATE public.atl_sync_logs
         SET completed_at = now(),
             status = 'SUCCESS',
             total_processed = $2,
             total_inserted = $3,
             total_updated = $4,
             total_removed = $5,
             source_url = $6,
             file_hash = $7,
             error_message = NULL
         WHERE id = $1`,
        [
          params.logId,
          params.records.length,
          totalInserted,
          totalUpdated,
          totalRemoved,
          params.sourceUrl,
          params.fileHash,
        ]
      );
    }

    return { totalInserted, totalUpdated, totalRemoved, totalFilers };
  });
}

async function notifyAdminsOfAtlFailure(errorMessage: string): Promise<void> {
  try {
    await query(
      `INSERT INTO public.notifications (user_id, type, title, message)
       SELECT id, 'system_alert', 'FBR ATL Synchronization Failed', $1
       FROM public.profiles
       WHERE role = 'admin' AND is_active = true`,
      [
        `Automatic FBR Active Taxpayer List sync failed after retries. Previous verified dataset was preserved. Details: ${errorMessage.slice(0, 260)}`,
      ]
    );
  } catch {
    // Non-fatal
  }
}

/**
 * Removes any duplicate taxpayer rows caused by legacy hyphenated/spaced formatting
 * (e.g. `42101-1234567-1` vs `4210112345671`), keeping the newest normalized digit-only record.
 */
export async function deduplicateTaxpayersTable(): Promise<number> {
  const res = await query<{ removed: number }>(`
    WITH ranked AS (
      SELECT
        ctid,
        taxpayer_identifier,
        regexp_replace(taxpayer_identifier, '[^0-9]', '', 'g') AS norm_id,
        ROW_NUMBER() OVER (
          PARTITION BY regexp_replace(taxpayer_identifier, '[^0-9]', '', 'g')
          ORDER BY
            CASE WHEN taxpayer_identifier = regexp_replace(taxpayer_identifier, '[^0-9]', '', 'g') THEN 0 ELSE 1 END,
            updated_at DESC NULLS LAST
        ) AS rn
      FROM public.taxpayers
    ),
    deleted AS (
      DELETE FROM public.taxpayers t
      USING ranked r
      WHERE t.ctid = r.ctid AND r.rn > 1
      RETURNING 1
    )
    SELECT COUNT(*)::int AS removed FROM deleted
  `);
  // Normalize any remaining hyphenated identifiers to pure digits
  await query(`
    UPDATE public.taxpayers
    SET taxpayer_identifier = regexp_replace(taxpayer_identifier, '[^0-9]', '', 'g'),
        updated_at = now()
    WHERE taxpayer_identifier ~ '[^0-9]'
  `).catch(() => {});
  return res.rows[0]?.removed ?? 0;
}

/**
 * Runs a single end-to-end official FBR ATL synchronization job with PostgreSQL advisory locking.
 * Streams the official FBR Excel workbook (`ATL_IT.xlsx`, ~134 MB) to a temp file and parses
 * worksheet-by-worksheet in 10,000-row deduplicated batches directly into PostgreSQL.
 */
export async function runFbrAtlSync(options?: {
  triggeredBy?: string;
  force?: boolean;
  maxRecords?: number;
  onProgress?: (msg: string) => void;
}): Promise<AtlSyncResult> {
  const triggeredBy = options?.triggeredBy || "scheduler";

  const lockRow = await queryOne<{ locked: boolean }>(
    "SELECT pg_try_advisory_lock($1) AS locked",
    [ATL_ADVISORY_LOCK_KEY]
  );
  if (!lockRow?.locked) {
    return {
      ok: false,
      status: "FAILED",
      totalDownloaded: 0,
      totalProcessed: 0,
      totalInserted: 0,
      totalUpdated: 0,
      totalRemoved: 0,
      error: "An FBR ATL synchronization job is already in progress.",
    };
  }

  let logId: string | undefined;
  let sourceUrl = FBR_ATL_DOWNLOAD_PAGE_URL;
  let tempFilePath: string | null = null;

  try {
    const logRow = await queryOne<{ id: string }>(
      `INSERT INTO public.atl_sync_logs (status, source_url, triggered_by)
       VALUES ('IN_PROGRESS', $1, $2)
       RETURNING id`,
      [sourceUrl, triggeredBy]
    );
    logId = logRow?.id;

    await query(
      `UPDATE public.atl_sync_metadata SET sync_status = 'IN_PROGRESS', updated_at = now() WHERE id = 1`
    );

    // 1. Discover latest official FBR ATL file & probe ETag/Last-Modified
    const discovered = await discoverLatestFbrAtlUrl();
    sourceUrl = discovered.downloadUrl;
    options?.onProgress?.(
      `Discovered official FBR ATL: ${sourceUrl} (${
        discovered.contentLength ? `${(discovered.contentLength / 1e6).toFixed(1)} MB` : "unknown size"
      })`
    );

    const meta = await queryOne<AtlSyncMetadataRow>(
      "SELECT * FROM public.atl_sync_metadata WHERE id = 1"
    );
    const cnicCoverage = await queryOne<{ cnic_count: number }>(
      "SELECT COUNT(*)::int AS cnic_count FROM public.taxpayers WHERE LENGTH(taxpayer_identifier) = 13"
    );
    const hasIndividualCnics = (cnicCoverage?.cnic_count ?? 0) > 0;

    // Fast unchanged-file short-circuit via ETag/Last-Modified signature
    // NEVER short-circuit if a previous partial sync left 0 individual 13-digit CNICs!
    if (
      !options?.force &&
      hasIndividualCnics &&
      discovered.remoteSignature &&
      meta?.last_file_hash &&
      meta.last_file_hash === discovered.remoteSignature
    ) {
      const nextSync = computeNextKarachiSyncDate().toISOString();
      await query(
        `UPDATE public.atl_sync_metadata
         SET last_successful_sync = now(),
             next_scheduled_sync = $1::timestamptz,
             sync_status = 'SUCCESS',
             updated_at = now()
         WHERE id = 1`,
        [nextSync]
      );
      if (logId) {
        await query(
          `UPDATE public.atl_sync_logs
           SET completed_at = now(), status = 'SUCCESS', source_url = $2, file_hash = $3,
               error_message = 'Official FBR ATL unchanged (matching ETag/Last-Modified); existing dataset retained.'
           WHERE id = $1`,
          [logId, sourceUrl, discovered.remoteSignature]
        );
      }
      return {
        ok: true,
        skippedDuplicate: true,
        logId,
        status: "SUCCESS",
        sourceUrl,
        fileHash: discovered.remoteSignature,
        totalDownloaded: 0,
        totalProcessed: 0,
        totalInserted: 0,
        totalUpdated: 0,
        totalRemoved: 0,
      };
    }

    const isXlsx = discovered.fileName.toLowerCase().endsWith(".xlsx");
    const canStreamRemoteXlsx =
      isXlsx && discovered.acceptsRanges && Boolean(discovered.contentLength && discovered.contentLength > 0);

    let fileHash = discovered.remoteSignature || "";
    if (!canStreamRemoteXlsx) {
      tempFilePath = path.join(os.tmpdir(), `fbr-atl-${Date.now()}-${discovered.fileName}`);
      const downloaded = await downloadFileResumable({
        url: sourceUrl,
        destPath: tempFilePath,
        contentLength: discovered.contentLength,
        acceptsRanges: discovered.acceptsRanges,
        onProgress: options?.onProgress,
      });

      fileHash = discovered.remoteSignature || downloaded.sha256;
      if (downloaded.bytes === 0) {
        throw new Error("Downloaded FBR ATL file was empty (0 bytes).");
      }

      options?.onProgress?.(
        `Downloaded ${(downloaded.bytes / 1e6).toFixed(1)} MB from FBR. Streaming into PostgreSQL...`
      );
    } else {
      fileHash =
        discovered.remoteSignature ||
        crypto.createHash("sha256").update(`${sourceUrl}:${discovered.contentLength}`).digest("hex");
      options?.onProgress?.(
        `Streaming official FBR XLSX sheet-by-sheet directly via Range requests (${(
          discovered.contentLength! / 1e6
        ).toFixed(1)} MB)...`
      );
    }

    // 3. Stream-parse XLSX into PostgreSQL staging table with automatic deduplication
    let totalDownloaded = 0;
    let totalProcessed = 0;
    let totalInserted = 0;
    let totalUpdated = 0;
    let totalRemoved = 0;

    if (isXlsx) {
      await withTransaction(async (client) => {
        await client.query(`
          CREATE TEMP TABLE _atl_staging (
            taxpayer_identifier TEXT PRIMARY KEY,
            taxpayer_name TEXT,
            taxpayer_type TEXT NOT NULL,
            tax_year TEXT
          ) ON COMMIT DROP
        `);

        const onBatch = async (batch: ParsedTaxpayerRecord[]) => {
          const ids: string[] = [];
          const names: (string | null)[] = [];
          const types: string[] = [];
          const years: (string | null)[] = [];

          for (const r of batch) {
            // Only keep Individual 13-digit CNIC taxpayers; skip Company/AOP NTNs
            if (r.taxpayerIdentifier.length !== 13) continue;
            ids.push(r.taxpayerIdentifier);
            names.push(r.taxpayerName);
            types.push("INDIVIDUAL");
            years.push(r.taxYear);
          }
          if (ids.length === 0) return;

          await client.query(
            `INSERT INTO _atl_staging (taxpayer_identifier, taxpayer_name, taxpayer_type, tax_year)
             SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[])
             ON CONFLICT (taxpayer_identifier) DO NOTHING`,
            [ids, names, types, years]
          );
        };

        const onProgress = (st: {
          sheetIndex: number;
          totalSheets: number;
          totalRows: number;
          validRows: number;
        }) => {
          options?.onProgress?.(
            `Sheet ${st.sheetIndex}/${st.totalSheets}: ${st.validRows.toLocaleString()} individual CNICs staged (${st.totalRows.toLocaleString()} scanned)`
          );
          if (logId) {
            query(
              `UPDATE public.atl_sync_logs
               SET total_downloaded = $2,
                   total_processed = $3,
                   error_message = $4
               WHERE id = $1`,
              [
                logId,
                st.totalRows,
                st.validRows,
                `Streaming Sheet ${st.sheetIndex}/${st.totalSheets} (${st.validRows.toLocaleString()} individual CNICs staged)`,
              ]
            ).catch(() => {});
          }
        };

        const parsedStats = canStreamRemoteXlsx
          ? await streamParseRemoteXlsxAtl({
              url: sourceUrl,
              contentLength: discovered.contentLength!,
              defaultTaxYear: discovered.taxYear,
              batchSize: 10000,
              maxRecords: options?.maxRecords,
              onBatch,
              onProgress,
            })
          : await streamParseXlsxAtlFile({
              filePath: tempFilePath!,
              defaultTaxYear: discovered.taxYear,
              batchSize: 10000,
              maxRecords: options?.maxRecords,
              onBatch,
              onProgress,
            });

        totalDownloaded = parsedStats.totalRows;

        const stagedCountRes = await client.query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM _atl_staging`
        );
        totalProcessed = stagedCountRes.rows[0]?.cnt ?? 0;

        if (totalProcessed === 0) {
          throw new Error("Parsed official FBR ATL file contained 0 valid taxpayer records.");
        }

        // Remove any legacy hyphenated duplicates in public.taxpayers first
        await client.query(`
          WITH ranked AS (
            SELECT
              ctid,
              ROW_NUMBER() OVER (
                PARTITION BY regexp_replace(taxpayer_identifier, '[^0-9]', '', 'g')
                ORDER BY
                  CASE WHEN taxpayer_identifier = regexp_replace(taxpayer_identifier, '[^0-9]', '', 'g') THEN 0 ELSE 1 END,
                  updated_at DESC NULLS LAST
              ) AS rn
            FROM public.taxpayers
          )
          DELETE FROM public.taxpayers t
          USING ranked r
          WHERE t.ctid = r.ctid AND r.rn > 1
        `);

        // Remove stale FBR_ATL rows not in the new official dataset
        const delRes = await client.query<{ cnt: number }>(`
          WITH d AS (
            DELETE FROM public.taxpayers t
            WHERE t.source = 'FBR_ATL'
              AND NOT EXISTS (
                SELECT 1 FROM _atl_staging s WHERE s.taxpayer_identifier = t.taxpayer_identifier
              )
            RETURNING 1
          )
          SELECT COUNT(*)::int AS cnt FROM d
        `);
        totalRemoved = delRes.rows[0]?.cnt ?? 0;

        // Upsert all deduplicated official active filers
        const upsertRes = await client.query<{ inserted_cnt: number; updated_cnt: number }>(`
          WITH upserted AS (
            INSERT INTO public.taxpayers (
              taxpayer_identifier,
              taxpayer_name,
              taxpayer_type,
              tax_status,
              source,
              tax_year,
              last_verified_at,
              updated_at
            )
            SELECT
              s.taxpayer_identifier,
              s.taxpayer_name,
              s.taxpayer_type,
              'FILER',
              'FBR_ATL',
              s.tax_year,
              now(),
              now()
            FROM _atl_staging s
            ON CONFLICT (taxpayer_identifier) DO UPDATE SET
              taxpayer_name = COALESCE(EXCLUDED.taxpayer_name, public.taxpayers.taxpayer_name),
              taxpayer_type = CASE
                WHEN EXCLUDED.taxpayer_type <> 'UNKNOWN' THEN EXCLUDED.taxpayer_type
                ELSE public.taxpayers.taxpayer_type
              END,
              tax_status = 'FILER',
              source = 'FBR_ATL',
              tax_year = COALESCE(EXCLUDED.tax_year, public.taxpayers.tax_year),
              last_verified_at = now(),
              updated_at = now()
            RETURNING (xmax = 0) AS is_insert
          )
          SELECT
            COUNT(*) FILTER (WHERE is_insert)::int AS inserted_cnt,
            COUNT(*) FILTER (WHERE NOT is_insert)::int AS updated_cnt
          FROM upserted
        `);

        totalInserted = upsertRes.rows[0]?.inserted_cnt ?? 0;
        totalUpdated = upsertRes.rows[0]?.updated_cnt ?? 0;

        const countsRes = await client.query<{
          filers: number;
          non_filers: number;
          unknowns: number;
        }>(`
          SELECT
            COUNT(*) FILTER (WHERE tax_status = 'FILER')::int AS filers,
            COUNT(*) FILTER (WHERE tax_status = 'NON_FILER')::int AS non_filers,
            COUNT(*) FILTER (WHERE tax_status = 'UNKNOWN')::int AS unknowns
          FROM public.taxpayers
        `);

        const nextSync = computeNextKarachiSyncDate().toISOString();
        await client.query(
          `
          INSERT INTO public.atl_sync_metadata (
            id, last_successful_sync, next_scheduled_sync, latest_source_update,
            total_filers, total_non_filers, total_unknown, sync_status, last_file_hash, updated_at
          )
          VALUES (1, now(), $1::timestamptz, COALESCE($2::timestamptz, now()), $3, $4, $5, 'SUCCESS', $6, now())
          ON CONFLICT (id) DO UPDATE SET
            last_successful_sync = now(),
            next_scheduled_sync = EXCLUDED.next_scheduled_sync,
            latest_source_update = EXCLUDED.latest_source_update,
            total_filers = EXCLUDED.total_filers,
            total_non_filers = EXCLUDED.total_non_filers,
            total_unknown = EXCLUDED.total_unknown,
            sync_status = 'SUCCESS',
            last_file_hash = EXCLUDED.last_file_hash,
            updated_at = now()
          `,
          [
            nextSync,
            discovered.sourceUpdatedAt ?? null,
            countsRes.rows[0]?.filers ?? totalProcessed,
            countsRes.rows[0]?.non_filers ?? 0,
            countsRes.rows[0]?.unknowns ?? 0,
            fileHash,
          ]
        );

        if (logId) {
          await client.query(
            `UPDATE public.atl_sync_logs
             SET completed_at = now(),
                 status = 'SUCCESS',
                 total_downloaded = $2,
                 total_processed = $3,
                 total_inserted = $4,
                 total_updated = $5,
                 total_removed = $6,
                 source_url = $7,
                 file_hash = $8,
                 error_message = NULL
             WHERE id = $1`,
            [
              logId,
              totalDownloaded,
              totalProcessed,
              totalInserted,
              totalUpdated,
              totalRemoved,
              sourceUrl,
              fileHash,
            ]
          );
        }
      });
    } else {
      // CSV / TXT / ZIP fallback
      if (!tempFilePath) {
        throw new Error("ATL fallback parser requires a downloaded temp file.");
      }
      const buffer = fs.readFileSync(tempFilePath);
      const parsed = parseFbrAtlFile(buffer, discovered.fileName, discovered.taxYear);
      totalDownloaded = parsed.totalRows;
      totalProcessed = parsed.records.length;
      const replaced = await replaceAtlTaxpayersTransactionally({
        records: parsed.records,
        sourceUrl,
        fileHash,
        sourceUpdatedAt: discovered.sourceUpdatedAt,
        logId,
      });
      totalInserted = replaced.totalInserted;
      totalUpdated = replaced.totalUpdated;
      totalRemoved = replaced.totalRemoved;
      await deduplicateTaxpayersTable();
    }

    return {
      ok: true,
      logId,
      status: "SUCCESS",
      sourceUrl,
      fileHash,
      totalDownloaded,
      totalProcessed,
      totalInserted,
      totalUpdated,
      totalRemoved,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Unknown ATL synchronization error";

    if (logId) {
      await query(
        `UPDATE public.atl_sync_logs
         SET completed_at = now(), status = 'FAILED', source_url = $2, error_message = $3
         WHERE id = $1`,
        [logId, sourceUrl, errorMsg]
      ).catch(() => {});
    }

    await query(
      `UPDATE public.atl_sync_metadata SET sync_status = 'FAILED', updated_at = now() WHERE id = 1`
    ).catch(() => {});

    return {
      ok: false,
      logId,
      status: "FAILED",
      sourceUrl,
      totalDownloaded: 0,
      totalProcessed: 0,
      totalInserted: 0,
      totalUpdated: 0,
      totalRemoved: 0,
      error: errorMsg,
    };
  } finally {
    if (tempFilePath) {
      fs.unlink(tempFilePath, () => {});
    }
    await query("SELECT pg_advisory_unlock($1)", [ATL_ADVISORY_LOCK_KEY]).catch(() => {});
  }
}

/**
 * Runs FBR ATL sync with exponential backoff retries (default: up to 3 attempts)
 * and notifies administrators if all attempts fail.
 */
export async function runFbrAtlSyncWithRetry(options?: {
  triggeredBy?: string;
  force?: boolean;
  maxAttempts?: number;
}): Promise<AtlSyncResult> {
  const maxAttempts = Math.max(1, Math.min(options?.maxAttempts ?? 3, 5));
  let lastResult: AtlSyncResult | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    lastResult = await runFbrAtlSync({
      triggeredBy: options?.triggeredBy,
      force: options?.force,
    });

    if (lastResult.ok) return lastResult;
    if (lastResult.error?.includes("already in progress")) return lastResult;

    if (attempt < maxAttempts) {
      const delayMs = Math.min(2000 * Math.pow(2, attempt - 1), 8000);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  if (lastResult && !lastResult.ok && lastResult.error) {
    await notifyAdminsOfAtlFailure(lastResult.error);
  }

  return (
    lastResult ?? {
      ok: false,
      status: "FAILED",
      totalDownloaded: 0,
      totalProcessed: 0,
      totalInserted: 0,
      totalUpdated: 0,
      totalRemoved: 0,
      error: "Synchronization failed.",
    }
  );
}

/**
 * Classifies a taxpayer strictly according to ATL.md Section 3:
 * - FILER: Exists in the latest verified official ATL dataset.
 * - NON_FILER: Explicitly verified as non-active via an official FBR verification record.
 * - UNKNOWN: Not present in ATL and not explicitly verified as non-filer (never falsely labeled NON_FILER).
 */
export async function lookupTaxpayerStatus(rawQuery: string): Promise<TaxpayerLookupResult> {
  const cleanDigits = normalizeTaxpayerIdentifier(rawQuery);
  if (!cleanDigits) {
    throw new Error("Please provide a valid 13-digit CNIC or 7–15 digit NTN.");
  }

  const masked = maskIdentifier(cleanDigits);
  const formattedCnic =
    cleanDigits.length === 13
      ? `${cleanDigits.slice(0, 5)}-${cleanDigits.slice(5, 12)}-${cleanDigits.slice(12)}`
      : cleanDigits;

  // 1. Check authoritative `public.taxpayers` table (graceful fallback if table not yet migrated)
  let taxpayer: {
    taxpayer_identifier: string;
    taxpayer_name: string | null;
    taxpayer_type: TaxpayerType;
    tax_status: TaxStatus;
    source: TaxpayerSource;
    tax_year: string | null;
    last_verified_at: string | null;
  } | null = null;
  let meta: AtlSyncMetadataRow | null = null;

  try {
    taxpayer = await queryOne<{
      taxpayer_identifier: string;
      taxpayer_name: string | null;
      taxpayer_type: TaxpayerType;
      tax_status: TaxStatus;
      source: TaxpayerSource;
      tax_year: string | null;
      last_verified_at: string | null;
    }>(
      `SELECT taxpayer_identifier, taxpayer_name, taxpayer_type, tax_status, source, tax_year, last_verified_at
       FROM public.taxpayers
       WHERE LENGTH(taxpayer_identifier) = 13
         AND (taxpayer_identifier = $1 OR taxpayer_identifier = $2)
       LIMIT 1`,
      [cleanDigits, formattedCnic]
    );

    meta = await queryOne<AtlSyncMetadataRow>(
      "SELECT * FROM public.atl_sync_metadata WHERE id = 1"
    );
  } catch (err) {
    console.warn("[atl-sync] taxpayers lookup skipped, falling back to filer_records:", err);
  }

  if (taxpayer && taxpayer.tax_status === "FILER") {
    return {
      taxStatus: "FILER",
      isFiler: true,
      active: true,
      identifier: rawQuery,
      maskedIdentifier: masked,
      taxpayerName: taxpayer.taxpayer_name,
      taxpayerType: taxpayer.taxpayer_type,
      source: taxpayer.source === "FBR_ATL" ? "FBR Active Taxpayers List (ATL)" : "FBR Verification",
      taxYear: taxpayer.tax_year,
      lastVerifiedAt: taxpayer.last_verified_at,
      effectiveDate: meta?.latest_source_update ?? meta?.last_successful_sync ?? null,
      datasetName: "Official FBR Income Tax ATL",
      officialVerificationUrl: FBR_ATL_PORTAL_URL,
      statusNote:
        "This taxpayer is verified as an Active Filer in the latest synchronized FBR Active Taxpayers List (ATL).",
    };
  }

  if (taxpayer && taxpayer.tax_status === "NON_FILER") {
    return {
      taxStatus: "NON_FILER",
      isFiler: false,
      active: false,
      identifier: rawQuery,
      maskedIdentifier: masked,
      taxpayerName: taxpayer.taxpayer_name,
      taxpayerType: taxpayer.taxpayer_type,
      source: "FBR Official Verification",
      taxYear: taxpayer.tax_year,
      lastVerifiedAt: taxpayer.last_verified_at,
      effectiveDate: meta?.latest_source_update ?? meta?.last_successful_sync ?? null,
      datasetName: "FBR Verification Record",
      officialVerificationUrl: FBR_ATL_PORTAL_URL,
      statusNote:
        "This taxpayer has been explicitly verified as Non-Active (Non-Filer) through official FBR verification.",
    };
  }

  // 2. Per ATL.md Section 3: Missing from ATL MUST return UNKNOWN (NOT NON_FILER!)
  return {
    taxStatus: "UNKNOWN",
    isFiler: false,
    active: false,
    identifier: rawQuery,
    maskedIdentifier: masked,
    taxpayerName: null,
    taxpayerType: cleanDigits.length === 13 ? "INDIVIDUAL" : "UNKNOWN",
    source: "FBR Active Taxpayers List (ATL)",
    taxYear: null,
    lastVerifiedAt: meta?.last_successful_sync ?? null,
    effectiveDate: meta?.latest_source_update ?? meta?.last_successful_sync ?? null,
    datasetName: "Official FBR Income Tax ATL",
    officialVerificationUrl: FBR_ATL_PORTAL_URL,
    statusNote:
      "Not found in the current Active Taxpayers List (ATL). Because ATL only publishes active filers, status is classified as UNKNOWN rather than Non-Filer. Verify individually on the official FBR ATL portal.",
  };
}

/**
 * Fetches complete FBR ATL synchronization dashboard data (metadata, counts, and recent logs).
 */
export async function getAtlDashboardData(): Promise<{
  metadata: AtlSyncMetadataRow;
  logs: AtlSyncLogRow[];
}> {
  // Auto-mark abandoned IN_PROGRESS logs older than 30 minutes as FAILED if no advisory lock is held
  const lockCheck = await queryOne<{ held: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = $1
     ) AS held`,
    [ATL_ADVISORY_LOCK_KEY]
  );
  if (!lockCheck?.held) {
    await query(
      `UPDATE public.atl_sync_logs
       SET status = 'FAILED',
           completed_at = COALESCE(completed_at, now()),
           error_message = COALESCE(error_message, 'Sync interrupted before completion.')
       WHERE status = 'IN_PROGRESS'`
    );
    await query(
      `UPDATE public.atl_sync_metadata
       SET sync_status = CASE WHEN sync_status = 'IN_PROGRESS' THEN 'IDLE' ELSE sync_status END
       WHERE id = 1`
    );
  }

  const [metaRow, countsRow, logsRes] = await Promise.all([
    queryOne<AtlSyncMetadataRow>("SELECT * FROM public.atl_sync_metadata WHERE id = 1"),
    queryOne<{ filers: number; non_filers: number; unknowns: number }>(`
      SELECT
        COUNT(*) FILTER (WHERE tax_status = 'FILER' AND LENGTH(taxpayer_identifier) = 13)::int AS filers,
        COUNT(*) FILTER (WHERE tax_status = 'NON_FILER' AND LENGTH(taxpayer_identifier) = 13)::int AS non_filers,
        COUNT(*) FILTER (WHERE tax_status = 'UNKNOWN' AND LENGTH(taxpayer_identifier) = 13)::int AS unknowns
      FROM public.taxpayers
    `),
    query<AtlSyncLogRow>(
      `SELECT id, started_at, completed_at, status, total_downloaded, total_processed,
              total_inserted, total_updated, total_removed, source_url, file_hash,
              error_message, triggered_by
       FROM public.atl_sync_logs
       ORDER BY started_at DESC
       LIMIT 15`
    ),
  ]);

  const metadata: AtlSyncMetadataRow = {
    id: 1,
    last_successful_sync: metaRow?.last_successful_sync ?? null,
    next_scheduled_sync: metaRow?.next_scheduled_sync ?? computeNextKarachiSyncDate().toISOString(),
    latest_source_update: metaRow?.latest_source_update ?? null,
    total_filers: countsRow?.filers ?? metaRow?.total_filers ?? 0,
    total_non_filers: countsRow?.non_filers ?? metaRow?.total_non_filers ?? 0,
    total_unknown: countsRow?.unknowns ?? metaRow?.total_unknown ?? 0,
    sync_status: metaRow?.sync_status ?? "IDLE",
    last_file_hash: metaRow?.last_file_hash ?? null,
    updated_at: metaRow?.updated_at ?? new Date().toISOString(),
  };

  return {
    metadata,
    logs: logsRes.rows,
  };
}

export interface AdminTaxpayerRecordRow {
  id: string;
  taxpayer_identifier: string;
  taxpayer_name: string | null;
  taxpayer_type: TaxpayerType;
  tax_status: TaxStatus;
  source: TaxpayerSource;
  tax_year: string | null;
  last_verified_at: string | null;
}

export interface AdminTaxpayerListResult {
  records: AdminTaxpayerRecordRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  cnicCount: number;
  ntnCount: number;
}

/**
 * Paginated, searchable listing of all synchronized ATL records in `public.taxpayers`
 * for the Admin Dashboard.
 */
export async function listAdminTaxpayerRecords(params: {
  query?: string;
  status?: string;
  type?: string;
  page?: number;
  pageSize?: number;
}): Promise<AdminTaxpayerListResult> {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(params.pageSize ?? 25)));
  const offset = (page - 1) * pageSize;

  const whereClauses: string[] = ["LENGTH(taxpayer_identifier) = 13"];
  const values: unknown[] = [];
  let idx = 1;

  const rawSearch = (params.query ?? "").trim();
  if (rawSearch) {
    const digitsOnly = rawSearch.replace(/[^0-9]/g, "");
    if (digitsOnly.length >= 4 && /^[0-9\-\s]+$/.test(rawSearch)) {
      whereClauses.push(
        `(taxpayer_identifier = $${idx} OR taxpayer_identifier LIKE $${idx + 1})`
      );
      values.push(digitsOnly, `${digitsOnly}%`);
      idx += 2;
    } else {
      whereClauses.push(
        `(taxpayer_identifier ILIKE $${idx} OR taxpayer_name ILIKE $${idx})`
      );
      values.push(`%${rawSearch}%`);
      idx += 1;
    }
  }

  const statusFilter = (params.status ?? "ALL").toUpperCase();
  if (["FILER", "NON_FILER", "UNKNOWN"].includes(statusFilter)) {
    whereClauses.push(`tax_status = $${idx}`);
    values.push(statusFilter);
    idx += 1;
  }

  const whereSql = `WHERE ${whereClauses.join(" AND ")}`;

  const [countRes, coverageRes, rowsRes] = await Promise.all([
    queryOne<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM public.taxpayers ${whereSql}`,
      values
    ),
    queryOne<{ cnic_count: number; ntn_count: number }>(`
      SELECT
        COUNT(*) FILTER (WHERE LENGTH(taxpayer_identifier) = 13)::int AS cnic_count,
        COUNT(*) FILTER (WHERE LENGTH(taxpayer_identifier) < 13)::int AS ntn_count
      FROM public.taxpayers
    `),
    query<AdminTaxpayerRecordRow>(
      `SELECT id::text, taxpayer_identifier, taxpayer_name, taxpayer_type, tax_status, source, tax_year, last_verified_at::text
       FROM public.taxpayers
       ${whereSql}
       ORDER BY last_verified_at DESC NULLS LAST, taxpayer_identifier ASC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...values, pageSize, offset]
    ),
  ]);

  const total = countRes?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    records: rowsRes.rows,
    total,
    page,
    pageSize,
    totalPages,
    cnicCount: coverageRes?.cnic_count ?? 0,
    ntnCount: coverageRes?.ntn_count ?? 0,
  };
}
