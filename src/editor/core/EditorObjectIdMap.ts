export class EditorObjectIdMap {
  #objectToId: WeakMap<object, string> = new WeakMap();
  #idToObject: Map<string, object> = new Map();

  register(target: object, customId?: string): string {
    const existing = this.#objectToId.get(target);
    if (existing) {
      return existing;
    }

    const id = customId ?? crypto.randomUUID();
    const previousTarget = this.#idToObject.get(id);
    if (previousTarget && previousTarget !== target) {
      this.#objectToId.delete(previousTarget);
    }

    this.#objectToId.set(target, id);
    this.#idToObject.set(id, target);
    return id;
  }

  getId(target: object): string | null {
    return this.#objectToId.get(target) ?? null;
  }

  getObject<T extends object = object>(id: string): T | null {
    return (this.#idToObject.get(id) as T | undefined) ?? null;
  }

  unregisterById(id: string): boolean {
    const target = this.#idToObject.get(id);
    if (!target) return false;
    this.#idToObject.delete(id);
    this.#objectToId.delete(target);
    return true;
  }

  unregisterObject(target: object): boolean {
    const id = this.#objectToId.get(target);
    if (!id) return false;
    this.#objectToId.delete(target);
    this.#idToObject.delete(id);
    return true;
  }

  get size(): number {
    return this.#idToObject.size;
  }

  values(): IterableIterator<object> {
    return this.#idToObject.values();
  }

  clear(): void {
    for (const target of this.#idToObject.values()) {
      this.#objectToId.delete(target);
    }
    this.#idToObject.clear();
  }
}
