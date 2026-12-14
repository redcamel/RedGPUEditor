export interface AutoSaveRecord {
  savedAt: number;
  sceneJson: string;
}

export interface RecentFileRecord {
  name: string;
  openedAt: number;
  handle: unknown;
}

const DB_NAME = 'redgpu-editor-db';
const DB_VERSION = 1;
const STORE_NAME = 'autosave';
const RECORD_KEY = 'latest-scene';
const HANDLE_KEY = 'latest-file-handle';
const RECENT_HANDLES_KEY = 'recent-file-handles';
const MAX_RECENT_FILES = 8;

export class AutoSaveStore {
  #memoryRecord: AutoSaveRecord | null = null;
  #memoryFileHandle: unknown | null = null;
  #memoryRecentFiles: RecentFileRecord[] = [];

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

  async saveFileHandle(handle: unknown): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.#memoryFileHandle = handle;
      return;
    }

    try {
      const db = await this.#openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.put(handle, HANDLE_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('Failed to write file handle.'));
          tx.onabort = () => reject(tx.error ?? new Error('File handle write aborted.'));
        });
      } finally {
        db.close();
      }
    } catch {
      // Non-clonable handle or restricted IndexedDB environment: fall back silently.
    }
  }

  async loadFileHandle(): Promise<unknown | null> {
    if (typeof indexedDB === 'undefined') {
      return this.#memoryFileHandle;
    }

    try {
      const db = await this.#openDatabase();
      try {
        return await new Promise<unknown | null>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const request = store.get(HANDLE_KEY);
          request.onsuccess = () => resolve(request.result ?? null);
          request.onerror = () => reject(request.error ?? new Error('Failed to read file handle.'));
        });
      } finally {
        db.close();
      }
    } catch {
      return null;
    }
  }

  async clearFileHandle(): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.#memoryFileHandle = null;
      return;
    }

    try {
      const db = await this.#openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.delete(HANDLE_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('Failed to clear file handle.'));
          tx.onabort = () => reject(tx.error ?? new Error('File handle clear aborted.'));
        });
      } finally {
        db.close();
      }
    } catch {
      // Ignore clear failure on restricted storage.
    }
  }

  async loadRecentFiles(): Promise<RecentFileRecord[]> {
    if (typeof indexedDB === 'undefined') {
      return this.#memoryRecentFiles.map((entry) => ({ ...entry }));
    }

    try {
      const db = await this.#openDatabase();
      try {
        return await new Promise<RecentFileRecord[]>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const request = store.get(RECENT_HANDLES_KEY);
          request.onsuccess = () => {
            const raw = request.result;
            if (!Array.isArray(raw)) {
              resolve([]);
              return;
            }
            const valid: RecentFileRecord[] = [];
            for (let i = 0; i < raw.length; i += 1) {
              const item = raw[i] as Partial<RecentFileRecord> | null;
              if (
                item &&
                typeof item.name === 'string' &&
                item.name.length > 0 &&
                typeof item.openedAt === 'number' &&
                item.handle != null
              ) {
                valid.push({
                  name: item.name,
                  openedAt: item.openedAt,
                  handle: item.handle,
                });
              }
            }
            resolve(valid);
          };
          request.onerror = () =>
            reject(request.error ?? new Error('Failed to read recent file handles.'));
        });
      } finally {
        db.close();
      }
    } catch {
      return [];
    }
  }

  async saveRecentFile(name: string, handle: unknown): Promise<RecentFileRecord[]> {
    const trimmed = name.trim();
    if (!trimmed || handle == null) {
      return this.loadRecentFiles();
    }
    const current = await this.loadRecentFiles();
    const next: RecentFileRecord[] = [{ name: trimmed, openedAt: Date.now(), handle }];
    for (let i = 0; i < current.length; i += 1) {
      if (current[i].name === trimmed) continue;
      next.push(current[i]);
      if (next.length >= MAX_RECENT_FILES) break;
    }
    await this.#writeRecentFiles(next);
    return next;
  }

  async removeRecentFile(name: string): Promise<RecentFileRecord[]> {
    const current = await this.loadRecentFiles();
    const next = current.filter((entry) => entry.name !== name);
    await this.#writeRecentFiles(next);
    return next;
  }

  async clearRecentFiles(): Promise<void> {
    await this.#writeRecentFiles([]);
  }

  async #writeRecentFiles(records: RecentFileRecord[]): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.#memoryRecentFiles = records.map((entry) => ({ ...entry }));
      return;
    }

    try {
      const db = await this.#openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          if (records.length === 0) {
            store.delete(RECENT_HANDLES_KEY);
          } else {
            store.put(records, RECENT_HANDLES_KEY);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () =>
            reject(tx.error ?? new Error('Failed to write recent file handles.'));
          tx.onabort = () =>
            reject(tx.error ?? new Error('Recent file handles write aborted.'));
        });
      } finally {
        db.close();
      }
    } catch {
      // Ignore non-clonable handle or restricted storage.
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
