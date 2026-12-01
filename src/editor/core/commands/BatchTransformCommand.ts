import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { EditorCommand } from './EditorCommand';
import { captureTransform, type TransformSnapshot } from './SetTransformCommand';

export interface BatchTransformItem {
  target: TransformSnapshot;
  targetId: string;
  prev: TransformSnapshot;
  next: TransformSnapshot;
}

export interface BatchTransformCommandParams {
  items: BatchTransformItem[];
  eventBus: EditorEventBus;
  mergeKey?: string;
  source?: string;
}

function applyTransform(target: TransformSnapshot, state: TransformSnapshot): void {
  target.x = state.x;
  target.y = state.y;
  target.z = state.z;
  target.rotationX = state.rotationX;
  target.rotationY = state.rotationY;
  target.rotationZ = state.rotationZ;
  target.scaleX = state.scaleX;
  target.scaleY = state.scaleY;
  target.scaleZ = state.scaleZ;
}

export class BatchTransformCommand implements EditorCommand {
  name: string = 'BatchTransform';
  mergeKey?: string;
  #items: BatchTransformItem[];
  #eventBus: EditorEventBus;
  #source?: string;

  constructor(params: BatchTransformCommandParams) {
    this.#items = params.items.map((item) => ({
      target: item.target,
      targetId: item.targetId,
      prev: captureTransform(item.prev),
      next: captureTransform(item.next),
    }));
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
    this.#source = params.source;
  }

  get itemCount(): number {
    return this.#items.length;
  }

  get targetIds(): string[] {
    return this.#items.map((item) => item.targetId);
  }

  getNextSnapshots(): TransformSnapshot[] {
    return this.#items.map((item) => captureTransform(item.next));
  }

  execute(): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      applyTransform(item.target, item.next);
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: item.targetId,
        property: 'transform',
        source: this.#source,
      });
    }
  }

  undo(): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      applyTransform(item.target, item.prev);
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: item.targetId,
        property: 'transform',
        source: 'history',
      });
    }
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof BatchTransformCommand)) return false;
    if (next.mergeKey !== this.mergeKey) return false;
    if (next.itemCount !== this.#items.length) return false;
    const nextIds = next.targetIds;
    for (let i = 0; i < this.#items.length; i += 1) {
      if (this.#items[i].targetId !== nextIds[i]) return false;
    }
    return true;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof BatchTransformCommand)) return;
    const nextSnapshots = next.getNextSnapshots();
    for (let i = 0; i < this.#items.length; i += 1) {
      this.#items[i].next = nextSnapshots[i];
    }
  }
}
