import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT } from '../core/EditorEventBus';
import { asTransformTarget } from '../core/redgpuTypeAdapters';
import {
  BatchNodeFlagsCommand,
  type BatchNodeFlagsItem,
} from '../core/commands/BatchPropertyCommands';
import {
  BatchTransformCommand,
  type BatchTransformItem,
} from '../core/commands/BatchTransformCommand';
import { SetNodeFlagsCommand } from '../core/commands/SetNodeFlagsCommand';
import {
  SetTransformCommand,
  captureTransform,
  type TransformSnapshot,
} from '../core/commands/SetTransformCommand';
import type { EditorControllerContext } from './EditorControllerContext';

export class SceneTransformController {
  #ctx: EditorControllerContext;
  #pendingAltDragBaseline: Map<string, TransformSnapshot> | null = null;
  #stepRepeatDelta: { trackedIds: Set<string>; delta: TransformSnapshot } | null = null;

  constructor(ctx: EditorControllerContext) {
    this.#ctx = ctx;
  }

  recordAltDragBaseline(activeIds: string[]): void {
    const baseline = new Map<string, TransformSnapshot>();
    for (let i = 0; i < activeIds.length; i += 1) {
      const tf = this.getObjectTransform(activeIds[i]);
      if (tf) baseline.set(activeIds[i], tf);
    }
    this.#pendingAltDragBaseline = baseline.size > 0 ? baseline : null;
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

  resolveStepRepeatDelta(
    selectedIds: string[],
    offsetX?: number
  ): TransformSnapshot | null {
    if (offsetX !== undefined || !this.#stepRepeatDelta) return null;
    const tracked = this.#stepRepeatDelta.trackedIds;
    if (
      selectedIds.length !== tracked.size ||
      selectedIds.some((id) => !tracked.has(id))
    ) {
      return null;
    }
    return this.#stepRepeatDelta.delta;
  }

  updateStepRepeatTracking(trackedIds: string[], delta: TransformSnapshot): void {
    this.#stepRepeatDelta = { trackedIds: new Set(trackedIds), delta };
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

  resetSelectedTransforms(): boolean {
    const selectedIds = this.#ctx.state.selectedIds;
    if (selectedIds.length === 0) return false;

    const items: BatchTransformItem[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const obj = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(id);
      if (!obj || this.#ctx.isEffectivelyLocked(obj)) continue;
      const target = asTransformTarget(obj);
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
        target: asTransformTarget(mesh),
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

  applyBatchTransformUpdates(
    updates: Array<{ id: string; prev: TransformSnapshot; next: TransformSnapshot }>,
    mergeKey?: string,
    source: string = 'inspector'
  ): void {
    const items: BatchTransformItem[] = [];
    for (let i = 0; i < updates.length; i += 1) {
      const u = updates[i];
      const mesh = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(u.id);
      if (!mesh || this.#ctx.isEffectivelyLocked(mesh)) continue;
      items.push({
        target: asTransformTarget(mesh),
        targetId: u.id,
        prev: u.prev,
        next: u.next,
      });
    }
    if (items.length > 0) {
      this.applyBatchTransform(items, mergeKey, source);
    }
  }

  setNodesScaleLocked(nodeIds: string[], locked: boolean): void {
    if (nodeIds.length === 0) return;
    let targetId: string | undefined;
    for (let i = 0; i < nodeIds.length; i += 1) {
      const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeIds[i]);
      if (node) {
        this.#ctx.nodeMeta.setScaleLocked(node, locked);
        if (!targetId) targetId = nodeIds[i];
      }
    }
    if (targetId) {
      this.#ctx.eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
        reason: 'rename',
        targetId,
      });
    }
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
    return captureTransform(asTransformTarget(mesh));
  }
}
