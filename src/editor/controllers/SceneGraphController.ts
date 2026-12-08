import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../core/AssetRegistry';
import { asRedGPUMesh } from '../viewport/redgpuInternalTypes';
import {
  asHierarchyNode,
  asSceneContainer,
  asTransformTarget,
  getNodeParentContainer,
} from '../core/redgpuTypeAdapters';
import { NODE_KIND, is2DNodeKind, type NodeKind } from '../core/PrimitiveTypes';
import {
  UI_ANCHOR_2D,
  cloneTransform2DSnapshot,
  convertAnchorPreservingPosition2D,
  createDefaultTransform2DSnapshot,
} from '../core/UI2DTypes';
import type { UI2DNodeObject } from '../viewport/Viewport2DNodeHelper';
import type { GltfSubnodeOverride } from '../core/RuntimeSimulationTypes';
import { AddObjectCommand, type SceneContainerLike } from '../core/commands/AddObjectCommand';
import type { BatchTransformItem } from '../core/commands/BatchTransformCommand';
import {
  DuplicateObjectCommand,
  type DuplicateObjectItem,
} from '../core/commands/DuplicateObjectCommand';
import {
  Group2DSelectionCommand,
  type Group2DMemberEntry,
} from '../core/commands/Group2DSelectionCommand';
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
import {
  captureTransform,
  type TransformSnapshot,
} from '../core/commands/SetTransformCommand';
import type { ViewportBridge } from '../viewport/ViewportBridge';
import type { EditorControllerContext } from './EditorControllerContext';
import { SceneTransformController } from './SceneTransformController';

export class SceneGraphController {
  #ctx: EditorControllerContext;
  #transform: SceneTransformController;

  constructor(ctx: EditorControllerContext) {
    this.#ctx = ctx;
    this.#transform = new SceneTransformController(ctx);
  }

  handleGizmoDuplicateForDrag(): boolean {
    const clonedIds = this.duplicateSelectedObjects(0, true);
    if (clonedIds.length === 0) return false;
    this.#transform.recordAltDragBaseline(this.#ctx.state.selectedIds);
    return true;
  }

  clearAltDragBaseline(): void {
    this.#transform.clearAltDragBaseline();
  }

  handleSelectionChanged(selectedIds: string[]): void {
    this.#transform.handleSelectionChanged(selectedIds);
  }

  applyTransformSnapshot(node: TransformSnapshot, transform: TransformSnapshot): void {
    this.#transform.applyTransformSnapshot(node, transform);
  }

