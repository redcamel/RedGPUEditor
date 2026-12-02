export interface AutoSaveRecord {
  savedAt: number;
  sceneJson: string;
}

const DB_NAME = 'redgpu-editor-db';
const DB_VERSION = 1;
const STORE_NAME = 'autosave';
const RECORD_KEY = 'latest-scene';

export class AutoSaveStore {
  #memoryRecord: AutoSaveRecord | null = null;

  async save(sceneJson: string): Promise<AutoSaveRecord> {
    const record: AutoSaveRecord = {
      savedAt: Date.now(),
      sceneJson,
    };

    if (typeof indexedDB === 'undefined') {
      this.#memoryRecord = { ...record };
      return record;
    }

    const db = await this.#openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(record, RECORD_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to write autosave record.'));
        tx.onabort = () => reject(tx.error ?? new Error('Autosave transaction aborted.'));
      });
    } finally {
      db.close();
    }

    return record;
  }

  async load(): Promise<AutoSaveRecord | null> {
    if (typeof indexedDB === 'undefined') {
      return this.#memoryRecord ? { ...this.#memoryRecord } : null;
    }

    const db = await this.#openDatabase();
    try {
      return await new Promise<AutoSaveRecord | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(RECORD_KEY);
        request.onsuccess = () => {
          const val = request.result as AutoSaveRecord | undefined;
          if (
            val &&
            typeof val.savedAt === 'number' &&
            typeof val.sceneJson === 'string'
          ) {
            resolve(val);
          } else {
            resolve(null);
          }
        };
        request.onerror = () => reject(request.error ?? new Error('Failed to read autosave record.'));
      });
    } finally {
      db.close();
    }
  }

  async clear(): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.#memoryRecord = null;
      return;
    }

    const db = await this.#openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(RECORD_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear autosave record.'));
        tx.onabort = () => reject(tx.error ?? new Error('Autosave clear aborted.'));
      });
    } finally {
      db.close();
    }
  }

  #openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error('Failed to open RedGPUEditor IndexedDB.'));
    });
  }
}
