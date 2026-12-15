import { extractZipBuffer } from '../editor/assets/ZipArchiveExtractor';
import type { SerializedScene } from '../editor/serialization/SceneSchema';
import {
  detectGltfBinaryExtension,
  extractFileExtension,
  sanitizeRuntimeAssetName,
  tagUrlWithExtension,
} from './RuntimeAssetUrlUtils';

const textDecoder = new TextDecoder('utf-8');

export function findSceneAssetName(sceneData: SerializedScene, assetId: string): string | undefined {
  return (
    sceneData.assets?.gltfModels?.[assetId]?.name ??
    sceneData.assets?.textures?.[assetId]?.name ??
    sceneData.assets?.hdrEnvironments?.[assetId]?.name
  );
}

function isZipSignature(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('RedGPU scene load aborted', 'AbortError');
  }
}

export function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function fetchBufferWithProgress(
  source: string | URL,
  signal: AbortSignal | undefined,
  onDownloadChunk?: (loadedBytes: number, totalBytes: number) => void
): Promise<ArrayBuffer> {
  const res = await fetch(source, signal ? { signal } : undefined);
  if (!res.ok) {
    throw new Error(`Failed to fetch RedGPU scene (${res.status} ${res.statusText})`);
  }
  const lenHeader = res.headers?.get?.('content-length');
  const parsedLen = lenHeader ? Number.parseInt(lenHeader, 10) : 0;
  const totalBytes = Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : 0;

  if (!res.body || typeof res.body.getReader !== 'function') {
    const buffer = await res.arrayBuffer();
    onDownloadChunk?.(buffer.byteLength, totalBytes > 0 ? totalBytes : buffer.byteLength);
    return buffer;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  try {
    while (true) {
      throwIfAborted(signal);
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        onDownloadChunk?.(loadedBytes, totalBytes);
      }
    }
  } catch (err) {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
    throw err;
  }

  if (
    chunks.length === 1 &&
    chunks[0].byteOffset === 0 &&
    chunks[0].byteLength === chunks[0].buffer.byteLength
  ) {
    return chunks[0].buffer as ArrayBuffer;
  }
  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    merged.set(chunks[i], offset);
    offset += chunks[i].byteLength;
  }
  return merged.buffer;
}

function populateBaseAssetUrls(
  sceneData: SerializedScene,
  assetBaseUrl: string | undefined,
  assetUrlMap: Map<string, string>
): void {
  if (!assetBaseUrl) return;
  const base = assetBaseUrl.endsWith('/') ? assetBaseUrl : `${assetBaseUrl}/`;
  const tables = [
    sceneData.assets?.textures,
    sceneData.assets?.gltfModels,
    sceneData.assets?.hdrEnvironments,
  ];
  for (let t = 0; t < tables.length; t += 1) {
    const table = tables[t];
    if (!table) continue;
    for (const [id, entry] of Object.entries(table)) {
      const safeName = sanitizeRuntimeAssetName(entry.name);
      assetUrlMap.set(id, `${base}${id}_${safeName}`);
    }
  }
}

export async function resolveSceneInput(
  source: string | URL | Blob | SerializedScene,
  assetBaseUrl?: string,
  signal?: AbortSignal,
  onDownloadChunk?: (loadedBytes: number, totalBytes: number) => void
): Promise<{
  sceneData: SerializedScene;
  assetUrlMap: Map<string, string>;
  assetBufferMap: Map<string, ArrayBuffer>;
  objectUrls: string[];
}> {
  const assetUrlMap = new Map<string, string>();
  const assetBufferMap = new Map<string, ArrayBuffer>();
  const objectUrls: string[] = [];

  if (typeof source === 'object' && !(source instanceof URL) && !(source instanceof Blob)) {
    populateBaseAssetUrls(source, assetBaseUrl, assetUrlMap);
    return { sceneData: source, assetUrlMap, assetBufferMap, objectUrls };
  }

  let buffer: ArrayBuffer;
  if (source instanceof Blob) {
    buffer = await source.arrayBuffer();
  } else {
    buffer = await fetchBufferWithProgress(source, signal, onDownloadChunk);
  }
  throwIfAborted(signal);

  const bytes = new Uint8Array(buffer);
  if (isZipSignature(bytes)) {
    const extracted = await extractZipBuffer('scene.redgpu', buffer);
    const sceneEntry = extracted.files.find(
      (e) => (e.relativePath ?? e.name) === 'scene.redgpu.json'
    );
    if (!sceneEntry) {
      throw new Error('Invalid .redgpu package: missing scene.redgpu.json');
    }
    const sceneData = JSON.parse(textDecoder.decode(sceneEntry.buffer)) as SerializedScene;
    const manifestEntry = extracted.files.find(
      (e) => (e.relativePath ?? e.name) === 'manifest.json'
    );
    if (manifestEntry) {
      const manifest = JSON.parse(textDecoder.decode(manifestEntry.buffer)) as {
        assets?: Array<{ assetId: string; path: string; mimeType?: string }>;
      };
      const entryByPath = new Map<string, ArrayBuffer>();
      for (let i = 0; i < extracted.files.length; i += 1) {
        const f = extracted.files[i];
        entryByPath.set(f.relativePath ?? f.name, f.buffer);
      }
      const manifestAssets = manifest.assets ?? [];
      for (let i = 0; i < manifestAssets.length; i += 1) {
        const asset = manifestAssets[i];
        const raw = entryByPath.get(asset.path);
        if (!raw) continue;
        assetBufferMap.set(asset.assetId, raw);
        const rawUrl = URL.createObjectURL(
          new Blob([raw], { type: asset.mimeType || 'application/octet-stream' })
        );
        objectUrls.push(rawUrl);
        const ext =
          detectGltfBinaryExtension(new Uint8Array(raw)) ||
          extractFileExtension(
            asset.path || findSceneAssetName(sceneData, asset.assetId),
            asset.mimeType
          );
        assetUrlMap.set(asset.assetId, tagUrlWithExtension(rawUrl, ext));
      }
    }
    return { sceneData, assetUrlMap, assetBufferMap, objectUrls };
  }

  const sceneData = JSON.parse(textDecoder.decode(bytes)) as SerializedScene;
  populateBaseAssetUrls(sceneData, assetBaseUrl, assetUrlMap);
  return { sceneData, assetUrlMap, assetBufferMap, objectUrls };
}
