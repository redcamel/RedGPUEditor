import type { AssetKind } from '../core/AssetRegistry';
import type { GltfCompressionBadge } from './ThumbnailGenerator';

export interface StoredAssetMeta {
  assetId: string;
  kind: AssetKind;
  name: string;
  extension: string;
  runtimeExtension?: string;
  mimeType: string;
  byteLength: number;
  contentKey: string;
  thumbnailDataUrl: string | null;
  thumbnailVersion?: number;
  compressionBadges?: GltfCompressionBadge[];
  folderId?: string | null;
  createdAt: number;
}

export interface StoredAssetBinary {
  assetId: string;
  buffer: ArrayBuffer;
}

export interface StoredAssetBlob extends StoredAssetMeta {
  buffer: ArrayBuffer;
}

const DB_NAME = 'redgpu-editor-assets-db';
const DB_VERSION = 2;
const META_STORE_NAME = 'meta';
const BLOB_STORE_NAME = 'blobs';

function extractMeta(record: StoredAssetBlob): StoredAssetMeta {
  return {
    assetId: record.assetId,
    kind: record.kind,
    name: record.name,
    extension: record.extension,
    ...(record.runtimeExtension ? { runtimeExtension: record.runtimeExtension } : {}),
    mimeType: record.mimeType,
    byteLength: record.byteLength,
    contentKey: record.contentKey,
    thumbnailDataUrl: record.thumbnailDataUrl,
    ...(typeof record.thumbnailVersion === 'number'
      ? { thumbnailVersion: record.thumbnailVersion }
      : {}),
    ...(Array.isArray(record.compressionBadges) && record.compressionBadges.length > 0
      ? { compressionBadges: [...record.compressionBadges] }
      : {}),
    ...(record.folderId !== undefined ? { folderId: record.folderId } : {}),
    createdAt: record.createdAt,
  };
}

function cloneMeta(meta: StoredAssetMeta): StoredAssetMeta {
  return {
    ...meta,
    ...(Array.isArray(meta.compressionBadges)
      ? { compressionBadges: [...meta.compressionBadges] }
      : {}),
  };
}

export class AssetBlobStore {
  #memoryMeta: Map<string, StoredAssetMeta> = new Map();
  #memoryBlobs: Map<string, ArrayBuffer> = new Map();

