import { ASSET_KIND, AssetRegistry, type AssetEntry, type AssetKind } from '../core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { AssetBlobStore, type StoredAssetBlob } from './AssetBlobStore';
import { packGltfPackages } from './GltfPackagePacker';
import { convertHdrToCubeFaceUrls } from './HdrEquirectConverter';
import { extractZipArchives, type AssetImportSource } from './ZipArchiveExtractor';
import { computeCrc32 } from './ZipArchivePacker';
import type { PackableProjectAsset } from '../serialization/RedgpuProjectPackage';
export type { AssetImportSource } from './ZipArchiveExtractor';
import {
  DefaultThumbnailGenerator,
  detectGltfCompressionBadges,
  type AssetThumbnailGenerator,
  type GltfCompressionBadge,
} from './ThumbnailGenerator';

export interface ClassifiedAssetFile {
  kind: AssetKind;
  extension: string;
  mimeType: string;
}

export type AssetImportProgressPhase = 'reading' | 'unzipping' | 'packing' | 'importing';

export interface AssetImportProgressInfo {
  phase: AssetImportProgressPhase;
  completed: number;
  total: number;
  currentName?: string;
}

export type AssetImportProgressCallback = (info: AssetImportProgressInfo) => void;

export interface AcquiredAssetUrl {
  assetId: string;
  rawUrl: string;
  taggedUrl: string;
  mimeType: string;
  extension: string;
}

export const ASSET_IMPORT_ACCEPT =
  '.glb,.gltf,.bin,.zip,.png,.jpg,.jpeg,.webp,.ktx2,.hdr';

const EXTENSION_MAP = Object.freeze({
  glb: { kind: ASSET_KIND.GLTF, mimeType: 'model/gltf-binary' },
  gltf: { kind: ASSET_KIND.GLTF, mimeType: 'model/gltf+json' },
  png: { kind: ASSET_KIND.TEXTURE, mimeType: 'image/png' },
  jpg: { kind: ASSET_KIND.TEXTURE, mimeType: 'image/jpeg' },
  jpeg: { kind: ASSET_KIND.TEXTURE, mimeType: 'image/jpeg' },
  webp: { kind: ASSET_KIND.TEXTURE, mimeType: 'image/webp' },
  hdr: { kind: ASSET_KIND.HDR, mimeType: 'image/vnd.radiance' },
} as const);

export function classifyAssetFile(filename: string): ClassifiedAssetFile | null {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === filename.length - 1) return null;
  const extension = filename.slice(dotIdx + 1).toLowerCase();
  const match = (
    EXTENSION_MAP as Record<string, { kind: AssetKind; mimeType: string } | undefined>
  )[extension];
  if (!match) return null;
  return {
    kind: match.kind,
    extension,
    mimeType: match.mimeType,
  };
}

