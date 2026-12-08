import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneTransform2DSnapshot,
  type Transform2DSnapshot,
} from '../UI2DTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetTransform2DCommandParams {
  node: object;
  nodeId: string;
  prev: Transform2DSnapshot;
  next: Transform2DSnapshot;
  applyFn: (node: object, state: Transform2DSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetTransform2DCommand implements EditorCommand {
  name: string = 'SetTransform2D';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prev: Transform2DSnapshot;
  #next: Transform2DSnapshot;
  #applyFn: (node: object, state: Transform2DSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetTransform2DCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = cloneTransform2DSnapshot(params.prev);
    this.#next = cloneTransform2DSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextState(): Transform2DSnapshot {
    return cloneTransform2DSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#node, cloneTransform2DSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, cloneTransform2DSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetTransform2DCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (next instanceof SetTransform2DCommand) {
      this.#next = next.nextState;
    }
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'transform2d',
      source,
    });
  }
}
