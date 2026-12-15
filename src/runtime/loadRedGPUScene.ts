import * as RedGPU from 'redgpu';
import { convertHdrToCubeFaceUrls } from '../editor/assets/HdrEquirectConverter';
import { SKY_MODE, cloneEnvironmentSnapshot } from '../editor/core/LookDevTypes';
import type { SerializedScene } from '../editor/serialization/SceneSchema';
import {
  applyAmbientLightParams,
  applyDirectionalShadowParams,
  applySkyAtmosphereParams,
  applySkyBoxParams,
  applyToneMappingParams,
  applyWindParams,
} from './appliers/LightAndEnvApplier';
import { RuntimeAnimationPlayer, type RuntimeAnimatedTarget } from './RuntimeAnimationPlayer';
import {
  dataUrlToBlob,
  detectGltfBinaryExtension,
  extractFileExtension,
  tagUrlWithExtension,
} from './RuntimeAssetUrlUtils';
import { hydrateRuntimeNodes } from './RuntimeNodeFactory';
import { applyRuntimePostEffects } from './appliers/PostEffectApplier';
import {
  findSceneAssetName,
  formatMegabytes,
  resolveSceneInput,
  throwIfAborted,
} from './RuntimeSceneInputResolver';
import { RuntimeTextureResolver } from './RuntimeTextureResolver';
import { hydrateRuntimeUI2D } from './RuntimeUI2DFactory';

export const LOAD_SCENE_PHASE = {
  DOWNLOAD: 'download',
  DECODE: 'decode',
  NODES: 'nodes',
  MODELS: 'models',
  ENVIRONMENT: 'environment',
  FINALIZE: 'finalize',
} as const;

export type LoadRedGPUScenePhase = (typeof LOAD_SCENE_PHASE)[keyof typeof LOAD_SCENE_PHASE];

export interface LoadRedGPUSceneProgress {
  percent: number;
  label: string;
  phase: LoadRedGPUScenePhase;
  loadedBytes?: number;
  totalBytes?: number;
}

export interface LoadRedGPUSceneOptions {
  assetBaseUrl?: string;
  assetUrlOverrides?: Record<string, string>;
  autoPlayAnimation?: boolean;
  view?: RedGPU.Display.View3D;
  signal?: AbortSignal;
  onProgress?: (progress: LoadRedGPUSceneProgress) => void;
}

export interface LoadedRedGPUSceneHandle {
  scene: RedGPU.Display.Scene;
  view: RedGPU.Display.View3D;
  view2D?: RedGPU.Display.View2D;
  sceneData: SerializedScene;
  nodesById: Map<string, object>;
  animation: RuntimeAnimationPlayer;
  dispose(): void;
}

async function applyRuntimeEnvironment(
  redGPUContext: RedGPU.Context.RedGPUContext,
  scene: RedGPU.Display.Scene,
  view: RedGPU.Display.View3D,
  sceneData: SerializedScene,
  assetUrlMap: Map<string, string>,
  assetBufferMap: Map<string, ArrayBuffer>
): Promise<RedGPU.Display.SkyAtmosphere | null> {
  const env = cloneEnvironmentSnapshot(sceneData.environment ?? {});

  applyToneMappingParams(view, env);
  applyAmbientLightParams(scene, env);
  applyDirectionalShadowParams(scene, env);

  // Custom / Default Scene Background Color (Context stays transparent alpha=0 so View2D composites over View3D)
  redGPUContext.backgroundColor = new RedGPU.Color.ColorRGBA(0, 0, 0, 0);
  scene.backgroundColor.setColorByHEX(env.backgroundHex);
  scene.useBackgroundColor = true;

  // HDR IBL & SkyBox
  const envAssetId = sceneData.environmentAssetId;
  if (envAssetId) {
    let hdrBuffer = assetBufferMap.get(envAssetId) ?? null;
    if (!hdrBuffer) {
      const hdrUrl = assetUrlMap.get(envAssetId);
      if (hdrUrl) {
        try {
          const res = await fetch(hdrUrl);
          if (res.ok) {
            hdrBuffer = await res.arrayBuffer();
          }
        } catch (err) {
          console.error('[RedGPU Runtime] Failed to fetch HDR environment:', err);
        }
      }
    }
    if (hdrBuffer) {
      const faceUrls = convertHdrToCubeFaceUrls(hdrBuffer);
      if (faceUrls) {
        const ibl = new RedGPU.Resource.IBL(redGPUContext, faceUrls);
        ibl.luminance = env.iblLuminance;
        ibl.intensityMultiplier = env.iblIntensity;
        view.ibl = ibl;

        if (env.skyMode === SKY_MODE.SKYBOX && env.showSkybox) {
          const skybox = new RedGPU.Display.SkyBox(redGPUContext, ibl.environmentTexture);
          applySkyBoxParams(skybox, env);
          view.skybox = skybox;
        }
      }
    }
  }

  // SkyAtmosphere
  let createdAtmosphere: RedGPU.Display.SkyAtmosphere | null = null;
  if (env.skyMode === SKY_MODE.ATMOSPHERE) {
    const atmosphere = new RedGPU.Display.SkyAtmosphere(redGPUContext);
    applySkyAtmosphereParams(atmosphere, env);
    view.skyAtmosphere = atmosphere;
    createdAtmosphere = atmosphere;
  }

  return createdAtmosphere;
}

