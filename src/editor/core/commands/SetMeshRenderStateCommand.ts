import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import { cloneMeshRenderState, type MeshRenderStateSnapshot } from '../PrimitiveTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetMeshRenderStateCommandParams {
  nodeId: string;
  prev: MeshRenderStateSnapshot;
  next: MeshRenderStateSnapshot;
  applyFn: (nodeId: string, state: MeshRenderStateSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetMeshRenderStateCommand implements EditorCommand {
  name: string = 'SetMeshRenderState';
  mergeKey?: string;

  #nodeId: string;
  #prev: MeshRenderStateSnapshot;
  #next: MeshRenderStateSnapshot;
  #applyFn: (nodeId: string, state: MeshRenderStateSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetMeshRenderStateCommandParams) {
    this.#nodeId = params.nodeId;
    this.#prev = cloneMeshRenderState(params.prev);
    this.#next = cloneMeshRenderState(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  execute(): void {
    this.#applyFn(this.#nodeId, cloneMeshRenderState(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#nodeId, cloneMeshRenderState(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!(next instanceof SetMeshRenderStateCommand)) return false;
    if (!this.mergeKey || !next.mergeKey) return false;
    return this.mergeKey === next.mergeKey && this.#nodeId === next.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetMeshRenderStateCommand)) return;
    this.#next = cloneMeshRenderState(next.#next);
    this.#applyFn(this.#nodeId, cloneMeshRenderState(this.#next));
    this.#emit('inspector');
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'meshRenderState',
      source,
    });
  }
}
