import type * as RedGPU from 'redgpu';
import { AssetRegistry } from './core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from './core/EditorEventBus';
import { EditorObjectIdMap } from './core/EditorObjectIdMap';
import { EditorState, GIZMO_MODE } from './core/EditorState';
import { HistoryManager } from './core/HistoryManager';
import { KeymapManager } from './core/KeymapManager';
import { NODE_KIND, type NodeKind, type PrimitiveKind } from './core/PrimitiveTypes';
import { SceneNodeMeta } from './core/SceneNodeMeta';
import { AddObjectCommand, type SceneContainerLike } from './core/commands/AddObjectCommand';
import {
  BatchTransformCommand,
  type BatchTransformItem,
} from './core/commands/BatchTransformCommand';
import {
  DuplicateObjectCommand,
  type DuplicateObjectItem,
} from './core/commands/DuplicateObjectCommand';
import { RemoveObjectCommand } from './core/commands/RemoveObjectCommand';
import { RenameObjectCommand } from './core/commands/RenameObjectCommand';
import {
  DROP_PLACEMENT,
  ReparentCommand,
  canReparent,
  type DropPlacement,
  type HierarchyNodeLike,
} from './core/commands/ReparentCommand';
import { SetNodeFlagsCommand } from './core/commands/SetNodeFlagsCommand';
import {
  SetTransformCommand,
  captureTransform,
  type TransformSnapshot,
} from './core/commands/SetTransformCommand';
import { AutoSaveStore } from './serialization/AutoSaveStore';
import { deserializeScene } from './serialization/SceneDeserializer';
import {
  serializeScene,
  type SerializableNodeLike,
} from './serialization/SceneSerializer';
import { ViewportBridge } from './viewport/ViewportBridge';

const AUTOSAVE_DEBOUNCE_MS = 1500;

export class EditorApp {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #history: HistoryManager;
  #keymap: KeymapManager;
  #idMap: EditorObjectIdMap;
  #assetRegistry: AssetRegistry;
  #nodeMeta: SceneNodeMeta;
  #autoSaveStore: AutoSaveStore;
  #viewport: ViewportBridge;

  #autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  #lastSavedAt: number | null = null;
  #suppressAutoSave: boolean = false;
  #eventUnsubscribers: Array<() => void> = [];

