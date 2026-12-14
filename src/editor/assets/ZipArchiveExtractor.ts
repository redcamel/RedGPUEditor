import type { GltfSourceFormat } from './GltfPackagePacker';

export interface AssetImportSource {
  name: string;
  buffer: ArrayBuffer;
  mimeType?: string;
  relativePath?: string;
  runtimeExtension?: string;
  gltfSourceFormat?: GltfSourceFormat;
}

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LFH_SIGNATURE = 0x04034b50;

const ZIP_METHOD_STORE = 0;
const ZIP_METHOD_DEFLATE = 8;

const MAX_EOCD_COMMENT = 65535;
const MAX_TOTAL_EXTRACTED_BYTES = 256 * 1024 * 1024; // 256 MB safety cap

const textDecoder = new TextDecoder('utf-8');

export interface ZipExtractionResult {
  files: AssetImportSource[];
  warnings: string[];
  extractedCount: number;
}

function isZipFilename(name: string): boolean {
  return name.toLowerCase().endsWith('.zip');
}

function normalizeZipPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
}

function shouldIgnoreZipEntry(normalizedPath: string): boolean {
  if (!normalizedPath || normalizedPath.endsWith('/')) return true;
  const segments = normalizedPath.split('/');
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (seg === '__MACOSX' || seg === '.DS_Store') return true;
  }
  const baseName = segments[segments.length - 1] ?? '';
  if (baseName.startsWith('._') || baseName.toLowerCase() === 'thumbs.db') {
    return true;
  }
  return false;
}

function hasPathTraversal(normalizedPath: string): boolean {
  const segments = normalizedPath.split('/');
  for (let i = 0; i < segments.length; i += 1) {
    if (segments[i] === '..') return true;
  }
  return false;
}

function findEocdOffset(view: DataView, byteLength: number): number {
  const minOffset = Math.max(0, byteLength - 22 - MAX_EOCD_COMMENT);
  for (let pos = byteLength - 22; pos >= minOffset; pos -= 1) {
    if (view.getUint32(pos, true) === EOCD_SIGNATURE) {
      const commentLength = view.getUint16(pos + 20, true);
      if (pos + 22 + commentLength === byteLength) {
        return pos;
      }
    }
  }
  return -1;
}

async function inflateRawBytes(
  compressed: Uint8Array,
  maxBytes: number
): Promise<ArrayBuffer | null> {
  if (typeof DecompressionStream === 'undefined') {
    return null;
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();

  const writePromise = (async () => {
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    await writer.write(copy);
    await writer.close();
  })();

  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalLength += value.byteLength;
      if (totalLength > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    await writePromise;
  } catch {
    return null;
  }

  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    out.set(chunks[i], offset);
    offset += chunks[i].byteLength;
  }
  return out.buffer;
}

async function extractSingleZip(
  zipName: string,
  buffer: ArrayBuffer,
  warnings: string[]
): Promise<AssetImportSource[]> {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < 22) {
    warnings.push(`"${zipName}" is not a valid ZIP archive (file too small).`);
    return [];
  }

  const view = new DataView(buffer);
  const eocdOffset = findEocdOffset(view, bytes.byteLength);
  if (eocdOffset < 0) {
    warnings.push(`"${zipName}" is not a valid ZIP archive (EOCD record not found).`);
    return [];
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (entryCount === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    warnings.push(`"${zipName}" uses ZIP64 format, which is not supported.`);
    return [];
  }

  if (cdOffset + cdSize > bytes.byteLength) {
    warnings.push(`"${zipName}" has a corrupted Central Directory.`);
    return [];
  }

  const extracted: AssetImportSource[] = [];
  let totalExtractedBytes = 0;
  let cursor = cdOffset;

  for (let i = 0; i < entryCount; i += 1) {
    if (cursor + 46 > bytes.byteLength) break;
    if (view.getUint32(cursor, true) !== CD_SIGNATURE) {
      warnings.push(`"${zipName}" encountered invalid Central Directory entry #${i}.`);
      break;
    }

    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const fileNameLength = view.getUint16(cursor + 28, true);
    const extraFieldLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + fileNameLength;
    cursor = nameEnd + extraFieldLength + commentLength;

    if (nameEnd > bytes.byteLength) break;

    const rawName = textDecoder.decode(bytes.subarray(nameStart, nameEnd));
    const normalizedPath = normalizeZipPath(rawName);
    if (shouldIgnoreZipEntry(normalizedPath)) continue;

    if (hasPathTraversal(normalizedPath)) {
      warnings.push(`Skipped unsafe ZIP entry "${rawName}" in "${zipName}".`);
      continue;
    }

    if (uncompressedSize === 0xffffffff || compressedSize === 0xffffffff) {
      warnings.push(`Skipped ZIP64 entry "${normalizedPath}" in "${zipName}".`);
      continue;
    }

    const remainingBudget = MAX_TOTAL_EXTRACTED_BYTES - totalExtractedBytes;
    if (uncompressedSize > remainingBudget) {
      warnings.push(
        `Stopped extracting "${zipName}": exceeded 256 MB uncompressed safety limit.`
      );
      break;
    }

    if (localHeaderOffset + 30 > bytes.byteLength) continue;
    if (view.getUint32(localHeaderOffset, true) !== LFH_SIGNATURE) continue;

    const lfhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lfhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.byteLength) continue;

    const compressedSlice = bytes.subarray(dataStart, dataEnd);
    let fileBuffer: ArrayBuffer | null = null;

    if (compressionMethod === ZIP_METHOD_STORE) {
      const copy = new Uint8Array(compressedSlice.byteLength);
      copy.set(compressedSlice);
      fileBuffer = copy.buffer;
    } else if (compressionMethod === ZIP_METHOD_DEFLATE) {
      fileBuffer = await inflateRawBytes(compressedSlice, remainingBudget);
      if (!fileBuffer) {
        warnings.push(`Failed to inflate "${normalizedPath}" from "${zipName}".`);
        continue;
      }
    } else {
      warnings.push(
        `Skipped "${normalizedPath}" in "${zipName}": unsupported compression method (${compressionMethod}).`
      );
      continue;
    }

    totalExtractedBytes += fileBuffer.byteLength;
    const slashIdx = normalizedPath.lastIndexOf('/');
    const baseName = slashIdx >= 0 ? normalizedPath.slice(slashIdx + 1) : normalizedPath;

    extracted.push({
      name: baseName,
      buffer: fileBuffer,
      relativePath: normalizedPath,
    });
  }

  return extracted;
}

export async function extractZipBuffer(
  zipName: string,
  buffer: ArrayBuffer
): Promise<{ files: AssetImportSource[]; warnings: string[] }> {
  const warnings: string[] = [];
  const files = await extractSingleZip(zipName, buffer, warnings);
  return { files, warnings };
}

export async function extractZipArchives(
  inputs: AssetImportSource[]
): Promise<ZipExtractionResult> {
  const files: AssetImportSource[] = [];
  const warnings: string[] = [];
  let extractedCount = 0;

  for (let i = 0; i < inputs.length; i += 1) {
    const item = inputs[i];
    if (!isZipFilename(item.name)) {
      files.push(item);
      continue;
    }
    const innerFiles = await extractSingleZip(item.name, item.buffer, warnings);
    extractedCount += innerFiles.length;
    for (let j = 0; j < innerFiles.length; j += 1) {
      files.push(innerFiles[j]);
    }
  }

  return { files, warnings, extractedCount };
}
