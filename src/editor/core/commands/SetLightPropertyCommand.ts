import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import { cloneLightSnapshot, type LightSnapshot } from '../LookDevTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetLightPropertyCommandParams {
  node: object;
  nodeId: string;
  prev: LightSnapshot;
  next: LightSnapshot;
  applyFn: (node: object, state: LightSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetLightPropertyCommand implements EditorCommand {
  name: string = 'SetLightProperty';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prev: LightSnapshot;
  #next: LightSnapshot;
  #applyFn: (node: object, state: LightSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetLightPropertyCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = cloneLightSnapshot(params.prev);
    this.#next = cloneLightSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextState(): LightSnapshot {
    return cloneLightSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(this.#node, cloneLightSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, cloneLightSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetLightPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetLightPropertyCommand)) return;
    this.#next = next.nextState;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'light',
      source,
    });
  }
}
