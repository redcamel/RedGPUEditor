import { EDITOR_EVENT } from '../core/EditorEventBus';
import { NODE_KIND, is2DNodeKind, type NodeKind } from '../core/PrimitiveTypes';
import {
  UI_ANCHOR_2D,
  areSprite2DEqual,
  areSpriteSheet2DEqual,
  areTextField2DEqual,
  areTransform2DEqual,
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  cloneTransform2DSnapshot,
  convertAnchorPreservingPosition2D,
  createDefaultTransform2DSnapshot,
  type Sprite2DSnapshot,
  type SpriteSheet2DSnapshot,
  type TextField2DSnapshot,
  type Transform2DSnapshot,
} from '../core/UI2DTypes';
import { AddObjectCommand, type SceneContainerLike } from '../core/commands/AddObjectCommand';
import {
  BatchTransform2DCommand,
  type BatchTransform2DItem,
} from '../core/commands/BatchTransform2DCommand';
import {
  DuplicateObjectCommand,
  type DuplicateObjectItem,
} from '../core/commands/DuplicateObjectCommand';
import {
  Group2DSelectionCommand,
  type Group2DMemberEntry,
} from '../core/commands/Group2DSelectionCommand';
import { filterTopLevelGroupMembers } from '../core/commands/GroupSelectionCommand';
import {
  Reorder2DLayerCommand,
  computeReorderedUserSiblings,
  type LayerOrder2DAction,
  type Reorder2DContainerPlan,
} from '../core/commands/Reorder2DLayerCommand';
import type { HierarchyNodeLike } from '../core/commands/ReparentCommand';
import { ResizeSprite2DCommand } from '../core/commands/ResizeSprite2DCommand';
import { SetTransform2DCommand } from '../core/commands/SetTransform2DCommand';
import {
  SetSprite2DPropertyCommand,
  SetSpriteSheet2DPropertyCommand,
  SetTextField2DPropertyCommand,
} from '../core/commands/SetUI2DPropertyCommand';
import {
  asHierarchyNode,
  asSceneContainer,
  getNodeParentContainer,
} from '../core/redgpuTypeAdapters';
import type { BatchTransform2DPatchEntry } from '../viewport/viewport2d/Viewport2DGizmo';
import type { UI2DNodeObject } from '../viewport/viewport2d/Viewport2DNodeHelper';
import type { EditorControllerContext } from './EditorControllerContext';

interface StepRepeat2DBaseline {
  offsetX: number;
  offsetY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

interface StepRepeat2DDelta {
  dx: number;
  dy: number;
  dRot: number;
  ratioSx: number;
  ratioSy: number;
}

export class UI2DController {
  #ctx: EditorControllerContext;
  #stepRepeatIds: string[] = [];
  #stepRepeatBaseline: Map<string, StepRepeat2DBaseline> = new Map();
  #stepRepeatDelta: StepRepeat2DDelta | null = null;

  constructor(ctx: EditorControllerContext) {
    this.#ctx = ctx;
  }

  getRoot2DChildren(): UI2DNodeObject[] {
    return this.#ctx.viewport.ui2d.root2DChildren;
  }

  getOverlayVisible(): boolean {
    return this.#ctx.viewport.ui2d.showOverlay;
  }

