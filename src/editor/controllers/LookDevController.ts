import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../core/AssetRegistry';
import { EDITOR_EVENT } from '../core/EditorEventBus';
import { resolveEnvironmentPreset } from '../core/EnvironmentPresets';
import {
  SKY_MODE,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
} from '../core/LookDevTypes';
import {
  createGeneralPostEffectEntry,
  getGeneralPostEffectDefinition,
  reorderGeneralPostEffects,
  type GeneralPostEffectDropPosition,
  type GeneralPostEffectKind,
  type GeneralPostEffectParamValue,
} from '../core/PostEffectCatalog';
import {
  cloneCameraSnapshot,
  clonePostEffectSnapshot,
  type CameraSnapshot,
  type PostEffectSnapshot,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneCustomShaderSnapshot,
  cloneLakeSnapshot,
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  cloneTextField3DSnapshot,
  cloneWindSnapshot,
  type CustomShaderSnapshot,
  type LakeSnapshot,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
  type TextField3DSnapshot,
  type WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import { resolveParticlePresetSnapshot } from '../core/ParticlePresets';
import {
  cloneParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../core/ParticleTypes';
import { SetParticleEmitterPropertyCommand } from '../core/commands/SetParticleEmitterPropertyCommand';
import type { ParticlePlaybackAction } from '../viewport/ViewportParticleNodeHelper';
import { ApplyEnvironmentCommand } from '../core/commands/ApplyEnvironmentCommand';
import {
  buildRenderingPresetPostEffect,
  getRenderingPresetById,
} from '../core/RenderingPresets';
import { ApplyEnvironmentPresetCommand } from '../core/commands/ApplyEnvironmentPresetCommand';
import { ApplyRenderingPresetCommand } from '../core/commands/ApplyRenderingPresetCommand';
import {
  SetNodeComponentCommand,
  SetSceneSimulationCommand,
} from '../core/commands/RuntimePropertyCommands';
import { SetCameraPropertyCommand } from '../core/commands/SetCameraPropertyCommand';
import { SetEnvironmentPropertyCommand } from '../core/commands/SetEnvironmentPropertyCommand';
import { SetLightPropertyCommand } from '../core/commands/SetLightPropertyCommand';
import { SetPostEffectPropertyCommand } from '../core/commands/SetPostEffectPropertyCommand';
import {
  SetSprite3DPropertyCommand,
  SetSpriteSheet3DPropertyCommand,
} from '../core/commands/SetSpritePropertyCommand';
import { SetTextField3DPropertyCommand } from '../core/commands/SetTextFieldPropertyCommand';
import type { EditorControllerContext } from './EditorControllerContext';

export class LookDevController {
  #ctx: EditorControllerContext;
  #pendingEnvironmentAssetId: string | null = null;

  constructor(ctx: EditorControllerContext) {
    this.#ctx = ctx;
  }

  applyEnvironmentInternal(assetId: string | null): boolean {
    if (assetId === null) {
      this.#pendingEnvironmentAssetId = null;
      return this.#ctx.viewport.applyEnvironmentAsset(null);
    }
    const cubeUrls = this.#ctx.assetImporter.acquireHdrCubeFaceUrls(assetId);
    if (!cubeUrls) {
      this.#pendingEnvironmentAssetId = assetId;
      const entry = this.#ctx.assetRegistry.get(assetId);
      const taskId = this.#ctx.tasks.begin({
        category: 'environment',
        label: 'Applying HDR environment',
        detail: entry?.name,
      });
      void this.#ctx.assetImporter
        .acquireHdrCubeFaceUrlsAsync(assetId)
        .then((loadedUrls) => {
          if (loadedUrls && this.#pendingEnvironmentAssetId === assetId) {
            this.#pendingEnvironmentAssetId = null;
            this.#ctx.viewport.applyEnvironmentAsset({ assetId, source: loadedUrls });
          }
        })
        .finally(() => {
          this.#ctx.tasks.end(taskId);
        });
      return false;
    }
    this.#pendingEnvironmentAssetId = null;
    return this.#ctx.viewport.applyEnvironmentAsset({
      assetId,
      source: cubeUrls,
    });
  }

  applyEnvironmentAsset(hdrAssetId: string | null): boolean {
    if (!this.#ctx.viewport.view) return false;

    if (hdrAssetId !== null) {
      const entry = this.#ctx.assetRegistry.get(hdrAssetId);
      if (!entry || entry.kind !== ASSET_KIND.HDR) return false;
      if (!this.#ctx.assetImporter.acquireHdrCubeFaceUrls(hdrAssetId)) {
        this.#pendingEnvironmentAssetId = hdrAssetId;
        const taskId = this.#ctx.tasks.begin({
          category: 'environment',
          label: 'Applying HDR environment',
          detail: entry.name,
        });
        void this.#ctx.assetImporter
          .acquireHdrCubeFaceUrlsAsync(hdrAssetId)
          .then((loadedUrls) => {
            if (loadedUrls && this.#pendingEnvironmentAssetId === hdrAssetId) {
              this.#pendingEnvironmentAssetId = null;
              this.applyEnvironmentAsset(hdrAssetId);
            }
          })
          .finally(() => {
            this.#ctx.tasks.end(taskId);
          });
        return false;
      }
    } else {
      this.#pendingEnvironmentAssetId = null;
    }

    const prevEnvironmentAssetId = this.#ctx.viewport.environmentAssetId;
    if (prevEnvironmentAssetId === hdrAssetId) return false;

    this.#ctx.history.execute(
      new ApplyEnvironmentCommand({
        sceneId: this.#ctx.state.sceneId,
        prevEnvironmentAssetId,
        nextEnvironmentAssetId: hdrAssetId,
        applyFn: (assetId) => this.applyEnvironmentInternal(assetId),
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
  }

  getLightState(nodeId: string): LightSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.getLightState(node);
  }

  setLightState(nodeId: string, patch: Partial<LightSnapshot>, mergeKey?: string): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = this.#ctx.viewport.getLightState(node);
    if (!prev) return false;

    const next = cloneLightSnapshot({ ...prev, ...patch, kind: prev.kind });
    if (next.outerCutoff < next.innerCutoff) {
      next.outerCutoff = next.innerCutoff;
    }

    this.#ctx.history.execute(
      new SetLightPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#ctx.viewport.applyLightState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getEnvironmentState(): EnvironmentSnapshot {
    return this.#ctx.viewport.getEnvironmentState();
  }

  setEnvironmentState(patch: Partial<EnvironmentSnapshot>, mergeKey?: string): boolean {
    if (!this.#ctx.viewport.view) return false;

    const prev = this.#ctx.viewport.getEnvironmentState();
    const mergedPatch: Partial<EnvironmentSnapshot> = { ...patch };
    if (mergedPatch.skyMode !== undefined && mergedPatch.useSkyAtmosphere === undefined) {
      mergedPatch.useSkyAtmosphere = mergedPatch.skyMode === SKY_MODE.ATMOSPHERE;
    } else if (mergedPatch.skyMode === undefined && mergedPatch.useSkyAtmosphere !== undefined) {
      mergedPatch.skyMode = mergedPatch.useSkyAtmosphere
        ? SKY_MODE.ATMOSPHERE
        : prev.skyMode === SKY_MODE.ATMOSPHERE
          ? SKY_MODE.SKYBOX
          : prev.skyMode;
    }
    const next = cloneEnvironmentSnapshot({ ...prev, ...mergedPatch });

    this.#ctx.history.execute(
      new SetEnvironmentPropertyCommand({
        sceneId: this.#ctx.state.sceneId,
        prev,
        next,
        applyFn: (state) => this.#ctx.viewport.applyEnvironmentState(state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getPrimaryDirectionalLightId(): string | null {
    const node = this.#ctx.viewport.getPrimaryDirectionalLightNode();
    return node ? this.#ctx.idMap.getId(node) ?? null : null;
  }

  applyEnvironmentPreset(presetId: string): boolean {
    if (!this.#ctx.viewport.view) return false;

    const prevEnv = this.#ctx.viewport.getEnvironmentState();
    const lightNode = this.#ctx.viewport.getPrimaryDirectionalLightNode();
    const lightNodeId = lightNode ? this.#ctx.idMap.getId(lightNode) ?? null : null;
    const prevLight =
      lightNode && lightNodeId && !this.#ctx.nodeMeta.isLocked(lightNode)
        ? this.#ctx.viewport.getLightState(lightNode)
        : null;

    const resolved = resolveEnvironmentPreset(presetId, prevEnv, prevLight);
    if (!resolved) return false;

    this.#ctx.history.execute(
      new ApplyEnvironmentPresetCommand({
        sceneId: this.#ctx.state.sceneId,
        presetId,
        prevEnv,
        nextEnv: resolved.environment,
        applyEnvFn: (state) => this.#ctx.viewport.applyEnvironmentState(state),
        lightTarget:
          lightNode && lightNodeId && prevLight && resolved.directionalLight
            ? {
                node: lightNode,
                nodeId: lightNodeId,
                prev: prevLight,
                next: resolved.directionalLight,
                applyLightFn: (target, state) =>
                  this.#ctx.viewport.applyLightState(target as RedGPU.Display.Mesh, state),
              }
            : null,
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
  }

  applyRenderingPreset(presetId: string): boolean {
    if (!this.#ctx.viewport.view) return false;
    const preset = getRenderingPresetById(presetId);
    if (!preset) return false;

    const prevEnv = this.#ctx.viewport.getEnvironmentState();
    const nextEnv = cloneEnvironmentSnapshot({
      ...prevEnv,
      ...preset.toneMapping,
    });
    const prevPostEffect = this.#ctx.viewport.getPostEffectState();
    const nextPostEffect = buildRenderingPresetPostEffect(preset, prevPostEffect);

    this.#ctx.history.execute(
      new ApplyRenderingPresetCommand({
        sceneId: this.#ctx.state.sceneId,
        presetId,
        prevEnv,
        nextEnv,
        applyEnvFn: (state) => this.#ctx.viewport.applyEnvironmentState(state),
        prevPostEffect,
        nextPostEffect,
        applyPostEffectFn: (state) => this.#ctx.viewport.applyPostEffectState(state),
        eventBus: this.#ctx.eventBus,
      })
    );
    return true;
  }

  getPostEffectState(): PostEffectSnapshot {
    return this.#ctx.viewport.getPostEffectState();
  }

  setPostEffectState(patch: Partial<PostEffectSnapshot>, mergeKey?: string): boolean {
    if (!this.#ctx.viewport.view) return false;

    const prev = this.#ctx.viewport.getPostEffectState();
    const next = clonePostEffectSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetPostEffectPropertyCommand({
        sceneId: this.#ctx.state.sceneId,
        prev,
        next,
        applyFn: (state) => this.#ctx.viewport.applyPostEffectState(state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  addGeneralPostEffect(kind: GeneralPostEffectKind): string {
    const prev = this.#ctx.viewport.getPostEffectState();
    const entry = createGeneralPostEffectEntry(kind);
    const ok = this.setPostEffectState({
      generalEffects: [...prev.generalEffects, entry],
    });
    return ok ? entry.id : '';
  }

  removeGeneralPostEffect(effectId: string): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
    const nextList = prev.generalEffects.filter((item) => item.id !== effectId);
    if (nextList.length === prev.generalEffects.length) return false;
    return this.setPostEffectState({ generalEffects: nextList });
  }

  moveGeneralPostEffect(effectId: string, direction: -1 | 1): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
    const index = prev.generalEffects.findIndex((item) => item.id === effectId);
    if (index < 0) return false;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= prev.generalEffects.length) return false;

    const nextList = prev.generalEffects.slice();
    const moved = nextList[index];
    nextList[index] = nextList[targetIndex];
    nextList[targetIndex] = moved;
    return this.setPostEffectState({ generalEffects: nextList });
  }

  reorderGeneralPostEffect(
    sourceId: string,
    targetId: string,
    position: GeneralPostEffectDropPosition
  ): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
    const nextList = reorderGeneralPostEffects(prev.generalEffects, sourceId, targetId, position);
    if (!nextList) return false;
    return this.setPostEffectState({ generalEffects: nextList });
  }

  toggleGeneralPostEffect(effectId: string, enabled: boolean): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
    const index = prev.generalEffects.findIndex((item) => item.id === effectId);
    if (index < 0 || prev.generalEffects[index].enabled === enabled) return false;

    const nextList = prev.generalEffects.slice();
    nextList[index] = { ...nextList[index], enabled };
    return this.setPostEffectState({ generalEffects: nextList });
  }

  updateGeneralPostEffectParam(
    effectId: string,
    key: string,
    value: GeneralPostEffectParamValue,
    mergeKey?: string
  ): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
    const index = prev.generalEffects.findIndex((item) => item.id === effectId);
    if (index < 0) return false;

    const target = prev.generalEffects[index];
    if (target.params[key] === value) return false;

    const nextList = prev.generalEffects.slice();
    nextList[index] = {
      ...target,
      params: {
        ...target.params,
        [key]: value,
      },
    };
    return this.setPostEffectState({ generalEffects: nextList }, mergeKey);
  }

  resetGeneralPostEffect(effectId: string): boolean {
    const prev = this.#ctx.viewport.getPostEffectState();
    const index = prev.generalEffects.findIndex((item) => item.id === effectId);
    if (index < 0) return false;

    const target = prev.generalEffects[index];
    const def = getGeneralPostEffectDefinition(target.kind);
    if (!def) return false;

    let changed = false;
    const defaultParams: Record<string, GeneralPostEffectParamValue> = {};
    for (let i = 0; i < def.params.length; i += 1) {
      const spec = def.params[i];
      defaultParams[spec.key] = spec.defaultValue;
      if (target.params[spec.key] !== spec.defaultValue) {
        changed = true;
      }
    }
    if (!changed) return false;

    const nextList = prev.generalEffects.slice();
    nextList[index] = {
      ...target,
      params: defaultParams,
    };
    return this.setPostEffectState({ generalEffects: nextList });
  }

  getCameraState(nodeId: string): CameraSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return null;
    return this.#ctx.viewport.getCameraState(node);
  }

  setCameraState(nodeId: string, patch: Partial<CameraSnapshot>, mergeKey?: string): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = this.#ctx.viewport.getCameraState(node);
    if (!prev) return false;

    const next = cloneCameraSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetCameraPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#ctx.viewport.applyCameraState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getWindState(): WindSnapshot {
    return this.#ctx.viewport.getWindState();
  }

  setWindState(patch: Partial<WindSnapshot>, mergeKey?: string): boolean {
    if (!this.#ctx.viewport.scene) return false;
    const prev = this.#ctx.viewport.getWindState();
    const next = cloneWindSnapshot({ ...prev, ...patch });
    this.#ctx.history.execute(
      new SetSceneSimulationCommand<WindSnapshot>({
        name: 'SetWind',
        property: 'wind',
        sceneId: this.#ctx.state.sceneId,
        prev,
        next,
        cloneFn: cloneWindSnapshot,
        applyFn: (state) => this.#ctx.viewport.applyWindState(state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getLakeState(nodeId: string): LakeSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getLakeState(node) : null;
  }

  setLakeState(nodeId: string, patch: Partial<LakeSnapshot>, mergeKey?: string): boolean {
    return this.#executeNodeComponentEdit(
      nodeId,
      'SetLake',
      'lake',
      (n) => this.#ctx.viewport.getLakeState(n),
      (n, s) => this.#ctx.viewport.applyLakeState(n, s),
      cloneLakeSnapshot,
      patch,
      mergeKey
    );
  }

  getSprite3DState(nodeId: string): Sprite3DSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getSprite3DState(node) : null;
  }

  setSprite3DState(
    nodeId: string,
    patch: Partial<Sprite3DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = this.#ctx.viewport.getSprite3DState(node);
    if (!prev) return false;
    const next = cloneSprite3DSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetSprite3DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => {
          const ok = this.#ctx.viewport.applySprite3DState(target as RedGPU.Display.Mesh, state);
          if (ok) {
            this.#ctx.syncAssetUsage();
          }
          return ok;
        },
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getSpriteSheet3DState(nodeId: string): SpriteSheet3DSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getSpriteSheet3DState(node) : null;
  }

  setSpriteSheet3DState(
    nodeId: string,
    patch: Partial<SpriteSheet3DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = this.#ctx.viewport.getSpriteSheet3DState(node);
    if (!prev) return false;
    const next = cloneSpriteSheet3DSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetSpriteSheet3DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => {
          const ok = this.#ctx.viewport.applySpriteSheet3DState(
            target as RedGPU.Display.Mesh,
            state
          );
          if (ok) {
            this.#ctx.syncAssetUsage();
          }
          return ok;
        },
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  controlSpriteSheetPlayback(nodeId: string, action: 'play' | 'pause' | 'stop'): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    const ok = this.#ctx.viewport.controlSpriteSheetPlayback(node, action);
    if (ok) {
      this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'spriteSheetPlayback',
        source: 'inspector',
      });
    }
    return ok;
  }

  getSpriteSheetPlaybackState(nodeId: string): 'play' | 'pause' | 'stop' | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getSpriteSheetPlaybackState(node) : null;
  }

  getTextField3DState(nodeId: string): TextField3DSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getTextField3DState(node) : null;
  }

  setTextField3DState(
    nodeId: string,
    patch: Partial<TextField3DSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = this.#ctx.viewport.getTextField3DState(node);
    if (!prev) return false;
    const next = cloneTextField3DSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetTextField3DPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) =>
          this.#ctx.viewport.applyTextField3DState(target as RedGPU.Display.Mesh, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  getTextField3DPixelSize(nodeId: string): number | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getTextField3DPixelSize(node) : null;
  }

  getParticleEmitterState(nodeId: string): ParticleEmitterSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getParticleEmitterState(node) : null;
  }

  setParticleEmitterState(
    nodeId: string,
    patch: Partial<ParticleEmitterSnapshot>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = this.#ctx.viewport.getParticleEmitterState(node);
    if (!prev) return false;
    const next = cloneParticleEmitterSnapshot({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetParticleEmitterPropertyCommand({
        node,
        nodeId,
        prev,
        next,
        applyFn: (target, state) => {
          const ok = this.#ctx.viewport.applyParticleEmitterState(
            target as RedGPU.Display.Mesh,
            state
          );
          if (ok) {
            this.#ctx.syncAssetUsage();
          }
          return ok;
        },
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }

  applyParticlePreset(nodeId: string, presetId: string): boolean {
    const prev = this.getParticleEmitterState(nodeId);
    if (!prev) return false;
    const next = resolveParticlePresetSnapshot(presetId, prev.textureAssetId);
    if (!next) return false;
    return this.setParticleEmitterState(nodeId, next);
  }

  controlParticlePlayback(nodeId: string, action: ParticlePlaybackAction): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    const ok = this.#ctx.viewport.controlParticlePlayback(node, action);
    if (ok) {
      this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'particlePlayback',
        source: 'inspector',
      });
    }
    return ok;
  }

  burstParticleEmitter(nodeId: string, count: number): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node) return false;
    return this.#ctx.viewport.burstParticleEmitter(node, count);
  }

  getParticlePlaybackState(nodeId: string): boolean | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getParticlePlaybackState(node) : null;
  }

  getCustomShaderState(nodeId: string): CustomShaderSnapshot | null {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    return node ? this.#ctx.viewport.getCustomShaderState(node) : null;
  }

  async compileCustomShader(
    nodeId: string,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) {
      return { ok: false, error: 'Selected mesh is missing or locked.' };
    }
    const prev = this.#ctx.viewport.getCustomShaderState(node);
    if (!prev) {
      return { ok: false, error: 'Selected node does not support ShaderMaterial.' };
    }

    const result = await this.#ctx.viewport.applyCustomShaderStateAsync(node, nextState);
    if (!result.ok) {
      return result;
    }

    let skipInitialExecute = true;
    this.#ctx.history.execute(
      new SetNodeComponentCommand<CustomShaderSnapshot>({
        name: 'SetCustomShader',
        property: 'customShader',
        node,
        nodeId,
        prev,
        next: cloneCustomShaderSnapshot(nextState),
        cloneFn: cloneCustomShaderSnapshot,
        applyFn: (target, state) => {
          if (skipInitialExecute) {
            skipInitialExecute = false;
            return true;
          }
          void this.#ctx.viewport.applyCustomShaderStateAsync(
            target as RedGPU.Display.Mesh,
            state
          );
          return true;
        },
        eventBus: this.#ctx.eventBus,
      })
    );
    return result;
  }

  setCustomShaderUniform(nodeId: string, name: string, value: number | number[]): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;
    const ok = this.#ctx.viewport.updateCustomShaderUniform(node, name, value);
    if (ok) {
      this.#ctx.eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
        targetId: nodeId,
        property: 'customShader',
        source: 'uniform',
      });
    }
    return ok;
  }

  #executeNodeComponentEdit<T extends object>(
    nodeId: string,
    commandName: string,
    property: string,
    getFn: (node: RedGPU.Display.Mesh) => T | null,
    applyFn: (node: RedGPU.Display.Mesh, state: T) => boolean,
    cloneFn: (src: T) => T,
    patch: Partial<T>,
    mergeKey?: string
  ): boolean {
    const node = this.#ctx.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!node || this.#ctx.nodeMeta.isLocked(node)) return false;

    const prev = getFn(node);
    if (!prev) return false;
    const next = cloneFn({ ...prev, ...patch });

    this.#ctx.history.execute(
      new SetNodeComponentCommand<T>({
        name: commandName,
        property,
        node,
        nodeId,
        prev,
        next,
        cloneFn,
        applyFn: (target, state) => applyFn(target as RedGPU.Display.Mesh, state),
        eventBus: this.#ctx.eventBus,
        mergeKey,
      })
    );
    return true;
  }
}
