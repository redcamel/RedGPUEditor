import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { EditorCommand } from './EditorCommand';

export interface SceneContainerLike<TChild = unknown> {
  children: TChild[];
  addChild(child: TChild): unknown;
  addChildAt?(child: TChild, index: number): unknown;
  removeChild(child: TChild): unknown;
}

export interface AddObjectCommandParams<TChild = unknown> {
  parent: SceneContainerLike<TChild>;
  object: TChild;
  objectId: string;
  eventBus: EditorEventBus;
  onAttach?: (object: TChild) => void;
  onDetach?: (object: TChild) => void;
  onPermanentDiscard?: (object: TChild, objectId: string) => void;
}

export class AddObjectCommand<TChild = unknown> implements EditorCommand {
  name: string = 'AddObject';
  #parent: SceneContainerLike<TChild>;
  #object: TChild;
  #objectId: string;
  #eventBus: EditorEventBus;
  #onAttach?: (object: TChild) => void;
  #onDetach?: (object: TChild) => void;
  #onPermanentDiscard?: (object: TChild, objectId: string) => void;
  #isAttached: boolean = false;

  constructor(params: AddObjectCommandParams<TChild>) {
    this.#parent = params.parent;
    this.#object = params.object;
    this.#objectId = params.objectId;
    this.#eventBus = params.eventBus;
    this.#onAttach = params.onAttach;
    this.#onDetach = params.onDetach;
    this.#onPermanentDiscard = params.onPermanentDiscard;
  }

  execute(): void {
    this.#parent.addChild(this.#object);
    this.#onAttach?.(this.#object);
    this.#isAttached = true;
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'add',
      targetId: this.#objectId,
    });
  }

  undo(): void {
    this.#parent.removeChild(this.#object);
    this.#onDetach?.(this.#object);
    this.#isAttached = false;
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'remove',
      targetId: this.#objectId,
    });
  }

  onEvict(): void {
    if (!this.#isAttached) {
      this.#onPermanentDiscard?.(this.#object, this.#objectId);
    }
  }
}