  addNode(kind: NodeKind, parentId?: string | null): string | null {
    const scene = this.#ctx.viewport.scene;
    if (!scene) return null;

    let parentContainer: SceneContainerLike<RedGPU.Display.Mesh> =
      asSceneContainer(scene);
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
      parentContainer = asSceneContainer(parentNode);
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
    let has2D = false;
    let has3D = false;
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
      const parent = getNodeParentContainer(obj);
      if (!parent) continue;
      if (is2DNodeKind(this.#ctx.viewport.getNodeMetadata(obj)?.nodeKind)) {
        has2D = true;
      } else {
        has3D = true;
      }
      candidates.push({
        node: asHierarchyNode(obj),
        nodeId: id,
      });
    }

    if (has2D && has3D) return null;
    if (has2D) {
      return this.#groupSelected2DObjects(candidates, selectedIds);
    }

    const topLevel = filterTopLevelGroupMembers(candidates);
    if (topLevel.length === 0) return null;

    const firstParent = (topLevel[0].node.parent ??
      asSceneContainer<HierarchyNodeLike>(scene)) as SceneContainerLike<HierarchyNodeLike>;
    const insertIndex = firstParent.children.indexOf(topLevel[0].node);

    const createdGroup = this.#ctx.viewport.createSceneNode(NODE_KIND.GROUP);
    if (!createdGroup) return null;

    const members = topLevel.map((entry) => ({
      node: entry.node,
      nodeId: entry.nodeId,
      prevParent: (entry.node.parent ??
        asSceneContainer<HierarchyNodeLike>(scene)) as SceneContainerLike<HierarchyNodeLike>,
    }));

    this.#ctx.history.execute(
      new GroupSelectionCommand({
        groupNode: asHierarchyNode(createdGroup.node),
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
          const mesh = asRedGPUMesh(groupNode);
          this.#ctx.viewport.releaseMeshAssets(mesh);
          this.#ctx.unregisterSubtreeIds(mesh, groupId);
        },
      })
    );

    return createdGroup.id;
  }

  #groupSelected2DObjects(
    candidates: Array<{ node: HierarchyNodeLike; nodeId: string }>,
    selectedIds: string[]
  ): string | null {
    const ui2d = this.#ctx.viewport.ui2d;
    const scene2D = ui2d.scene2D;
    if (!scene2D) return null;

    const topLevel = filterTopLevelGroupMembers(candidates);
    if (topLevel.length === 0) return null;

    const firstParent = (topLevel[0].node.parent ??
      asSceneContainer<HierarchyNodeLike>(scene2D)) as SceneContainerLike<HierarchyNodeLike>;
    const insertIndex = firstParent.children.indexOf(topLevel[0].node);
    const isGroupRoot = (firstParent as unknown) === (scene2D as unknown);

    const resolveScreen2DPos = (container: object): { x: number; y: number } => {
      let x = 0;
      let y = 0;
      let cur: object | null = container;
      let guard = 0;
      while (cur && cur !== (scene2D as unknown) && guard < 128) {
        const c = cur as Partial<HierarchyNodeLike>;
        if (typeof c.x === 'number') x += c.x;
        if (typeof c.y === 'number') y += c.y;
        cur = (c.parent as object | null) ?? null;
        guard += 1;
      }
      return { x, y };
    };

    const memberScreenPos: Array<{ x: number; y: number }> = [];
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < topLevel.length; i += 1) {
      const pos = resolveScreen2DPos(topLevel[i].node);
      memberScreenPos.push(pos);
      sumX += pos.x;
      sumY += pos.y;
    }

    const groupScreenX = Math.round(sumX / topLevel.length);
    const groupScreenY = Math.round(sumY / topLevel.length);
    const firstTr =
      ui2d.getTransform2DState(topLevel[0].node) ?? createDefaultTransform2DSnapshot();

    let groupTransform2D = createDefaultTransform2DSnapshot();
    if (isGroupRoot) {
      if (topLevel.length === 1) {
        groupTransform2D = cloneTransform2DSnapshot({
          anchor: firstTr.anchor,
          offsetX: firstTr.offsetX,
          offsetY: firstTr.offsetY,
        });
      } else {
        const converted = convertAnchorPreservingPosition2D(
          cloneTransform2DSnapshot({
            anchor: UI_ANCHOR_2D.TOP_LEFT,
            offsetX: groupScreenX,
            offsetY: groupScreenY,
          }),
          firstTr.anchor,
          ui2d.viewportWidth,
          ui2d.viewportHeight
        );
        groupTransform2D = cloneTransform2DSnapshot({
          anchor: converted.anchor,
          offsetX: Math.round(converted.offsetX),
          offsetY: Math.round(converted.offsetY),
        });
      }
    } else {
      const parentScreen = resolveScreen2DPos(firstParent);
      groupTransform2D = cloneTransform2DSnapshot({
        anchor: UI_ANCHOR_2D.CENTER,
        offsetX: Math.round(groupScreenX - parentScreen.x),
        offsetY: Math.round(groupScreenY - parentScreen.y),
      });
    }

    const createdGroup = ui2d.create2DNode(NODE_KIND.GROUP_2D, {
      transform2D: groupTransform2D,
    });
    if (!createdGroup) return null;

    const members: Group2DMemberEntry[] = topLevel.map((entry, idx) => {
      const prevParent = (entry.node.parent ??
        asSceneContainer<HierarchyNodeLike>(scene2D)) as SceneContainerLike<HierarchyNodeLike>;
      const prevTr = ui2d.getTransform2DState(entry.node) ?? createDefaultTransform2DSnapshot();
      const nextTr = cloneTransform2DSnapshot({
        ...prevTr,
        anchor: UI_ANCHOR_2D.CENTER,
        offsetX: topLevel.length === 1 ? 0 : Math.round(memberScreenPos[idx].x - groupScreenX),
        offsetY: topLevel.length === 1 ? 0 : Math.round(memberScreenPos[idx].y - groupScreenY),
      });
      return {
        node: entry.node,
        nodeId: entry.nodeId,
        prevParent,
        prevIndex: prevParent.children.indexOf(entry.node),
        prevTransform2D: prevTr,
        nextTransform2D: nextTr,
      };
    });

    this.#ctx.history.execute(
      new Group2DSelectionCommand({
        groupNode: asHierarchyNode(createdGroup.node),
        groupId: createdGroup.id,
        groupParent: firstParent,
        groupInsertIndex: insertIndex >= 0 ? insertIndex : undefined,
        groupTransform2D,
        members,
        applyTransform2D: (node, state) => ui2d.applyTransform2DState(node, state),
        eventBus: this.#ctx.eventBus,
        prevSelectedIds: selectedIds,
        onSelectionChange: (ids) => {
          this.#ctx.state.setSelection(ids);
        },
        onPermanentDiscard: (groupNode, groupId) => {
          ui2d.dispose2DSubtree(groupNode);
          this.#ctx.unregisterSubtreeIds(groupNode, groupId);
        },
      })
    );

    return createdGroup.id;
  }

  resetSelectedTransforms(): boolean {
    return this.#transform.resetSelectedTransforms();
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
    const repeatDelta = this.#transform.resolveStepRepeatDelta(selected, offsetX);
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
        asSceneContainer(scene);
      const meta = this.#ctx.viewport.getNodeMetadata(source);
      if (meta?.nodeKind === NODE_KIND.GLTF_MODEL && meta.modelAssetId) {
        gltfTargets.push({
          source,
          parent,
          modelAssetId: meta.modelAssetId,
          name: source.name || 'Model',
          visible: this.#ctx.nodeMeta.isVisible(source),
          initialTransform: captureTransform(asTransformTarget(source)),
          gltfSubnodeOverrides: this.#ctx.viewport.getGltfSubnodeOverrides(source),
        });
        continue;
      }

      const cloned = this.#ctx.viewport.cloneSceneNode(source, effectiveOffsetX);
      if (!cloned) continue;

      if (repeatDelta) {
        const srcTf = captureTransform(asTransformTarget(source));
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
        this.#transform.updateStepRepeatTracking(newIds, repeatDelta);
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
    return this.#transform.setNodeVisibility(nodeId, visible);
  }

  setBatchNodeVisibility(nodeIds: string[], visible: boolean): boolean {
    return this.#transform.setBatchNodeVisibility(nodeIds, visible);
  }

  setNodeLocked(nodeId: string, locked: boolean): boolean {
    return this.#transform.setNodeLocked(nodeId, locked);
  }

  setObjectTransform(
    id: string,
    prev: TransformSnapshot,
    next: TransformSnapshot,
    mergeKey?: string,
    source?: string
  ): boolean {
    return this.#transform.setObjectTransform(id, prev, next, mergeKey, source);
  }

  applyBatchTransformUpdates(
    updates: Array<{ id: string; prev: TransformSnapshot; next: TransformSnapshot }>,
    mergeKey?: string,
    source: string = 'inspector'
  ): void {
    this.#transform.applyBatchTransformUpdates(updates, mergeKey, source);
  }

  setNodesScaleLocked(nodeIds: string[], locked: boolean): void {
    this.#transform.setNodesScaleLocked(nodeIds, locked);
  }

  applyBatchTransform(
    items: BatchTransformItem[],
    mergeKey?: string,
    source?: string
  ): void {
    this.#transform.applyBatchTransform(items, mergeKey, source);
  }

  getObjectTransform(id: string): TransformSnapshot | null {
    return this.#transform.getObjectTransform(id);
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
        parent: asSceneContainer(scene),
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
    const rawNode = this.#ctx.idMap.getObject<object>(id);
    if (!scene || !rawNode) return false;
    if (this.#ctx.viewport.isGltfInternalSubmesh(rawNode)) return false;
    if (this.#ctx.nodeMeta.isLocked(rawNode)) return false;

    const meta = this.#ctx.viewport.getNodeMetadata(rawNode);
    if (is2DNodeKind(meta?.nodeKind)) {
      const ui2dNode = rawNode as UI2DNodeObject;
      const rawParent = (ui2dNode as { parent?: unknown }).parent;
      const scene2D = this.#ctx.viewport.ui2d.scene2D;
      const parent2D =
        rawParent && rawParent !== scene2D ? (rawParent as UI2DNodeObject) : null;
      const realParent = (parent2D ?? scene2D) as { children?: UI2DNodeObject[] } | null;
      const parentContainer = {
        get children(): UI2DNodeObject[] {
          return Array.isArray(realParent?.children) ? realParent.children : [];
        },
        addChild: (child: UI2DNodeObject) => {
          this.#ctx.viewport.ui2d.attach2DNode(parent2D, child);
        },
        addChildAt: (child: UI2DNodeObject, index: number) => {
          this.#ctx.viewport.ui2d.attach2DNode(parent2D, child, index);
        },
        removeChild: (child: UI2DNodeObject) => {
          this.#ctx.viewport.ui2d.detach2DNode(child);
        },
      };
      this.#ctx.history.execute(
        new RemoveObjectCommand<UI2DNodeObject>({
          parent: parentContainer,
          object: ui2dNode,
          objectId: id,
          eventBus: this.#ctx.eventBus,
          onAttach: () => {
            this.#ctx.syncAssetUsage();
          },
          onDetach: (detached) => {
            this.#ctx.handleNodeDetached(detached);
          },
          onPermanentRemove: (removed, removedId) => {
            this.#ctx.viewport.ui2d.dispose2DSubtree(removed);
            this.#ctx.unregisterSubtreeIds(removed, removedId);
          },
        })
      );
      return true;
    }

    const node = rawNode as RedGPU.Display.Mesh;
    const parent =
      this.#ctx.viewport.findParentContainer(node) ??
      asSceneContainer(scene);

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
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    if (this.#ctx.nodeMeta.isLocked(node)) return false;

    const isSource2D = is2DNodeKind(this.#ctx.viewport.getNodeMetadata(node)?.nodeKind);
    const rootScene = isSource2D ? this.#ctx.viewport.ui2d.scene2D : this.#ctx.viewport.scene;
    if (!rootScene) return false;

    const prevParent = this.#ctx.viewport.findParentContainer(node);
    if (!prevParent) return false;

    const nextParentObj = targetParentId
      ? this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(targetParentId)
      : rootScene;
    if (!nextParentObj) return false;

    if (targetParentId !== null) {
      const isTarget2D = is2DNodeKind(
        this.#ctx.viewport.getNodeMetadata(nextParentObj)?.nodeKind
      );
      if (isSource2D !== isTarget2D) return false;
    }

    const nextParent = asSceneContainer<HierarchyNodeLike>(nextParentObj);
    const hierarchyNode = asHierarchyNode(node);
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
          prevParent: asSceneContainer<HierarchyNodeLike>(prevParent),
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
        prevParent: asSceneContainer<HierarchyNodeLike>(prevParent),
        nextParent,
        nextIndex: finalIndex,
        eventBus: this.#ctx.eventBus,
        keepWorldTransform: isSource2D ? false : keepWorldTransform,
        getWorldPosition: (container) => this.#resolveWorldPosition(container),
      })
    );
    if (isSource2D) {
      this.#ctx.viewport.ui2d.reflowAnchoredRoots();
    }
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
          : asSceneContainer(expectedScene);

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
        this.#transform.updateStepRepeatTracking(combinedIds, repeatDelta);
      }
      this.#ctx.state.setSelection(combinedIds);
    }
  }

  #resolveDropTarget(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement
  ): { nextParentId: string | null; insertIndex?: number } | null {
    const sourceNode = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(sourceId);
    if (
      !sourceNode ||
      this.#ctx.viewport.isGltfInternalSubmesh(sourceNode) ||
      this.#ctx.nodeMeta.isLocked(sourceNode)
    ) {
      return null;
    }

    const isSource2D = is2DNodeKind(this.#ctx.viewport.getNodeMetadata(sourceNode)?.nodeKind);
    const rootScene = isSource2D ? this.#ctx.viewport.ui2d.scene2D : this.#ctx.viewport.scene;
    if (!rootScene) return null;

    const prevParent = this.#ctx.viewport.findParentContainer(sourceNode);
    if (!prevParent) return null;

    const hierarchySource = asHierarchyNode(sourceNode);
    const sceneContainer = asSceneContainer<HierarchyNodeLike>(rootScene);

    if (targetId === null) {
      if (!canReparent(hierarchySource, sceneContainer)) return null;
      if ((prevParent as unknown) === (rootScene as unknown)) {
        const prevIndex = prevParent.children.indexOf(sourceNode);
        if (prevIndex >= rootScene.children.length - 1) return null;
        return { nextParentId: null, insertIndex: rootScene.children.length };
      }
      return { nextParentId: null, insertIndex: undefined };
    }

    if (sourceId === targetId) return null;
    const targetNode = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(targetId);
    if (!targetNode || this.#ctx.viewport.isGltfInternalSubmesh(targetNode)) return null;

    const isTarget2D = is2DNodeKind(this.#ctx.viewport.getNodeMetadata(targetNode)?.nodeKind);
    if (isSource2D !== isTarget2D) return null;

    if (placement === DROP_PLACEMENT.INSIDE) {
      if ((prevParent as unknown) === (targetNode as unknown)) return null;
      if (
        !canReparent(
          hierarchySource,
          asSceneContainer<HierarchyNodeLike>(targetNode)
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
        asSceneContainer<HierarchyNodeLike>(targetParent)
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

    const isSceneRoot = (targetParent as unknown) === (rootScene as unknown);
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
    const scene2DObj = this.#ctx.viewport.ui2d.scene2D as unknown;

    while (current && current !== sceneObj && current !== scene2DObj && guard < 128) {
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
