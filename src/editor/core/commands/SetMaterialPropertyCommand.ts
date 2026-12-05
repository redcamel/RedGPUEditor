import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  clonePBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../LookDevTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetMaterialPropertyCommandParams {
  node: object;
  nodeId: string;
  prev: PBRMaterialSnapshot;
  next: PBRMaterialSnapshot;
  applyFn: (node: object, state: PBRMaterialSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
  emitAssetsChanged?: boolean;
}

export class SetMaterialPropertyCommand implements EditorCommand {
  name: string = 'SetMaterialProperty';
  mergeKey?: string;
  #node: object;
  #nodeId: string;
  #prev: PBRMaterialSnapshot;
  #next: PBRMaterialSnapshot;
  #applyFn: (node: object, state: PBRMaterialSnapshot) => boolean;
  #eventBus: EditorEventBus;
  #emitAssetsChanged: boolean;

  constructor(params: SetMaterialPropertyCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prev = Object.isFrozen(params.prev)
      ? params.prev
      : Object.freeze(clonePBRMaterialSnapshot(params.prev));
    this.#next = Object.isFrozen(params.next)
      ? params.next
      : Object.freeze(clonePBRMaterialSnapshot(params.next));
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
    this.#emitAssetsChanged = Boolean(params.emitAssetsChanged);
  }

  get nodeId(): string {
    return this.#nodeId;
  }

  get nextState(): PBRMaterialSnapshot {
    return this.#next;
  }

  get hasAssetChange(): boolean {
    return this.#emitAssetsChanged;
  }

  execute(): void {
    this.#applyFn(this.#node, this.#next);
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(this.#node, this.#prev);
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetMaterialPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.nodeId === this.#nodeId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetMaterialPropertyCommand)) return;
    this.#next = next.nextState;
    this.#emitAssetsChanged = this.#emitAssetsChanged || next.hasAssetChange;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'material',
      source,
    });
    if (this.#emitAssetsChanged) {
      this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, {
        reason: 'update',
      });
    }
  }
}
