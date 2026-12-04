import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../core/AssetRegistry';
import { NODE_KIND, type NodeKind } from '../core/PrimitiveTypes';
import type { GltfSubnodeOverride } from '../core/RuntimeSimulationTypes';
import { AddObjectCommand, type SceneContainerLike } from '../core/commands/AddObjectCommand';
import {
  BatchNodeFlagsCommand,
  type BatchNodeFlagsItem,
} from '../core/commands/BatchPropertyCommands';
import {
  BatchTransformCommand,
  type BatchTransformItem,
} from '../core/commands/BatchTransformCommand';
import {
  DuplicateObjectCommand,
  type DuplicateObjectItem,
} from '../core/commands/DuplicateObjectCommand';
import {
  GroupSelectionCommand,
  filterTopLevelGroupMembers,
} from '../core/commands/GroupSelectionCommand';
import { RemoveObjectCommand } from '../core/commands/RemoveObjectCommand';
import { RenameObjectCommand } from '../core/commands/RenameObjectCommand';
import {
  DROP_PLACEMENT,
  ReparentCommand,
  canReparent,
  type DropPlacement,
  type HierarchyNodeLike,
} from '../core/commands/ReparentCommand';
import { SetNodeFlagsCommand } from '../core/commands/SetNodeFlagsCommand';
import {
  SetTransformCommand,
  captureTransform,
  type TransformSnapshot,
} from '../core/commands/SetTransformCommand';
import type { ViewportBridge } from '../viewport/ViewportBridge';
import type { EditorControllerContext } from './EditorControllerContext';

export class SceneGraphController {
  #ctx: EditorControllerContext;
  #pendingAltDragBaseline: Map<string, TransformSnapshot> | null = null;
  #stepRepeatDelta: { trackedIds: Set<string>; delta: TransformSnapshot } | null = null;

  constructor(ctx: EditorControllerContext) {
    this.#ctx = ctx;
  }

  handleGizmoDuplicateForDrag(): boolean {
    const clonedIds = this.duplicateSelectedObjects(0, true);
    if (clonedIds.length === 0) return false;
    const baseline = new Map<string, TransformSnapshot>();
    const activeIds = this.#ctx.state.selectedIds;
    for (let i = 0; i < activeIds.length; i += 1) {
      const tf = this.getObjectTransform(activeIds[i]);
      if (tf) baseline.set(activeIds[i], tf);
    }
    this.#pendingAltDragBaseline = baseline.size > 0 ? baseline : null;
    return true;
  }

  clearAltDragBaseline(): void {
    this.#pendingAltDragBaseline = null;
  }

  handleSelectionChanged(selectedIds: string[]): void {
    if (!this.#stepRepeatDelta) return;
    const tracked = this.#stepRepeatDelta.trackedIds;
    if (
      selectedIds.length !== tracked.size ||
      selectedIds.some((id) => !tracked.has(id))
    ) {
      this.#stepRepeatDelta = null;
    }
  }

  applyTransformSnapshot(node: TransformSnapshot, transform: TransformSnapshot): void {
    node.x = transform.x;
    node.y = transform.y;
    node.z = transform.z;
    node.rotationX = transform.rotationX;
    node.rotationY = transform.rotationY;
    node.rotationZ = transform.rotationZ;
    node.scaleX = transform.scaleX;
    node.scaleY = transform.scaleY;
    node.scaleZ = transform.scaleZ;
  }

  addNode(kind: NodeKind, parentId?: string | null): string | null {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return null;

    let parentContainer: SceneContainerLike<RedGPU.Display.Mesh> =
      scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>;
    let attachUnderParent = false;

    if (parentId) {
      const parentNode = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(parentId);
      if (
        !parentNode ||
        this.#ctx.viewport.isGltfInternalSubmesh(parentNode) ||
        this.#ctx.isEffectivelyLocked(parentNode)
      ) {
        return null;
      }
      parentContainer = parentNode as unknown as SceneContainerLike<RedGPU.Display.Mesh>;
      attachUnderParent = true;
    }

    const created = this.#ctx.viewport.createSceneNode(kind);
    if (!created) return null;

    if (attachUnderParent) {
      created.node.x = 0;
      created.node.y = 0;
      created.node.z = 0;
    } else {
      const offset = (this.#ctx.viewport.getUserSceneChildren().length % 5) * 1.6 - 3.2;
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
      } else if (
        kind === NODE_KIND.PLANE ||
        kind === NODE_KIND.GROUP ||
        kind === NODE_KIND.WATER_LAKE
      ) {
        created.node.y = 0;
      } else {
        created.node.y = 0.5;
      }
    }

    this.#ctx.history.execute(
      new AddObjectCommand({
        parent: parentContainer,
        object: created.node,
        objectId: created.id,
        eventBus: this.#ctx.eventBus,
        onAttach: (node) => {
          this.#ctx.viewport.attachLightsForSubtree(node);
          this.#ctx.viewport.syncWaterRegistration(node, true);
          this.#ctx.syncAssetUsage();
        },
        onDetach: (node) => {
          this.#ctx.handleNodeDetached(node);
        },
        onPermanentDiscard: (mesh, id) => {
          this.#ctx.viewport.releaseMeshAssets(mesh);
          this.#ctx.unregisterSubtreeIds(mesh, id);
        },
      })
    );

    this.#ctx.state.setSelection([created.id]);
    return created.id;
  }

