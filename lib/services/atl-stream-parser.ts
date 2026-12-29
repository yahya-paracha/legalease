import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import {
  inferTaxpayerType,
  normalizeTaxpayerIdentifier,
  type ParsedTaxpayerRecord,
} from "@/lib/services/atl-sync";

function fetchRangeBuffer(
  urlStr: string,
  start: number,
  end: number,
  maxAttempts = 4
): Promise<Buffer> {
  const ua =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

  return (async () => {
    let lastErr: Error | null = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const buf = await new Promise<Buffer>((resolve, reject) => {
          const parsed = new URL(urlStr);
          const mod = parsed.protocol === "http:" ? http : https;
          const req = mod.get(
            parsed,
            {
              headers: { "User-Agent": ua, Range: `bytes=${start}-${end}`, Connection: "close" },
              agent: false,
              timeout: 90_000,
            },
            (res) => {
              if (res.statusCode !== 206 && res.statusCode !== 200) {
                res.destroy();
                reject(new Error(`HTTP ${res.statusCode} fetching bytes ${start}-${end}`));
                return;
              }
              const chunks: Buffer[] = [];
              res.on("data", (c: Buffer) => chunks.push(c));
              res.on("end", () => resolve(Buffer.concat(chunks)));
              res.on("error", reject);
            }
          );
          req.on("timeout", () => req.destroy(new Error(`Range ${start}-${end} timed out`)));
          req.on("error", reject);
        });
        return buf;
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1500 * attempt));
        }
      }
    }
    throw lastErr ?? new Error(`Failed to fetch bytes ${start}-${end}`);
  })();
}