  async save(record: StoredAssetBlob): Promise<void> {
    const meta = extractMeta(record);
    const binary: StoredAssetBinary = {
      assetId: record.assetId,
      buffer: record.buffer.slice(0),
    };

    if (typeof indexedDB === 'undefined') {
      this.#memoryMeta.set(meta.assetId, meta);
      this.#memoryBlobs.set(binary.assetId, binary.buffer);
      return;
    }

    await this.#withStores<void>(
      [META_STORE_NAME, BLOB_STORE_NAME],
      'readwrite',
      (stores, tx, resolve, reject) => {
        stores[0].put(meta);
        stores[1].put(binary);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to save asset blob.'));
        tx.onabort = () => reject(tx.error ?? new Error('Asset blob save aborted.'));
      }
    );
  }

  async listAllMeta(): Promise<StoredAssetMeta[]> {
    if (typeof indexedDB === 'undefined') {
      return Array.from(this.#memoryMeta.values()).map(cloneMeta);
    }

    return this.#withStores<StoredAssetMeta[]>(
      [META_STORE_NAME],
      'readonly',
      (stores, _tx, resolve, reject) => {
        const req = stores[0].getAll();
        req.onsuccess = () => {
          const list = Array.isArray(req.result) ? (req.result as StoredAssetMeta[]) : [];
          resolve(list.filter((item) => item && typeof item.assetId === 'string'));
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to list asset metadata.'));
      }
    );
  }

  async getMeta(assetId: string): Promise<StoredAssetMeta | null> {
    if (typeof indexedDB === 'undefined') {
      const meta = this.#memoryMeta.get(assetId);
      return meta ? cloneMeta(meta) : null;
    }

    return this.#withStores<StoredAssetMeta | null>(
      [META_STORE_NAME],
      'readonly',
      (stores, _tx, resolve, reject) => {
        const req = stores[0].get(assetId);
        req.onsuccess = () => {
          const val = req.result as StoredAssetMeta | undefined;
          resolve(val && typeof val.assetId === 'string' ? val : null);
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to read asset metadata.'));
      }
    );
  }

  async updateMeta(
    assetId: string,
    patch: Partial<Omit<StoredAssetMeta, 'assetId'>>
  ): Promise<boolean> {
    if (typeof indexedDB === 'undefined') {
      const prev = this.#memoryMeta.get(assetId);
      if (!prev) return false;
      this.#memoryMeta.set(assetId, cloneMeta({ ...prev, ...patch, assetId }));
      return true;
    }

    return this.#withStores<boolean>(
      [META_STORE_NAME],
      'readwrite',
      (stores, tx, resolve, reject) => {
        const metaStore = stores[0];
        let updated = false;
        const getReq = metaStore.get(assetId);
        getReq.onsuccess = () => {
          const prev = getReq.result as StoredAssetMeta | undefined;
          if (!prev || typeof prev.assetId !== 'string') return;
          metaStore.put(cloneMeta({ ...prev, ...patch, assetId }));
          updated = true;
        };
        getReq.onerror = () => reject(getReq.error ?? new Error('Failed to read asset metadata.'));
        tx.oncomplete = () => resolve(updated);
        tx.onerror = () => reject(tx.error ?? new Error('Failed to update asset metadata.'));
        tx.onabort = () => reject(tx.error ?? new Error('Asset metadata update aborted.'));
      }
    );
  }

  async getBlob(assetId: string): Promise<ArrayBuffer | null> {
    if (typeof indexedDB === 'undefined') {
      const buf = this.#memoryBlobs.get(assetId);
      return buf ? buf.slice(0) : null;
    }

    return this.#withStores<ArrayBuffer | null>(
      [BLOB_STORE_NAME],
      'readonly',
      (stores, _tx, resolve, reject) => {
        const req = stores[0].get(assetId);
        req.onsuccess = () => {
          const val = req.result as StoredAssetBinary | undefined;
          resolve(val && val.buffer instanceof ArrayBuffer ? val.buffer : null);
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to read asset binary.'));
      }
    );
  }

  async get(assetId: string): Promise<StoredAssetBlob | null> {
    if (typeof indexedDB === 'undefined') {
      const meta = this.#memoryMeta.get(assetId);
      const buf = this.#memoryBlobs.get(assetId);
      return meta && buf ? { ...cloneMeta(meta), buffer: buf.slice(0) } : null;
    }

    return this.#withStores<StoredAssetBlob | null>(
      [META_STORE_NAME, BLOB_STORE_NAME],
      'readonly',
      (stores, tx, resolve, reject) => {
        let meta: StoredAssetMeta | null = null;
        let buffer: ArrayBuffer | null = null;
        const metaReq = stores[0].get(assetId);
        metaReq.onsuccess = () => {
          const val = metaReq.result as StoredAssetMeta | undefined;
          if (val && typeof val.assetId === 'string') meta = val;
        };
        const blobReq = stores[1].get(assetId);
        blobReq.onsuccess = () => {
          const val = blobReq.result as StoredAssetBinary | undefined;
          if (val && val.buffer instanceof ArrayBuffer) buffer = val.buffer;
        };
        tx.oncomplete = () => {
          resolve(meta && buffer ? { ...meta, buffer } : null);
        };
        tx.onerror = () => reject(tx.error ?? new Error('Failed to read asset blob.'));
        tx.onabort = () => reject(tx.error ?? new Error('Asset blob read aborted.'));
      }
    );
  }

  async listAll(): Promise<StoredAssetBlob[]> {
    if (typeof indexedDB === 'undefined') {
      const out: StoredAssetBlob[] = [];
      for (const [id, meta] of this.#memoryMeta.entries()) {
        const buf = this.#memoryBlobs.get(id);
        if (buf) {
          out.push({ ...cloneMeta(meta), buffer: buf.slice(0) });
        }
      }
      return out;
    }

    return this.#withStores<StoredAssetBlob[]>(
      [META_STORE_NAME, BLOB_STORE_NAME],
      'readonly',
      (stores, tx, resolve, reject) => {
        let metas: StoredAssetMeta[] = [];
        let binaries: StoredAssetBinary[] = [];
        const metaReq = stores[0].getAll();
        metaReq.onsuccess = () => {
          metas = Array.isArray(metaReq.result) ? (metaReq.result as StoredAssetMeta[]) : [];
        };
        const blobReq = stores[1].getAll();
        blobReq.onsuccess = () => {
          binaries = Array.isArray(blobReq.result) ? (blobReq.result as StoredAssetBinary[]) : [];
        };
        tx.oncomplete = () => {
          const blobMap = new Map<string, ArrayBuffer>();
          for (let i = 0; i < binaries.length; i += 1) {
            const b = binaries[i];
            if (b && typeof b.assetId === 'string' && b.buffer instanceof ArrayBuffer) {
              blobMap.set(b.assetId, b.buffer);
            }
          }
          const out: StoredAssetBlob[] = [];
          for (let i = 0; i < metas.length; i += 1) {
            const m = metas[i];
            if (!m || typeof m.assetId !== 'string') continue;
            const buf = blobMap.get(m.assetId);
            if (buf) {
              out.push({ ...m, buffer: buf });
            }
          }
          resolve(out);
        };
        tx.onerror = () => reject(tx.error ?? new Error('Failed to list asset blobs.'));
        tx.onabort = () => reject(tx.error ?? new Error('Asset blob list aborted.'));
      }
    );
  }

  async delete(assetId: string): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.#memoryMeta.delete(assetId);
      this.#memoryBlobs.delete(assetId);
      return;
    }

    await this.#withStores<void>(
      [META_STORE_NAME, BLOB_STORE_NAME],
      'readwrite',
      (stores, tx, resolve, reject) => {
        stores[0].delete(assetId);
        stores[1].delete(assetId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to delete asset blob.'));
        tx.onabort = () => reject(tx.error ?? new Error('Asset blob delete aborted.'));
      }
    );
  }

  async clear(): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.#memoryMeta.clear();
      this.#memoryBlobs.clear();
      return;
    }

    await this.#withStores<void>(
      [META_STORE_NAME, BLOB_STORE_NAME],
      'readwrite',
      (stores, tx, resolve, reject) => {
        stores[0].clear();
        stores[1].clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear asset blobs.'));
        tx.onabort = () => reject(tx.error ?? new Error('Asset blob clear aborted.'));
      }
    );
  }

  async #withStores<T>(
    storeNames: string[],
    mode: IDBTransactionMode,
    run: (
      stores: IDBObjectStore[],
      tx: IDBTransaction,
      resolve: (value: T) => void,
      reject: (reason?: unknown) => void
    ) => void
  ): Promise<T> {
    const db = await this.#openDatabase();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeNames, mode);
        const stores = storeNames.map((name) => tx.objectStore(name));
        run(stores, tx, resolve, reject);
      });
    } finally {
      db.close();
    }
  }

  #openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = req.result;
        const tx = req.transaction;
        const hadBlobs = db.objectStoreNames.contains(BLOB_STORE_NAME);
        if (!hadBlobs) {
          db.createObjectStore(BLOB_STORE_NAME, { keyPath: 'assetId' });
        }
        const hadMeta = db.objectStoreNames.contains(META_STORE_NAME);
        if (!hadMeta) {
          db.createObjectStore(META_STORE_NAME, { keyPath: 'assetId' });
        }

        // Lossless atomic migration from v1 (single `blobs` store) -> v2 (`meta` + `blobs`)
        if (event.oldVersion > 0 && event.oldVersion < 2 && hadBlobs && tx) {
          const blobStore = tx.objectStore(BLOB_STORE_NAME);
          const metaStore = tx.objectStore(META_STORE_NAME);
          const cursorReq = blobStore.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) return;
            const raw = cursor.value as Partial<StoredAssetBlob> | undefined;
            if (raw && typeof raw.assetId === 'string' && raw.buffer instanceof ArrayBuffer) {
              metaStore.put(extractMeta(raw as StoredAssetBlob));
              cursor.update({
                assetId: raw.assetId,
                buffer: raw.buffer,
              } satisfies StoredAssetBinary);
            }
            cursor.continue();
          };
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open asset IndexedDB.'));
    });
  }
}
