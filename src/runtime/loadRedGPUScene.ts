import * as RedGPU from 'redgpu';
import { convertHdrToCubeFaceUrls } from '../editor/assets/HdrEquirectConverter';
import { extractZipBuffer } from '../editor/assets/ZipArchiveExtractor';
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
  sanitizeRuntimeAssetName,
  tagUrlWithExtension,
} from './RuntimeAssetUrlUtils';
import { hydrateRuntimeNodes } from './RuntimeNodeFactory';
import { applyRuntimePostEffects } from './appliers/PostEffectApplier';
import { RuntimeTextureResolver } from './RuntimeTextureResolver';
import { hydrateRuntimeUI2D } from './RuntimeUI2DFactory';

export interface LoadRedGPUSceneOptions {
  assetBaseUrl?: string;
  assetUrlOverrides?: Record<string, string>;
  autoPlayAnimation?: boolean;
  view?: RedGPU.Display.View3D;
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

const textDecoder = new TextDecoder('utf-8');

function findSceneAssetName(sceneData: SerializedScene, assetId: string): string | undefined {
  return (
    sceneData.assets?.gltfModels?.[assetId]?.name ??
    sceneData.assets?.textures?.[assetId]?.name ??
    sceneData.assets?.hdrEnvironments?.[assetId]?.name
  );
}

function isZipSignature(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

async function resolveSceneInput(
  source: string | URL | Blob | SerializedScene,
  assetBaseUrl?: string
): Promise<{
  sceneData: SerializedScene;
  assetUrlMap: Map<string, string>;
  assetBufferMap: Map<string, ArrayBuffer>;
  objectUrls: string[];
}> {
  const assetUrlMap = new Map<string, string>();
  const assetBufferMap = new Map<string, ArrayBuffer>();
  const objectUrls: string[] = [];

  if (typeof source === 'object' && !(source instanceof URL) && !(source instanceof Blob)) {
    populateBaseAssetUrls(source, assetBaseUrl, assetUrlMap);
    return { sceneData: source, assetUrlMap, assetBufferMap, objectUrls };
  }

  let buffer: ArrayBuffer;
  if (source instanceof Blob) {
    buffer = await source.arrayBuffer();
  } else {
    const res = await fetch(source);
    if (!res.ok) {
      throw new Error(`Failed to fetch RedGPU scene (${res.status} ${res.statusText})`);
    }
    buffer = await res.arrayBuffer();
  }

  const bytes = new Uint8Array(buffer);
  if (isZipSignature(bytes)) {
    const extracted = await extractZipBuffer('scene.redgpu', buffer);
    const sceneEntry = extracted.files.find(
      (e) => (e.relativePath ?? e.name) === 'scene.redgpu.json'
    );
    if (!sceneEntry) {
      throw new Error('Invalid .redgpu package: missing scene.redgpu.json');
    }
    const sceneData = JSON.parse(textDecoder.decode(sceneEntry.buffer)) as SerializedScene;
    const manifestEntry = extracted.files.find(
      (e) => (e.relativePath ?? e.name) === 'manifest.json'
    );
    if (manifestEntry) {
      const manifest = JSON.parse(textDecoder.decode(manifestEntry.buffer)) as {
        assets?: Array<{ assetId: string; path: string; mimeType?: string }>;
      };
      const entryByPath = new Map<string, ArrayBuffer>();
      for (let i = 0; i < extracted.files.length; i += 1) {
        const f = extracted.files[i];
        entryByPath.set(f.relativePath ?? f.name, f.buffer);
      }
      const manifestAssets = manifest.assets ?? [];
      for (let i = 0; i < manifestAssets.length; i += 1) {
        const asset = manifestAssets[i];
        const raw = entryByPath.get(asset.path);
        if (!raw) continue;
        assetBufferMap.set(asset.assetId, raw);
        const rawUrl = URL.createObjectURL(
          new Blob([raw], { type: asset.mimeType || 'application/octet-stream' })
        );
        objectUrls.push(rawUrl);
        const ext =
          detectGltfBinaryExtension(new Uint8Array(raw)) ||
          extractFileExtension(
            asset.path || findSceneAssetName(sceneData, asset.assetId),
            asset.mimeType
          );
        assetUrlMap.set(asset.assetId, tagUrlWithExtension(rawUrl, ext));
      }
    }
    return { sceneData, assetUrlMap, assetBufferMap, objectUrls };
  }

  const sceneData = JSON.parse(textDecoder.decode(bytes)) as SerializedScene;
  populateBaseAssetUrls(sceneData, assetBaseUrl, assetUrlMap);
  return { sceneData, assetUrlMap, assetBufferMap, objectUrls };
}

function populateBaseAssetUrls(
  sceneData: SerializedScene,
  assetBaseUrl: string | undefined,
  assetUrlMap: Map<string, string>
): void {
  if (!assetBaseUrl) return;
  const base = assetBaseUrl.endsWith('/') ? assetBaseUrl : `${assetBaseUrl}/`;
  const tables = [
    sceneData.assets?.textures,
    sceneData.assets?.gltfModels,
    sceneData.assets?.hdrEnvironments,
  ];
  for (let t = 0; t < tables.length; t += 1) {
    const table = tables[t];
    if (!table) continue;
    for (const [id, entry] of Object.entries(table)) {
      const safeName = sanitizeRuntimeAssetName(entry.name);
      assetUrlMap.set(id, `${base}${id}_${safeName}`);
    }
  }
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
  const { sceneData, assetUrlMap, assetBufferMap, objectUrls } = await resolveSceneInput(
    source,
    options?.assetBaseUrl
  );
  if (options?.assetUrlOverrides) {
    for (const [id, rawOverride] of Object.entries(options.assetUrlOverrides)) {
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
          continue;
        }
      }
      const ext = extractFileExtension(assetName);
      assetUrlMap.set(id, rawOverride.startsWith('blob:') ? tagUrlWithExtension(rawOverride, ext) : rawOverride);
    }
  }

  const scene = options?.view?.scene ?? new RedGPU.Display.Scene();
  let view = options?.view;
  if (!view) {
    const controller = new RedGPU.Camera.OrbitController(redGPUContext);
    controller.distance = 12;
    controller.tilt = -28;
    controller.pan = 35;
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

  const { firstCamera, cameraNodeIds, shaderMaterials, disposables } = hydrateRuntimeNodes(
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
    }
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
