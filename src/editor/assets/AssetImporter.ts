import { ASSET_KIND, AssetRegistry, type AssetEntry, type AssetKind } from '../core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { AssetBlobStore, type StoredAssetBlob } from './AssetBlobStore';
import { convertHdrToCubeFaceUrls } from './HdrEquirectConverter';
import {
  DefaultThumbnailGenerator,
  detectGltfCompressionBadges,
  type AssetThumbnailGenerator,
} from './ThumbnailGenerator';

export interface ClassifiedAssetFile {
  kind: AssetKind;
  extension: string;
  mimeType: string;
}

export interface AssetImportSource {
  name: string;
  buffer: ArrayBuffer;
  mimeType?: string;
}

export interface AcquiredAssetUrl {
  assetId: string;
  rawUrl: string;
  taggedUrl: string;
  mimeType: string;
  extension: string;
}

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
  #bufferCache: Map<string, { buffer: ArrayBuffer; mimeType: string; extension: string }> =
    new Map();
  #objectUrls: Map<string, AcquiredAssetUrl> = new Map();
  #hdrCubeUrlCache: Map<string, [string, string, string, string, string, string]> = new Map();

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

  hasAssetBuffer(assetId: string): boolean {
    return this.#bufferCache.has(assetId);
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
    const contentKey = computeContentKey(classified.kind, bufferCopy);

    const existing = this.#registry.findByContentKey(contentKey);
    if (existing) {
      if (!this.#bufferCache.has(existing.id)) {
        this.#bufferCache.set(existing.id, {
          buffer: bufferCopy,
          mimeType,
          extension: classified.extension,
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

    const compressionBadges =
      classified.kind === ASSET_KIND.GLTF ? detectGltfCompressionBadges(bufferCopy) : undefined;

    registeredId = this.#registry.register(classified.kind, resourceDescriptor, {
      name: source.name,
      initialRefCount: 0,
      keepAliveWhenUnused: true,
      metadata: {
        extension: classified.extension,
        mimeType,
        byteLength: bufferCopy.byteLength,
        contentKey,
        thumbnailDataUrl,
        ...(compressionBadges && compressionBadges.length > 0 ? { compressionBadges } : {}),
        source: 'imported',
      },
    });

    this.#bufferCache.set(registeredId, {
      buffer: bufferCopy,
      mimeType,
      extension: classified.extension,
    });

    const blobRecord: StoredAssetBlob = {
      assetId: registeredId,
      kind: classified.kind,
      name: source.name,
      extension: classified.extension,
      mimeType,
      byteLength: bufferCopy.byteLength,
      contentKey,
      buffer: bufferCopy,
      thumbnailDataUrl,
      createdAt: Date.now(),
    };
    await this.#blobStore.save(blobRecord);

    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, {
      reason: 'import',
      assetId: registeredId,
    });

    return this.#registry.get(registeredId);
  }

  async importFiles(files: ArrayLike<File> | AssetImportSource[]): Promise<AssetEntry[]> {
    const imported: AssetEntry[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const item = files[i];
      if (!item) continue;
      let entry: AssetEntry | null = null;
      if ('buffer' in item && item.buffer instanceof ArrayBuffer) {
        entry = await this.importSource(item);
      } else if ('arrayBuffer' in item && typeof item.arrayBuffer === 'function') {
        const buffer = await item.arrayBuffer();
        entry = await this.importSource({
          name: item.name,
          mimeType: item.type || undefined,
          buffer,
        });
      }
      if (entry) {
        imported.push(entry);
      }
    }
    return imported;
  }

  async hydrateFromBlobStore(): Promise<number> {
    const records = await this.#blobStore.listAll();
    let hydratedCount = 0;

    for (let i = 0; i < records.length; i += 1) {
      const record = records[i];
      const existingById = this.#registry.get(record.assetId);
      if (existingById) {
        if (!this.#bufferCache.has(record.assetId)) {
          this.#bufferCache.set(record.assetId, {
            buffer: record.buffer.slice(0),
            mimeType: record.mimeType,
            extension: record.extension,
          });
        }
        continue;
      }

      const bufferCopy = record.buffer.slice(0);
      let thumbnailDataUrl = record.thumbnailDataUrl;
      const needsHdrUpgrade =
        record.kind === ASSET_KIND.HDR &&
        (!thumbnailDataUrl || thumbnailDataUrl.startsWith('data:image/png'));
      const needsGltfUpgrade =
        record.kind === ASSET_KIND.GLTF &&
        (!thumbnailDataUrl || thumbnailDataUrl.includes('%3EGLTF%3C'));
      if (needsHdrUpgrade || needsGltfUpgrade) {
        const upgraded = await this.#thumbnailGenerator.generate({
          kind: record.kind,
          name: record.name,
          mimeType: record.mimeType,
          buffer: bufferCopy,
        });
        if (upgraded && upgraded !== thumbnailDataUrl) {
          thumbnailDataUrl = upgraded;
          await this.#blobStore.save({
            ...record,
            thumbnailDataUrl: upgraded,
          });
        }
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
        record.kind === ASSET_KIND.GLTF ? detectGltfCompressionBadges(bufferCopy) : undefined;

      this.#registry.register(record.kind, resourceDescriptor, {
        id: record.assetId,
        name: record.name,
        initialRefCount: 0,
        keepAliveWhenUnused: true,
        metadata: {
          extension: record.extension,
          mimeType: record.mimeType,
          byteLength: record.byteLength,
          contentKey: record.contentKey,
          thumbnailDataUrl,
          ...(typeof record.thumbnailVersion === 'number'
            ? { thumbnailVersion: record.thumbnailVersion }
            : {}),
          ...(compressionBadges && compressionBadges.length > 0 ? { compressionBadges } : {}),
          source: 'imported',
        },
      });

      this.#bufferCache.set(record.assetId, {
        buffer: bufferCopy,
        mimeType: record.mimeType,
        extension: record.extension,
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
    const stored = await this.#blobStore.get(assetId);
    if (stored) {
      await this.#blobStore.save({
        ...stored,
        thumbnailDataUrl,
        ...(thumbnailVersion !== undefined ? { thumbnailVersion } : {}),
      });
    }
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, {
      reason: 'update',
      assetId,
    });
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
  }
}
