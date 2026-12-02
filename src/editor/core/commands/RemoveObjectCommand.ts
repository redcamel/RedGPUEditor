import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { SceneContainerLike } from './AddObjectCommand';
import type { EditorCommand } from './EditorCommand';

export interface RemoveObjectCommandParams<TChild = unknown> {
  parent: SceneContainerLike<TChild>;
  object: TChild;
  objectId: string;
  eventBus: EditorEventBus;
  onAttach?: (object: TChild) => void;
  onDetach?: (object: TChild) => void;
  onPermanentRemove?: (object: TChild, objectId: string) => void;
}

export class RemoveObjectCommand<TChild = unknown> implements EditorCommand {
  name: string = 'RemoveObject';
  #parent: SceneContainerLike<TChild>;
  #object: TChild;
  #objectId: string;
  #eventBus: EditorEventBus;
  #onAttach?: (object: TChild) => void;
  #onDetach?: (object: TChild) => void;
  #onPermanentRemove?: (object: TChild, objectId: string) => void;
  #isRemoved: boolean = false;

  constructor(params: RemoveObjectCommandParams<TChild>) {
    this.#parent = params.parent;
    this.#object = params.object;
    this.#objectId = params.objectId;
    this.#eventBus = params.eventBus;
    this.#onAttach = params.onAttach;
    this.#onDetach = params.onDetach;
    this.#onPermanentRemove = params.onPermanentRemove;
  }

  execute(): void {
    this.#parent.removeChild(this.#object);
    this.#onDetach?.(this.#object);
    this.#isRemoved = true;
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'remove',
      targetId: this.#objectId,
    });
  }

  undo(): void {
    this.#parent.addChild(this.#object);
    this.#onAttach?.(this.#object);
    this.#isRemoved = false;
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'add',
      targetId: this.#objectId,
    });
  }

  onEvict(): void {
    if (this.#isRemoved) {
      this.#onPermanentRemove?.(this.#object, this.#objectId);
    }
  }
}
