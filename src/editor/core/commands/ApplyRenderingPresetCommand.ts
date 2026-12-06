import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import { cloneEnvironmentSnapshot, type EnvironmentSnapshot } from '../LookDevTypes';
import { clonePostEffectSnapshot, type PostEffectSnapshot } from '../RenderDiagnosticsTypes';
import type { EditorCommand } from './EditorCommand';

export interface ApplyRenderingPresetCommandParams {
  sceneId: string;
  presetId: string;
  prevEnv: EnvironmentSnapshot;
  nextEnv: EnvironmentSnapshot;
  applyEnvFn: (state: EnvironmentSnapshot) => boolean;
  prevPostEffect: PostEffectSnapshot;
  nextPostEffect: PostEffectSnapshot;
  applyPostEffectFn: (state: PostEffectSnapshot) => boolean;
  eventBus: EditorEventBus;
}

export class ApplyRenderingPresetCommand implements EditorCommand {
  name: string;
  #sceneId: string;
  #prevEnv: EnvironmentSnapshot;
  #nextEnv: EnvironmentSnapshot;
  #applyEnvFn: (state: EnvironmentSnapshot) => boolean;
  #prevPostEffect: PostEffectSnapshot;
  #nextPostEffect: PostEffectSnapshot;
  #applyPostEffectFn: (state: PostEffectSnapshot) => boolean;
  #eventBus: EditorEventBus;

  constructor(params: ApplyRenderingPresetCommandParams) {
    this.name = `ApplyRenderingPreset(${params.presetId})`;
    this.#sceneId = params.sceneId;
    this.#prevEnv = cloneEnvironmentSnapshot(params.prevEnv);
    this.#nextEnv = cloneEnvironmentSnapshot(params.nextEnv);
    this.#applyEnvFn = params.applyEnvFn;
    this.#prevPostEffect = clonePostEffectSnapshot(params.prevPostEffect);
    this.#nextPostEffect = clonePostEffectSnapshot(params.nextPostEffect);
    this.#applyPostEffectFn = params.applyPostEffectFn;
    this.#eventBus = params.eventBus;
  }

  execute(): void {
    this.#applyEnvFn(cloneEnvironmentSnapshot(this.#nextEnv));
    this.#applyPostEffectFn(clonePostEffectSnapshot(this.#nextPostEffect));
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyEnvFn(cloneEnvironmentSnapshot(this.#prevEnv));
    this.#applyPostEffectFn(clonePostEffectSnapshot(this.#prevPostEffect));
    this.#emit('history');
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#sceneId });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#sceneId,
      property: 'environment',
      source,
    });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#sceneId,
      property: 'postEffect',
      source,
    });
  }
}