function parseCentralDirectoryFromBuffer(cdBuf: Buffer): ZipEntry[] {
  const entries: ZipEntry[] = [];
  let pos = 0;
  while ((pos = cdBuf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), pos)) !== -1) {
    if (pos + 46 > cdBuf.length) break;
    const compressionMethod = cdBuf.readUInt16LE(pos + 10);
    const compressedSize = cdBuf.readUInt32LE(pos + 20);
    const uncompressedSize = cdBuf.readUInt32LE(pos + 24);
    const nameLen = cdBuf.readUInt16LE(pos + 28);
    const extraLen = cdBuf.readUInt16LE(pos + 30);
    const commentLen = cdBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);
    const name = cdBuf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");

    entries.push({
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

interface ZipEntry {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function unescapeXml(s: string): string {
  if (!s.includes("&")) return s;
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

/**
 * Reads ZIP Central Directory entries from the tail of a file on disk using < 128 KB RAM.
 */
function readZipCentralDirectory(filePath: string): ZipEntry[] {
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const tailSize = Math.min(fileSize, 131072);
  const tailBuf = Buffer.allocUnsafe(tailSize);

  const fd = fs.openSync(filePath, "r");
  try {
    fs.readSync(fd, tailBuf, 0, tailSize, fileSize - tailSize);
  } finally {
    fs.closeSync(fd);
  }

  // Locate End of Central Directory (PK\x05\x06) from the back
  let eocdPos = -1;
  for (let i = tailSize - 22; i >= 0; i--) {
    if (
      tailBuf[i] === 0x50 &&
      tailBuf[i + 1] === 0x4b &&
      tailBuf[i + 2] === 0x05 &&
      tailBuf[i + 3] === 0x06
    ) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos === -1) {
    throw new Error("Invalid XLSX/ZIP file: End of Central Directory record not found.");
  }

  const cdSize = tailBuf.readUInt32LE(eocdPos + 12);
  const cdOffset = tailBuf.readUInt32LE(eocdPos + 16);

  const cdBuf = Buffer.allocUnsafe(cdSize);
  const fd2 = fs.openSync(filePath, "r");
  try {
    fs.readSync(fd2, cdBuf, 0, cdSize, cdOffset);
  } finally {
    fs.closeSync(fd2);
  }

  const entries: ZipEntry[] = [];
  let pos = 0;
  while (pos + 46 <= cdBuf.length) {
    if (cdBuf.readUInt32LE(pos) !== 0x02014b50) break;
    const compressionMethod = cdBuf.readUInt16LE(pos + 10);
    const compressedSize = cdBuf.readUInt32LE(pos + 20);
    const uncompressedSize = cdBuf.readUInt32LE(pos + 24);
    const nameLen = cdBuf.readUInt16LE(pos + 28);
    const extraLen = cdBuf.readUInt16LE(pos + 30);
    const commentLen = cdBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);
    const name = cdBuf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");

    entries.push({
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function getEntryDataRange(filePath: string, entry: ZipEntry): { start: number; end: number } {
  const headerBuf = Buffer.allocUnsafe(30);
  const fd = fs.openSync(filePath, "r");
  try {
    fs.readSync(fd, headerBuf, 0, 30, entry.localHeaderOffset);
  } finally {
    fs.closeSync(fd);
  }
  const nameLen = headerBuf.readUInt16LE(26);
  const extraLen = headerBuf.readUInt16LE(28);
  const dataStart = entry.localHeaderOffset + 30 + nameLen + extraLen;
  return { start: dataStart, end: dataStart + entry.compressedSize - 1 };
}

function extractCellsFromRowXml(rowXml: string): string[] {
  const cells: string[] = [];
  const cellRegex = /<(?:[a-zA-Z0-9_]+:)?c\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?c>/g;
  let match: RegExpExecArray | null;
  while ((match = cellRegex.exec(rowXml)) !== null) {
    const inner = match[1];
    const tMatch = inner.match(/<(?:[a-zA-Z0-9_]+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?t>/);
    if (tMatch) {
      cells.push(unescapeXml(tMatch[1]).trim());
      continue;
    }
    const vMatch = inner.match(/<(?:[a-zA-Z0-9_]+:)?v>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?v>/);
    if (vMatch) {
      cells.push(unescapeXml(vMatch[1]).trim());
      continue;
    }
    cells.push("");
  }
  return cells;
}

function findLastRowClose(text: string): { index: number; len: number } {
  const idxPrefixed = text.lastIndexOf("</x:row>");
  const idxPlain = text.lastIndexOf("</row>");
  if (idxPrefixed > idxPlain) {
    return { index: idxPrefixed, len: 8 };
  }
  if (idxPlain !== -1) {
    return { index: idxPlain, len: 6 };
  }
  return { index: -1, len: 0 };
}

/**
 * Streams an XLSX file from disk worksheet-by-worksheet with minimal RAM (~30 MB),
 * invoking `onBatch` every `batchSize` validated taxpayer records.
 */
export async function streamParseXlsxAtlFile(params: {
  filePath: string;
  defaultTaxYear?: string | null;
  batchSize?: number;
  maxRecords?: number;
  onBatch: (batch: ParsedTaxpayerRecord[]) => Promise<void>;
  onProgress?: (stats: {
    sheetIndex: number;
    totalSheets: number;
    totalRows: number;
    validRows: number;
  }) => void;
}): Promise<{ totalRows: number; validRows: number; invalidRows: number; sheetsProcessed: number }> {
  const batchSize = params.batchSize ?? 10000;
  const entries = readZipCentralDirectory(params.filePath);
  const sheets = entries
    .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name))
    .sort((a, b) => {
      const na = Number(a.name.match(/sheet(\d+)/i)?.[1] ?? 0);
      const nb = Number(b.name.match(/sheet(\d+)/i)?.[1] ?? 0);
      return na - nb;
    });

  if (sheets.length === 0) {
    throw new Error("XLSX archive contained no worksheet XML entries.");
  }

  let totalRows = 0;
  let validRows = 0;
  let invalidRows = 0;
  let batch: ParsedTaxpayerRecord[] = [];
  let reachedLimit = false;

  const flushBatch = async () => {
    if (batch.length === 0) return;
    const toSend = batch;
    batch = [];
    await params.onBatch(toSend);
  };

  for (let sIdx = 0; sIdx < sheets.length && !reachedLimit; sIdx++) {
    const sheet = sheets[sIdx];
    const { start, end } = getEntryDataRange(params.filePath, sheet);

    let idColIdx = -1;
    let nameColIdx = -1;
    let bizColIdx = -1;
    let rowIdxInSheet = 0;
    let leftover = "";

    const rawStream = fs.createReadStream(params.filePath, {
      start,
      end,
      highWaterMark: 256 * 1024,
    });

    const xmlStream =
      sheet.compressionMethod === 8
        ? rawStream.pipe(zlib.createInflateRaw())
        : rawStream;

    for await (const chunk of xmlStream) {
      const text = leftover + (typeof chunk === "string" ? chunk : chunk.toString("utf8"));
      const { index: lastRowClose, len: closeLen } = findLastRowClose(text);
      if (lastRowClose === -1) {
        leftover = text;
        continue;
      }

      const completePart = text.slice(0, lastRowClose + closeLen);
      leftover = text.slice(lastRowClose + closeLen);

      const rowRegex = /<(?:[a-zA-Z0-9_]+:)?row\b[^>]*>[\s\S]*?<\/(?:[a-zA-Z0-9_]+:)?row>/g;
      let rMatch: RegExpExecArray | null;
      while ((rMatch = rowRegex.exec(completePart)) !== null) {
        rowIdxInSheet++;
        const cells = extractCellsFromRowXml(rMatch[0]);
        if (cells.length === 0) continue;

        // Detect header row in first 3 rows of each sheet
        if (
          rowIdxInSheet <= 3 &&
          cells.some((c) => /^(sr[_\s.]*no|ntn|cnic|name|business[_\s.]*name)$/i.test(c))
        ) {
          idColIdx = cells.findIndex((c) => /ntn|cnic|reg|identifier/i.test(c));
          nameColIdx = cells.findIndex((c) => /^name$|taxpayer/i.test(c));
          bizColIdx = cells.findIndex((c) => /business/i.test(c));
          continue;
        }

        totalRows++;

        const rawId =
          idColIdx >= 0 && cells[idColIdx]
            ? cells[idColIdx]
            : cells.find((c) => {
                const n = normalizeTaxpayerIdentifier(c);
                return n !== null && n.length === 13;
              }) ?? "";
        const identifier = normalizeTaxpayerIdentifier(rawId);

        // Only ingest Individual Taxpayers (13-digit Pakistani CNICs); skip Company/AOP NTNs
        if (!identifier || identifier.length !== 13) {
          invalidRows++;
          continue;
        }

        const primaryName = nameColIdx >= 0 ? cells[nameColIdx] : cells[2] || cells[1] || "";
        const bizName = bizColIdx >= 0 ? cells[bizColIdx] : "";
        const cleanName = (primaryName || bizName).trim() || null;

        batch.push({
          taxpayerIdentifier: identifier,
          taxpayerName: cleanName,
          taxpayerType: "INDIVIDUAL",
          taxYear: params.defaultTaxYear ?? null,
        });
        validRows++;

        if (batch.length >= batchSize) {
          await flushBatch();
        }

        if (params.maxRecords && validRows >= params.maxRecords) {
          reachedLimit = true;
          rawStream.destroy();
          break;
        }
      }

      if (reachedLimit) break;
    }

    await flushBatch();
    params.onProgress?.({
      sheetIndex: sIdx + 1,
      totalSheets: sheets.length,
      totalRows,
      validRows,
    });
  }

  await flushBatch();

  return {
    totalRows,
    validRows,
    invalidRows,
    sheetsProcessed: sheets.length,
  };
}

/**
 * Streams an official remote FBR XLSX file directly over HTTP Range requests
 * sheet-by-sheet (~6.3 MB per sheet) without downloading all 134 MB up front!
 */
export async function streamParseRemoteXlsxAtl(params: {
  url: string;
  contentLength: number;
  defaultTaxYear?: string | null;
  batchSize?: number;
  maxRecords?: number;
  onBatch: (batch: ParsedTaxpayerRecord[]) => Promise<void>;
  onProgress?: (stats: {
    sheetIndex: number;
    totalSheets: number;
    totalRows: number;
    validRows: number;
  }) => void;
}): Promise<{ totalRows: number; validRows: number; invalidRows: number; sheetsProcessed: number }> {
  const batchSize = params.batchSize ?? 10000;
  const tailSize = Math.min(params.contentLength, 32768);
  const tailBuf = await fetchRangeBuffer(
    params.url,
    params.contentLength - tailSize,
    params.contentLength - 1
  );

  const entries = parseCentralDirectoryFromBuffer(tailBuf);
  const sheets = entries
    .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name))
    .sort((a, b) => {
      const na = Number(a.name.match(/sheet(\d+)/i)?.[1] ?? 0);
      const nb = Number(b.name.match(/sheet(\d+)/i)?.[1] ?? 0);
      return na - nb;
    });

  if (sheets.length === 0) {
    throw new Error("Remote FBR XLSX archive contained no worksheet XML entries.");
  }

  let totalRows = 0;
  let validRows = 0;
  let invalidRows = 0;
  let batch: ParsedTaxpayerRecord[] = [];
  let reachedLimit = false;
  let sheetsProcessed = 0;

  const flushBatch = async () => {
    if (batch.length === 0) return;
    const toSend = batch;
    batch = [];
    await params.onBatch(toSend);
  };

  for (let sIdx = 0; sIdx < sheets.length && !reachedLimit; sIdx++) {
    const sheet = sheets[sIdx];
    // Fetch local file header + compressed worksheet payload in one ~6.3 MB Range request
    const fetchEnd = Math.min(
      params.contentLength - 1,
      sheet.localHeaderOffset + 30 + sheet.name.length + 512 + sheet.compressedSize
    );
    const entryBuf = await fetchRangeBuffer(params.url, sheet.localHeaderOffset, fetchEnd);
    const nameLen = entryBuf.readUInt16LE(26);
    const extraLen = entryBuf.readUInt16LE(28);
    const dataStart = 30 + nameLen + extraLen;
    const compressedSlice = entryBuf.subarray(dataStart, dataStart + sheet.compressedSize);

    const xmlBuf =
      sheet.compressionMethod === 8
        ? zlib.inflateRawSync(compressedSlice)
        : compressedSlice;

    let idColIdx = -1;
    let nameColIdx = -1;
    let bizColIdx = -1;
    let rowIdxInSheet = 0;

    // Scan XML buffer in 2 MB slices so regex never chokes on 70 MB strings
    const SLICE_BYTES = 2 * 1024 * 1024;
    let leftover = "";

    for (let pos = 0; pos < xmlBuf.length && !reachedLimit; pos += SLICE_BYTES) {
      const text =
        leftover +
        xmlBuf.subarray(pos, Math.min(xmlBuf.length, pos + SLICE_BYTES)).toString("utf8");
      const { index: lastRowClose, len: closeLen } = findLastRowClose(text);
      if (lastRowClose === -1) {
        leftover = text;
        continue;
      }

      const completePart = text.slice(0, lastRowClose + closeLen);
      leftover = text.slice(lastRowClose + closeLen);

      const rowRegex = /<(?:[a-zA-Z0-9_]+:)?row\b[^>]*>[\s\S]*?<\/(?:[a-zA-Z0-9_]+:)?row>/g;
      let rMatch: RegExpExecArray | null;
      while ((rMatch = rowRegex.exec(completePart)) !== null) {
        rowIdxInSheet++;
        const cells = extractCellsFromRowXml(rMatch[0]);
        if (cells.length === 0) continue;

        if (
          rowIdxInSheet <= 3 &&
          cells.some((c) => /^(sr[_\s.]*no|ntn|cnic|name|business[_\s.]*name)$/i.test(c))
        ) {
          idColIdx = cells.findIndex((c) => /ntn|cnic|reg|identifier/i.test(c));
          nameColIdx = cells.findIndex((c) => /^name$|taxpayer/i.test(c));
          bizColIdx = cells.findIndex((c) => /business/i.test(c));
          continue;
        }

        totalRows++;
        const rawId =
          idColIdx >= 0 && cells[idColIdx]
            ? cells[idColIdx]
            : cells.find((c) => {
                const n = normalizeTaxpayerIdentifier(c);
                return n !== null && n.length === 13;
              }) ?? "";
        const identifier = normalizeTaxpayerIdentifier(rawId);

        // Only ingest Individual Taxpayers (13-digit Pakistani CNICs); skip Company/AOP NTNs
        if (!identifier || identifier.length !== 13) {
          invalidRows++;
          continue;
        }

        const primaryName = nameColIdx >= 0 ? cells[nameColIdx] : cells[2] || cells[1] || "";
        const bizName = bizColIdx >= 0 ? cells[bizColIdx] : "";
        const cleanName = (primaryName || bizName).trim() || null;

        batch.push({
          taxpayerIdentifier: identifier,
          taxpayerName: cleanName,
          taxpayerType: "INDIVIDUAL",
          taxYear: params.defaultTaxYear ?? null,
        });
        validRows++;

        if (batch.length >= batchSize) {
          await flushBatch();
        }

        if (params.maxRecords && validRows >= params.maxRecords) {
          reachedLimit = true;
          break;
        }
      }
    }

    await flushBatch();
    sheetsProcessed++;
    params.onProgress?.({
      sheetIndex: sIdx + 1,
      totalSheets: sheets.length,
      totalRows,
      validRows,
    });
  }

  await flushBatch();

  return {
    totalRows,
    validRows,
    invalidRows,
    sheetsProcessed,
  };
}
