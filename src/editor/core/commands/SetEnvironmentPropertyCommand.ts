import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneEnvironmentSnapshot,
  type EnvironmentSnapshot,
} from '../LookDevTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetEnvironmentPropertyCommandParams {
  sceneId: string;
  prev: EnvironmentSnapshot;
  next: EnvironmentSnapshot;
  applyFn: (state: EnvironmentSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetEnvironmentPropertyCommand implements EditorCommand {
  name: string = 'SetEnvironmentProperty';
  mergeKey?: string;
  #sceneId: string;
  #prev: EnvironmentSnapshot;
  #next: EnvironmentSnapshot;
  #applyFn: (state: EnvironmentSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetEnvironmentPropertyCommandParams) {
    this.#sceneId = params.sceneId;
    this.#prev = cloneEnvironmentSnapshot(params.prev);
    this.#next = cloneEnvironmentSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get sceneId(): string {
    return this.#sceneId;
  }

  get nextState(): EnvironmentSnapshot {
    return cloneEnvironmentSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(cloneEnvironmentSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(cloneEnvironmentSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetEnvironmentPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.sceneId === this.#sceneId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetEnvironmentPropertyCommand)) return;
    this.#next = next.nextState;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#sceneId });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#sceneId,
      property: 'environment',
      source,
    });
  }
}
