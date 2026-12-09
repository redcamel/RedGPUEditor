import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';

export interface AssetFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
}

interface PersistedAssetFoldersPayload {
  version: 1;
  folders: AssetFolder[];
  assetFolderMap: Record<string, string>;
}

const STORAGE_KEY = 'redgpu-editor-asset-folders-v1';

function createFolderId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `fld-${crypto.randomUUID()}`;
  }
  return `fld-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeFolderName(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 64) : 'New Folder';
}

export class AssetFolderStore {
  #eventBus: EditorEventBus;
  #storageKey: string;
  #folders: Map<string, AssetFolder> = new Map();
  #assetFolderMap: Map<string, string> = new Map();

  constructor(eventBus: EditorEventBus, storageKey: string = STORAGE_KEY) {
    this.#eventBus = eventBus;
    this.#storageKey = storageKey;
    this.#loadFromStorage();
  }

  listFolders(): AssetFolder[] {
    return Array.from(this.#folders.values())
      .map((folder) => ({ ...folder }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  getFolder(folderId: string): AssetFolder | null {
    const found = this.#folders.get(folderId);
    return found ? { ...found } : null;
  }

  getFolderPath(folderId: string | null): AssetFolder[] {
    if (!folderId) return [];
    const path: AssetFolder[] = [];
    const visited = new Set<string>();
    let currentId: string | null = folderId;
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const folder = this.#folders.get(currentId);
      if (!folder) break;
      path.push({ ...folder });
      currentId = folder.parentId;
    }
    path.reverse();
    return path;
  }

  getDescendantFolderIds(folderId: string): Set<string> {
    const result = new Set<string>();
    if (!this.#folders.has(folderId)) return result;
    result.add(folderId);

    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const folder of this.#folders.values()) {
        if (folder.parentId && result.has(folder.parentId) && !result.has(folder.id)) {
          result.add(folder.id);
          expanded = true;
        }
      }
    }
    return result;
  }

  createFolder(name: string, parentId: string | null = null): AssetFolder {
    const resolvedParentId = parentId && this.#folders.has(parentId) ? parentId : null;
    const folder: AssetFolder = {
      id: createFolderId(),
      name: normalizeFolderName(name),
      parentId: resolvedParentId,
      createdAt: Date.now(),
    };
    this.#folders.set(folder.id, folder);
    this.#saveToStorage();
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    return { ...folder };
  }

  renameFolder(folderId: string, nextName: string): boolean {
    const folder = this.#folders.get(folderId);
    if (!folder) return false;
    const trimmed = nextName.trim();
    if (!trimmed || trimmed === folder.name) return false;
    folder.name = trimmed.slice(0, 64);
    this.#saveToStorage();
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    return true;
  }

  canMoveFolder(folderId: string, nextParentId: string | null): boolean {
    if (!this.#folders.has(folderId)) return false;
    if (nextParentId === null) return true;
    if (!this.#folders.has(nextParentId)) return false;
    const descendants = this.getDescendantFolderIds(folderId);
    return !descendants.has(nextParentId);
  }

  moveFolder(folderId: string, nextParentId: string | null): boolean {
    if (!this.canMoveFolder(folderId, nextParentId)) return false;
    const folder = this.#folders.get(folderId);
    if (!folder || folder.parentId === nextParentId) return false;
    folder.parentId = nextParentId;
    this.#saveToStorage();
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    return true;
  }

  deleteFolder(folderId: string): boolean {
    const target = this.#folders.get(folderId);
    if (!target) return false;

    const fallbackParentId = target.parentId;
    this.#folders.delete(folderId);

    for (const folder of this.#folders.values()) {
      if (folder.parentId === folderId) {
        folder.parentId = fallbackParentId;
      }
    }

    for (const [assetId, assignedFolderId] of this.#assetFolderMap.entries()) {
      if (assignedFolderId === folderId) {
        if (fallbackParentId) {
          this.#assetFolderMap.set(assetId, fallbackParentId);
        } else {
          this.#assetFolderMap.delete(assetId);
        }
      }
    }

    this.#saveToStorage();
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    return true;
  }

  getAssetFolderId(assetId: string): string | null {
    const folderId = this.#assetFolderMap.get(assetId) ?? null;
    if (folderId && !this.#folders.has(folderId)) {
      return null;
    }
    return folderId;
  }

  setAssetFolder(assetId: string, folderId: string | null): boolean {
    if (!assetId) return false;
    const resolvedFolderId = folderId && this.#folders.has(folderId) ? folderId : null;
    const current = this.getAssetFolderId(assetId);
    if (current === resolvedFolderId) return false;

    if (resolvedFolderId === null) {
      this.#assetFolderMap.delete(assetId);
    } else {
      this.#assetFolderMap.set(assetId, resolvedFolderId);
    }
    this.#saveToStorage();
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update', assetId });
    return true;
  }

  removeAssetMapping(assetId: string): void {
    if (!this.#assetFolderMap.has(assetId)) return;
    this.#assetFolderMap.delete(assetId);
    this.#saveToStorage();
  }

  clear(): void {
    this.#folders.clear();
    this.#assetFolderMap.clear();
    this.#saveToStorage();
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
  }

  #loadFromStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(this.#storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedAssetFoldersPayload>;
      if (!parsed || typeof parsed !== 'object') return;

      if (Array.isArray(parsed.folders)) {
        for (let i = 0; i < parsed.folders.length; i += 1) {
          const item = parsed.folders[i];
          if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') continue;
          this.#folders.set(item.id, {
            id: item.id,
            name: normalizeFolderName(item.name),
            parentId: typeof item.parentId === 'string' ? item.parentId : null,
            createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          });
        }
      }

      // Sanitize broken parent references
      for (const folder of this.#folders.values()) {
        if (folder.parentId && (!this.#folders.has(folder.parentId) || folder.parentId === folder.id)) {
          folder.parentId = null;
        }
      }

      if (parsed.assetFolderMap && typeof parsed.assetFolderMap === 'object') {
        const entries = Object.entries(parsed.assetFolderMap);
        for (let i = 0; i < entries.length; i += 1) {
          const [assetId, folderId] = entries[i];
          if (typeof folderId === 'string' && this.#folders.has(folderId)) {
            this.#assetFolderMap.set(assetId, folderId);
          }
        }
      }
    } catch {
      // Ignore malformed storage payload
    }
  }

  #saveToStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const assetFolderMap: Record<string, string> = {};
      for (const [assetId, folderId] of this.#assetFolderMap.entries()) {
        assetFolderMap[assetId] = folderId;
      }
      const payload: PersistedAssetFoldersPayload = {
        version: 1,
        folders: Array.from(this.#folders.values()),
        assetFolderMap,
      };
      localStorage.setItem(this.#storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }
}
