export type GltfSourceFormat = 'gltf' | 'embedded';

export interface GltfPackageInputFile {
  name: string;
  buffer: ArrayBuffer;
  mimeType?: string;
  relativePath?: string;
  runtimeExtension?: string;
  gltfSourceFormat?: GltfSourceFormat;
}

export interface GltfPackagePackResult {
  files: GltfPackageInputFile[];
  warnings: string[];
  packedCount: number;
}

interface GltfBufferDef {
  uri?: string;
  byteLength?: number;
  [key: string]: unknown;
}

interface GltfMeshoptExtensionDef {
  buffer?: number;
  byteOffset?: number;
  byteLength?: number;
  [key: string]: unknown;
}

interface GltfBufferViewDef {
  buffer?: number;
  byteOffset?: number;
  byteLength?: number;
  extensions?: {
    EXT_meshopt_compression?: GltfMeshoptExtensionDef;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

interface GltfImageDef {
  uri?: string;
  mimeType?: string;
  bufferView?: number;
  [key: string]: unknown;
}

interface GltfDocumentJson {
  asset?: Record<string, unknown>;
  buffers?: GltfBufferDef[];
  bufferViews?: GltfBufferViewDef[];
  images?: GltfImageDef[];
  [key: string]: unknown;
}

const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;
const GLB_CHUNK_JSON = 0x4e4f534a;
const GLB_CHUNK_BIN = 0x004e4942;

const IMAGE_MIME_BY_EXT: Record<string, string> = Object.freeze({
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  ktx2: 'image/ktx2',
  dds: 'image/vnd-ms.dds',
});

function align4(value: number): number {
  return (value + 3) & ~3;
}

function normalizePath(rawPath: string): string {
  const unified = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const segments = unified.split('/');
  const resolved: string[] = [];
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (resolved.length > 0) {
        resolved.pop();
      }
      continue;
    }
    resolved.push(seg);
  }
  return resolved.join('/');
}

function getBaseDir(path: string): string {
  const normalized = normalizePath(path);
  const slashIdx = normalized.lastIndexOf('/');
  return slashIdx >= 0 ? normalized.slice(0, slashIdx) : '';
}

function getBasename(path: string): string {
  const normalized = normalizePath(path);
  const slashIdx = normalized.lastIndexOf('/');
  return slashIdx >= 0 ? normalized.slice(slashIdx + 1) : normalized;
}

function resolveRelativeUri(baseDir: string, uri: string): string {
  let decoded = uri;
  try {
    decoded = decodeURIComponent(uri);
  } catch {
    // Keep original uri when percent-encoding is malformed
  }
  const combined = baseDir ? `${baseDir}/${decoded}` : decoded;
  return normalizePath(combined);
}

function isRemoteHttpUri(uri: string): boolean {
  return /^https?:\/\//i.test(uri);
}

function isDataUri(uri: string): boolean {
  return uri.startsWith('data:');
}

function decodeDataUri(uri: string): { bytes: Uint8Array; mimeType: string | null } | null {
  const commaIdx = uri.indexOf(',');
  if (commaIdx < 0) return null;
  const header = uri.slice(5, commaIdx);
  const payload = uri.slice(commaIdx + 1);
  const isBase64 = header.includes(';base64');
  const semiIdx = header.indexOf(';');
  const mimeType = (semiIdx >= 0 ? header.slice(0, semiIdx) : header).trim() || null;

  if (isBase64) {
    if (typeof atob === 'function') {
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return { bytes, mimeType };
    }
    return null;
  }

  try {
    const decodedText = decodeURIComponent(payload);
    const bytes = new TextEncoder().encode(decodedText);
    return { bytes, mimeType };
  } catch {
    return null;
  }
}

function inferImageMimeType(uri: string, fallbackMime?: string): string {
  if (fallbackMime && fallbackMime.startsWith('image/')) {
    return fallbackMime;
  }
  const cleanUri = uri.split('?')[0].split('#')[0];
  const dotIdx = cleanUri.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < cleanUri.length - 1) {
    const ext = cleanUri.slice(dotIdx + 1).toLowerCase();
    const mapped = IMAGE_MIME_BY_EXT[ext];
    if (mapped) return mapped;
  }
  return 'image/png';
}

