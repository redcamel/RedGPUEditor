import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { EditorCommand } from './EditorCommand';

export interface MeshShadowSnapshot {
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface SetMeshShadowCommandParams {
  node: object;
  nodeId: string;
  prev: MeshShadowSnapshot;
  next: MeshShadowSnapshot;
  applyFn: (node: object, state: MeshShadowSnapshot) => boolean;
  eventBus: EditorEventBus;
}

export class SetMeshShadowCommand implements EditorCommand {
  name: string = 'SetMeshShadow';
  #node: object;
  #nodeId: string;
  #prev: MeshShadowSnapshot;
  #next: MeshShadowSnapshot;
  #applyFn: (node: object, state: MeshShadowSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetMeshShadowCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = { ...params.prev };
    this.#next = { ...params.next };
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
  }

  execute(): void {
    this.#applyFn(this.#node, { ...this.#next });
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, { ...this.#prev });
    this.#emit('history');
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'shadow',
      source,
    });
  }
}
