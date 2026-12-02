import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { SceneContainerLike } from './AddObjectCommand';
import type { EditorCommand } from './EditorCommand';

export interface DuplicateObjectItem<TChild = unknown> {
  parent: SceneContainerLike<TChild>;
  clone: TChild;
  cloneId: string;
}

export interface DuplicateObjectCommandParams<TChild = unknown> {
  items: DuplicateObjectItem<TChild>[];
  eventBus: EditorEventBus;
  onAttach?: (clone: TChild) => void;
  onDetach?: (clone: TChild) => void;
  onPermanentDiscard?: (clone: TChild, cloneId: string) => void;
}

export class DuplicateObjectCommand<TChild = unknown> implements EditorCommand {
  name: string = 'DuplicateObject';
  #items: DuplicateObjectItem<TChild>[];
  #eventBus: EditorEventBus;
  #onAttach?: (clone: TChild) => void;
  #onDetach?: (clone: TChild) => void;
  #onPermanentDiscard?: (clone: TChild, cloneId: string) => void;
  #isAttached: boolean = false;

  constructor(params: DuplicateObjectCommandParams<TChild>) {
    this.#items = [...params.items];
    this.#eventBus = params.eventBus;
    this.#onAttach = params.onAttach;
    this.#onDetach = params.onDetach;
    this.#onPermanentDiscard = params.onPermanentDiscard;
  }

  execute(): void {
    for (let i = 0; i < this.#items.length; i += 1) {
      const item = this.#items[i];
      item.parent.addChild(item.clone);
      this.#onAttach?.(item.clone);
    }
    this.#isAttached = true;
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'add',
      targetId: this.#items.length > 0 ? this.#items[0].cloneId : undefined,
    });
  }

  undo(): void {
    for (let i = this.#items.length - 1; i >= 0; i -= 1) {
      const item = this.#items[i];
      item.parent.removeChild(item.clone);
      this.#onDetach?.(item.clone);
    }
    this.#isAttached = false;
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'remove',
      targetId: this.#items.length > 0 ? this.#items[0].cloneId : undefined,
    });
  }

  onEvict(): void {
    if (!this.#isAttached) {
      for (let i = 0; i < this.#items.length; i += 1) {
        const item = this.#items[i];
        this.#onPermanentDiscard?.(item.clone, item.cloneId);
      }
    }
  }
}