function assembleGlbBinary(doc: GltfDocumentJson, binParts: Uint8Array[], totalBinBytes: number): ArrayBuffer {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(doc));
  const paddedJsonLength = align4(jsonBytes.byteLength);
  const hasBin = totalBinBytes > 0;
  const paddedBinLength = hasBin ? align4(totalBinBytes) : 0;
  const totalLength = 12 + 8 + paddedJsonLength + (hasBin ? 8 + paddedBinLength : 0);

  const out = new ArrayBuffer(totalLength);
  const view = new DataView(out);
  const outBytes = new Uint8Array(out);

  // GLB Header (12 bytes)
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, GLB_VERSION, true);
  view.setUint32(8, totalLength, true);

  // JSON Chunk
  view.setUint32(12, paddedJsonLength, true);
  view.setUint32(16, GLB_CHUNK_JSON, true);
  outBytes.set(jsonBytes, 20);
  for (let i = jsonBytes.byteLength; i < paddedJsonLength; i += 1) {
    outBytes[20 + i] = 0x20;
  }

  // BIN Chunk
  if (hasBin) {
    const binHeaderOffset = 20 + paddedJsonLength;
    view.setUint32(binHeaderOffset, paddedBinLength, true);
    view.setUint32(binHeaderOffset + 4, GLB_CHUNK_BIN, true);
    let cursor = binHeaderOffset + 8;
    for (let i = 0; i < binParts.length; i += 1) {
      const part = binParts[i];
      outBytes.set(part, cursor);
      cursor += align4(part.byteLength);
    }
  }

  return out;
}

