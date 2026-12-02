import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { EditorCommand } from './EditorCommand';

export interface NamedObjectLike {
  name: string;
}

export interface RenameObjectCommandParams {
  target: NamedObjectLike;
  targetId: string;
  prevName: string;
  nextName: string;
  eventBus: EditorEventBus;
}

export class RenameObjectCommand implements EditorCommand {
  name: string = 'RenameObject';
  #target: NamedObjectLike;
  #targetId: string;
  #prevName: string;
  #nextName: string;
  #eventBus: EditorEventBus;

  constructor(params: RenameObjectCommandParams) {
    this.#target = params.target;
    this.#targetId = params.targetId;
    this.#prevName = params.prevName;
    this.#nextName = params.nextName;
    this.#eventBus = params.eventBus;
  }

  execute(): void {
    this.#target.name = this.#nextName;
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'rename',
      targetId: this.#targetId,
    });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#targetId,
      property: 'name',
      source: 'rename',
    });
  }

  undo(): void {
    this.#target.name = this.#prevName;
    this.#eventBus.emit(EDITOR_EVENT.HIERARCHY_CHANGED, {
      reason: 'rename',
      targetId: this.#targetId,
    });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#targetId,
      property: 'name',
      source: 'history',
    });
  }
}