export async function loadRedGPUScene(
  redGPUContext: RedGPU.Context.RedGPUContext,
  source: string | URL | Blob | SerializedScene,
  options?: LoadRedGPUSceneOptions
): Promise<LoadedRedGPUSceneHandle> {
  const onProgress = options?.onProgress;
  const signal = options?.signal;
  throwIfAborted(signal);

  let lastPercent = 0;
  const reportProgress = (
    percent: number,
    label: string,
    phase: LoadRedGPUScenePhase,
    loadedBytes?: number,
    totalBytes?: number
  ): void => {
    if (!onProgress) return;
    const clamped = Math.max(lastPercent, Math.min(100, Math.round(percent)));
    lastPercent = clamped;
    onProgress({
      percent: clamped,
      label,
      phase,
      ...(typeof loadedBytes === 'number' ? { loadedBytes } : {}),
      ...(typeof totalBytes === 'number' && totalBytes > 0 ? { totalBytes } : {}),
    });
  };

  reportProgress(5, 'Reading scene data...', LOAD_SCENE_PHASE.DOWNLOAD);
  const { sceneData, assetUrlMap, assetBufferMap, objectUrls } = await resolveSceneInput(
    source,
    options?.assetBaseUrl,
    signal,
    (loadedBytes, totalBytes) => {
      const pct =
        totalBytes > 0
          ? 5 + (loadedBytes / totalBytes) * 30
          : 5 + Math.min(25, Math.log10(1 + loadedBytes / 65536) * 18);
      const label =
        totalBytes > 0
          ? `Downloading scene (${formatMegabytes(loadedBytes)} / ${formatMegabytes(totalBytes)})...`
          : `Downloading scene (${formatMegabytes(loadedBytes)})...`;
      reportProgress(pct, label, LOAD_SCENE_PHASE.DOWNLOAD, loadedBytes, totalBytes);
    }
  );
  throwIfAborted(signal);

  if (options?.assetUrlOverrides) {
    const entries = Object.entries(options.assetUrlOverrides);
    const totalAssets = entries.length;
    if (totalAssets > 0) {
      reportProgress(15, `Decoding embedded assets (0/${totalAssets})...`, LOAD_SCENE_PHASE.DECODE);
    }
    let lastYieldTime = typeof performance !== 'undefined' ? performance.now() : 0;
    for (let i = 0; i < totalAssets; i += 1) {
      throwIfAborted(signal);
      const [id, rawOverride] = entries[i];
      const assetName = findSceneAssetName(sceneData, id);
      if (rawOverride.startsWith('data:') && typeof URL.createObjectURL === 'function') {
        const parsed = dataUrlToBlob(rawOverride);
        if (parsed) {
          assetBufferMap.set(id, parsed.buffer);
          const blobUrl = URL.createObjectURL(parsed.blob);
          objectUrls.push(blobUrl);
          const ext =
            detectGltfBinaryExtension(parsed.bytes) ||
            extractFileExtension(assetName, parsed.mimeType);
          assetUrlMap.set(id, tagUrlWithExtension(blobUrl, ext));
        }
      } else {
        const ext = extractFileExtension(assetName);
        assetUrlMap.set(
          id,
          rawOverride.startsWith('blob:') ? tagUrlWithExtension(rawOverride, ext) : rawOverride
        );
      }
      const doneCount = i + 1;
      reportProgress(
        15 + (doneCount / totalAssets) * 20,
        `Decoding embedded assets (${doneCount}/${totalAssets})...`,
        LOAD_SCENE_PHASE.DECODE
      );
      if (onProgress && typeof performance !== 'undefined' && performance.now() - lastYieldTime >= 16) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        lastYieldTime = performance.now();
      }
    }
  }

  const scene = options?.view?.scene ?? new RedGPU.Display.Scene();
  let view = options?.view;
  if (!view) {
    const controller = new RedGPU.Camera.OrbitController(redGPUContext);
    const camCfg = sceneData.runtimeCamera;
    if (camCfg) {
      if (Number.isFinite(camCfg.centerX)) controller.centerX = camCfg.centerX;
      if (Number.isFinite(camCfg.centerY)) controller.centerY = camCfg.centerY;
      if (Number.isFinite(camCfg.centerZ)) controller.centerZ = camCfg.centerZ;
      if (typeof camCfg.minDistance === 'number' && Number.isFinite(camCfg.minDistance) && camCfg.minDistance >= 0.1) {
        controller.minDistance = camCfg.minDistance;
      }
      if (typeof camCfg.maxDistance === 'number' && Number.isFinite(camCfg.maxDistance) && camCfg.maxDistance >= controller.minDistance) {
        controller.maxDistance = camCfg.maxDistance;
      }
      if (typeof camCfg.minTilt === 'number' && Number.isFinite(camCfg.minTilt)) {
        controller.minTilt = Math.max(-90, Math.min(90, camCfg.minTilt));
      }
      if (typeof camCfg.maxTilt === 'number' && Number.isFinite(camCfg.maxTilt)) {
        controller.maxTilt = Math.max(controller.minTilt, Math.min(90, camCfg.maxTilt));
      }
      controller.distance = Number.isFinite(camCfg.distance) ? camCfg.distance : 12;
      controller.tilt = Number.isFinite(camCfg.tilt) ? camCfg.tilt : -28;
      controller.pan = Number.isFinite(camCfg.pan) ? camCfg.pan : 35;
      if (camCfg.lockControls) {
        controller.speedRotation = 0;
        controller.speedDistance = 0;
      }
    } else {
      controller.distance = 12;
      controller.tilt = -28;
      controller.pan = 35;
    }
    view = new RedGPU.Display.View3D(redGPUContext, scene, controller);
    const rawCam = view.rawCamera as {
      fieldOfView?: number;
      nearClipping?: number;
      farClipping?: number;
    } | null;
    if (rawCam) {
      rawCam.fieldOfView = 60;
      rawCam.nearClipping = 0.02;
      rawCam.farClipping = 2500;
    }
    redGPUContext.addView(view);
  }

  const textureResolver = new RuntimeTextureResolver(redGPUContext, assetUrlMap);
  const nodesById = new Map<string, object>();
  const animatedNodes = new Map<string, RuntimeAnimatedTarget>();
  let animationRef: RuntimeAnimationPlayer | null = null;
  let disposed = false;

  reportProgress(40, 'Building scene objects...', LOAD_SCENE_PHASE.NODES);
  const { firstCamera, cameraNodeIds, shaderMaterials, disposables, pendingPromises } =
    hydrateRuntimeNodes(
      redGPUContext,
      scene,
      sceneData,
      nodesById,
      assetUrlMap,
      textureResolver,
      () => {
        if (disposed) return;
        for (const [id, obj] of nodesById.entries()) {
          if (!animatedNodes.has(id)) {
            animatedNodes.set(id, obj as RuntimeAnimatedTarget);
          }
        }
        animationRef?.rebindNodes();
      },
      (completed, total) => {
        reportProgress(
          40 + (completed / Math.max(1, total)) * 35,
          `Loading models (${completed}/${total})...`,
          LOAD_SCENE_PHASE.MODELS
        );
      }
    );

  if (pendingPromises.length > 0) {
    reportProgress(42, `Loading models (0/${pendingPromises.length})...`, LOAD_SCENE_PHASE.MODELS);
    await Promise.allSettled(pendingPromises);
  }
  throwIfAborted(signal);
  reportProgress(
    75,
    sceneData.environmentAssetId ? 'Building HDR environment...' : 'Applying environment...',
    LOAD_SCENE_PHASE.ENVIRONMENT
  );

  // Sync first scene camera lens parameters (FOV / near / far) to default runtime camera if created internally.
  if (!options?.view && firstCamera) {
    const rawCam = view.rawCamera as {
      fieldOfView?: number;
      nearClipping?: number;
      farClipping?: number;
    } | null;
    if (rawCam) {
      if (typeof firstCamera.camera.fov === 'number') rawCam.fieldOfView = firstCamera.camera.fov;
      if (typeof firstCamera.camera.near === 'number') rawCam.nearClipping = firstCamera.camera.near;
      if (typeof firstCamera.camera.far === 'number') rawCam.farClipping = firstCamera.camera.far;
    }
  }

  // Apply Environment after nodes/lights so SkyAtmosphere sees directional lights immediately
  const createdAtmosphere = await applyRuntimeEnvironment(
    redGPUContext,
    scene,
    view,
    sceneData,
    assetUrlMap,
    assetBufferMap
  );

  // Apply PostEffect (AA, AutoExposure, Bloom, SSAO, SSR, DOF, Fog, General FX Stack) & Wind
  throwIfAborted(signal);
  reportProgress(90, 'Configuring post-effects & UI...', LOAD_SCENE_PHASE.FINALIZE);
  applyRuntimePostEffects(redGPUContext, view, sceneData.postEffect);
  applyWindParams(scene, sceneData.wind);

  // Hydrate 2D UI Overlay (View2D + 9-point Anchor + ResizeObserver)
  const ui2dHandle =
    sceneData.ui2d && sceneData.ui2d.length > 0
      ? hydrateRuntimeUI2D(redGPUContext, sceneData.ui2d, nodesById, textureResolver)
      : null;

  for (const [id, obj] of nodesById.entries()) {
    animatedNodes.set(id, obj as RuntimeAnimatedTarget);
  }
  if (view.rawCamera) {
    for (let i = 0; i < cameraNodeIds.length; i += 1) {
      animatedNodes.set(cameraNodeIds[i], view.rawCamera as RuntimeAnimatedTarget);
    }
  }

  const animation = new RuntimeAnimationPlayer(
    sceneData.animations ?? [],
    animatedNodes,
    sceneData.activeAnimationId,
    shaderMaterials
  );
  animationRef = animation;

  const shouldAutoPlay = options?.autoPlayAnimation ?? true;
  if (shouldAutoPlay && animation.clips.length > 0) {
    animation.play();
  }

  reportProgress(100, 'Ready', LOAD_SCENE_PHASE.FINALIZE);

  return {
    scene,
    view,
    ...(ui2dHandle ? { view2D: ui2dHandle.view2D } : {}),
    sceneData,
    nodesById,
    animation,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      animation.dispose();
      ui2dHandle?.dispose();
      for (let i = 0; i < disposables.length; i += 1) {
        disposables[i].destroy();
      }
      disposables.length = 0;
      textureResolver.dispose();
      if (createdAtmosphere) {
        createdAtmosphere.destroy();
      }
      for (let i = 0; i < objectUrls.length; i += 1) {
        URL.revokeObjectURL(objectUrls[i]);
      }
      objectUrls.length = 0;
    },
  };
}