  setOverlayVisible(visible: boolean): void {
    this.#ctx.viewport.ui2d.setShowOverlay(visible);
    this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#ctx.state.sceneId,
      property: 'ui2dOverlay',
    });
  }

  addNode(kind: NodeKind, parentId: string | null = null): string | null {
    const created = this.#ctx.viewport.ui2d.create2DNode(kind);
    if (!created) return null;

    const parentNode = parentId
      ? this.#ctx.idMap.getObject<UI2DNodeObject>(parentId) ?? null
      : null;

    const parentContainer = {
      children: [] as UI2DNodeObject[],
      addChild: (child: UI2DNodeObject) => {
        this.#ctx.viewport.ui2d.attach2DNode(parentNode, child);
      },
      removeChild: (child: UI2DNodeObject) => {
        this.#ctx.viewport.ui2d.detach2DNode(child);
      },
    };

    this.#ctx.history.execute(
      new AddObjectCommand<UI2DNodeObject>({
        parent: parentContainer,
        object: created.node,
        objectId: created.id,
        eventBus: this.#ctx.eventBus,
        onAttach: () => {
          this.#ctx.syncAssetUsage(true);
        },
        onDetach: (detached) => {
          this.#ctx.handleNodeDetached(detached);
        },
        onPermanentDiscard: (node, id) => {
          this.#ctx.viewport.ui2d.dispose2DSubtree(node);
          this.#ctx.unregisterSubtreeIds(node, id);
        },
      })
    );
    this.#ctx.state.setSelection([created.id]);
    return created.id;
  }

  getTransformState(nodeId: string): Transform2DSnapshot | null {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.ui2d.getTransform2DState(node);
  }

  setTransformState(
    nodeId: string,
    patch: Partial<Transform2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node || this.#ctx.isEffectivelyLocked(node)) return false;
    const prev = this.#ctx.viewport.ui2d.getTransform2DState(node);
    if (!prev) return false;
    const next = cloneTransform2DSnapshot({ ...prev, ...patch });
    if (areTransform2DEqual(prev, next)) return false;
    this.#ctx.history.execute(
      new SetTransform2DCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => this.#ctx.viewport.ui2d.applyTransform2DState(target, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  setBatchTransformState(
    entries: BatchTransform2DPatchEntry[],
    mergeKey?: string
  ): boolean {
    const items: BatchTransform2DItem[] = [];
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const node = this.#ctx.idMap.getObject<object>(entry.nodeId);
      if (!node || this.#ctx.isEffectivelyLocked(node)) continue;
      const prev = this.#ctx.viewport.ui2d.getTransform2DState(node);
      if (!prev) continue;
      const next = cloneTransform2DSnapshot({ ...prev, ...entry.patch });
      if (areTransform2DEqual(prev, next)) continue;
      items.push({ node, nodeId: entry.nodeId, prev, next });
    }
    if (items.length === 0) return false;
    this.#ctx.history.execute(
      new BatchTransform2DCommand({
        items,
        applyFn: (target, state) => this.#ctx.viewport.ui2d.applyTransform2DState(target, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  resizeSprite2D(
    nodeId: string,
    transformPatch: Partial<Transform2DSnapshot>,
    spritePatch: Partial<Sprite2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node || this.#ctx.isEffectivelyLocked(node)) return false;
    const prevTransform = this.#ctx.viewport.ui2d.getTransform2DState(node);
    const prevSprite = this.#ctx.viewport.ui2d.getSprite2DState(node);
    if (!prevTransform || !prevSprite) return false;

    const nextTransform = cloneTransform2DSnapshot({ ...prevTransform, ...transformPatch });
    const nextSprite = cloneSprite2DSnapshot({ ...prevSprite, ...spritePatch });
    if (
      areTransform2DEqual(prevTransform, nextTransform) &&
      areSprite2DEqual(prevSprite, nextSprite)
    ) {
      return false;
    }

    this.#ctx.history.execute(
      new ResizeSprite2DCommand({
        node,
        nodeId,
        prevTransform,
        nextTransform,
        prevSprite,
        nextSprite,
        applyTransformFn: (target, state) =>
          this.#ctx.viewport.ui2d.applyTransform2DState(target, state),
        applySpriteFn: (target, state) =>
          this.#ctx.viewport.ui2d.applySprite2DState(target, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  nudgeSelectedNodes(dx: number, dy: number): boolean {
    if (dx === 0 && dy === 0) return false;
    if (this.classifySelection() !== '2d') return false;

    const selectedIds = this.#ctx.state.selectedIds;
    const selectedNodes = new Set<object>();
    for (let i = 0; i < selectedIds.length; i += 1) {
      const obj = this.#ctx.idMap.getObject<object>(selectedIds[i]);
      if (obj) selectedNodes.add(obj);
    }

    const entries: BatchTransform2DPatchEntry[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const obj = this.#ctx.idMap.getObject<object>(id);
      if (!obj || this.#ctx.isEffectivelyLocked(obj)) continue;

      let anc = (obj as { parent?: object | null }).parent ?? null;
      let hasSelectedAncestor = false;
      while (anc) {
        if (selectedNodes.has(anc)) {
          hasSelectedAncestor = true;
          break;
        }
        anc = (anc as { parent?: object | null }).parent ?? null;
      }
      if (hasSelectedAncestor) continue;

      const tr = this.#ctx.viewport.ui2d.getTransform2DState(obj);
      if (!tr) continue;
      entries.push({
        nodeId: id,
        patch: {
          offsetX: Math.round(tr.offsetX + dx),
          offsetY: Math.round(tr.offsetY + dy),
        },
      });
    }

    if (entries.length === 0) return false;
    if (entries.length === 1) {
      return this.setTransformState(entries[0].nodeId, entries[0].patch, 'ui2d:nudge');
    }
    return this.setBatchTransformState(entries, 'ui2d:nudge');
  }

  duplicateSelectedNodes(offsetPx: number = 20, isAltDrag: boolean = false): string[] {
    if (this.classifySelection() !== '2d') return [];
    const ui2d = this.#ctx.viewport.ui2d;
    const scene2D = ui2d.scene2D;
    if (!scene2D) return [];

    const selectedIds = this.#ctx.state.selectedIds;
    let effectiveDelta: StepRepeat2DDelta | null = null;
    if (!isAltDrag) {
      effectiveDelta = this.#resolveStepRepeatDelta(selectedIds);
    } else {
      this.#stepRepeatDelta = null;
    }

    const dx = effectiveDelta ? effectiveDelta.dx : offsetPx;
    const dy = effectiveDelta ? effectiveDelta.dy : offsetPx;
    const dRot = effectiveDelta ? effectiveDelta.dRot : 0;
    const ratioSx = effectiveDelta ? effectiveDelta.ratioSx : 1;
    const ratioSy = effectiveDelta ? effectiveDelta.ratioSy : 1;

    const selectedNodes = new Set<object>();
    for (let i = 0; i < selectedIds.length; i += 1) {
      const obj = this.#ctx.idMap.getObject<object>(selectedIds[i]);
      if (obj) selectedNodes.add(obj);
    }

    const items: DuplicateObjectItem<UI2DNodeObject>[] = [];
    const clonedIds: string[] = [];

    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const source = this.#ctx.idMap.getObject<UI2DNodeObject>(id);
      if (!source || this.#ctx.isEffectivelyLocked(source)) continue;

      let anc = (source as { parent?: object | null }).parent ?? null;
      let hasSelectedAncestor = false;
      while (anc) {
        if (selectedNodes.has(anc)) {
          hasSelectedAncestor = true;
          break;
        }
        anc = (anc as { parent?: object | null }).parent ?? null;
      }
      if (hasSelectedAncestor) continue;

      const rawParent = (source as { parent?: unknown }).parent;
      const parent2D =
        rawParent && rawParent !== scene2D ? (rawParent as UI2DNodeObject) : null;
      const cloned = this.#cloneSubtree(source, dx, dy, dRot, ratioSx, ratioSy, true);
      if (!cloned) continue;

      const parentContainer = {
        children: [] as UI2DNodeObject[],
        addChild: (child: UI2DNodeObject) => {
          ui2d.attach2DNode(parent2D, child);
        },
        removeChild: (child: UI2DNodeObject) => {
          ui2d.detach2DNode(child);
        },
      };

      items.push({
        parent: parentContainer,
        clone: cloned.node,
        cloneId: cloned.id,
      });
      clonedIds.push(cloned.id);
    }

    if (items.length === 0) return [];

    this.#ctx.history.execute(
      new DuplicateObjectCommand<UI2DNodeObject>({
        items,
        eventBus: this.#ctx.eventBus,
        onAttach: () => {
          this.#ctx.syncAssetUsage(true);
        },
        onDetach: (clone) => {
          this.#ctx.handleNodeDetached(clone);
        },
        onPermanentDiscard: (clone, cloneId) => {
          ui2d.dispose2DSubtree(clone);
          this.#ctx.unregisterSubtreeIds(clone, cloneId);
        },
      })
    );

    this.#ctx.state.setSelection(clonedIds);
    this.#recordStepRepeatBaseline(clonedIds, effectiveDelta);
    return clonedIds;
  }

  #resolveStepRepeatDelta(selectedIds: string[]): StepRepeat2DDelta | null {
    if (
      selectedIds.length === 0 ||
      selectedIds.length !== this.#stepRepeatIds.length ||
      !selectedIds.every((id, idx) => id === this.#stepRepeatIds[idx])
    ) {
      this.#stepRepeatDelta = null;
      return null;
    }

    const firstId = selectedIds[0];
    const base = this.#stepRepeatBaseline.get(firstId);
    const node = this.#ctx.idMap.getObject<object>(firstId);
    const cur = node ? this.#ctx.viewport.ui2d.getTransform2DState(node) : null;
    if (base && cur) {
      const dx = Math.round(cur.offsetX - base.offsetX);
      const dy = Math.round(cur.offsetY - base.offsetY);
      const dRot = Math.round((cur.rotation - base.rotation) * 10) / 10;
      const ratioSx = base.scaleX > 1e-4 ? cur.scaleX / base.scaleX : 1;
      const ratioSy = base.scaleY > 1e-4 ? cur.scaleY / base.scaleY : 1;
      if (
        dx !== 0 ||
        dy !== 0 ||
        dRot !== 0 ||
        Math.abs(ratioSx - 1) > 1e-3 ||
        Math.abs(ratioSy - 1) > 1e-3
      ) {
        this.#stepRepeatDelta = { dx, dy, dRot, ratioSx, ratioSy };
      }
    }
    return this.#stepRepeatDelta;
  }

  #recordStepRepeatBaseline(clonedIds: string[], delta: StepRepeat2DDelta | null): void {
    this.#stepRepeatIds = [...clonedIds];
    this.#stepRepeatBaseline.clear();
    this.#stepRepeatDelta = delta;
    for (let i = 0; i < clonedIds.length; i += 1) {
      const id = clonedIds[i];
      const obj = this.#ctx.idMap.getObject<object>(id);
      const tr = obj ? this.#ctx.viewport.ui2d.getTransform2DState(obj) : null;
      if (tr) {
        this.#stepRepeatBaseline.set(id, {
          offsetX: tr.offsetX,
          offsetY: tr.offsetY,
          rotation: tr.rotation,
          scaleX: tr.scaleX,
          scaleY: tr.scaleY,
        });
      }
    }
  }

  #cloneSubtree(
    source: UI2DNodeObject,
    dx: number,
    dy: number,
    dRot: number,
    ratioSx: number,
    ratioSy: number,
    isTopLevel: boolean
  ): { node: UI2DNodeObject; id: string } | null {
    const ui2d = this.#ctx.viewport.ui2d;
    const meta = this.#ctx.viewport.getNodeMetadata(source);
    if (!meta || !is2DNodeKind(meta.nodeKind)) return null;

    const baseTr = ui2d.getTransform2DState(source) ?? createDefaultTransform2DSnapshot();
    const nextTr = cloneTransform2DSnapshot({
      ...baseTr,
      offsetX: isTopLevel ? Math.round(baseTr.offsetX + dx) : baseTr.offsetX,
      offsetY: isTopLevel ? Math.round(baseTr.offsetY + dy) : baseTr.offsetY,
      rotation: isTopLevel ? Math.round((baseTr.rotation + dRot) * 10) / 10 : baseTr.rotation,
      scaleX: isTopLevel
        ? Math.max(0.05, Math.round(baseTr.scaleX * ratioSx * 100) / 100)
        : baseTr.scaleX,
      scaleY: isTopLevel
        ? Math.max(0.05, Math.round(baseTr.scaleY * ratioSy * 100) / 100)
        : baseTr.scaleY,
    });
    const baseName = (source as { name?: string }).name || meta.nodeKind;
    const created = ui2d.create2DNode(meta.nodeKind, {
      name: isTopLevel ? `${baseName}_copy` : baseName,
      visible: this.#ctx.nodeMeta.isVisible(source),
      locked: false,
      transform2D: nextTr,
      sprite2D: ui2d.getSprite2DState(source) ?? undefined,
      spriteSheet2D: ui2d.getSpriteSheet2DState(source) ?? undefined,
      textField2D: ui2d.getTextField2DState(source) ?? undefined,
    });
    if (!created) return null;

    const rawChildren = (source as { children?: object[] }).children;
    if (Array.isArray(rawChildren) && rawChildren.length > 0) {
      for (let i = 0; i < rawChildren.length; i += 1) {
        const child = rawChildren[i] as UI2DNodeObject;
        const childMeta = this.#ctx.viewport.getNodeMetadata(child);
        if (!childMeta || !is2DNodeKind(childMeta.nodeKind)) continue;
        const clonedChild = this.#cloneSubtree(child, 0, 0, 0, 1, 1, false);
        if (clonedChild) {
          ui2d.attach2DNode(created.node, clonedChild.node);
        }
      }
    }

    return { node: created.node, id: created.id };
  }

  getSpriteState(nodeId: string): Sprite2DSnapshot | null {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.ui2d.getSprite2DState(node);
  }

  setSpriteState(
    nodeId: string,
    patch: Partial<Sprite2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node || this.#ctx.isEffectivelyLocked(node)) return false;
    const prev = this.#ctx.viewport.ui2d.getSprite2DState(node);
    if (!prev) return false;
    const next = cloneSprite2DSnapshot({ ...prev, ...patch });
    if (areSprite2DEqual(prev, next)) return false;
    this.#ctx.history.execute(
      new SetSprite2DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => {
          const beforeTex =
            this.#ctx.viewport.ui2d.getSprite2DState(target)?.textureAssetId ?? null;
          const ok = this.#ctx.viewport.ui2d.applySprite2DState(target, state);
          if (ok && beforeTex !== state.textureAssetId) {
            this.#ctx.syncAssetUsage(true);
          }
          return ok;
        },
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getSpriteSheetState(nodeId: string): SpriteSheet2DSnapshot | null {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.ui2d.getSpriteSheet2DState(node);
  }

  setSpriteSheetState(
    nodeId: string,
    patch: Partial<SpriteSheet2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node || this.#ctx.isEffectivelyLocked(node)) return false;
    const prev = this.#ctx.viewport.ui2d.getSpriteSheet2DState(node);
    if (!prev) return false;
    const next = cloneSpriteSheet2DSnapshot({ ...prev, ...patch });
    if (areSpriteSheet2DEqual(prev, next)) return false;
    this.#ctx.history.execute(
      new SetSpriteSheet2DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => {
          const beforeTex =
            this.#ctx.viewport.ui2d.getSpriteSheet2DState(target)?.textureAssetId ?? null;
          const ok = this.#ctx.viewport.ui2d.applySpriteSheet2DState(target, state);
          if (ok && beforeTex !== state.textureAssetId) {
            this.#ctx.syncAssetUsage(true);
          }
          return ok;
        },
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  controlSpriteSheetPlayback(nodeId: string, action: 'play' | 'pause' | 'stop'): boolean {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node) return false;
    const ok = this.#ctx.viewport.ui2d.controlSpriteSheet2DPlayback(node, action);
    if (ok) {
      this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'spriteSheet2d',
      });
    }
    return ok;
  }

  getSpriteSheetPlaybackState(nodeId: string): 'play' | 'pause' | 'stop' | null {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.ui2d.getSpriteSheet2DPlaybackState(node);
  }

  getTextFieldState(nodeId: string): TextField2DSnapshot | null {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.ui2d.getTextField2DState(node);
  }

  setTextFieldState(
    nodeId: string,
    patch: Partial<TextField2DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<object>(nodeId);
    if (!node || this.#ctx.isEffectivelyLocked(node)) return false;
    const prev = this.#ctx.viewport.ui2d.getTextField2DState(node);
    if (!prev) return false;
    const next = cloneTextField2DSnapshot({ ...prev, ...patch });
    if (areTextField2DEqual(prev, next)) return false;
    this.#ctx.history.execute(
      new SetTextField2DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => this.#ctx.viewport.ui2d.applyTextField2DState(target, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  classifySelection(): 'none' | '2d' | '3d' | 'mixed' {
    const selectedIds = this.#ctx.state.selectedIds;
    let has2D = false;
    let has3D = false;
    for (let i = 0; i < selectedIds.length; i += 1) {
      const obj = this.#ctx.idMap.getObject<object>(selectedIds[i]);
      if (!obj) continue;
      if (is2DNodeKind(this.#ctx.viewport.getNodeMetadata(obj)?.nodeKind)) {
        has2D = true;
      } else {
        has3D = true;
      }
    }
    if (has2D && has3D) return 'mixed';
    if (has2D) return '2d';
    if (has3D) return '3d';
    return 'none';
  }

  groupSelected2DObjects(): string | null {
    const ui2d = this.#ctx.viewport.ui2d;
    const scene2D = ui2d.scene2D;
    if (!scene2D) return null;

    const selectedIds = this.#ctx.state.selectedIds;
    const candidates: Array<{ node: HierarchyNodeLike; nodeId: string }> = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const obj = this.#ctx.idMap.getObject<object>(id);
      if (
        !obj ||
        this.#ctx.isEffectivelyLocked(obj) ||
        !is2DNodeKind(this.#ctx.viewport.getNodeMetadata(obj)?.nodeKind)
      ) {
        continue;
      }
      const parent = getNodeParentContainer(obj);
      if (!parent) continue;
      candidates.push({
        node: asHierarchyNode(obj),
        nodeId: id,
      });
    }

    const topLevel = filterTopLevelGroupMembers(candidates);
    if (topLevel.length === 0) return null;

    const firstParent = (topLevel[0].node.parent ??
      asSceneContainer<HierarchyNodeLike>(scene2D)) as SceneContainerLike<HierarchyNodeLike>;
    const insertIndex = firstParent.children.indexOf(topLevel[0].node);
    const isGroupRoot = (firstParent as unknown) === (scene2D as unknown);

    const memberScreenPos: Array<{ x: number; y: number }> = [];
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < topLevel.length; i += 1) {
      const pos = this.#resolveScreen2DPosition(topLevel[i].node, scene2D);
      memberScreenPos.push(pos);
      sumX += pos.x;
      sumY += pos.y;
    }

    const groupScreenX = Math.round(sumX / topLevel.length);
    const groupScreenY = Math.round(sumY / topLevel.length);
    const firstTr =
      ui2d.getTransform2DState(topLevel[0].node) ?? createDefaultTransform2DSnapshot();

    const groupTransform2D = this.#computeGroup2DTransform(
      isGroupRoot,
      topLevel.length,
      firstTr,
      firstParent,
      scene2D,
      groupScreenX,
      groupScreenY
    );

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

  reorderNodes(action: LayerOrder2DAction, targetIds?: string[]): boolean {
    const ids = targetIds ?? this.#ctx.state.selectedIds;
    if (ids.length === 0) return false;
    if (!targetIds && this.classifySelection() !== '2d') return false;

    const byParent = new Map<SceneContainerLike<object>, Set<object>>();
    const validIds: string[] = [];

    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      const node = this.#ctx.idMap.getObject<object>(id);
      if (!node || this.#ctx.isEffectivelyLocked(node)) continue;
      if (!is2DNodeKind(this.#ctx.viewport.getNodeMetadata(node)?.nodeKind)) continue;

      const parent = this.#ctx.viewport.findParentContainer(node);
      if (!parent) continue;
      const container = asSceneContainer<object>(parent);
      let group = byParent.get(container);
      if (!group) {
        group = new Set<object>();
        byParent.set(container, group);
      }
      group.add(node);
      validIds.push(id);
    }

    if (byParent.size === 0) return false;

    const plans: Reorder2DContainerPlan[] = [];
    for (const [parent, selectedSet] of byParent.entries()) {
      const userSiblings: object[] = [];
      for (let i = 0; i < parent.children.length; i += 1) {
        const child = parent.children[i];
        if (this.#ctx.idMap.getId(child)) {
          userSiblings.push(child);
        }
      }
      const nextOrder = computeReorderedUserSiblings(userSiblings, selectedSet, action);
      if (nextOrder) {
        plans.push({
          parent,
          prevOrder: userSiblings,
          nextOrder,
        });
      }
    }

    if (plans.length === 0) return false;

    this.#ctx.history.execute(
      new Reorder2DLayerCommand({
        plans,
        targetIds: validIds,
        action,
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
  }

  #resolveScreen2DPosition(container: object, scene2D: object): { x: number; y: number } {
    let x = 0;
    let y = 0;
    let cur: object | null = container;
    let guard = 0;
    while (cur && cur !== scene2D && guard < 128) {
      const c = cur as Partial<HierarchyNodeLike>;
      if (typeof c.x === 'number') x += c.x;
      if (typeof c.y === 'number') y += c.y;
      cur = (c.parent as object | null) ?? null;
      guard += 1;
    }
    return { x, y };
  }

  #computeGroup2DTransform(
    isGroupRoot: boolean,
    memberCount: number,
    firstTr: Transform2DSnapshot,
    firstParent: object,
    scene2D: object,
    groupScreenX: number,
    groupScreenY: number
  ): Transform2DSnapshot {
    if (isGroupRoot) {
      if (memberCount === 1) {
        return cloneTransform2DSnapshot({
          anchor: firstTr.anchor,
          offsetX: firstTr.offsetX,
          offsetY: firstTr.offsetY,
        });
      }
      const ui2d = this.#ctx.viewport.ui2d;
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
      return cloneTransform2DSnapshot({
        anchor: converted.anchor,
        offsetX: Math.round(converted.offsetX),
        offsetY: Math.round(converted.offsetY),
      });
    }
    const parentScreen = this.#resolveScreen2DPosition(firstParent, scene2D);
    return cloneTransform2DSnapshot({
      anchor: UI_ANCHOR_2D.CENTER,
      offsetX: Math.round(groupScreenX - parentScreen.x),
      offsetY: Math.round(groupScreenY - parentScreen.y),
    });
  }
}