function computeContentKey(kind: AssetKind, buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${kind}:${bytes.length}:${hash.toString(16)}`;
}

export class AssetImporter {
  #registry: AssetRegistry;
  #blobStore: AssetBlobStore;
  #eventBus: EditorEventBus;
  #thumbnailGenerator: AssetThumbnailGenerator;
  #onWarning: ((message: string) => void) | null = null;
  #bufferCache: Map<string, { buffer: ArrayBuffer; mimeType: string; extension: string }> =
    new Map();
  #inflightBufferLoads: Map<string, Promise<boolean>> = new Map();
  #objectUrls: Map<string, AcquiredAssetUrl> = new Map();
  #hdrCubeUrlCache: Map<string, [string, string, string, string, string, string]> = new Map();
  #crcCache: Map<string, number> = new Map();

  constructor(
    registry: AssetRegistry,
    blobStore: AssetBlobStore,
    eventBus: EditorEventBus,
    thumbnailGenerator: AssetThumbnailGenerator = new DefaultThumbnailGenerator()
  ) {
    this.#registry = registry;
    this.#blobStore = blobStore;
    this.#eventBus = eventBus;
    this.#thumbnailGenerator = thumbnailGenerator;
  }

  setWarningHandler(handler: ((message: string) => void) | null): void {
    this.#onWarning = handler;
  }

  hasAssetBuffer(assetId: string): boolean {
    return this.#bufferCache.has(assetId);
  }

  async ensureAssetBuffer(assetId: string): Promise<boolean> {
    if (this.#bufferCache.has(assetId)) return true;

    const existingPromise = this.#inflightBufferLoads.get(assetId);
    if (existingPromise) return existingPromise;

    const loadPromise = (async (): Promise<boolean> => {
      try {
        const buffer = await this.#blobStore.getBlob(assetId);
        if (!buffer) return false;

        const entry = this.#registry.get(assetId);
        let mimeType =
          typeof entry?.metadata?.mimeType === 'string' ? entry.metadata.mimeType : '';
        let extension =
          typeof entry?.metadata?.runtimeExtension === 'string'
            ? entry.metadata.runtimeExtension
            : typeof entry?.metadata?.extension === 'string'
              ? entry.metadata.extension
              : '';

        if (!mimeType || !extension) {
          const meta = await this.#blobStore.getMeta(assetId);
          if (meta) {
            mimeType = mimeType || meta.mimeType;
            extension = extension || meta.runtimeExtension || meta.extension;
          }
        }

        this.#bufferCache.set(assetId, {
          buffer,
          mimeType: mimeType || 'application/octet-stream',
          extension,
        });
        return true;
      } finally {
        this.#inflightBufferLoads.delete(assetId);
      }
    })();

    this.#inflightBufferLoads.set(assetId, loadPromise);
    return loadPromise;
  }

  async preloadAssetBuffers(assetIds: Iterable<string>): Promise<void> {
    const uniqueIds = new Set<string>();
    for (const id of assetIds) {
      if (id && !this.#bufferCache.has(id)) {
        uniqueIds.add(id);
      }
    }
    if (uniqueIds.size === 0) return;
    await Promise.all(Array.from(uniqueIds, (id) => this.ensureAssetBuffer(id)));
  }

  acquireObjectUrl(assetId: string): AcquiredAssetUrl | null {
    const existing = this.#objectUrls.get(assetId);
    if (existing) return existing;

    const cached = this.#bufferCache.get(assetId);
    if (!cached || typeof URL.createObjectURL !== 'function') {
      return null;
    }

    const blob = new Blob([cached.buffer], { type: cached.mimeType });
    const rawUrl = URL.createObjectURL(blob);
    const taggedUrl = cached.extension ? `${rawUrl}#.${cached.extension}` : rawUrl;
    const record: AcquiredAssetUrl = {
      assetId,
      rawUrl,
      taggedUrl,
      mimeType: cached.mimeType,
      extension: cached.extension,
    };
    this.#objectUrls.set(assetId, record);
    return record;
  }

  async acquireObjectUrlAsync(assetId: string): Promise<AcquiredAssetUrl | null> {
    const existing = this.acquireObjectUrl(assetId);
    if (existing) return existing;
    const loaded = await this.ensureAssetBuffer(assetId);
    if (!loaded) return null;
    return this.acquireObjectUrl(assetId);
  }

  acquireHdrCubeFaceUrls(
    assetId: string
  ): [string, string, string, string, string, string] | null {
    const existing = this.#hdrCubeUrlCache.get(assetId);
    if (existing) return existing;

    const cached = this.#bufferCache.get(assetId);
    if (!cached) return null;

    const faceUrls = convertHdrToCubeFaceUrls(cached.buffer);
    if (!faceUrls) return null;

    this.#hdrCubeUrlCache.set(assetId, faceUrls);
    return faceUrls;
  }

  async acquireHdrCubeFaceUrlsAsync(
    assetId: string
  ): Promise<[string, string, string, string, string, string] | null> {
    const existing = this.acquireHdrCubeFaceUrls(assetId);
    if (existing) return existing;
    const loaded = await this.ensureAssetBuffer(assetId);
    if (!loaded) return null;
    return this.acquireHdrCubeFaceUrls(assetId);
  }

  #revokeObjectUrl(assetId: string): boolean {
    const existing = this.#objectUrls.get(assetId);
    if (!existing) return false;
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(existing.rawUrl);
    }
    this.#objectUrls.delete(assetId);
    return true;
  }

  async importSource(source: AssetImportSource): Promise<AssetEntry | null> {
    const classified = classifyAssetFile(source.name);
    if (!classified) return null;

    const bufferCopy = source.buffer.slice(0);
    const mimeType = source.mimeType || classified.mimeType;
    const runtimeExtension = source.runtimeExtension || classified.extension;
    const contentKey = computeContentKey(classified.kind, bufferCopy);

    const existing = this.#registry.findByContentKey(contentKey);
    if (existing) {
      if (!this.#bufferCache.has(existing.id)) {
        this.#bufferCache.set(existing.id, {
          buffer: bufferCopy,
          mimeType,
          extension: runtimeExtension,
        });
      }
      return existing;
    }

    const thumbnailDataUrl = await this.#thumbnailGenerator.generate({
      kind: classified.kind,
      name: source.name,
      mimeType,
      buffer: bufferCopy,
    });

    let registeredId = '';
    const resourceDescriptor = {
      kind: classified.kind,
      name: source.name,
      extension: classified.extension,
      mimeType,
      destroy: () => {
        if (registeredId) {
          this.#revokeObjectUrl(registeredId);
        }
      },
    };

    let compressionBadges: GltfCompressionBadge[] | undefined;
    if (classified.kind === ASSET_KIND.GLTF) {
      const detected = detectGltfCompressionBadges(bufferCopy);
      const formatBadge: GltfCompressionBadge | null =
        source.gltfSourceFormat === 'embedded'
          ? { label: 'EMBED', color: '#db2777' }
          : null;
      compressionBadges = formatBadge ? [formatBadge, ...detected] : detected;
    }

    const createdAt = Date.now();
    registeredId = this.#registry.register(classified.kind, resourceDescriptor, {
      name: source.name,
      initialRefCount: 0,
      keepAliveWhenUnused: true,
      metadata: {
        extension: classified.extension,
        ...(source.runtimeExtension ? { runtimeExtension: source.runtimeExtension } : {}),
        mimeType,
        byteLength: bufferCopy.byteLength,
        contentKey,
        thumbnailDataUrl,
        ...(compressionBadges && compressionBadges.length > 0 ? { compressionBadges } : {}),
        createdAt,
        source: 'imported',
      },
    });

    this.#bufferCache.set(registeredId, {
      buffer: bufferCopy,
      mimeType,
      extension: runtimeExtension,
    });

    const blobRecord: StoredAssetBlob = {
      assetId: registeredId,
      kind: classified.kind,
      name: source.name,
      extension: classified.extension,
      ...(source.runtimeExtension ? { runtimeExtension: source.runtimeExtension } : {}),
      mimeType,
      byteLength: bufferCopy.byteLength,
      contentKey,
      buffer: bufferCopy,
      thumbnailDataUrl,
      ...(compressionBadges && compressionBadges.length > 0 ? { compressionBadges } : {}),
      folderId: null,
      createdAt,
    };
    await this.#blobStore.save(blobRecord);

    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, {
      reason: 'import',
      assetId: registeredId,
    });

    return this.#registry.get(registeredId);
  }

  async importFiles(
    files: ArrayLike<File> | AssetImportSource[],
    onProgress?: AssetImportProgressCallback
  ): Promise<AssetEntry[]> {
    const normalized: AssetImportSource[] = [];
    const rawCount = files.length;
    for (let i = 0; i < rawCount; i += 1) {
      const item = files[i];
      if (!item) continue;
      if ('buffer' in item && item.buffer instanceof ArrayBuffer) {
        normalized.push(item);
      } else if ('arrayBuffer' in item && typeof item.arrayBuffer === 'function') {
        onProgress?.({
          phase: 'reading',
          completed: i,
          total: rawCount,
          currentName: item.name,
        });
        const buffer = await item.arrayBuffer();
        const rel =
          'webkitRelativePath' in item &&
          typeof item.webkitRelativePath === 'string' &&
          item.webkitRelativePath.length > 0
            ? item.webkitRelativePath
            : item.name;
        normalized.push({
          name: item.name,
          mimeType: item.type || undefined,
          buffer,
          relativePath: rel,
        });
      }
    }

    const hasZip = normalized.some((item) => item.name.toLowerCase().endsWith('.zip'));
    if (hasZip) {
      onProgress?.({
        phase: 'unzipping',
        completed: 0,
        total: normalized.length,
      });
    }
    const unzipped = await extractZipArchives(normalized);
    if (this.#onWarning) {
      for (let i = 0; i < unzipped.warnings.length; i += 1) {
        this.#onWarning(unzipped.warnings[i]);
      }
    }

    if (unzipped.files.length > 0) {
      onProgress?.({
        phase: 'packing',
        completed: 0,
        total: unzipped.files.length,
      });
    }
    const packed = packGltfPackages(unzipped.files);
    if (this.#onWarning) {
      for (let i = 0; i < packed.warnings.length; i += 1) {
        this.#onWarning(packed.warnings[i]);
      }
    }

    const imported: AssetEntry[] = [];
    const totalToImport = packed.files.length;
    for (let i = 0; i < totalToImport; i += 1) {
      const source = packed.files[i];
      onProgress?.({
        phase: 'importing',
        completed: i,
        total: totalToImport,
        currentName: source.name,
      });
      const entry = await this.importSource(source);
      if (entry) {
        imported.push(entry);
      }
    }
    if (totalToImport > 0) {
      onProgress?.({
        phase: 'importing',
        completed: totalToImport,
        total: totalToImport,
      });
    }
    return imported;
  }

  async hydrateFromBlobStore(): Promise<number> {
    const records = await this.#blobStore.listAllMeta();
    let hydratedCount = 0;

    for (let i = 0; i < records.length; i += 1) {
      const record = records[i];
      const existingById = this.#registry.get(record.assetId);
      if (existingById) {
        continue;
      }

      const resourceDescriptor = {
        kind: record.kind,
        name: record.name,
        extension: record.extension,
        mimeType: record.mimeType,
        destroy: () => {
          this.#revokeObjectUrl(record.assetId);
        },
      };

      const compressionBadges =
        Array.isArray(record.compressionBadges) && record.compressionBadges.length > 0
          ? [...record.compressionBadges]
          : undefined;

      this.#registry.register(record.kind, resourceDescriptor, {
        id: record.assetId,
        name: record.name,
        initialRefCount: 0,
        keepAliveWhenUnused: true,
        metadata: {
          extension: record.extension,
          ...(record.runtimeExtension ? { runtimeExtension: record.runtimeExtension } : {}),
          mimeType: record.mimeType,
          byteLength: record.byteLength,
          contentKey: record.contentKey,
          thumbnailDataUrl: record.thumbnailDataUrl,
          ...(typeof record.thumbnailVersion === 'number'
            ? { thumbnailVersion: record.thumbnailVersion }
            : {}),
          ...(compressionBadges ? { compressionBadges } : {}),
          ...(record.folderId ? { folderId: record.folderId } : {}),
          createdAt: record.createdAt,
          source: 'imported',
        },
      });

      hydratedCount += 1;
    }

    if (hydratedCount > 0) {
      this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'reset' });
    }
    return hydratedCount;
  }

  async updateAssetThumbnail(
    assetId: string,
    thumbnailDataUrl: string,
    thumbnailVersion?: number
  ): Promise<void> {
    const entry = this.#registry.get(assetId);
    if (!entry) return;
    if (
      entry.metadata?.thumbnailDataUrl === thumbnailDataUrl &&
      (thumbnailVersion === undefined || entry.metadata?.thumbnailVersion === thumbnailVersion)
    ) {
      return;
    }
    entry.metadata = {
      ...entry.metadata,
      thumbnailDataUrl,
      ...(thumbnailVersion !== undefined ? { thumbnailVersion } : {}),
    };
    await this.#blobStore.updateMeta(assetId, {
      thumbnailDataUrl,
      ...(thumbnailVersion !== undefined ? { thumbnailVersion } : {}),
    });
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, {
      reason: 'update',
      assetId,
    });
  }

  async updateAssetName(assetId: string, name: string): Promise<void> {
    await this.#blobStore.updateMeta(assetId, { name });
  }

  async updateAssetFolder(assetId: string, folderId: string | null): Promise<void> {
    const entry = this.#registry.get(assetId);
    if (entry) {
      entry.metadata = {
        ...entry.metadata,
        folderId,
      };
    }
    await this.#blobStore.updateMeta(assetId, { folderId });
  }

  async exportAssetForPackage(assetId: string): Promise<PackableProjectAsset | null> {
    const loaded = await this.ensureAssetBuffer(assetId);
    if (!loaded) return null;
    const cached = this.#bufferCache.get(assetId);
    if (!cached) return null;

    const storedMeta = await this.#blobStore.getMeta(assetId);
    const entry = this.#registry.get(assetId);
    if (!storedMeta && !entry) return null;

    let crc = this.#crcCache.get(assetId);
    if (crc === undefined) {
      crc = computeCrc32(cached.buffer);
      this.#crcCache.set(assetId, crc);
    }

    const kind = storedMeta?.kind ?? entry?.kind ?? ASSET_KIND.TEXTURE;
    const name = storedMeta?.name ?? entry?.name ?? `${assetId}.bin`;
    const extension =
      storedMeta?.extension ??
      (typeof entry?.metadata?.extension === 'string' ? entry.metadata.extension : cached.extension);
    const runtimeExtension =
      storedMeta?.runtimeExtension ??
      (typeof entry?.metadata?.runtimeExtension === 'string'
        ? entry.metadata.runtimeExtension
        : undefined);
    const mimeType = storedMeta?.mimeType ?? cached.mimeType;
    const contentKey =
      storedMeta?.contentKey ??
      (typeof entry?.metadata?.contentKey === 'string'
        ? entry.metadata.contentKey
        : computeContentKey(kind, cached.buffer));
    const thumbnailDataUrl =
      storedMeta?.thumbnailDataUrl ??
      (typeof entry?.metadata?.thumbnailDataUrl === 'string'
        ? entry.metadata.thumbnailDataUrl
        : null);
    const thumbnailVersion =
      storedMeta?.thumbnailVersion ??
      (typeof entry?.metadata?.thumbnailVersion === 'number'
        ? entry.metadata.thumbnailVersion
        : undefined);
    const compressionBadges =
      storedMeta?.compressionBadges ??
      (Array.isArray(entry?.metadata?.compressionBadges)
        ? (entry.metadata.compressionBadges as GltfCompressionBadge[])
        : undefined);
    const folderId =
      storedMeta?.folderId !== undefined
        ? storedMeta.folderId
        : typeof entry?.metadata?.folderId === 'string'
          ? entry.metadata.folderId
          : undefined;
    const createdAt =
      storedMeta?.createdAt ??
      (typeof entry?.metadata?.createdAt === 'number' ? entry.metadata.createdAt : Date.now());

    return {
      assetId,
      kind,
      name,
      extension,
      ...(runtimeExtension ? { runtimeExtension } : {}),
      mimeType,
      byteLength: cached.buffer.byteLength,
      contentKey,
      thumbnailDataUrl,
      ...(typeof thumbnailVersion === 'number' ? { thumbnailVersion } : {}),
      ...(compressionBadges && compressionBadges.length > 0
        ? { compressionBadges: [...compressionBadges] }
        : {}),
      ...(folderId !== undefined ? { folderId } : {}),
      createdAt,
      buffer: cached.buffer,
      crc32: crc,
    };
  }

  async restoreAssetFromPackage(record: StoredAssetBlob): Promise<boolean> {
    const runtimeExtension = record.runtimeExtension || record.extension;
    const existing = this.#registry.get(record.assetId);
    if (existing) {
      if (!this.#bufferCache.has(record.assetId)) {
        this.#bufferCache.set(record.assetId, {
          buffer: record.buffer.slice(0),
          mimeType: record.mimeType || 'application/octet-stream',
          extension: runtimeExtension,
        });
      }
      return false;
    }

    const bufferCopy = record.buffer.slice(0);
    const normalizedRecord: StoredAssetBlob = {
      ...record,
      byteLength: bufferCopy.byteLength,
      contentKey: record.contentKey || computeContentKey(record.kind, bufferCopy),
      buffer: bufferCopy,
    };
    await this.#blobStore.save(normalizedRecord);
    this.#bufferCache.set(normalizedRecord.assetId, {
      buffer: bufferCopy,
      mimeType: normalizedRecord.mimeType || 'application/octet-stream',
      extension: runtimeExtension,
    });
    this.#crcCache.set(normalizedRecord.assetId, computeCrc32(bufferCopy));

    this.#registry.register(normalizedRecord.kind, { assetId: normalizedRecord.assetId }, {
      id: normalizedRecord.assetId,
      name: normalizedRecord.name,
      keepAliveWhenUnused: true,
      metadata: {
        extension: normalizedRecord.extension,
        ...(normalizedRecord.runtimeExtension
          ? { runtimeExtension: normalizedRecord.runtimeExtension }
          : {}),
        mimeType: normalizedRecord.mimeType,
        byteLength: normalizedRecord.byteLength,
        contentKey: normalizedRecord.contentKey,
        thumbnailDataUrl: normalizedRecord.thumbnailDataUrl,
        ...(typeof normalizedRecord.thumbnailVersion === 'number'
          ? { thumbnailVersion: normalizedRecord.thumbnailVersion }
          : {}),
        ...(Array.isArray(normalizedRecord.compressionBadges) &&
        normalizedRecord.compressionBadges.length > 0
          ? { compressionBadges: [...normalizedRecord.compressionBadges] }
          : {}),
        ...(normalizedRecord.folderId ? { folderId: normalizedRecord.folderId } : {}),
        createdAt: normalizedRecord.createdAt,
        source: 'imported',
      },
    });
    return true;
  }

  async purgeUnusedIds(): Promise<string[]> {
    const purged = this.#registry.purgeUnusedEntries();
    const purgedIds: string[] = [];
    for (let i = 0; i < purged.length; i += 1) {
      const entry = purged[i];
      purgedIds.push(entry.id);
      this.#revokeObjectUrl(entry.id);
      this.#hdrCubeUrlCache.delete(entry.id);
      this.#bufferCache.delete(entry.id);
      this.#inflightBufferLoads.delete(entry.id);
      this.#crcCache.delete(entry.id);
      await this.#blobStore.delete(entry.id);
    }

    if (purged.length > 0) {
      this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'purge' });
    }
    return purgedIds;
  }

  async deleteUnusedAsset(assetId: string): Promise<boolean> {
    const entry = this.#registry.get(assetId);
    if (!entry || entry.refCount > 0) {
      return false;
    }
    const removed = this.#registry.remove(assetId);
    if (!removed) return false;
    this.#revokeObjectUrl(assetId);
    this.#hdrCubeUrlCache.delete(assetId);
    this.#bufferCache.delete(assetId);
    this.#inflightBufferLoads.delete(assetId);
    this.#crcCache.delete(assetId);
    await this.#blobStore.delete(assetId);
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'purge', assetId });
    return true;
  }

  disposeAll(): void {
    const ids = Array.from(this.#objectUrls.keys());
    for (let i = 0; i < ids.length; i += 1) {
      this.#revokeObjectUrl(ids[i]);
    }
    this.#hdrCubeUrlCache.clear();
    this.#bufferCache.clear();
    this.#inflightBufferLoads.clear();
    this.#crcCache.clear();
  }
}
