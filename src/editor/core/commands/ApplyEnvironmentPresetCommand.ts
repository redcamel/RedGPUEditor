import { EDITOR_EVENT, EditorEventBus } from '../EditorEventBus';
import {
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
} from '../LookDevTypes';
import type { EditorCommand } from './EditorCommand';

export interface ApplyEnvironmentPresetCommandParams {
  sceneId: string;
  presetId: string;
  prevEnv: EnvironmentSnapshot;
  nextEnv: EnvironmentSnapshot;
  applyEnvFn: (state: EnvironmentSnapshot) => boolean;
  lightTarget?: {
    node: object;
    nodeId: string;
    prev: LightSnapshot;
    next: LightSnapshot;
    applyLightFn: (node: object, state: LightSnapshot) => boolean;
  } | null;
  eventBus: EditorEventBus;
}

export class ApplyEnvironmentPresetCommand implements EditorCommand {
  name: string;
  #sceneId: string;
  #prevEnv: EnvironmentSnapshot;
  #nextEnv: EnvironmentSnapshot;
  #applyEnvFn: (state: EnvironmentSnapshot) => boolean;
  #lightTarget: {
    node: object;
    nodeId: string;
    prev: LightSnapshot;
    next: LightSnapshot;
    applyLightFn: (node: object, state: LightSnapshot) => boolean;
  } | null;
  #eventBus: EditorEventBus;

  constructor(params: ApplyEnvironmentPresetCommandParams) {
    this.name = `ApplyEnvironmentPreset(${params.presetId})`;
    this.#sceneId = params.sceneId;
    this.#prevEnv = cloneEnvironmentSnapshot(params.prevEnv);
    this.#nextEnv = cloneEnvironmentSnapshot(params.nextEnv);
    this.#applyEnvFn = params.applyEnvFn;
    this.#lightTarget = params.lightTarget
      ? {
          node: params.lightTarget.node,
          nodeId: params.lightTarget.nodeId,
          prev: cloneLightSnapshot(params.lightTarget.prev),
          next: cloneLightSnapshot(params.lightTarget.next),
          applyLightFn: params.lightTarget.applyLightFn,
        }
      : null;
    this.#eventBus = params.eventBus;
  }

  execute(): void {
    this.#applyEnvFn(cloneEnvironmentSnapshot(this.#nextEnv));
    if (this.#lightTarget) {
      this.#lightTarget.applyLightFn(
        this.#lightTarget.node,
        cloneLightSnapshot(this.#lightTarget.next)
      );
    }
    this.#emit('inspector');
  }

  undo(): void {
    this.#applyEnvFn(cloneEnvironmentSnapshot(this.#prevEnv));
    if (this.#lightTarget) {
      this.#lightTarget.applyLightFn(
        this.#lightTarget.node,
        cloneLightSnapshot(this.#lightTarget.prev)
      );
    }
    this.#emit('history');
  }

  #emit(source: string): void {
    this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: this.#sceneId });
    this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
      targetId: this.#sceneId,
      property: 'environment',
      source,
    });
    if (this.#lightTarget) {
      this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: this.#lightTarget.nodeId,
        property: 'light',
        source,
      });
    }
  }
}
