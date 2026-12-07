import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneTextField3DSnapshot,
  type TextField3DSnapshot,
} from '../RuntimeSimulationTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetTextField3DPropertyCommandParams {
  node: object;
  nodeId: string;
  prev: TextField3DSnapshot;
  next: TextField3DSnapshot;
  applyFn: (node: object, state: TextField3DSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetTextField3DPropertyCommand implements EditorCommand {
  name: string = 'SetTextField3DProperty';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prev: TextField3DSnapshot;
  #next: TextField3DSnapshot;
  #applyFn: (node: object, state: TextField3DSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetTextField3DPropertyCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = cloneTextField3DSnapshot(params.prev);
    this.#next = cloneTextField3DSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextState(): TextField3DSnapshot {
    return cloneTextField3DSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#node, cloneTextField3DSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, cloneTextField3DSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetTextField3DPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetTextField3DPropertyCommand)) return;
    this.#next = next.nextState;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'textField',
      source,
    });
  }
}