export function packGltfPackages(inputs: GltfPackageInputFile[]): GltfPackagePackResult {
  const hasAnyGltf = inputs.some((item) => item.name.toLowerCase().endsWith('.gltf'));
  if (!hasAnyGltf) {
    return { files: inputs, warnings: [], packedCount: 0 };
  }

  const byRelPath = new Map<string, number>();
  const byBasename = new Map<string, number[]>();

  for (let i = 0; i < inputs.length; i += 1) {
    const item = inputs[i];
    const relKey = normalizePath(item.relativePath || item.name).toLowerCase();
    byRelPath.set(relKey, i);
    const baseKey = getBasename(item.relativePath || item.name).toLowerCase();
    const list = byBasename.get(baseKey);
    if (list) {
      list.push(i);
    } else {
      byBasename.set(baseKey, [i]);
    }
  }

  const findCompanionIndex = (gltfIndex: number, baseDir: string, uri: string): number => {
    const resolvedRel = resolveRelativeUri(baseDir, uri).toLowerCase();
    const exactMatch = byRelPath.get(resolvedRel);
    if (exactMatch !== undefined && exactMatch !== gltfIndex) {
      return exactMatch;
    }
    const baseName = getBasename(resolvedRel).toLowerCase();
    const candidates = byBasename.get(baseName);
    if (candidates) {
      for (let i = 0; i < candidates.length; i += 1) {
        if (candidates[i] !== gltfIndex) {
          return candidates[i];
        }
      }
    }
    return -1;
  };

  const consumedIndices = new Set<number>();
  const packedOutputs: GltfPackageInputFile[] = [];
  const warnings: string[] = [];
  let packedCount = 0;

  for (let i = 0; i < inputs.length; i += 1) {
    const item = inputs[i];
    if (!item.name.toLowerCase().endsWith('.gltf')) continue;

    let doc: GltfDocumentJson;
    try {
      const text = new TextDecoder('utf-8').decode(item.buffer);
      doc = JSON.parse(text) as GltfDocumentJson;
      if (!doc || typeof doc !== 'object') {
        warnings.push(`Cannot import "${item.name}": invalid glTF JSON.`);
        consumedIndices.add(i);
        continue;
      }
    } catch {
      warnings.push(`Cannot import "${item.name}": failed to parse glTF JSON.`);
      consumedIndices.add(i);
      continue;
    }

    const baseDir = getBaseDir(item.relativePath || item.name);
    const missingUris: string[] = [];
    const localConsumed: number[] = [i];
    let hasDataUriResource = false;
    let hasExternalLocalResource = false;

    const binParts: Uint8Array[] = [];
    let currentBinOffset = 0;
    const appendToBin = (bytes: Uint8Array): { byteOffset: number; byteLength: number } => {
      const byteOffset = currentBinOffset;
      const byteLength = bytes.byteLength;
      binParts.push(bytes);
      currentBinOffset += align4(byteLength);
      return { byteOffset, byteLength };
    };

    // 1. Pack buffers[] (preserve fallback/remote buffers in buffers[1..])
    const buffers = Array.isArray(doc.buffers) ? doc.buffers : [];
    const bufferBaseOffsets: number[] = new Array(buffers.length).fill(0);
    const bufferPackedIntoBin: boolean[] = new Array(buffers.length).fill(false);
    const preservedBuffers: GltfBufferDef[] = [];
    const preservedSlotByOldIndex: number[] = new Array(buffers.length).fill(-1);

    for (let b = 0; b < buffers.length; b += 1) {
      const bufDef = buffers[b];
      if (!bufDef || typeof bufDef !== 'object') continue;
      const uri = typeof bufDef.uri === 'string' ? bufDef.uri : '';
      if (!uri || isRemoteHttpUri(uri)) {
        preservedSlotByOldIndex[b] = preservedBuffers.length;
        preservedBuffers.push(bufDef);
        continue;
      }

      if (isDataUri(uri)) {
        hasDataUriResource = true;
        const decoded = decodeDataUri(uri);
        if (!decoded) {
          missingUris.push(`buffers[${b}] (invalid data URI)`);
          continue;
        }
        const placed = appendToBin(decoded.bytes);
        bufferBaseOffsets[b] = placed.byteOffset;
        bufferPackedIntoBin[b] = true;
      } else {
        hasExternalLocalResource = true;
        const compIdx = findCompanionIndex(i, baseDir, uri);
        if (compIdx < 0) {
          missingUris.push(uri);
          continue;
        }
        localConsumed.push(compIdx);
        const placed = appendToBin(new Uint8Array(inputs[compIdx].buffer));
        bufferBaseOffsets[b] = placed.byteOffset;
        bufferPackedIntoBin[b] = true;
      }
    }

    // 2. Embed images[] into BIN chunk as bufferViews (before finalizing buffer index remap)
    const bufferViews: GltfBufferViewDef[] = Array.isArray(doc.bufferViews)
      ? doc.bufferViews
      : [];
    const originalBufferViewCount = bufferViews.length;

    const images = Array.isArray(doc.images) ? doc.images : [];
    for (let imgIdx = 0; imgIdx < images.length; imgIdx += 1) {
      const imgDef = images[imgIdx];
      if (!imgDef || typeof imgDef !== 'object') continue;
      if (typeof imgDef.bufferView === 'number') continue;
      const uri = typeof imgDef.uri === 'string' ? imgDef.uri : '';
      if (!uri || isRemoteHttpUri(uri)) continue;

      if (isDataUri(uri)) {
        hasDataUriResource = true;
        const decoded = decodeDataUri(uri);
        if (!decoded) {
          missingUris.push(`images[${imgIdx}] (invalid data URI)`);
          continue;
        }
        const placed = appendToBin(decoded.bytes);
        const newBvIndex = bufferViews.length;
        bufferViews.push({
          buffer: 0,
          byteOffset: placed.byteOffset,
          byteLength: placed.byteLength,
        });
        imgDef.bufferView = newBvIndex;
        imgDef.mimeType = imgDef.mimeType || decoded.mimeType || 'image/png';
        delete imgDef.uri;
      } else {
        hasExternalLocalResource = true;
        const compIdx = findCompanionIndex(i, baseDir, uri);
        if (compIdx < 0) {
          missingUris.push(uri);
          continue;
        }
        localConsumed.push(compIdx);
        const compFile = inputs[compIdx];
        const placed = appendToBin(new Uint8Array(compFile.buffer));
        const newBvIndex = bufferViews.length;
        bufferViews.push({
          buffer: 0,
          byteOffset: placed.byteOffset,
          byteLength: placed.byteLength,
        });
        imgDef.bufferView = newBvIndex;
        imgDef.mimeType = imgDef.mimeType || inferImageMimeType(uri, compFile.mimeType);
        delete imgDef.uri;
      }
    }

    // 3. Remap original bufferViews[] (including EXT_meshopt_compression)
    const hasBinChunk = currentBinOffset > 0;
    const preservedOffset = hasBinChunk ? 1 : 0;
    const bufferIndexRemap: number[] = new Array(buffers.length).fill(0);
    for (let b = 0; b < buffers.length; b += 1) {
      if (bufferPackedIntoBin[b]) {
        bufferIndexRemap[b] = 0;
      } else if (preservedSlotByOldIndex[b] >= 0) {
        bufferIndexRemap[b] = preservedOffset + preservedSlotByOldIndex[b];
      }
    }

    for (let v = 0; v < originalBufferViewCount; v += 1) {
      const bv = bufferViews[v];
      if (!bv || typeof bv !== 'object') continue;
      if (typeof bv.buffer === 'number' && bv.buffer >= 0 && bv.buffer < buffers.length) {
        const oldIdx = bv.buffer;
        bv.buffer = bufferIndexRemap[oldIdx];
        if (bufferPackedIntoBin[oldIdx]) {
          const baseOffset = bufferBaseOffsets[oldIdx];
          if (baseOffset > 0 || typeof bv.byteOffset === 'number') {
            bv.byteOffset = (bv.byteOffset ?? 0) + baseOffset;
          }
        }
      }
      const meshopt = bv.extensions?.EXT_meshopt_compression;
      if (
        meshopt &&
        typeof meshopt.buffer === 'number' &&
        meshopt.buffer >= 0 &&
        meshopt.buffer < buffers.length
      ) {
        const oldExtIdx = meshopt.buffer;
        meshopt.buffer = bufferIndexRemap[oldExtIdx];
        if (bufferPackedIntoBin[oldExtIdx]) {
          const extBaseOffset = bufferBaseOffsets[oldExtIdx];
          if (extBaseOffset > 0 || typeof meshopt.byteOffset === 'number') {
            meshopt.byteOffset = (meshopt.byteOffset ?? 0) + extBaseOffset;
          }
        }
      }
    }

    if (missingUris.length > 0) {
      const uniqueMissing = Array.from(new Set(missingUris));
      warnings.push(
        `Cannot import "${item.name}": missing external files (${uniqueMissing.join(', ')}). Drop the parent folder or select all companion files together.`
      );
      consumedIndices.add(i);
      continue;
    }

    if (bufferViews.length > 0) {
      doc.bufferViews = bufferViews;
    }
    if (hasBinChunk) {
      doc.buffers = [{ byteLength: currentBinOffset }, ...preservedBuffers];
    } else if (preservedBuffers.length > 0) {
      doc.buffers = preservedBuffers;
    } else if (buffers.length === 0) {
      delete doc.buffers;
    }

    const glbBuffer = assembleGlbBinary(doc, binParts, currentBinOffset);
    for (let c = 0; c < localConsumed.length; c += 1) {
      consumedIndices.add(localConsumed[c]);
    }
    const gltfSourceFormat: GltfSourceFormat =
      hasDataUriResource && !hasExternalLocalResource ? 'embedded' : 'gltf';
    packedOutputs.push({
      name: item.name,
      buffer: glbBuffer,
      mimeType: 'model/gltf-binary',
      runtimeExtension: 'glb',
      gltfSourceFormat,
    });
    packedCount += 1;
  }

  const remaining: GltfPackageInputFile[] = [];
  for (let i = 0; i < inputs.length; i += 1) {
    if (!consumedIndices.has(i)) {
      remaining.push(inputs[i]);
    }
  }

  return {
    files: [...packedOutputs, ...remaining],
    warnings,
    packedCount,
  };
}
