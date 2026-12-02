import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  clonePostEffectSnapshot,
  type PostEffectSnapshot,
} from '../RenderDiagnosticsTypes';
import type { EditorCommand } from './EditorCommand';

export interface SetPostEffectPropertyCommandParams {
  sceneId: string;
  prev: PostEffectSnapshot;
  next: PostEffectSnapshot;
  applyFn: (state: PostEffectSnapshot) => boolean;
  eventBus: EditorEventBus;
  mergeKey?: string;
}

export class SetPostEffectPropertyCommand implements EditorCommand {
  name: string = 'SetPostEffectProperty';
  mergeKey?: string;
  #sceneId: string;
  #prev: PostEffectSnapshot;
  #next: PostEffectSnapshot;
  #applyFn: (state: PostEffectSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: SetPostEffectPropertyCommandParams) {
    this.#sceneId = params.sceneId;
    this.#prev = clonePostEffectSnapshot(params.prev);
    this.#next = clonePostEffectSnapshot(params.next);
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
    this.mergeKey = params.mergeKey;
  }

  get sceneId(): string {
    return this.#sceneId;
  }

  get nextState(): PostEffectSnapshot {
    return clonePostEffectSnapshot(this.#next);
  }

  execute(): void {
    this.#applyFn(clonePostEffectSnapshot(this.#next));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyFn(clonePostEffectSnapshot(this.#prev));
    this.#emit('history');
  }

  canMerge(next: EditorCommand): boolean {
    if (!this.mergeKey) return false;
    if (!(next instanceof SetPostEffectPropertyCommand)) return false;
    return next.mergeKey === this.mergeKey && next.sceneId === this.#sceneId;
  }

  merge(next: EditorCommand): void {
    if (!(next instanceof SetPostEffectPropertyCommand)) return;
    this.#next = next.nextState;
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#sceneId });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#sceneId,
      property: 'postEffect',
      source,
    });
  }
}
