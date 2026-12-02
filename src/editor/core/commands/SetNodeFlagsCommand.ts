import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import { SceneNodeMeta, type NodeEditorFlags } from '../SceneNodeMeta';
import type { EditorCommand } from './EditorCommand';

export interface SetNodeFlagsCommandParams {
  node: object;
  nodeId: string;
  nodeMeta: SceneNodeMeta;
  nextFlags: Partial<NodeEditorFlags>;
  eventBus: EditorEventBus;
  onSyncFlags?: (node: object, flags: NodeEditorFlags) => void;
}

export class SetNodeFlagsCommand implements EditorCommand {
  name: string = 'SetNodeFlags';
  #node: object;
  #nodeId: string;
  #nodeMeta: SceneNodeMeta;
  #prevFlags: NodeEditorFlags;
  #nextFlags: NodeEditorFlags;
  #eventBus: EditorEventBus;
  #onSyncFlags?: (node: object, flags: NodeEditorFlags) => void;

  constructor(params: SetNodeFlagsCommandParams) {
    this.#node = params.node;
    this.#nodeId = params.nodeId;
    this.#nodeMeta = params.nodeMeta;
    const current = params.nodeMeta.getFlags(params.node);
    this.#prevFlags = { ...current };
    this.#nextFlags = {
      visible: params.nextFlags.visible ?? current.visible,
      locked: params.nextFlags.locked ?? current.locked,
    };
    this.#eventBus = params.eventBus;
    this.#onSyncFlags = params.onSyncFlags;
  }

  execute(): void {
    this.#apply(this.#nextFlags);
  }

  undo(): void {
    this.#apply(this.#prevFlags);
  }

  #apply(flags: NodeEditorFlags): void {
    this.#nodeMeta.setVisible(this.#node, flags.visible);
    this.#nodeMeta.setLocked(this.#node, flags.locked);
    this.#onSyncFlags?.(this.#node, flags);
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#nodeId,
      property: 'flags',
      source: 'flags',
    });
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'rename',
      targetId: this.#nodeId,
    });
  }
}
