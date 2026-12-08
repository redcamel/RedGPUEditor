import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneTransform2DSnapshot,
  type Transform2DSnapshot,
} from '../UI2DTypes';
import type { SceneContainerLike } from './AddObjectCommand';
import type { EditorCommand } from './EditorCommand';
import { attachChildAt, type HierarchyNodeLike } from './ReparentCommand';

export interface Group2DMemberEntry {
  node: HierarchyNodeLike;
  nodeId: string;
  prevParent: SceneContainerLike<HierarchyNodeLike>;
  prevIndex: number;
  prevTransform2D: Transform2DSnapshot;
  nextTransform2D: Transform2DSnapshot;
}

export interface Group2DSelectionCommandParams {
  groupNode: HierarchyNodeLike;
  groupId: string;
  groupParent: SceneContainerLike<HierarchyNodeLike>;
  groupInsertIndex?: number;
  groupTransform2D: Transform2DSnapshot;
  members: Group2DMemberEntry[];
  applyTransform2D: (node: object, state: Transform2DSnapshot) => boolean;
  eventBus: EditorEventBus;
  prevSelectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  onPermanentDiscard?: (groupNode: HierarchyNodeLike, groupId: string) => void;
}

export class Group2DSelectionCommand implements EditorCommand {
  name: string = 'Group 2D Selection';
  #groupNode: HierarchyNodeLike;
  #groupId: string;
  #groupParent: SceneContainerLike<HierarchyNodeLike>;
  #groupInsertIndex: number | undefined;
  #groupTransform2D: Transform2DSnapshot;
  #members: Group2DMemberEntry[];
  #applyTransform2D: (node: object, state: Transform2DSnapshot) => boolean;
  #eventBus: EditorEventBus;
  #prevSelectedIds: string[];
  #onSelectionChange: ((ids: string[]) => void) | undefined;
  #onPermanentDiscard: ((groupNode: HierarchyNodeLike, groupId: string) => void) | undefined;
  #attached: boolean = false;

  constructor(params: Group2DSelectionCommandParams) {
    if (params.members.length === 0) {
      throw new Error('Group2DSelectionCommand requires at least one 2D member node.');
    }
    this.#groupNode = params.groupNode;
    this.#groupId = params.groupId;
    this.#groupParent = params.groupParent;
    this.#groupInsertIndex = params.groupInsertIndex;
    this.#groupTransform2D = cloneTransform2DSnapshot(params.groupTransform2D);
    this.#members = params.members.map((m) => ({
      node: m.node,
      nodeId: m.nodeId,
      prevParent: m.prevParent,
      prevIndex: m.prevIndex,
      prevTransform2D: cloneTransform2DSnapshot(m.prevTransform2D),
      nextTransform2D: cloneTransform2DSnapshot(m.nextTransform2D),
    }));
    this.#applyTransform2D = params.applyTransform2D;
    this.#eventBus = params.eventBus;
    this.#prevSelectedIds = params.prevSelectedIds
      ? [...params.prevSelectedIds]
      : params.members.map((m) => m.nodeId);
    this.#onSelectionChange = params.onSelectionChange;
    this.#onPermanentDiscard = params.onPermanentDiscard;
  }

  execute(): void {
    attachChildAt(this.#groupParent, this.#groupNode, this.#groupInsertIndex);
    this.#attached = true;
    this.#applyTransform2D(this.#groupNode, cloneTransform2DSnapshot(this.#groupTransform2D));

    for (let i = 0; i < this.#members.length; i += 1) {
      const member = this.#members[i];
      member.prevParent.removeChild(member.node);
      attachChildAt(this.#groupNode, member.node);
      this.#applyTransform2D(member.node, cloneTransform2DSnapshot(member.nextTransform2D));
    }

    this.#onSelectionChange?.([this.#groupId]);
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'reparent',
      targetId: this.#groupId,
    });
  }

  undo(): void {
    for (let i = this.#members.length - 1; i >= 0; i -= 1) {
      const member = this.#members[i];
      this.#groupNode.removeChild(member.node);
      attachChildAt(
        member.prevParent,
        member.node,
        member.prevIndex >= 0 ? member.prevIndex : undefined
      );
      this.#applyTransform2D(member.node, cloneTransform2DSnapshot(member.prevTransform2D));
    }

    this.#groupParent.removeChild(this.#groupNode);
    this.#attached = false;

    this.#onSelectionChange?.([...this.#prevSelectedIds]);
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'reparent',
      targetId: this.#groupId,
    });
  }

  onEvict(): void {
    if (!this.#attached) {
      this.#onPermanentDiscard?.(this.#groupNode, this.#groupId);
    }
  }
}
