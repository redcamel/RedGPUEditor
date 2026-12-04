export interface VisibleNodeLike {
  visible?: boolean;
}

export interface NodeEditorFlags {
  visible: boolean;
  locked: boolean;
  scaleLocked?: boolean;
}

export class SceneNodeMeta {
  #lockedSet: WeakSet<object> = new WeakSet();
  #scaleLockedSet: WeakSet<object> = new WeakSet();
  #visibleMap: WeakMap<object, boolean> = new WeakMap();

  isLocked(node: object): boolean {
    return this.#lockedSet.has(node);
  }

  setLocked(node: object, locked: boolean): void {
    if (locked) {
      this.#lockedSet.add(node);
    } else {
      this.#lockedSet.delete(node);
    }
  }

  isScaleLocked(node: object): boolean {
    return this.#scaleLockedSet.has(node);
  }

  setScaleLocked(node: object, locked: boolean): void {
    if (locked) {
      this.#scaleLockedSet.add(node);
    } else {
      this.#scaleLockedSet.delete(node);
    }
  }

  isVisible(node: object): boolean {
    const tracked = this.#visibleMap.get(node);
    if (tracked !== undefined) return tracked;
    const candidate = node as VisibleNodeLike;
    return candidate.visible ?? true;
  }

  setVisible(node: object, visible: boolean): void {
    this.#visibleMap.set(node, visible);
    const candidate = node as VisibleNodeLike;
    if ('visible' in candidate || candidate.visible !== undefined) {
      candidate.visible = visible;
    }
  }

  getFlags(node: object): NodeEditorFlags {
    return {
      visible: this.isVisible(node),
      locked: this.isLocked(node),
      scaleLocked: this.isScaleLocked(node),
    };
  }
}
