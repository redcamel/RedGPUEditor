import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { SceneContainerLike } from './AddObjectCommand';
import type { EditorCommand } from './EditorCommand';
import { captureTransform, type TransformSnapshot } from './SetTransformCommand';

export const DROP_PLACEMENT = Object.freeze({
  BEFORE: 'before',
  INSIDE: 'inside',
  AFTER: 'after',
} as const);

export type DropPlacement = (typeof DROP_PLACEMENT)[keyof typeof DROP_PLACEMENT];

export interface HierarchyNodeLike extends SceneContainerLike<HierarchyNodeLike>, TransformSnapshot {
  parent?: SceneContainerLike<HierarchyNodeLike> | null;
}

export interface ReparentCommandParams {
  node: HierarchyNodeLike;
  nodeId: string;
  prevParent: SceneContainerLike<HierarchyNodeLike>;
  nextParent: SceneContainerLike<HierarchyNodeLike>;
  nextIndex?: number;
  eventBus: EditorEventBus;
  keepWorldTransform?: boolean;
  getWorldPosition?: (container: SceneContainerLike<HierarchyNodeLike>) => {
    x: number;
    y: number;
    z: number;
  };
}

function isDescendantOf(
  ancestor: SceneContainerLike<HierarchyNodeLike>,
  candidate: SceneContainerLike<HierarchyNodeLike>
): boolean {
  if (ancestor === candidate) return true;
  const children = ancestor.children;
  for (let i = 0; i < children.length; i += 1) {
    if (isDescendantOf(children[i], candidate)) {
      return true;
    }
  }
  return false;
}

export function canReparent(
  node: HierarchyNodeLike,
  nextParent: SceneContainerLike<HierarchyNodeLike>
): boolean {
  if (node === (nextParent as unknown)) return false;
  if (isDescendantOf(node, nextParent)) return false;
  return true;
}

export function defaultGetWorldPosition(
  container: SceneContainerLike<HierarchyNodeLike>
): { x: number; y: number; z: number } {
  let x = 0;
  let y = 0;
  let z = 0;
  let current: SceneContainerLike<HierarchyNodeLike> | null | undefined = container;
  let guard = 0;

  while (current && guard < 128) {
    const candidate = current as Partial<HierarchyNodeLike>;
    if (typeof candidate.x === 'number') x += candidate.x;
    if (typeof candidate.y === 'number') y += candidate.y;
    if (typeof candidate.z === 'number') z += candidate.z;
    current = candidate.parent;
    guard += 1;
  }

  return { x, y, z };
}

export function attachChildAt(
  parent: SceneContainerLike<HierarchyNodeLike>,
  node: HierarchyNodeLike,
  index?: number
): void {
  if (typeof index === 'number') {
    const clamped = Math.max(0, Math.min(Math.trunc(index), parent.children.length));
    if (typeof parent.addChildAt === 'function') {
      parent.addChildAt(node, clamped);
      return;
    }
    parent.addChild(node);
    const currentIndex = parent.children.indexOf(node);
    if (currentIndex !== -1 && currentIndex !== clamped) {
      parent.children.splice(currentIndex, 1);
      parent.children.splice(clamped, 0, node);
    }
    return;
  }
  parent.addChild(node);
}

export class ReparentCommand implements EditorCommand {
  name: string = 'Reparent';
  #node: HierarchyNodeLike;
  #nodeId: string;
  #prevParent: SceneContainerLike<HierarchyNodeLike>;
  #nextParent: SceneContainerLike<HierarchyNodeLike>;
  #prevIndex: number;
  #nextIndex: number | undefined;
  #eventBus: EditorEventBus;
  #keepWorldTransform: boolean;
  #prevTransform: TransformSnapshot;
  #nextLocalPosition: { x: number; y: number; z: number };

  constructor(params: ReparentCommandParams) {
    if (!canReparent(params.node, params.nextParent)) {
      throw new Error('Cannot reparent a node into itself or one of its descendants.');
    }

    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#prevParent = params.prevParent;
    this.#nextParent = params.nextParent;
    this.#prevIndex = params.prevParent.children.indexOf(params.node);
    this.#nextIndex = params.nextIndex;
    this.#eventBus = params.eventBus;
    this.#keepWorldTransform = params.keepWorldTransform ?? true;
    this.#prevTransform = captureTransform(params.node);

    const resolveWorldPos = params.getWorldPosition ?? defaultGetWorldPosition;
    if (this.#keepWorldTransform) {
      const prevParentWorld = resolveWorldPos(params.prevParent);
      const nextParentWorld = resolveWorldPos(params.nextParent);
      const nodeWorldX = prevParentWorld.x + this.#prevTransform.x;
      const nodeWorldY = prevParentWorld.y + this.#prevTransform.y;
      const nodeWorldZ = prevParentWorld.z + this.#prevTransform.z;
      this.#nextLocalPosition = {
        x: nodeWorldX - nextParentWorld.x,
        y: nodeWorldY - nextParentWorld.y,
        z: nodeWorldZ - nextParentWorld.z,
      };
    } else {
      this.#nextLocalPosition = {
        x: this.#prevTransform.x,
        y: this.#prevTransform.y,
        z: this.#prevTransform.z,
      };
    }
  }

  execute(): void {
    this.#prevParent.removeChild(this.#node);
    attachChildAt(this.#nextParent, this.#node, this.#nextIndex);
    this.#node.x = this.#nextLocalPosition.x;
    this.#node.y = this.#nextLocalPosition.y;
    this.#node.z = this.#nextLocalPosition.z;

    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'reparent',
      targetId: this.#nodeId,
    });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'transform',
      source: 'reparent',
    });
  }

  undo(): void {
    this.#nextParent.removeChild(this.#node);
    attachChildAt(
      this.#prevParent,
      this.#node,
      this.#prevIndex >= 0 ? this.#prevIndex : undefined
    );
    this.#node.x = this.#prevTransform.x;
    this.#node.y = this.#prevTransform.y;
    this.#node.z = this.#prevTransform.z;
    this.#node.rotationX = this.#prevTransform.rotationX;
    this.#node.rotationY = this.#prevTransform.rotationY;
    this.#node.rotationZ = this.#prevTransform.rotationZ;
    this.#node.scaleX = this.#prevTransform.scaleX;
    this.#node.scaleY = this.#prevTransform.scaleY;
    this.#node.scaleZ = this.#prevTransform.scaleZ;

    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'reparent',
      targetId: this.#nodeId,
    });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'transform',
      source: 'history',
    });
  }
}
