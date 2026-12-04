import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  clonePBRMaterialSnapshot,
  type PBRMaterialSnapshot,
} from '../LookDevTypes';
import {
  cloneMeshRenderState,
  type MeshRenderStateSnapshot,
} from '../PrimitiveTypes';
import { SceneNodeMeta, type NodeEditorFlags } from '../SceneNodeMeta';
import type { EditorCommand } from './EditorCommand';

export interface BatchNodeFlagsItem {
  node: object;
  nodeId: string;
  prevFlags: NodeEditorFlags;
  nextFlags: NodeEditorFlags;
}

export interface BatchNodeFlagsCommandParams {
  items: BatchNodeFlagsItem[];
  nodeMeta: SceneNodeMeta;
  eventBus: EditorEventBus;
  onSyncFlags?: (node: object, flags: NodeEditorFlags) => void;
}

export class BatchNodeFlagsCommand implements EditorCommand {
  name: string = 'BatchNodeFlags';
  #items: BatchNodeFlagsItem[];
  #nodeMeta: SceneNodeMeta;
  #eventBus: EditorEventBus;
  #onSyncFlags?: (node: object, flags: NodeEditorFlags) => void;

  constructor(params: BatchNodeFlagsCommandParams) {
    this.#items = params.items.map((item) => ({
      node: item.node,
      nodeId: item.nodeId,
      prevFlags: { ...item.prevFlags },
      nextFlags: { ...item.nextFlags },
    }));
    this.#nodeMeta = params.nodeMeta;
    this.#eventBus = params.eventBus;
    this.#onSyncFlags = params.onSyncFlags;
  }

  execute(): void {
    this.#applyAll(true);
  }

  undo(): void {
    this.#applyAll(false);
  }

  #applyAll(useNext: boolean): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      const flags = useNext ? item.nextFlags : item.prevFlags;
      this.#nodeMeta.setVisible(item.node, flags.visible);
      this.#nodeMeta.setLocked(item.node, flags.locked);
      this.#onSyncFlags?.(item.node, flags);
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: item.nodeId,
        property: 'flags',
        source: useNext ? 'flags' : 'history',
      });
    }
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'rename',
      targetId: this.#items[0]?.nodeId,
    });
  }
}

export interface BatchMeshRenderStateItem {
  nodeId: string;
  prev: MeshRenderStateSnapshot;
  next: MeshRenderStateSnapshot;
}

export interface BatchMeshRenderStateCommandParams {
  items: BatchMeshRenderStateItem[];
  applyFn: (nodeId: string, state: MeshRenderStateSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class BatchMeshRenderStateCommand implements EditorCommand {
  name: string = 'BatchMeshRenderState';
  mergeKey?: string;
  #items: BatchMeshRenderStateItem[];
  #applyFn: (nodeId: string, state: MeshRenderStateSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: BatchMeshRenderStateCommandParams) {
    this.#items = params.items.map((item) => ({
      nodeId: item.nodeId,
      prev: cloneMeshRenderState(item.prev),
      next: cloneMeshRenderState(item.next),
    }));
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  execute(): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      this.#applyFn(item.nodeId, cloneMeshRenderState(item.next));
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: item.nodeId,
        property: 'meshRenderState',
        source: 'inspector',
      });
    }
  }

  undo(): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      this.#applyFn(item.nodeId, cloneMeshRenderState(item.prev));
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: item.nodeId,
        property: 'meshRenderState',
        source: 'history',
      });
    }
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey || !(next instanceof BatchMeshRenderStateCommand)) return false;
    if (next.mergeKey !== this.mergeKey || next.#items.length !== this.#items.length) return false;
    for (let i = 0; i < this.#items.length; i += 1) {
      if (this.#items[i].nodeId !== next.#items[i].nodeId) return false;
    }
    return true;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof BatchMeshRenderStateCommand)) return;
    for (let i = 0; i < this.#items.length; i += 1) {
      this.#items[i].next = cloneMeshRenderState(next.#items[i].next);
    }
  }
}

export interface BatchMaterialPropertyItem {
  node: object;
  nodeId: string;
  prev: PBRMaterialSnapshot;
  next: PBRMaterialSnapshot;
}

export interface BatchMaterialPropertyCommandParams {
  items: BatchMaterialPropertyItem[];
  applyFn: (node: object, state: PBRMaterialSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
  emitAssetsChanged?: boolean;
}

export class BatchMaterialPropertyCommand implements EditorCommand {
  name: string = 'BatchMaterialProperty';
  mergeKey?: string;
  #items: BatchMaterialPropertyItem[];
  #applyFn: (node: object, state: PBRMaterialSnapshot) => boolean;
  #eventBus: EditorEventBus;
  #emitAssetsChanged: boolean;

  constructor(params: BatchMaterialPropertyCommandParams) {
    this.#items = params.items.map((item) => ({
      node: item.node,
      nodeId: item.nodeId,
      prev: clonePBRMaterialSnapshot(item.prev),
      next: clonePBRMaterialSnapshot(item.next),
    }));
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
    this.#emitAssetsChanged = Boolean(params.emitAssetsChanged);
  }

  execute(): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      this.#applyFn(item.node, clonePBRMaterialSnapshot(item.next));
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: item.nodeId,
        property: 'material',
        source: 'inspector',
      });
    }
    if (this.#emitAssetsChanged) {
      this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    }
  }

  undo(): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      this.#applyFn(item.node, clonePBRMaterialSnapshot(item.prev));
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: item.nodeId,
        property: 'material',
        source: 'history',
      });
    }
    if (this.#emitAssetsChanged) {
      this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, { reason: 'update' });
    }
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey || !(next instanceof BatchMaterialPropertyCommand)) return false;
    if (next.mergeKey !== this.mergeKey || next.#items.length !== this.#items.length) return false;
    for (let i = 0; i < this.#items.length; i += 1) {
      if (this.#items[i].nodeId !== next.#items[i].nodeId) return false;
    }
    return true;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof BatchMaterialPropertyCommand)) return;
    for (let i = 0; i < this.#items.length; i += 1) {
      this.#items[i].next = clonePBRMaterialSnapshot(next.#items[i].next);
    }
    this.#emitAssetsChanged = this.#emitAssetsChanged || next.#emitAssetsChanged;
  }
}