  groupSelectedObjects(): string | null {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return null;

    const selectedIds = this.#ctx.state.selectedIds;
    if (selectedIds.length === 0) return null;

    const candidates: Array<{ node: HierarchyNodeLike; nodeId: string }> = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const obj = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(id);
      if (
        !obj ||
        this.#ctx.viewport.isGltfInternalSubmesh(obj) ||
        this.#ctx.isEffectivelyLocked(obj)
      ) {
        continue;
      }
      const parent = (obj as unknown as { parent?: SceneContainerLike<HierarchyNodeLike> | null })
        .parent;
      if (!parent) continue;
      candidates.push({
        node: obj as unknown as HierarchyNodeLike,
        nodeId: id,
      });
    }

    const topLevel = filterTopLevelGroupMembers(candidates);
    if (topLevel.length === 0) return null;

    const firstParent = (topLevel[0].node.parent ??
      (scene as unknown as SceneContainerLike<HierarchyNodeLike>)) as SceneContainerLike<HierarchyNodeLike>;
    const insertIndex = firstParent.children.indexOf(topLevel[0].node);

    const createdGroup = this.#ctx.viewport.createSceneNode(NODE_KIND.GROUP);
    if (!createdGroup) return null;

    const members = topLevel.map((entry) => ({
      node: entry.node,
      nodeId: entry.nodeId,
      prevParent: (entry.node.parent ??
        (scene as unknown as SceneContainerLike<HierarchyNodeLike>)) as SceneContainerLike<HierarchyNodeLike>,
    }));

