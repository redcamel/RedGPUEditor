import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import type { EditorCommand } from './EditorCommand';

export interface ApplyEnvironmentCommandParams {
  sceneId: string;
  prevEnvironmentAssetId: string | null;
  nextEnvironmentAssetId: string | null;
  applyFn: (assetId: string | null) => boolean;
  eventBus: EditorEventBus;
}

export class ApplyEnvironmentCommand implements EditorCommand {
  name: string = 'ApplyEnvironment';
  #sceneId: string;
  #prevEnvironmentAssetId: string | null;
  #nextEnvironmentAssetId: string | null;
  #applyFn: (assetId: string | null) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: ApplyEnvironmentCommandParams) {
    this.#sceneId = params.sceneId;
    this.#prevEnvironmentAssetId = params.prevEnvironmentAssetId;
    this.#nextEnvironmentAssetId = params.nextEnvironmentAssetId;
    this.#applyFn = params.applyFn;
    this.#eventBus = params.eventBus;
  }

  execute(): void {
    this.#applyFn(this.#nextEnvironmentAssetId);
    this.#emit(this.#nextEnvironmentAssetId);
  }

  undo(): void {
    this.#applyFn(this.#prevEnvironmentAssetId);
    this.#emit(this.#prevEnvironmentAssetId);
  }

  #emit(activeAssetId: string | null): void {
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#sceneId });
    this.#eventBus.emit(EDITOR_EVENT.ASSETS_CHANGED, {
      reason: 'update',
      assetId: activeAssetId ?? undefined,
    });
  }
}
