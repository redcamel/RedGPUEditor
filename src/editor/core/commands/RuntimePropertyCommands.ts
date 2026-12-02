import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { EditorCommand } from './EditorCommand';

export interface SetNodeComponentCommandParams<T> {
  name: string;
  property: string;
  node: object;
  nodeId: string;
  prev: T;
  next: T;
  cloneFn: (src: T) => T;
  applyFn: (node: object, state: T) => boolean | void;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetNodeComponentCommand<T> implements EditorCommand {
  name: string;
  mergeKey?: string;
  #property: string;
  #node: object;
  #nodeId: string;
  #prev: T;
  #next: T;
  #cloneFn: (src: T) => T;
  #applyFn: (node: object, state: T) => boolean | void;
  #eventBus: EditorEventBus;

  constructor(params: SetNodeComponentCommandParams<T>) {
    this.name = params.name;
    this.mergeKey = params.mergeKey;
    this.#property = params.property;
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#cloneFn = params.cloneFn;
    this.#prev = params.cloneFn(params.prev);
    this.#next = params.cloneFn(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get property(): string {
    return this.#property;
  }

  get nextState(): T {
    return this.#cloneFn(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#node, this.#cloneFn(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, this.#cloneFn(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetNodeComponentCommand)) return false;
    return (
      next.mergeKey === this.mergeKey &&
      next.nodeId === this.#nodeId &&
      next.property === this.#property
    );
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetNodeComponentCommand)) return;
    this.#next = this.#cloneFn(next.nextState as T);
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: this.#property,
      source,
    });
  }
}

export interface SetSceneSimulationCommandParams<T> {
  name: string;
  property: string;
  sceneId: string;
  prev: T;
  next: T;
  cloneFn: (src: T) => T;
  applyFn: (state: T) => boolean | void;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetSceneSimulationCommand<T> implements EditorCommand {
  name: string;
  mergeKey?: string;
  #property: string;
  #sceneId: string;
  #prev: T;
  #next: T;
  #cloneFn: (src: T) => T;
  #applyFn: (state: T) => boolean | void;
  #eventBus: EditorEventBus;

  constructor(params: SetSceneSimulationCommandParams<T>) {
    this.name = params.name;
    this.mergeKey = params.mergeKey;
    this.#property = params.property;
    this.#sceneId = params.sceneId;
    this.#cloneFn = params.cloneFn;
    this.#prev = params.cloneFn(params.prev);
    this.#next = params.cloneFn(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
  }

  get sceneId(): string {
    return this.#sceneId;
  }

  get property(): string {
    return this.#property;
  }

  get nextState(): T {
    return this.#cloneFn(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#cloneFn(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#cloneFn(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetSceneSimulationCommand)) return false;
    return (
      next.mergeKey === this.mergeKey &&
      next.sceneId === this.#sceneId &&
      next.property === this.#property
    );
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetSceneSimulationCommand)) return;
    this.#next = this.#cloneFn(next.nextState as T);
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#sceneId });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#sceneId,
      property: this.#property,
      source,
    });
  }
}
