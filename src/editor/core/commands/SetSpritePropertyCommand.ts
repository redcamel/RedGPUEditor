import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
} from '../RuntimeSimulationTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetSprite3DPropertyCommandParams {
  node: object;
  nodeId: string;
  prev: Sprite3DSnapshot;
  next: Sprite3DSnapshot;
  applyFn: (node: object, state: Sprite3DSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetSprite3DPropertyCommand implements EditorCommand {
  name: string = 'SetSprite3DProperty';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prev: Sprite3DSnapshot;
  #next: Sprite3DSnapshot;
  #applyFn: (node: object, state: Sprite3DSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetSprite3DPropertyCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = cloneSprite3DSnapshot(params.prev);
    this.#next = cloneSprite3DSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextState(): Sprite3DSnapshot {
    return cloneSprite3DSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#node, cloneSprite3DSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, cloneSprite3DSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetSprite3DPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetSprite3DPropertyCommand)) return;
    this.#next = next.nextState;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'sprite',
      source,
    });
  }
}

export interface SetSpriteSheet3DPropertyCommandParams {
  node: object;
  nodeId: string;
  prev: SpriteSheet3DSnapshot;
  next: SpriteSheet3DSnapshot;
  applyFn: (node: object, state: SpriteSheet3DSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetSpriteSheet3DPropertyCommand implements EditorCommand {
  name: string = 'SetSpriteSheet3DProperty';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prev: SpriteSheet3DSnapshot;
  #next: SpriteSheet3DSnapshot;
  #applyFn: (node: object, state: SpriteSheet3DSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetSpriteSheet3DPropertyCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = cloneSpriteSheet3DSnapshot(params.prev);
    this.#next = cloneSpriteSheet3DSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextState(): SpriteSheet3DSnapshot {
    return cloneSpriteSheet3DSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#node, cloneSpriteSheet3DSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, cloneSpriteSheet3DSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetSpriteSheet3DPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetSpriteSheet3DPropertyCommand)) return;
    this.#next = next.nextState;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'spriteSheet',
      source,
    });
  }
}
