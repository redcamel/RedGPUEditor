import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneSprite2DSnapshot,
  cloneTransform2DSnapshot,
  type Sprite2DSnapshot,
  type Transform2DSnapshot,
} from '../UI2DTypes';
import type { EditorCommand } from './EditorCommand';

export interface ResizeSprite2DCommandParams {
  node: object;
  nodeId: string;
  prevTransform: Transform2DSnapshot;
  nextTransform: Transform2DSnapshot;
  prevSprite: Sprite2DSnapshot;
  nextSprite: Sprite2DSnapshot;
  applyTransformFn: (node: object, state: Transform2DSnapshot) => boolean;
  applySpriteFn: (node: object, state: Sprite2DSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

/**
 * Atomic Undo/Redo command for opposite-edge Sprite2D handle resize,
 * updating both Transform2D (offsetX/offsetY) and Sprite2D (width/height) in a single history step.
 */
export class ResizeSprite2DCommand implements EditorCommand {
  name: string = 'ResizeSprite2D';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prevTransform: Transform2DSnapshot;
  #nextTransform: Transform2DSnapshot;
  #prevSprite: Sprite2DSnapshot;
  #nextSprite: Sprite2DSnapshot;
  #applyTransformFn: (node: object, state: Transform2DSnapshot) => boolean;
  #applySpriteFn: (node: object, state: Sprite2DSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: ResizeSprite2DCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prevTransform = cloneTransform2DSnapshot(params.prevTransform);
    this.#nextTransform = cloneTransform2DSnapshot(params.nextTransform);
    this.#prevSprite = cloneSprite2DSnapshot(params.prevSprite);
    this.#nextSprite = cloneSprite2DSnapshot(params.nextSprite);
    this.#applyTransformFn = params.applyTransformFn;
    this.#applySpriteFn = params.applySpriteFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextTransform(): Transform2DSnapshot {
    return cloneTransform2DSnapshot(this.#nextTransform);
  }

  get nextSprite(): Sprite2DSnapshot {
    return cloneSprite2DSnapshot(this.#nextSprite);
  }

  execute(): void {
    this.#applySpriteFn(this.#node, cloneSprite2DSnapshot(this.#nextSprite));
    this.#applyTransformFn(this.#node, cloneTransform2DSnapshot(this.#nextTransform));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applySpriteFn(this.#node, cloneSprite2DSnapshot(this.#prevSprite));
    this.#applyTransformFn(this.#node, cloneTransform2DSnapshot(this.#prevTransform));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof ResizeSprite2DCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof ResizeSprite2DCommand)) return;
    this.#nextTransform = next.nextTransform;
    this.#nextSprite = next.nextSprite;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'transform2d',
      source,
    });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'sprite2d',
      source,
    });
  }
}
