import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { SceneContainerLike } from './AddObjectCommand';
import type { EditorCommand } from './EditorCommand';
import type { HierarchyNodeLike } from './ReparentCommand';
import { applyTransform, captureTransform, type TransformSnapshot } from './SetTransformCommand';

export interface GroupMemberEntry {
  node: HierarchyNodeLike;
  nodeId: string;
  prevParent: SceneContainerLike<HierarchyNodeLike>;
}

export interface GroupSelectionCommandParams {
  groupNode: HierarchyNodeLike;
  groupId: string;
  groupParent: SceneContainerLike<HierarchyNodeLike>;
  groupInsertIndex?: number;
  members: GroupMemberEntry[];
  eventBus: EditorEventBus;
  getWorldPosition?: (container: SceneContainerLike<HierarchyNodeLike>) => {
    x: number;
    y: number;
    z: number;
  };
  onSelectionChange?: (ids: string[]) => void;
  prevSelectedIds?: string[];
  onPermanentDiscard?: (groupNode: HierarchyNodeLike, groupId: string) => void;
}

interface CapturedMemberState {
  node: HierarchyNodeLike;
  nodeId: string;
  prevParent: SceneContainerLike<HierarchyNodeLike>;
  prevIndex: number;
  prevTransform: TransformSnapshot;
  nextLocalPosition: { x: number; y: number; z: number };
}

function defaultGetWorldPosition(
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

function attachChildAt(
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

/**
 * Filters out nodes whose ancestor is already included in the candidate list
 * so grouping never creates cyclic or redundant reparenting.
 */
export function filterTopLevelGroupMembers<T extends HierarchyNodeLike>(
  candidates: Array<{ node: T; nodeId: string }>
): Array<{ node: T; nodeId: string }> {
  const candidateNodes = new Set<unknown>(candidates.map((item) => item.node));
  const result: Array<{ node: T; nodeId: string }> = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const item = candidates[i];
    let current = item.node.parent;
    let hasSelectedAncestor = false;
    let guard = 0;
    while (current && guard < 128) {
      if (candidateNodes.has(current)) {
        hasSelectedAncestor = true;
        break;
      }
      current = (current as Partial<HierarchyNodeLike>).parent;
      guard += 1;
    }
    if (!hasSelectedAncestor) {
      result.push(item);
    }
  }
  return result;
}

export class GroupSelectionCommand implements EditorCommand {
  name: string = 'Group Selection';
  #groupNode: HierarchyNodeLike;
  #groupId: string;
  #groupParent: SceneContainerLike<HierarchyNodeLike>;
  #groupInsertIndex: number | undefined;
  #groupLocalPosition: { x: number; y: number; z: number };
  #members: CapturedMemberState[];
  #eventBus: EditorEventBus;
  #onSelectionChange: ((ids: string[]) => void) | undefined;
  #prevSelectedIds: string[];
  #onPermanentDiscard: ((groupNode: HierarchyNodeLike, groupId: string) => void) | undefined;
  #attached: boolean = false;

  constructor(params: GroupSelectionCommandParams) {
    if (params.members.length === 0) {
      throw new Error('GroupSelectionCommand requires at least one member node.');
    }

    this.#groupNode = params.groupNode;
    this.#groupId = params.groupId;
    this.#groupParent = params.groupParent;
    this.#groupInsertIndex = params.groupInsertIndex;
    this.#eventBus = params.eventBus;
    this.#onSelectionChange = params.onSelectionChange;
    this.#prevSelectedIds = params.prevSelectedIds
      ? [...params.prevSelectedIds]
      : params.members.map((m) => m.nodeId);
    this.#onPermanentDiscard = params.onPermanentDiscard;

    const resolveWorldPos = params.getWorldPosition ?? defaultGetWorldPosition;
    const groupParentWorld = resolveWorldPos(params.groupParent);

    const worldPositions: Array<{ x: number; y: number; z: number }> = [];
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;

    for (let i = 0; i < params.members.length; i += 1) {
      const m = params.members[i];
      const prevParentWorld = resolveWorldPos(m.prevParent);
      const wx = prevParentWorld.x + m.node.x;
      const wy = prevParentWorld.y + m.node.y;
      const wz = prevParentWorld.z + m.node.z;
      worldPositions.push({ x: wx, y: wy, z: wz });
      sumX += wx;
      sumY += wy;
      sumZ += wz;
    }

    const invCount = 1 / params.members.length;
    const groupWorldX = sumX * invCount;
    const groupWorldY = sumY * invCount;
    const groupWorldZ = sumZ * invCount;

    this.#groupLocalPosition = {
      x: groupWorldX - groupParentWorld.x,
      y: groupWorldY - groupParentWorld.y,
      z: groupWorldZ - groupParentWorld.z,
    };

    this.#members = params.members.map((m, idx) => ({
      node: m.node,
      nodeId: m.nodeId,
      prevParent: m.prevParent,
      prevIndex: m.prevParent.children.indexOf(m.node),
      prevTransform: captureTransform(m.node),
      nextLocalPosition: {
        x: worldPositions[idx].x - groupWorldX,
        y: worldPositions[idx].y - groupWorldY,
        z: worldPositions[idx].z - groupWorldZ,
      },
    }));
  }

  execute(): void {
    this.#groupNode.x = this.#groupLocalPosition.x;
    this.#groupNode.y = this.#groupLocalPosition.y;
    this.#groupNode.z = this.#groupLocalPosition.z;
    this.#groupNode.rotationX = 0;
    this.#groupNode.rotationY = 0;
    this.#groupNode.rotationZ = 0;
    this.#groupNode.scaleX = 1;
    this.#groupNode.scaleY = 1;
    this.#groupNode.scaleZ = 1;

    attachChildAt(this.#groupParent, this.#groupNode, this.#groupInsertIndex);
    this.#attached = true;

    for (let i = 0; i < this.#members.length; i += 1) {
      const member = this.#members[i];
      member.prevParent.removeChild(member.node);
      attachChildAt(this.#groupNode, member.node);
      member.node.x = member.nextLocalPosition.x;
      member.node.y = member.nextLocalPosition.y;
      member.node.z = member.nextLocalPosition.z;
    }

    this.#onSelectionChange?.([this.#groupId]);
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'reparent',
      targetId: this.#groupId,
    });
  }

  undo(): void {
    // Restore in original order so sibling indices remain accurate
    for (let i = 0; i < this.#members.length; i += 1) {
      const member = this.#members[i];
      this.#groupNode.removeChild(member.node);
      attachChildAt(
        member.prevParent,
        member.node,
        member.prevIndex >= 0 ? member.prevIndex : undefined
      );
      applyTransform(member.node, member.prevTransform);
    }

    this.#groupParent.removeChild(this.#groupNode);
    this.#attached = false;

    this.#onSelectionChange?.(this.#prevSelectedIds);
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'reparent',
      targetId: this.#groupId,
    });
  }

  dispose(): void {
    if (!this.#attached) {
      this.#onPermanentDiscard?.(this.#groupNode, this.#groupId);
    }
  }
}
