import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  clonePBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../LookDevTypes';
import type { EditorCommand } from './EditorCommand';

export interface AssignSharedMaterialItem {
  node: object;
  nodeId: string;
  prevSharedMaterialId: string | null;
  prevPbrState: PBRMaterialSnapshot;
  nextSharedMaterialId: string | null;
  nextPbrState: PBRMaterialSnapshot;
}

export interface AssignSharedMaterialCommandParams {
  items: AssignSharedMaterialItem[];
  applyBinding: (
    node: object,
    sharedMaterialId: string | null,
    pbrState: PBRMaterialSnapshot
  ) => boolean;
  syncAssetUsage: () => void;
  eventBus: EditorEventBus;
}

export class AssignSharedMaterialCommand implements EditorCommand {
  name: string = 'AssignSharedMaterial';
  #items: AssignSharedMaterialItem[];
  #applyBinding: (
    node: object,
    sharedMaterialId: string | null,
    pbrState: PBRMaterialSnapshot
  ) => boolean;
  #syncAssetUsage: () => void;
  #eventBus: EditorEventBus;

  constructor(params: AssignSharedMaterialCommandParams) {
    this.#items = params.items.map((item) => ({
      node: item.node,
      nodeId: item.nodeId,
      prevSharedMaterialId: item.prevSharedMaterialId,
      prevPbrState: clonePBRMaterialSnapshot(item.prevPbrState),
      nextSharedMaterialId: item.nextSharedMaterialId,
      nextPbrState: clonePBRMaterialSnapshot(item.nextPbrState),
    }));
    this.#applyBinding = params.applyBinding;
    this.#syncAssetUsage = params.syncAssetUsage;
    this.#eventBus = params.eventBus;
  }

  execute(): void {
    this.#applyAll(true);
  }

  undo(): void {
    this.#applyAll(false);
  }

  #applyAll(useNext: boolean): void {
    const source = useNext ? 'inspector' : 'history';
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      const sharedId = useNext ? item.nextSharedMaterialId : item.prevSharedMaterialId;
      const pbr = useNext ? item.nextPbrState : item.prevPbrState;
      this.#applyBinding(item.node, sharedId, clonePBRMaterialSnapshot(pbr));
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: item.nodeId,
        property: 'material',
        source,
      });
    }
    this.#syncAssetUsage();
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
  }
}

export interface SetSharedMaterialPropertyCommandParams {
  sharedMaterialId: string;
  prev: PBRMaterialSnapshot;
  next: PBRMaterialSnapshot;
  applySharedState: (sharedMaterialId: string, state: PBRMaterialSnapshot) => string[];
  syncAssetUsage?: () => void;
  eventBus: EditorEventBus;
  mergeKey?: string;
  emitAssetsChanged?: boolean;
}

export class SetSharedMaterialPropertyCommand implements EditorCommand {
  name: string = 'SetSharedMaterialProperty';
  mergeKey?: string;
  #sharedMaterialId: string;
  #prev: PBRMaterialSnapshot;
  #next: PBRMaterialSnapshot;
  #applySharedState: (sharedMaterialId: string, state: PBRMaterialSnapshot) => string[];
  #syncAssetUsage?: () => void;
  #eventBus: EditorEventBus;
  #emitAssetsChanged: boolean;

  constructor(params: SetSharedMaterialPropertyCommandParams) {
    this.#sharedMaterialId = params.sharedMaterialId;
    this.#prev = Object.isFrozen(params.prev)
      ? params.prev
      : Object.freeze(clonePBRMaterialSnapshot(params.prev));
    this.#next = Object.isFrozen(params.next)
      ? params.next
      : Object.freeze(clonePBRMaterialSnapshot(params.next));
    this.#applySharedState = params.applySharedState;
    this.#syncAssetUsage = params.syncAssetUsage;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
    this.#emitAssetsChanged = Boolean(params.emitAssetsChanged);
  }

  execute(): void {
    const affectedIds = this.#applySharedState(this.#sharedMaterialId, this.#next);
    if (this.#emitAssetsChanged) {
      this.#syncAssetUsage?.();
    }
    this.#emit(affectedIds, 'inspector');
  }

  undo(): void {
    const affectedIds = this.#applySharedState(this.#sharedMaterialId, this.#prev);
    if (this.#emitAssetsChanged) {
      this.#syncAssetUsage?.();
    }
    this.#emit(affectedIds, 'history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey || !(next instanceof SetSharedMaterialPropertyCommand)) return false;
    return (
      next.mergeKey === this.mergeKey && next.#sharedMaterialId === this.#sharedMaterialId
    );
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetSharedMaterialPropertyCommand)) return;
    this.#next = next.#next;
    this.#emitAssetsChanged = this.#emitAssetsChanged || next.#emitAssetsChanged;
  }

  #emit(affectedIds: string[], source: string): void {
    for (let i = 0; i < affectedIds.length; i += 1) {
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: affectedIds[i],
        property: 'material',
        source,
      });
    }
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#sharedMaterialId,
      property: 'sharedMaterial',
      source,
    });
    if (this.#emitAssetsChanged) {
      this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    }
  }
}