  constructor() {
    this.#eventBus = new EditorEventBus();
    this.#state = new EditorState(this.#eventBus);
    this.#history = new HistoryManager(this.#eventBus);
    this.#keymap = new KeymapManager();
    this.#idMap = new EditorObjectIdMap();
    this.#assetRegistry = new AssetRegistry();
    this.#nodeMeta = new SceneNodeMeta();
    this.#autoSaveStore = new AutoSaveStore();
    this.#viewport = new ViewportBridge(
      this.#eventBus,
      this.#state,
      this.#idMap,
      this.#assetRegistry,
      this.#nodeMeta
    );
    this.#viewport.setBatchTransformHandler((items, mergeKey) => {
      this.applyBatchTransform(items, mergeKey, 'gizmo');
    });

    this.#registerDefaultKeymaps();
    this.#bindAutoSaveListeners();
  }

  get eventBus(): EditorEventBus {
    return this.#eventBus;
  }

  get state(): EditorState {
    return this.#state;
  }

  get history(): HistoryManager {
    return this.#history;
  }

  get keymap(): KeymapManager {
    return this.#keymap;
  }

  get idMap(): EditorObjectIdMap {
    return this.#idMap;
  }

  get assetRegistry(): AssetRegistry {
    return this.#assetRegistry;
  }

  get nodeMeta(): SceneNodeMeta {
    return this.#nodeMeta;
  }

  get autoSaveStore(): AutoSaveStore {
    return this.#autoSaveStore;
  }

  get lastSavedAt(): number | null {
    return this.#lastSavedAt;
  }

  get viewport(): ViewportBridge {
    return this.#viewport;
  }

  addNode(kind: NodeKind): string | null {
    const scene = this.#viewport.scene;
    if (!scene) return null;

    const created = this.#viewport.createSceneNode(kind);
    if (!created) return null;

    const offset = (this.#viewport.getUserSceneChildren().length % 5) * 1.6 - 3.2;
    created.node.x = offset;
    if (
      kind === NODE_KIND.POINT_LIGHT ||
      kind === NODE_KIND.SPOT_LIGHT ||
      kind === NODE_KIND.DIRECTIONAL_LIGHT
    ) {
      created.node.y = 3.0;
    } else if (kind === NODE_KIND.CAMERA) {
      created.node.y = 1.6;
      created.node.z = 3.0;
    } else if (kind === NODE_KIND.PLANE || kind === NODE_KIND.GROUP) {
      created.node.y = 0;
    } else {
      created.node.y = 0.5;
    }

    this.#history.execute(
      new AddObjectCommand({
        parent: scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>,
        object: created.node,
        objectId: created.id,
        eventBus: this.#eventBus,
        onAttach: (node) => {
          this.#viewport.attachLightsForSubtree(node);
        },
        onDetach: (node) => {
          this.#viewport.detachLightsForSubtree(node);
        },
        onPermanentDiscard: (mesh, id) => {
          this.#viewport.releaseMeshAssets(mesh);
          this.#unregisterSubtreeIds(mesh, id);
        },
      })
    );

    this.#state.setSelection([created.id]);
    return created.id;
  }

  addPrimitive(kind: PrimitiveKind): string | null {
    return this.addNode(kind);
  }

  removeObjectById(id: string): boolean {
    const scene = this.#viewport.scene;
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!scene || !node) return false;
    if (this.#nodeMeta.isLocked(node)) return false;

    const parent =
      this.#viewport.findParentContainer(node) ??
      (scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);

    this.#history.execute(
      new RemoveObjectCommand({
        parent,
        object: node,
        objectId: id,
        eventBus: this.#eventBus,
        onAttach: (attached) => {
          this.#viewport.attachLightsForSubtree(attached);
        },
        onDetach: (detached) => {
          this.#viewport.detachLightsForSubtree(detached);
        },
        onPermanentRemove: (removedMesh, removedId) => {
          this.#viewport.releaseMeshAssets(removedMesh);
          this.#unregisterSubtreeIds(removedMesh, removedId);
        },
      })
    );

    if (this.#state.isSelected(id)) {
      this.#state.setSelection(this.#state.selectedIds.filter((selectedId) => selectedId !== id));
    }
    return true;
  }

  removeSelectedObjects(): void {
    const selected = [...this.#state.selectedIds];
    for (let i = 0; i < selected.length; i += 1) {
      this.removeObjectById(selected[i]);
    }
  }

  reparentObject(
    nodeId: string,
    targetParentId: string | null,
    keepWorldTransform: boolean = true,
    insertIndex?: number
  ): boolean {
    const scene = this.#viewport.scene;
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!scene || !node) return false;
    if (this.#nodeMeta.isLocked(node)) return false;

    const prevParent = this.#viewport.findParentContainer(node);
    if (!prevParent) return false;

    const nextParentObj = targetParentId
      ? this.#idMap.getObject<RedGPU.Display.Mesh>(targetParentId)
      : scene;
    if (!nextParentObj) return false;

    const nextParent = nextParentObj as unknown as SceneContainerLike<HierarchyNodeLike>;
    const hierarchyNode = node as unknown as HierarchyNodeLike;
    const prevIndex = prevParent.children.indexOf(node);

    if ((prevParent as unknown) === (nextParent as unknown)) {
      if (typeof insertIndex !== 'number') return false;
      const maxIndex = Math.max(0, prevParent.children.length - 1);
      const rawAdjusted = prevIndex < insertIndex ? insertIndex - 1 : insertIndex;
      const adjustedIndex = Math.max(0, Math.min(Math.trunc(rawAdjusted), maxIndex));
      if (adjustedIndex === prevIndex) return false;

      this.#history.execute(
        new ReparentCommand({
          node: hierarchyNode,
          nodeId,
          prevParent: prevParent as unknown as SceneContainerLike<HierarchyNodeLike>,
          nextParent,
          nextIndex: adjustedIndex,
          eventBus: this.#eventBus,
          keepWorldTransform: false,
          getWorldPosition: (container) => this.#resolveWorldPosition(container),
        })
      );
      return true;
    }

    if (!canReparent(hierarchyNode, nextParent)) return false;

    const finalIndex =
      typeof insertIndex === 'number'
        ? Math.max(0, Math.min(Math.trunc(insertIndex), nextParent.children.length))
        : undefined;

    this.#history.execute(
      new ReparentCommand({
        node: hierarchyNode,
        nodeId,
        prevParent: prevParent as unknown as SceneContainerLike<HierarchyNodeLike>,
        nextParent,
        nextIndex: finalIndex,
        eventBus: this.#eventBus,
        keepWorldTransform,
        getWorldPosition: (container) => this.#resolveWorldPosition(container),
      })
    );
    return true;
  }

  canDropRelative(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement
  ): boolean {
    return this.#resolveDropTarget(sourceId, targetId, placement) !== null;
  }

  reparentRelative(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement,
    keepWorldTransform: boolean = true
  ): boolean {
    const resolved = this.#resolveDropTarget(sourceId, targetId, placement);
    if (!resolved) return false;
    return this.reparentObject(
      sourceId,
      resolved.nextParentId,
      keepWorldTransform,
      resolved.insertIndex
    );
  }

  renameObject(nodeId: string, nextName: string): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#nodeMeta.isLocked(node)) return false;

    const trimmed = nextName.trim();
    const prevName = node.name ?? '';
    if (!trimmed || trimmed === prevName) return false;

    this.#history.execute(
      new RenameObjectCommand({
        target: node,
        targetId: nodeId,
        prevName,
        nextName: trimmed,
        eventBus: this.#eventBus,
      })
    );
    return true;
  }

  duplicateSelectedObjects(): string[] {
    const scene = this.#viewport.scene;
    if (!scene) return [];

    const selected = this.#state.selectedIds;
    const items: DuplicateObjectItem<RedGPU.Display.Mesh>[] = [];
    const newIds: string[] = [];

    for (let i = 0; i < selected.length; i += 1) {
      const source = this.#idMap.getObject<RedGPU.Display.Mesh>(selected[i]);
      if (!source || this.#nodeMeta.isLocked(source)) continue;

      const parent =
        this.#viewport.findParentContainer(source) ??
        (scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);
      const cloned = this.#viewport.cloneSceneNode(source, 0.5);
      if (!cloned) continue;

      items.push({
        parent,
        clone: cloned.node,
        cloneId: cloned.id,
      });
      newIds.push(cloned.id);
    }

    if (items.length === 0) return [];

    this.#history.execute(
      new DuplicateObjectCommand({
        items,
        eventBus: this.#eventBus,
        onAttach: (clone) => {
          this.#viewport.attachLightsForSubtree(clone);
        },
        onDetach: (clone) => {
          this.#viewport.detachLightsForSubtree(clone);
        },
        onPermanentDiscard: (clone, cloneId) => {
          this.#viewport.releaseMeshAssets(clone);
          this.#unregisterSubtreeIds(clone, cloneId);
        },
      })
    );

    this.#state.setSelection(newIds);
    return newIds;
  }

  setNodeVisibility(nodeId: string, visible: boolean): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#nodeMeta.isVisible(node) === visible) return false;

    this.#history.execute(
      new SetNodeFlagsCommand({
        node,
        nodeId,
        nodeMeta: this.#nodeMeta,
        nextFlags: { visible },
        eventBus: this.#eventBus,
        onSyncFlags: (target) => {
          this.#viewport.syncNodeFlags(target);
        },
      })
    );
    return true;
  }

  setNodeLocked(nodeId: string, locked: boolean): boolean {
    const node = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#nodeMeta.isLocked(node) === locked) return false;

    this.#history.execute(
      new SetNodeFlagsCommand({
        node,
        nodeId,
        nodeMeta: this.#nodeMeta,
        nextFlags: { locked },
        eventBus: this.#eventBus,
        onSyncFlags: (target) => {
          this.#viewport.syncNodeFlags(target);
        },
      })
    );
    return true;
  }

  setObjectTransform(
    id: string,
    prev: TransformSnapshot,
    next: TransformSnapshot,
    mergeKey?: string,
    source?: string
  ): boolean {
    const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!mesh) return false;
    if (this.#nodeMeta.isLocked(mesh)) return false;

    this.#history.execute(
      new SetTransformCommand({
        target: mesh as unknown as TransformSnapshot,
        targetId: id,
        prev,
        next,
        eventBus: this.#eventBus,
        mergeKey,
        source,
      })
    );
    return true;
  }

  applyBatchTransform(
    items: BatchTransformItem[],
    mergeKey?: string,
    source?: string
  ): void {
    const unlockedItems = items.filter((item) => !this.#nodeMeta.isLocked(item.target));
    if (unlockedItems.length === 0) return;
    this.#history.execute(
      new BatchTransformCommand({
        items: unlockedItems,
        eventBus: this.#eventBus,
        mergeKey,
        source,
      })
    );
  }

  getObjectTransform(id: string): TransformSnapshot | null {
    const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!mesh) return null;
    return captureTransform(mesh as unknown as TransformSnapshot);
  }

  focusSelectedObjects(): void {
    this.#viewport.focusOnSelection();
  }

  exportSceneJson(): string {
    const children = this.#viewport.getUserSceneChildren() as unknown as SerializableNodeLike[];
    const serialized = serializeScene(children, {
      sceneId: this.#state.sceneId,
      getNodeId: (node) => this.#idMap.register(node),
      getNodeMetadata: (node) => this.#viewport.getNodeMetadata(node),
      getNodeFlags: (node) => this.#nodeMeta.getFlags(node),
    });
    return JSON.stringify(serialized, null, 2);
  }

  importSceneJson(rawJson: string): void {
    const scene = this.#viewport.scene;
    if (!scene) return;

    this.#suppressAutoSave = true;
    try {
      this.#clearUserScene();

      deserializeScene<RedGPU.Display.Mesh>(rawJson, {
        createNode: ({ id, name, nodeKind, visible, locked, transform, primitiveKind, colorHex }) => {
          const resolvedKind: NodeKind = nodeKind ?? primitiveKind ?? NODE_KIND.BOX;
          const created = this.#viewport.createSceneNode(resolvedKind, {
            id,
            name,
            colorHex,
            visible,
            locked,
          });
          if (!created) return null;
          created.node.x = transform.x;
          created.node.y = transform.y;
          created.node.z = transform.z;
          created.node.rotationX = transform.rotationX;
          created.node.rotationY = transform.rotationY;
          created.node.rotationZ = transform.rotationZ;
          created.node.scaleX = transform.scaleX;
          created.node.scaleY = transform.scaleY;
          created.node.scaleZ = transform.scaleZ;
          return created.node;
        },
        attachChild: (parent, child) => {
          if (parent) {
            parent.addChild(child);
          } else {
            scene.addChild(child);
          }
        },
      });

      this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
    } finally {
      this.#suppressAutoSave = false;
    }
  }

  async newScene(): Promise<void> {
    this.#clearAutoSaveTimer();
    this.#suppressAutoSave = true;
    try {
      this.#clearUserScene();
      await this.#autoSaveStore.clear();
      this.#lastSavedAt = null;
      this.#eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: null });
      this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, { reason: 'reset' });
    } finally {
      this.#suppressAutoSave = false;
    }
  }

  async saveAutoSnapshot(): Promise<number | null> {
    if (!this.#viewport.scene) return null;
    this.#clearAutoSaveTimer();
    const json = this.exportSceneJson();
    const record = await this.#autoSaveStore.save(json);
    this.#lastSavedAt = record.savedAt;
    this.#eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: record.savedAt });
    return record.savedAt;
  }

  async restoreAutoSnapshot(): Promise<boolean> {
    if (!this.#viewport.scene) return false;
    try {
      const record = await this.#autoSaveStore.load();
      if (!record) return false;
      this.importSceneJson(record.sceneJson);
      this.#lastSavedAt = record.savedAt;
      this.#eventBus.emit(EDITOR_EVENT.AUTOSAVE_CHANGED, { savedAt: record.savedAt });
      return true;
    } catch {
      return false;
    }
  }

  dispose(): void {
    this.#clearAutoSaveTimer();
    for (let i = 0; i < this.#eventUnsubscribers.length; i += 1) {
      this.#eventUnsubscribers[i]();
    }
    this.#eventUnsubscribers.length = 0;
    this.#keymap.dispose();
    this.#history.clear();
    this.#viewport.unmount();
    this.#assetRegistry.disposeAll();
    this.#idMap.clear();
    this.#eventBus.clear();
  }

  #clearUserScene(): void {
    const scene = this.#viewport.scene;
    if (!scene) return;

    this.#history.clear();
    this.#state.clearSelection();

    const existingChildren = this.#viewport.getUserSceneChildren();
    for (let i = 0; i < existingChildren.length; i += 1) {
      const child = existingChildren[i];
      scene.removeChild(child);
      this.#viewport.releaseMeshAssets(child);
      this.#unregisterSubtreeIds(child);
    }
  }

  #unregisterSubtreeIds(node: object, explicitId?: string): void {
    if (explicitId) {
      this.#idMap.unregisterById(explicitId);
    } else {
      this.#idMap.unregisterObject(node);
    }
    const container = node as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.#unregisterSubtreeIds(container.children[i]);
      }
    }
  }

  #resolveWorldPosition(
    container: SceneContainerLike<HierarchyNodeLike>
  ): { x: number; y: number; z: number } {
    let x = 0;
    let y = 0;
    let z = 0;
    let current: object | null = container;
    let guard = 0;
    const sceneObj = this.#viewport.scene as unknown;

    while (current && current !== sceneObj && guard < 128) {
      const candidate = current as Partial<HierarchyNodeLike>;
      if (typeof candidate.x === 'number') x += candidate.x;
      if (typeof candidate.y === 'number') y += candidate.y;
      if (typeof candidate.z === 'number') z += candidate.z;
      current = this.#viewport.findParentContainer(current);
      guard += 1;
    }

    return { x, y, z };
  }

  #bindAutoSaveListeners(): void {
    const schedule = () => {
      if (this.#suppressAutoSave || !this.#viewport.scene) return;
      this.#clearAutoSaveTimer();
      this.#autoSaveTimer = setTimeout(() => {
        this.#autoSaveTimer = null;
        void this.saveAutoSnapshot();
      }, AUTOSAVE_DEBOUNCE_MS);
    };

    this.#eventUnsubscribers.push(
      this.#eventBus.on(EDITOR_EVENT.HISTORY_CHANGED, schedule),
      this.#eventBus.on(EDITOR_EVENT.HIERARCHY_CHANGED, (payload) => {
        if (payload.reason !== 'reset') {
          schedule();
        }
      })
    );
  }

  #resolveDropTarget(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement
  ): { nextParentId: string | null; insertIndex?: number } | null {
    const scene = this.#viewport.scene;
    const sourceNode = this.#idMap.getObject<RedGPU.Display.Mesh>(sourceId);
    if (!scene || !sourceNode || this.#nodeMeta.isLocked(sourceNode)) return null;

    const prevParent = this.#viewport.findParentContainer(sourceNode);
    if (!prevParent) return null;

    const hierarchySource = sourceNode as unknown as HierarchyNodeLike;
    const sceneContainer = scene as unknown as SceneContainerLike<HierarchyNodeLike>;

    if (targetId === null) {
      if (!canReparent(hierarchySource, sceneContainer)) return null;
      if ((prevParent as unknown) === (scene as unknown)) {
        const prevIndex = prevParent.children.indexOf(sourceNode);
        if (prevIndex >= scene.children.length - 1) return null;
        return { nextParentId: null, insertIndex: scene.children.length };
      }
      return { nextParentId: null, insertIndex: undefined };
    }

    if (sourceId === targetId) return null;
    const targetNode = this.#idMap.getObject<RedGPU.Display.Mesh>(targetId);
    if (!targetNode) return null;

    if (placement === DROP_PLACEMENT.INSIDE) {
      if ((prevParent as unknown) === (targetNode as unknown)) return null;
      if (!canReparent(hierarchySource, targetNode as unknown as SceneContainerLike<HierarchyNodeLike>)) {
        return null;
      }
      return { nextParentId: targetId, insertIndex: undefined };
    }

    const targetParent = this.#viewport.findParentContainer(targetNode);
    if (!targetParent) return null;
    if (!canReparent(hierarchySource, targetParent as unknown as SceneContainerLike<HierarchyNodeLike>)) {
      return null;
    }

    const targetIndex = targetParent.children.indexOf(targetNode);
    if (targetIndex === -1) return null;

    const rawInsertIndex =
      placement === DROP_PLACEMENT.BEFORE ? targetIndex : targetIndex + 1;

    if ((prevParent as unknown) === (targetParent as unknown)) {
      const prevIndex = prevParent.children.indexOf(sourceNode);
      const adjusted = prevIndex < rawInsertIndex ? rawInsertIndex - 1 : rawInsertIndex;
      if (adjusted === prevIndex) return null;
    }

    const isSceneRoot = (targetParent as unknown) === (scene as unknown);
    const nextParentId = isSceneRoot ? null : this.#idMap.getId(targetParent as object);
    if (!isSceneRoot && !nextParentId) return null;

    return { nextParentId, insertIndex: rawInsertIndex };
  }

  #clearAutoSaveTimer(): void {
    if (this.#autoSaveTimer !== null) {
      clearTimeout(this.#autoSaveTimer);
      this.#autoSaveTimer = null;
    }
  }

  #registerDefaultKeymaps(): void {
    this.#keymap.register({
      id: 'undo',
      key: 'z',
      ctrlOrMeta: true,
      handler: () => {
        this.#history.undo();
      },
    });
    this.#keymap.register({
      id: 'redo-shift-z',
      key: 'z',
      ctrlOrMeta: true,
      shift: true,
      handler: () => {
        this.#history.redo();
      },
    });
    this.#keymap.register({
      id: 'duplicate-selected',
      key: 'd',
      ctrlOrMeta: true,
      handler: () => {
        this.duplicateSelectedObjects();
      },
    });
    this.#keymap.register({
      id: 'save-snapshot',
      key: 's',
      ctrlOrMeta: true,
      handler: () => {
        void this.saveAutoSnapshot();
      },
    });
    this.#keymap.register({
      id: 'rename-selected',
      key: 'F2',
      handler: () => {
        const primaryId = this.#state.primarySelectedId;
        if (!primaryId) return;
        const target = this.#idMap.getObject(primaryId);
        if (!target || this.#nodeMeta.isLocked(target)) return;
        this.#eventBus.emit(EDITOR_EVENT.RENAME_REQUESTED, { targetId: primaryId });
      },
    });
    this.#keymap.register({
      id: 'delete-selected',
      key: 'Delete',
      handler: () => {
        this.removeSelectedObjects();
      },
    });
    this.#keymap.register({
      id: 'gizmo-translate',
      key: 'w',
      handler: () => {
        this.#state.setGizmoMode(GIZMO_MODE.TRANSLATE);
      },
    });
    this.#keymap.register({
      id: 'gizmo-rotate',
      key: 'e',
      handler: () => {
        this.#state.setGizmoMode(GIZMO_MODE.ROTATE);
      },
    });
    this.#keymap.register({
      id: 'gizmo-scale',
      key: 'r',
      handler: () => {
        this.#state.setGizmoMode(GIZMO_MODE.SCALE);
      },
    });
    this.#keymap.register({
      id: 'focus-selection',
      key: 'f',
      handler: () => {
        this.focusSelectedObjects();
      },
    });
  }
}
