import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneTransform2DSnapshot,
  type Transform2DSnapshot,
} from '../UI2DTypes';
import type { EditorCommand } from './EditorCommand';

export interface BatchTransform2DItem {
  node: object;
  nodeId: string;
  prev: Transform2DSnapshot;
  next: Transform2DSnapshot;
}

export interface BatchTransform2DCommandParams {
  items: BatchTransform2DItem[];
  applyFn: (node: object, state: Transform2DSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class BatchTransform2DCommand implements EditorCommand {
  name: string = 'BatchTransform2D';
  mergeKey?: string;
  #items: BatchTransform2DItem[];
  #applyFn: (node: object, state: Transform2DSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: BatchTransform2DCommandParams) {
    this.#items = params.items.map((item) => ({
      node: item.node,
      nodeId: item.nodeId,
      prev: cloneTransform2DSnapshot(item.prev),
      next: cloneTransform2DSnapshot(item.next),
    }));
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get itemCount(): number {
    return this.#items.length;
  }

  getItemNodeIds(): string[] {
    return this.#items.map((item) => item.nodeId);
  }

  getNextStates(): Transform2DSnapshot[] {
    return this.#items.map((item) => cloneTransform2DSnapshot(item.next));
  }

  execute(): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      this.#applyFn(item.node, cloneTransform2DSnapshot(item.next));
    }
    this.#emit('inspector');
  }

  undo(): void {
    for (let i = this.#items.length - 1; i >= 0; i -= 1) {
      const item = this.#items[i];
      this.#applyFn(item.node, cloneTransform2DSnapshot(item.prev));
    }
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof BatchTransform2DCommand)) return false;
    if (next.mergeKey !== this.mergeKey) return false;
    if (next.itemCount !== this.#items.length) return false;
    const nextIds = next.getItemNodeIds();
    for (let i = 0; i < this.#items.length; i += 1) {
      if (this.#items[i].nodeId !== nextIds[i]) return false;
    }
    return true;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof BatchTransform2DCommand)) return;
    const nextStates = next.getNextStates();
    for (let i = 0; i < this.#items.length; i += 1) {
      this.#items[i].next = nextStates[i];
    }
  }

  #emit(source: string): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: this.#items[i].nodeId,
        property: 'transform2d',
        source,
      });
    }
  }
}