    this.#ctx.history.execute(
      new GroupSelectionCommand({
        groupNode: createdGroup.node as unknown as HierarchyNodeLike,
        groupId: createdGroup.id,
        groupParent: firstParent,
        groupInsertIndex: insertIndex >= 0 ? insertIndex : undefined,
        members,
        eventBus: this.#ctx.eventBus,
        getWorldPosition: (container) => this.#resolveWorldPosition(container),
        prevSelectedIds: selectedIds,
        onSelectionChange: (ids) => {
          this.#ctx.state.setSelection(ids);
        },
        onPermanentDiscard: (groupNode, groupId) => {
          const mesh = groupNode as unknown as RedGPU.Display.Mesh;
          this.#ctx.viewport.releaseMeshAssets(mesh);
          this.#ctx.unregisterSubtreeIds(mesh, groupId);
        },
      })
    );

    return createdGroup.id;
  }

  resetSelectedTransforms(): boolean {
    const selectedIds = this.#ctx.state.selectedIds;
    if (selectedIds.length === 0) return false;

    const items: BatchTransformItem[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const obj = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(id);
      if (!obj || this.#ctx.isEffectivelyLocked(obj)) continue;
      const target = obj as unknown as TransformSnapshot;
      const prev = captureTransform(target);
      const next: TransformSnapshot = {
        x: 0,
        y: 0,
        z: 0,
        rotationX: 0,
        rotationY: 0,
        rotationZ: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
      };
      if (
        prev.x === next.x &&
        prev.y === next.y &&
        prev.z === next.z &&
        prev.rotationX === next.rotationX &&
        prev.rotationY === next.rotationY &&
        prev.rotationZ === next.rotationZ &&
        prev.scaleX === next.scaleX &&
        prev.scaleY === next.scaleY &&
        prev.scaleZ === next.scaleZ
      ) {
        continue;
      }
      items.push({ target, targetId: id, prev, next });
    }

    if (items.length === 0) return false;

    this.#ctx.history.execute(
      new BatchTransformCommand({
        items,
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
  }

  removeSelectedObjects(): void {
    const selected = [...this.#ctx.state.selectedIds];
    for (let i = 0; i < selected.length; i += 1) {
      this.#removeObjectById(selected[i]);
    }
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
    return this.#reparentObject(
      sourceId,
      resolved.nextParentId,
      keepWorldTransform,
      resolved.insertIndex
    );
  }

  renameObject(nodeId: string, nextName: string): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#ctx.viewport.isGltfInternalSubmesh(node)) return false;
    if (this.#ctx.isEffectivelyLocked(node)) return false;

    const trimmed = nextName.trim();
    const prevName = node.name ?? '';
    if (!trimmed || trimmed === prevName) return false;

    this.#ctx.history.execute(
      new RenameObjectCommand({
        target: node,
        targetId: nodeId,
        prevName,
        nextName: trimmed,
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
  }

  duplicateSelectedObjects(
    offsetX?: number,
    preserveSelectionOnAsync: boolean = false
  ): string[] {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return [];

    const selected = this.#ctx.state.selectedIds;
    const useStepRepeat =
      offsetX === undefined &&
      this.#stepRepeatDelta !== null &&
      selected.length === this.#stepRepeatDelta.trackedIds.size &&
      selected.every((id) => this.#stepRepeatDelta?.trackedIds.has(id));
    const repeatDelta = useStepRepeat ? (this.#stepRepeatDelta?.delta ?? null) : null;
    const effectiveOffsetX = repeatDelta ? 0 : (offsetX ?? 0.5);

    const items: DuplicateObjectItem<RedGPU.Display.Mesh>[] = [];
    const gltfTargets: Array<{
      source: RedGPU.Display.Mesh;
      parent: SceneContainerLike<RedGPU.Display.Mesh>;
      modelAssetId: string;
      name: string;
      visible: boolean;
      initialTransform: TransformSnapshot;
      gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
    }> = [];
    const newIds: string[] = [];

    for (let i = 0; i < selected.length; i += 1) {
      const source = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(selected[i]);
      if (
        !source ||
        this.#ctx.viewport.isGltfInternalSubmesh(source) ||
        this.#ctx.nodeMeta.isLocked(source)
      ) {
        continue;
      }

      const parent =
        this.#ctx.viewport.findParentContainer(source) ??
        (scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);
      const meta = this.#ctx.viewport.getNodeMetadata(source);
      if (meta?.nodeKind === NODE_KIND.GLTF_MODEL && meta.modelAssetId) {
        gltfTargets.push({
          source,
          parent,
          modelAssetId: meta.modelAssetId,
          name: source.name || 'Model',
          visible: this.#ctx.nodeMeta.isVisible(source),
          initialTransform: captureTransform(source as unknown as TransformSnapshot),
          gltfSubnodeOverrides: this.#ctx.viewport.getGltfSubnodeOverrides(source),
        });
        continue;
      }

      const cloned = this.#ctx.viewport.cloneSceneNode(source, effectiveOffsetX);
      if (!cloned) continue;

      if (repeatDelta) {
        const srcTf = captureTransform(source as unknown as TransformSnapshot);
        this.applyTransformSnapshot(cloned.node, {
          x: srcTf.x + repeatDelta.x,
          y: srcTf.y + repeatDelta.y,
          z: srcTf.z + repeatDelta.z,
          rotationX: srcTf.rotationX + repeatDelta.rotationX,
          rotationY: srcTf.rotationY + repeatDelta.rotationY,
          rotationZ: srcTf.rotationZ + repeatDelta.rotationZ,
          scaleX: srcTf.scaleX + repeatDelta.scaleX,
          scaleY: srcTf.scaleY + repeatDelta.scaleY,
          scaleZ: srcTf.scaleZ + repeatDelta.scaleZ,
        });
      }

      items.push({
        parent,
        clone: cloned.node,
        cloneId: cloned.id,
      });
      newIds.push(cloned.id);
    }

    if (items.length > 0) {
      this.#executeDuplicateCommand(items);
      if (repeatDelta && gltfTargets.length === 0) {
        this.#stepRepeatDelta = { trackedIds: new Set(newIds), delta: repeatDelta };
      }
      this.#ctx.state.setSelection(newIds);
    }

    if (gltfTargets.length > 0) {
      void this.#duplicateGltfNodesAsync(
        gltfTargets,
        scene,
        newIds,
        effectiveOffsetX,
        preserveSelectionOnAsync,
        repeatDelta
      );
    }

    return newIds.length > 0 ? newIds : gltfTargets.length > 0 ? ['__async_gltf__'] : [];
  }

  setNodeVisibility(nodeId: string, visible: boolean): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#ctx.nodeMeta.isVisible(node) === visible) return false;

    this.#ctx.history.execute(
      new SetNodeFlagsCommand({
        node,
        nodeId,
        nodeMeta: this.#ctx.nodeMeta,
        nextFlags: { visible },
        eventBus: this.#ctx.eventBus,
        onSyncFlags: (target) => {
          this.#ctx.viewport.syncNodeFlags(target);
        },
      })
    );
    return true;
  }

  setBatchNodeVisibility(nodeIds: string[], visible: boolean): boolean {
    const items: BatchNodeFlagsItem[] = [];
    for (let i = 0; i < nodeIds.length; i += 1) {
      const nodeId = nodeIds[i];
      const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
      if (!node || this.#ctx.isEffectivelyLocked(node)) continue;
      const current = this.#ctx.nodeMeta.getFlags(node);
      if (current.visible === visible) continue;
      items.push({
        node,
        nodeId,
        prevFlags: current,
        nextFlags: { visible, locked: current.locked },
      });
    }
    if (items.length === 0) return false;

    this.#ctx.history.execute(
      new BatchNodeFlagsCommand({
        items,
        nodeMeta: this.#ctx.nodeMeta,
        eventBus: this.#ctx.eventBus,
        onSyncFlags: (target) => {
          this.#ctx.viewport.syncNodeFlags(target);
        },
      })
    );
    return true;
  }

  setNodeLocked(nodeId: string, locked: boolean): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#ctx.viewport.isGltfInternalSubmesh(node)) return false;
    if (this.#ctx.nodeMeta.isLocked(node) === locked) return false;

    this.#ctx.history.execute(
      new SetNodeFlagsCommand({
        node,
        nodeId,
        nodeMeta: this.#ctx.nodeMeta,
        nextFlags: { locked },
        eventBus: this.#ctx.eventBus,
        onSyncFlags: (target) => {
          this.#ctx.viewport.syncNodeFlags(target);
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
    const mesh = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!mesh) return false;
    if (this.#ctx.isEffectivelyLocked(mesh)) return false;

    this.#ctx.history.execute(
      new SetTransformCommand({
        target: mesh as unknown as TransformSnapshot,
        targetId: id,
        prev,
        next,
        eventBus: this.#ctx.eventBus,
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
    const unlockedItems = items.filter((item) => !this.#ctx.isEffectivelyLocked(item.target));
    if (unlockedItems.length === 0) return;
    this.#ctx.history.execute(
      new BatchTransformCommand({
        items: unlockedItems,
        eventBus: this.#ctx.eventBus,
        mergeKey,
        source,
      })
    );

    if (source === 'gizmo' && this.#pendingAltDragBaseline) {
      for (let i = 0; i < unlockedItems.length; i += 1) {
        const item = unlockedItems[i];
        const base = this.#pendingAltDragBaseline.get(item.targetId);
        if (!base) continue;
        this.#stepRepeatDelta = {
          trackedIds: new Set(this.#ctx.state.selectedIds),
          delta: {
            x: item.next.x - base.x,
            y: item.next.y - base.y,
            z: item.next.z - base.z,
            rotationX: item.next.rotationX - base.rotationX,
            rotationY: item.next.rotationY - base.rotationY,
            rotationZ: item.next.rotationZ - base.rotationZ,
            scaleX: item.next.scaleX - base.scaleX,
            scaleY: item.next.scaleY - base.scaleY,
            scaleZ: item.next.scaleZ - base.scaleZ,
          },
        };
        break;
      }
    }
  }

  getObjectTransform(id: string): TransformSnapshot | null {
    const mesh = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!mesh) return null;
    return captureTransform(mesh as unknown as TransformSnapshot);
  }

  async instantiateGltfAsset(
    assetId: string,
    worldPosition?: { x: number; y: number; z: number } | null
  ): Promise<string | null> {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return null;
    const assetEntry = this.#ctx.assetRegistry.get(assetId);
    if (!assetEntry || assetEntry.kind !== ASSET_KIND.GLTF) return null;

    const acquired = this.#ctx.assetImporter.acquireObjectUrl(assetId);
    if (!acquired) return null;

    const created = await this.#ctx.viewport.instantiateGltfAsset({
      assetId,
      url: acquired.taggedUrl,
      name: assetEntry.name,
    });
    if (!created || this.#ctx.viewport.scene !== scene) return null;

    if (worldPosition) {
      created.node.x = worldPosition.x;
      created.node.y = worldPosition.y;
      created.node.z = worldPosition.z;
    }

    this.#ctx.history.execute(
      new AddObjectCommand({
        parent: scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>,
        object: created.node,
        objectId: created.id,
        eventBus: this.#ctx.eventBus,
        onAttach: (node) => {
          this.#ctx.viewport.attachLightsForSubtree(node);
          this.#ctx.syncAssetUsage();
        },
        onDetach: (node) => {
          this.#ctx.handleNodeDetached(node);
        },
        onPermanentDiscard: (mesh, id) => {
          this.#ctx.viewport.releaseMeshAssets(mesh);
          this.#ctx.unregisterSubtreeIds(mesh, id);
        },
      })
    );

    this.#ctx.state.setSelection([created.id]);
    return created.id;
  }

  #removeObjectById(id: string): boolean {
    const scene = this.#ctx.viewport.scene;
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(id);
    if (!scene || !node) return false;
    if (this.#ctx.viewport.isGltfInternalSubmesh(node)) return false;
    if (this.#ctx.nodeMeta.isLocked(node)) return false;

    const parent =
      this.#ctx.viewport.findParentContainer(node) ??
      (scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);

    this.#ctx.history.execute(
      new RemoveObjectCommand({
        parent,
        object: node,
        objectId: id,
        eventBus: this.#ctx.eventBus,
        onAttach: (attached) => {
          this.#ctx.viewport.attachLightsForSubtree(attached);
          this.#ctx.viewport.syncWaterRegistration(attached, true);
          this.#ctx.syncAssetUsage();
        },
        onDetach: (detached) => {
          this.#ctx.handleNodeDetached(detached);
        },
        onPermanentRemove: (removedMesh, removedId) => {
          this.#ctx.viewport.releaseMeshAssets(removedMesh);
          this.#ctx.unregisterSubtreeIds(removedMesh, removedId);
        },
      })
    );

    return true;
  }

  #reparentObject(
    nodeId: string,
    targetParentId: string | null,
    keepWorldTransform: boolean = true,
    insertIndex?: number
  ): boolean {
    const scene = this.#ctx.viewport.scene;
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!scene || !node) return false;
    if (this.#ctx.nodeMeta.isLocked(node)) return false;

    const prevParent = this.#ctx.viewport.findParentContainer(node);
    if (!prevParent) return false;

    const nextParentObj = targetParentId
      ? this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(targetParentId)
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

      this.#ctx.history.execute(
        new ReparentCommand({
          node: hierarchyNode,
          nodeId,
          prevParent: prevParent as unknown as SceneContainerLike<HierarchyNodeLike>,
          nextParent,
          nextIndex: adjustedIndex,
          eventBus: this.#ctx.eventBus,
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

    this.#ctx.history.execute(
      new ReparentCommand({
        node: hierarchyNode,
        nodeId,
        prevParent: prevParent as unknown as SceneContainerLike<HierarchyNodeLike>,
        nextParent,
        nextIndex: finalIndex,
        eventBus: this.#ctx.eventBus,
        keepWorldTransform,
        getWorldPosition: (container) => this.#resolveWorldPosition(container),
      })
    );
    return true;
  }

  #executeDuplicateCommand(items: DuplicateObjectItem<RedGPU.Display.Mesh>[]): void {
    this.#ctx.history.execute(
      new DuplicateObjectCommand({
        items,
        eventBus: this.#ctx.eventBus,
        onAttach: (clone) => {
          this.#ctx.viewport.attachLightsForSubtree(clone);
          this.#ctx.viewport.syncWaterRegistration(clone, true);
          this.#ctx.syncAssetUsage();
        },
        onDetach: (clone) => {
          this.#ctx.handleNodeDetached(clone);
        },
        onPermanentDiscard: (clone, cloneId) => {
          this.#ctx.viewport.releaseMeshAssets(clone);
          this.#ctx.unregisterSubtreeIds(clone, cloneId);
        },
      })
    );
  }

  async #duplicateGltfNodesAsync(
    targets: Array<{
      source: RedGPU.Display.Mesh;
      parent: SceneContainerLike<RedGPU.Display.Mesh>;
      modelAssetId: string;
      name: string;
      visible: boolean;
      initialTransform: TransformSnapshot;
      gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
    }>,
    expectedScene: RedGPU.Display.Scene,
    syncNewIds: string[],
    offsetX: number,
    preserveSelectionOnAsync: boolean,
    repeatDelta: TransformSnapshot | null
  ): Promise<void> {
    const items: DuplicateObjectItem<RedGPU.Display.Mesh>[] = [];
    const gltfNewIds: string[] = [];

    for (let i = 0; i < targets.length; i += 1) {
      if (this.#ctx.viewport.scene !== expectedScene) {
        break;
      }
      const target = targets[i];
      const acquired = this.#ctx.assetImporter.acquireObjectUrl(target.modelAssetId);
      if (!acquired) continue;

      let created: Awaited<ReturnType<ViewportBridge['instantiateGltfAsset']>> = null;
      try {
        created = await this.#ctx.viewport.instantiateGltfAsset({
          assetId: target.modelAssetId,
          url: acquired.taggedUrl,
          name: `${target.name}_copy`,
          visible: target.visible,
          locked: false,
          gltfSubnodeOverrides: target.gltfSubnodeOverrides,
        });
      } catch {
        continue;
      }
      if (!created) continue;

      if (this.#ctx.viewport.scene !== expectedScene) {
        this.#ctx.viewport.releaseMeshAssets(created.node);
        this.#ctx.unregisterSubtreeIds(created.node, created.id);
        break;
      }

      this.applyTransformSnapshot(
        created.node,
        repeatDelta
          ? {
              x: target.initialTransform.x + repeatDelta.x,
              y: target.initialTransform.y + repeatDelta.y,
              z: target.initialTransform.z + repeatDelta.z,
              rotationX: target.initialTransform.rotationX + repeatDelta.rotationX,
              rotationY: target.initialTransform.rotationY + repeatDelta.rotationY,
              rotationZ: target.initialTransform.rotationZ + repeatDelta.rotationZ,
              scaleX: target.initialTransform.scaleX + repeatDelta.scaleX,
              scaleY: target.initialTransform.scaleY + repeatDelta.scaleY,
              scaleZ: target.initialTransform.scaleZ + repeatDelta.scaleZ,
            }
          : {
              ...target.initialTransform,
              x: target.initialTransform.x + offsetX,
            }
      );

      const userChildren = this.#ctx.viewport.getUserSceneChildren(target.source);
      for (let c = 0; c < userChildren.length; c += 1) {
        const childClone = this.#ctx.viewport.cloneSceneNode(userChildren[c], 0);
        if (childClone) {
          created.node.addChild(childClone.node);
        }
      }

      const targetParent =
        (target.parent as unknown) === (expectedScene as unknown) ||
        this.#ctx.viewport.findParentContainer(target.parent) !== null
          ? target.parent
          : (expectedScene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);

      items.push({
        parent: targetParent,
        clone: created.node,
        cloneId: created.id,
      });
      gltfNewIds.push(created.id);
    }

    if (this.#ctx.viewport.scene !== expectedScene) {
      for (let i = 0; i < items.length; i += 1) {
        this.#ctx.viewport.releaseMeshAssets(items[i].clone);
        this.#ctx.unregisterSubtreeIds(items[i].clone, items[i].cloneId);
      }
      return;
    }

    if (items.length === 0) return;

    this.#executeDuplicateCommand(items);
    if (!preserveSelectionOnAsync) {
      const combinedIds = [...syncNewIds, ...gltfNewIds];
      if (repeatDelta) {
        this.#stepRepeatDelta = { trackedIds: new Set(combinedIds), delta: repeatDelta };
      }
      this.#ctx.state.setSelection(combinedIds);
    }
  }

  #resolveDropTarget(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement
  ): { nextParentId: string | null; insertIndex?: number } | null {
    const scene = this.#ctx.viewport.scene;
    const sourceNode = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(sourceId);
    if (
      !scene ||
      !sourceNode ||
      this.#ctx.viewport.isGltfInternalSubmesh(sourceNode) ||
      this.#ctx.nodeMeta.isLocked(sourceNode)
    ) {
      return null;
    }

    const prevParent = this.#ctx.viewport.findParentContainer(sourceNode);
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
    const targetNode = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(targetId);
    if (!targetNode || this.#ctx.viewport.isGltfInternalSubmesh(targetNode)) return null;

    if (placement === DROP_PLACEMENT.INSIDE) {
      if ((prevParent as unknown) === (targetNode as unknown)) return null;
      if (
        !canReparent(
          hierarchySource,
          targetNode as unknown as SceneContainerLike<HierarchyNodeLike>
        )
      ) {
        return null;
      }
      return { nextParentId: targetId, insertIndex: undefined };
    }

    const targetParent = this.#ctx.viewport.findParentContainer(targetNode);
    if (!targetParent) return null;
    if (
      !canReparent(
        hierarchySource,
        targetParent as unknown as SceneContainerLike<HierarchyNodeLike>
      )
    ) {
      return null;
    }

    const targetIndex = targetParent.children.indexOf(targetNode);
    if (targetIndex === -1) return null;

    const rawInsertIndex = placement === DROP_PLACEMENT.BEFORE ? targetIndex : targetIndex + 1;

    if ((prevParent as unknown) === (targetParent as unknown)) {
      const prevIndex = prevParent.children.indexOf(sourceNode);
      const adjusted = prevIndex < rawInsertIndex ? rawInsertIndex - 1 : rawInsertIndex;
      if (adjusted === prevIndex) return null;
    }

    const isSceneRoot = (targetParent as unknown) === (scene as unknown);
    const nextParentId = isSceneRoot ? null : this.#ctx.idMap.getId(targetParent as object);
    if (!isSceneRoot && !nextParentId) return null;

    return { nextParentId, insertIndex: rawInsertIndex };
  }

  #resolveWorldPosition(
    container: SceneContainerLike<HierarchyNodeLike>
  ): { x: number; y: number; z: number } {
    let x = 0;
    let y = 0;
    let z = 0;
    let current: object | null = container;
    let guard = 0;
    const sceneObj = this.#ctx.viewport.scene as unknown;

    while (current && current !== sceneObj && guard < 128) {
      const candidate = current as Partial<HierarchyNodeLike>;
      if (typeof candidate.x === 'number') x += candidate.x;
      if (typeof candidate.y === 'number') y += candidate.y;
      if (typeof candidate.z === 'number') z += candidate.z;
      current = this.#ctx.viewport.findParentContainer(current);
      guard += 1;
    }

    return { x, y, z };
  }
}
