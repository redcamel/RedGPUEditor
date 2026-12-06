import type { AssetKind } from '../core/AssetRegistry';

export interface StoredAssetBlob {
  assetId: string;
  kind: AssetKind;
  name: string;
  extension: string;
  mimeType: string;
  byteLength: number;
  contentKey: string;
  buffer: ArrayBuffer;
  thumbnailDataUrl: string | null;
  thumbnailVersion?: number;
  createdAt: number;
}

const DB_NAME = 'redgpu-editor-assets-db';
const DB_VERSION = 1;
const STORE_NAME = 'blobs';

export class AssetBlobStore {
  #memoryRecords: Map<string, StoredAssetBlob> = new Map();

  async save(record: StoredAssetBlob): Promise<void> {
    const cloned: StoredAssetBlob = {
      ...record,
      buffer: record.buffer.slice(0),
    };

    if (typeof indexedDB === 'undefined') {
      this.#memoryRecords.set(cloned.assetId, cloned);
      return;
    }

    await this.#withStore<void>('readwrite', (store, tx, resolve, reject) => {
      store.put(cloned);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save asset blob.'));
      tx.onabort = () => reject(tx.error ?? new Error('Asset blob save aborted.'));
    });
  }

  async get(assetId: string): Promise<StoredAssetBlob | null> {
    if (typeof indexedDB === 'undefined') {
      const record = this.#memoryRecords.get(assetId);
      return record ? { ...record, buffer: record.buffer.slice(0) } : null;
    }

    return this.#withStore<StoredAssetBlob | null>('readonly', (store, _tx, resolve, reject) => {
      const req = store.get(assetId);
      req.onsuccess = () => {
        const val = req.result as StoredAssetBlob | undefined;
        resolve(val && typeof val.assetId === 'string' && val.buffer instanceof ArrayBuffer ? val : null);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read asset blob.'));
    });
  }

  async listAll(): Promise<StoredAssetBlob[]> {
    if (typeof indexedDB === 'undefined') {
      return Array.from(this.#memoryRecords.values()).map((r) => ({
        ...r,
        buffer: r.buffer.slice(0),
      }));
    }

    return this.#withStore<StoredAssetBlob[]>('readonly', (store, _tx, resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as StoredAssetBlob[]) : [];
        resolve(list.filter((item) => item && typeof item.assetId === 'string'));
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to list asset blobs.'));
    });
  }

  async delete(assetId: string): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.#memoryRecords.delete(assetId);
      return;
    }

    await this.#withStore<void>('readwrite', (store, tx, resolve, reject) => {
      store.delete(assetId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete asset blob.'));
      tx.onabort = () => reject(tx.error ?? new Error('Asset blob delete aborted.'));
    });
  }

  async clear(): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.#memoryRecords.clear();
      return;
    }

    await this.#withStore<void>('readwrite', (store, tx, resolve, reject) => {
      store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear asset blobs.'));
      tx.onabort = () => reject(tx.error ?? new Error('Asset blob clear aborted.'));
    });
  }

  async #withStore<T>(
    mode: IDBTransactionMode,
    run: (
      store: IDBObjectStore,
      tx: IDBTransaction,
      resolve: (value: T) => void,
      reject: (reason?: unknown) => void
    ) => void
  ): Promise<T> {
    const db = await this.#openDatabase();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        run(store, tx, resolve, reject);
      });
    } finally {
      db.close();
    }
  }

  #openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'assetId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open asset IndexedDB.'));
    });
  }
}
