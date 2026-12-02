export const ASSET_KIND = Object.freeze({
  GEOMETRY: 'geometry',
  MATERIAL: 'material',
  TEXTURE: 'texture',
  GLTF: 'gltf',
  HDR: 'hdr',
} as const);

export type AssetKind = (typeof ASSET_KIND)[keyof typeof ASSET_KIND];

export interface DestroyableAsset {
  destroy?: () => void;
}

export interface RegisterAssetOptions {
  id?: string;
  name?: string;
  initialRefCount?: number;
  keepAliveWhenUnused?: boolean;
  metadata?: Record<string, unknown>;
}

export interface AssetEntry<T extends object = DestroyableAsset> {
  id: string;
  kind: AssetKind;
  name: string;
  resource: T;
  refCount: number;
  keepAliveWhenUnused: boolean;
  metadata?: Record<string, unknown>;
}

export class AssetRegistry {
  #entriesById: Map<string, AssetEntry> = new Map();
  #idByResource: WeakMap<object, string> = new WeakMap();

  register<T extends object>(kind: AssetKind, resource: T, options?: RegisterAssetOptions): string {
    const existingId = this.#idByResource.get(resource);
    if (existingId && this.#entriesById.has(existingId)) {
      return existingId;
    }

    const id = options?.id ?? crypto.randomUUID();
    const entry: AssetEntry<T> = {
      id,
      kind,
      name: options?.name ?? `${kind}-${id.slice(0, 8)}`,
      resource,
      refCount: Math.max(0, options?.initialRefCount ?? 0),
      keepAliveWhenUnused: options?.keepAliveWhenUnused ?? false,
      metadata: options?.metadata ? { ...options.metadata } : undefined,
    };

    this.#entriesById.set(id, entry);
    this.#idByResource.set(resource, id);
    return id;
  }

  get<T extends object = DestroyableAsset>(id: string): AssetEntry<T> | null {
    return (this.#entriesById.get(id) as AssetEntry<T> | undefined) ?? null;
  }

  getIdByResource(resource: object): string | null {
    const id = this.#idByResource.get(resource);
    if (!id || !this.#entriesById.has(id)) return null;
    return id;
  }

  getRefCount(id: string): number {
    return this.#entriesById.get(id)?.refCount ?? 0;
  }

  retain(id: string): number {
    const entry = this.#entriesById.get(id);
    if (!entry) return 0;
    entry.refCount += 1;
    return entry.refCount;
  }

  setRefCount(id: string, count: number): boolean {
    const entry = this.#entriesById.get(id);
    if (!entry) return false;
    const clamped = Math.max(0, Math.trunc(count));
    if (entry.refCount === clamped) return false;
    entry.refCount = clamped;
    return true;
  }

  updateMetadata(id: string, patch: Record<string, unknown>): boolean {
    const entry = this.#entriesById.get(id);
    if (!entry) return false;
    entry.metadata = { ...(entry.metadata ?? {}), ...patch };
    return true;
  }

  findByContentKey(contentKey: string): AssetEntry | null {
    for (const entry of this.#entriesById.values()) {
      if (entry.metadata?.contentKey === contentKey) {
        return entry;
      }
    }
    return null;
  }

  release(id: string): boolean {
    const entry = this.#entriesById.get(id);
    if (!entry) return false;

    if (entry.refCount > 0) {
      entry.refCount -= 1;
    }

    if (entry.refCount === 0 && !entry.keepAliveWhenUnused) {
      this.#destroyEntry(entry);
      return true;
    }

    return false;
  }

  purgeUnusedEntries(): AssetEntry[] {
    const unused: AssetEntry[] = [];
    for (const entry of this.#entriesById.values()) {
      if (entry.refCount === 0) {
        unused.push(entry);
      }
    }

    for (let i = 0; i < unused.length; i += 1) {
      this.#destroyEntry(unused[i]);
    }
    return unused;
  }

  purgeUnused(): number {
    return this.purgeUnusedEntries().length;
  }

  listByKind(kind?: AssetKind): AssetEntry[] {
    const result: AssetEntry[] = [];
    for (const entry of this.#entriesById.values()) {
      if (!kind || entry.kind === kind) {
        result.push(entry);
      }
    }
    return result;
  }

  get size(): number {
    return this.#entriesById.size;
  }

  disposeAll(): void {
    const entries = Array.from(this.#entriesById.values());
    for (let i = 0; i < entries.length; i += 1) {
      this.#destroyEntry(entries[i]);
    }
  }

  #destroyEntry(entry: AssetEntry): void {
    this.#entriesById.delete(entry.id);
    this.#idByResource.delete(entry.resource);
    const destroyable = entry.resource as DestroyableAsset;
    destroyable.destroy?.();
  }
}
