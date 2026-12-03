import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { EditorCommand } from './EditorCommand';

export interface TransformSnapshot {
  x: number;
  y: number;
  z: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

export interface SetTransformCommandParams {
  target: TransformSnapshot;
  targetId: string;
  prev: TransformSnapshot;
  next: TransformSnapshot;
  eventBus: EditorEventBus;
  mergeKey?: string;
  source?: string;
}

function copyTransform(src: TransformSnapshot): TransformSnapshot {
  return {
    x: src.x,
    y: src.y,
    z: src.z,
    rotationX: src.rotationX,
    rotationY: src.rotationY,
    rotationZ: src.rotationZ,
    scaleX: src.scaleX,
    scaleY: src.scaleY,
    scaleZ: src.scaleZ,
  };
}

export function applyTransform(target: TransformSnapshot, state: TransformSnapshot): void {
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

export function captureTransform(target: TransformSnapshot): TransformSnapshot {
  return copyTransform(target);
}

export class SetTransformCommand implements EditorCommand {
  name: string = 'SetTransform';
  mergeKey?: string;
  #target: TransformSnapshot;
  #targetId: string;
  #prev: TransformSnapshot;
  #next: TransformSnapshot;
  #eventBus: EditorEventBus;
  #source?: string;

  constructor(params: SetTransformCommandParams) {
    this.#target = params.target;
    this.#targetId = params.targetId;
    this.#prev = copyTransform(params.prev);
    this.#next = copyTransform(params.next);
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
    this.#source = params.source;
  }

  get targetId(): string {
    return this.#targetId;
  }

  get nextState(): TransformSnapshot {
    return copyTransform(this.#next);
  }

  execute(): void {
    applyTransform(this.#target, this.#next);
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#targetId,
      property: 'transform',
      source: this.#source,
    });
  }

  undo(): void {
    applyTransform(this.#target, this.#prev);
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#targetId,
      property: 'transform',
      source: 'history',
    });
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetTransformCommand)) return false;
    return next.mergeKey === this.mergeKey && next.targetId === this.#targetId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetTransformCommand)) return;
    this.#next = next.nextState;
  }
}
