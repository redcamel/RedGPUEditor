import * as RedGPU from 'redgpu';
import {
  SKY_MODE,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
} from '../core/LookDevTypes';
import type { EditorNodeMetadata } from '../core/PrimitiveTypes';
import {
  clonePostEffectSnapshot,
  createDefaultPostEffectSnapshot,
  type PostEffectSnapshot,
  type ShadingMode,
} from '../core/RenderDiagnosticsTypes';
import {
  resolveGBufferDebugChannel,
  type GBufferDebugChannel,
} from './GBufferDebugPostEffect';
import {
  cloneWindSnapshot,
  createDefaultWindSnapshot,
  type WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import { ViewportPostEffectBridge } from './ViewportPostEffectBridge';
import {
  clearViewIbl,
  clearViewSkyAtmosphere,
  getNodeModelMatrix,
  clearViewSkybox,
} from './redgpuInternalTypes';

export type DynamicLightInstance =
  | RedGPU.Light.PointLight
  | RedGPU.Light.SpotLight
  | RedGPU.Light.DirectionalLight;

export interface LightBinding {
  kind: 'pointLight' | 'spotLight' | 'directionalLight';
  light: DynamicLightInstance;
}

export interface PipViewSyncState {
  view: RedGPU.Display.View3D;
  isOrthographic: boolean;
}

export interface ViewportEnvSimDeps {
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getScene: () => RedGPU.Display.Scene | null;
  getView: () => RedGPU.Display.View3D | null;
  getPipViewState?: () => PipViewSyncState | null;
  getOrthoAuxViews?: () => RedGPU.Display.View3D[];
  syncNodeFlags: (node: object) => void;
  syncLibraryAssetRefCounts: () => boolean;
  applyBackgroundColorOverride: (hex: string | null) => void;
}

export class ViewportEnvSimBridge {
  #deps: ViewportEnvSimDeps;
  #nodeLightMap: WeakMap<object, LightBinding> = new WeakMap();
  #trackedLightNodes: Set<RedGPU.Display.Mesh> = new Set();

  #iblCache: Map<
    string,
    {
      ibl: RedGPU.Resource.IBL;
      skybox: RedGPU.Display.SkyBox;
      pipSkybox?: RedGPU.Display.SkyBox;
    }
  > = new Map();
  #environmentAssetId: string | null = null;
  #activeIbl: RedGPU.Resource.IBL | null = null;
  #skyAtmosphere: RedGPU.Display.SkyAtmosphere | null = null;
  #pipSkyAtmosphere: RedGPU.Display.SkyAtmosphere | null = null;
  #environmentState: EnvironmentSnapshot = createDefaultEnvironmentSnapshot();

  #postEffectState: PostEffectSnapshot = createDefaultPostEffectSnapshot();
  #gbufferDebugChannel: GBufferDebugChannel | null = null;
  #postEffectBridge: ViewportPostEffectBridge = new ViewportPostEffectBridge();

  #windState: WindSnapshot = createDefaultWindSnapshot();

  constructor(deps: ViewportEnvSimDeps) {
    this.#deps = deps;
  }

  get environmentAssetId(): string | null {
    return this.#environmentAssetId;
  }

  registerLightBinding(proxyMesh: RedGPU.Display.Mesh, binding: LightBinding): void {
    this.#nodeLightMap.set(proxyMesh, binding);
    this.#trackedLightNodes.add(proxyMesh);
  }

  getLightBinding(node: object): LightBinding | undefined {
    return this.#nodeLightMap.get(node);
  }

  collectPinnedLightTargets(
    out: Array<{ mesh: RedGPU.Display.Mesh; binding: LightBinding }>,
    excludeMesh?: RedGPU.Display.Mesh | null
  ): void {
    for (const proxy of this.#trackedLightNodes) {
      if (proxy === excludeMesh) continue;
      const meta = this.#deps.nodeMetaMap.get(proxy);
      if (!meta?.lightState?.enableDebugger) continue;
      const binding = this.#nodeLightMap.get(proxy);
      if (binding) {
        out.push({ mesh: proxy, binding });
      }
    }
  }

  getPrimaryDirectionalLightNode(): RedGPU.Display.Mesh | null {
    for (const proxy of this.#trackedLightNodes) {
      const binding = this.#nodeLightMap.get(proxy);
      if (binding?.kind === 'directionalLight') {
        return proxy;
      }
    }
    return null;
  }

  untrackLightNode(mesh: RedGPU.Display.Mesh): void {
    this.#trackedLightNodes.delete(mesh);
  }

  attachLightsForSubtree(node: object): void {
    const scene = this.#deps.getScene();
    if (!scene) return;
    const binding = this.#nodeLightMap.get(node);
    if (binding) {
      const lm = scene.lightManager;
      if (
        binding.kind === 'pointLight' &&
        !lm.pointLights.includes(binding.light as RedGPU.Light.PointLight)
      ) {
        lm.addPointLight(binding.light as RedGPU.Light.PointLight);
      } else if (
        binding.kind === 'spotLight' &&
        !lm.spotLights.includes(binding.light as RedGPU.Light.SpotLight)
      ) {
        lm.addSpotLight(binding.light as RedGPU.Light.SpotLight);
      } else if (
        binding.kind === 'directionalLight' &&
        !lm.directionalLights.includes(binding.light as RedGPU.Light.DirectionalLight)
      ) {
        lm.addDirectionalLight(binding.light as RedGPU.Light.DirectionalLight);
      }
      this.#trackedLightNodes.add(node as RedGPU.Display.Mesh);
      this.#deps.syncNodeFlags(node);
    }

    const container = node as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.attachLightsForSubtree(container.children[i]);
      }
    }
  }

  detachLightsForSubtree(node: object): void {
    const scene = this.#deps.getScene();
    if (!scene) return;
    const binding = this.#nodeLightMap.get(node);
    if (binding) {
      const lm = scene.lightManager;
      if (binding.kind === 'pointLight') {
        lm.removePointLight(binding.light as RedGPU.Light.PointLight);
      } else if (binding.kind === 'spotLight') {
        lm.removeSpotLight(binding.light as RedGPU.Light.SpotLight);
      } else if (binding.kind === 'directionalLight') {
        lm.removeDirectionalLight(binding.light as RedGPU.Light.DirectionalLight);
      }
      this.#trackedLightNodes.delete(node as RedGPU.Display.Mesh);
    }

    const container = node as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.detachLightsForSubtree(container.children[i]);
      }
    }
  }

  syncLightsFromProxies(): void {
    for (const proxy of this.#trackedLightNodes) {
      const binding = this.#nodeLightMap.get(proxy);
      if (!binding) continue;
      if (binding.kind === 'pointLight') {
        const light = binding.light as RedGPU.Light.PointLight;
        light.x = proxy.x;
        light.y = proxy.y;
        light.z = proxy.z;
      } else if (binding.kind === 'spotLight') {
        const light = binding.light as RedGPU.Light.SpotLight;
        const mat = getNodeModelMatrix(proxy);
        if (mat && mat.length >= 16) {
          const dx = -mat[4];
          const dy = -mat[5];
          const dz = -mat[6];
          const len = Math.hypot(dx, dy, dz);
          if (len > 1e-5) {
            light.x = mat[12];
            light.y = mat[13];
            light.z = mat[14];
            light.directionX = dx / len;
            light.directionY = dy / len;
            light.directionZ = dz / len;
            continue;
          }
        }
        light.x = proxy.x;
        light.y = proxy.y;
        light.z = proxy.z;
        light.directionX = 0;
        light.directionY = -1;
        light.directionZ = 0;
      }
    }
  }

  getLightState(mesh: RedGPU.Display.Mesh): LightSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    const binding = this.#nodeLightMap.get(mesh);
    if (!meta || !binding) return null;
    if (meta.lightState) {
      return cloneLightSnapshot(meta.lightState);
    }
    return createDefaultLightSnapshot(binding.kind, meta.colorHex);
  }

  getSpotLightDirection(mesh: RedGPU.Display.Mesh): { x: number; y: number; z: number } | null {
    const binding = this.#nodeLightMap.get(mesh);
    if (!binding || binding.kind !== 'spotLight') return null;
    const light = binding.light as RedGPU.Light.SpotLight;
    return {
      x: light.directionX,
      y: light.directionY,
      z: light.directionZ,
    };
  }

  applyLightState(mesh: RedGPU.Display.Mesh, nextState: LightSnapshot): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    const binding = this.#nodeLightMap.get(mesh);
    if (!meta || !binding) return false;
    const normalized = cloneLightSnapshot(nextState);
    this.applyLightBindingState(mesh, binding, normalized);
    meta.lightState = normalized;
    meta.colorHex = normalized.colorHex;
    return true;
  }

  applyLightBindingState(
    proxyMesh: RedGPU.Display.Mesh,
    binding: LightBinding,
    state: LightSnapshot
  ): void {
    binding.light.color.setColorByHEX(state.colorHex);
    // Keep engine runtime debugger off in editor viewport; editor LightVisualizer owns all light wireframes.
    binding.light.enableDebugger = false;

    if (proxyMesh.material instanceof RedGPU.Material.ColorMaterial) {
      proxyMesh.material.color.setColorByHEX(state.colorHex);
    }

    if (binding.kind === 'directionalLight') {
      const dirLight = binding.light as RedGPU.Light.DirectionalLight;
      dirLight.lux = state.intensity;
      dirLight.elevation = state.elevation;
      dirLight.azimuth = state.azimuth;
    } else if (binding.kind === 'pointLight') {
      const pointLight = binding.light as RedGPU.Light.PointLight;
      pointLight.lumen = state.intensity;
      pointLight.radius = state.radius;
    } else if (binding.kind === 'spotLight') {
      const spotLight = binding.light as RedGPU.Light.SpotLight;
      spotLight.lumen = state.intensity;
      spotLight.radius = state.radius;
      spotLight.innerCutoff = state.innerCutoff;
      spotLight.outerCutoff = Math.max(state.innerCutoff, state.outerCutoff);
    }
  }

  getEnvironmentState(): EnvironmentSnapshot {
    return cloneEnvironmentSnapshot(this.#environmentState);
  }

  applyEnvironmentState(nextState: EnvironmentSnapshot): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const view = this.#deps.getView();
    const scene = this.#deps.getScene();
    if (!ctx || !view || !scene) return false;

    const normalized = cloneEnvironmentSnapshot(nextState);
    this.#environmentState = normalized;

    view.toneMappingManager.mode = normalized.toneMappingMode;
    view.toneMappingManager.contrast = normalized.toneMappingContrast;
    view.toneMappingManager.brightness = normalized.toneMappingBrightness;

    const effectiveAmbientLux = normalized.useAmbientLight ? normalized.ambientLux : 0;
    const ambientMultiplier = normalized.useAmbientLight ? 1 : 0;
    if (!scene.lightManager.ambientLight) {
      const ambientLight = new RedGPU.Light.AmbientLight(
        normalized.ambientColorHex,
        effectiveAmbientLux
      );
      ambientLight.intensityMultiplier = ambientMultiplier;
      scene.lightManager.ambientLight = ambientLight;
    } else {
      scene.lightManager.ambientLight.color.setColorByHEX(normalized.ambientColorHex);
      scene.lightManager.ambientLight.lux = effectiveAmbientLux;
      scene.lightManager.ambientLight.intensityMultiplier = ambientMultiplier;
    }

    const dirShadow = scene.shadowManager.directionalShadowManager;
    if (dirShadow) {
      dirShadow.bias = normalized.shadowBias;
      dirShadow.strength = normalized.shadowStrength;
      if (dirShadow.shadowDepthTextureSize !== normalized.shadowMapSize) {
        dirShadow.shadowDepthTextureSize = normalized.shadowMapSize;
      }
      if (dirShadow.cascadeCount !== normalized.shadowCascadeCount) {
        dirShadow.cascadeCount = normalized.shadowCascadeCount;
      }
      if (dirShadow.maxShadowDistance !== normalized.shadowMaxDistance) {
        dirShadow.maxShadowDistance = normalized.shadowMaxDistance;
      }
    }

    this.#deps.applyBackgroundColorOverride(
      normalized.useCustomBackground ? normalized.backgroundHex : null
    );

    if (this.#activeIbl) {
      this.#activeIbl.luminance = normalized.iblLuminance;
      this.#activeIbl.intensityMultiplier = normalized.iblIntensity;
    }

    const activeCached = this.#environmentAssetId
      ? this.#iblCache.get(this.#environmentAssetId) ?? null
      : null;

    if (normalized.skyMode === SKY_MODE.SKYBOX && activeCached && normalized.showSkybox) {
      this.#applySkyboxParams(activeCached.skybox, normalized);
      view.skybox = activeCached.skybox;
    } else if (view.skybox) {
      clearViewSkybox(view);
    }

    if (normalized.skyMode === SKY_MODE.ATMOSPHERE) {
      if (!this.#skyAtmosphere) {
        this.#skyAtmosphere = new RedGPU.Display.SkyAtmosphere(ctx);
        view.skyAtmosphere = this.#skyAtmosphere;
      }
      this.#applySkyAtmosphereParams(this.#skyAtmosphere, normalized);
    } else if (this.#skyAtmosphere) {
      clearViewSkyAtmosphere(view);
      this.#skyAtmosphere.destroy();
      this.#skyAtmosphere = null;
    }

    const pipState = this.#deps.getPipViewState?.() ?? null;
    if (pipState) {
      this.syncPipViewEnvironment(pipState.view, pipState.isOrthographic);
    }
    const orthoViews = this.#deps.getOrthoAuxViews?.();
    if (orthoViews) {
      for (let i = 0; i < orthoViews.length; i += 1) {
        this.syncOrthoViewEnvironment(orthoViews[i]);
      }
    }

    return true;
  }

  #applySkyboxParams(skybox: RedGPU.Display.SkyBox, state: EnvironmentSnapshot): void {
    skybox.luminance = state.skyboxLuminance;
    skybox.blur = state.skyboxBlur;
    skybox.opacity = state.skyboxOpacity;
    skybox.intensityMultiplier = state.skyboxIntensity;
  }

  #applySkyAtmosphereParams(
    atmosphere: RedGPU.Display.SkyAtmosphere,
    state: EnvironmentSnapshot
  ): void {
    atmosphere.cloudCoverage = state.cloudCoverage;
    atmosphere.cloudDensity = state.cloudDensity;
    atmosphere.cloudHeight = state.cloudHeight;
    atmosphere.cloudTimeMultiplier = state.cloudTimeMultiplier;
    atmosphere.sunSize = state.sunSize;
    atmosphere.sunLimbDarkening = state.sunLimbDarkening;
    atmosphere.mieAnisotropy = state.mieAnisotropy;
    atmosphere.multiScatteringFactor = state.multiScatteringFactor;
    atmosphere.aerialPerspectiveDistanceScale = state.aerialPerspectiveDistanceScale;
    atmosphere.aerialPerspectiveStartDepth = state.aerialPerspectiveStartDepth;
  }

  syncPipViewEnvironment(pipView: RedGPU.Display.View3D, isOrthographic: boolean): void {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return;

    const state = this.#environmentState;
    pipView.toneMappingManager.mode = state.toneMappingMode;
    pipView.toneMappingManager.contrast = state.toneMappingContrast;
    pipView.toneMappingManager.brightness = state.toneMappingBrightness;

    if (this.#activeIbl) {
      pipView.ibl = this.#activeIbl;
    } else if (pipView.ibl) {
      clearViewIbl(pipView);
    }

    const activeCached = this.#environmentAssetId
      ? this.#iblCache.get(this.#environmentAssetId) ?? null
      : null;

    if (
      !isOrthographic &&
      state.skyMode === SKY_MODE.SKYBOX &&
      activeCached &&
      state.showSkybox
    ) {
      if (!activeCached.pipSkybox) {
        activeCached.pipSkybox = new RedGPU.Display.SkyBox(
          ctx,
          activeCached.ibl.environmentTexture
        );
      }
      this.#applySkyboxParams(activeCached.pipSkybox, state);
      pipView.skybox = activeCached.pipSkybox;
    } else if (pipView.skybox) {
      clearViewSkybox(pipView);
    }

    if (!isOrthographic && state.skyMode === SKY_MODE.ATMOSPHERE) {
      if (!this.#pipSkyAtmosphere) {
        this.#pipSkyAtmosphere = new RedGPU.Display.SkyAtmosphere(ctx);
      }
      this.#applySkyAtmosphereParams(this.#pipSkyAtmosphere, state);
      pipView.skyAtmosphere = this.#pipSkyAtmosphere;
    } else {
      if (pipView.skyAtmosphere) {
        clearViewSkyAtmosphere(pipView);
      }
      if (this.#pipSkyAtmosphere) {
        this.#pipSkyAtmosphere.destroy();
        this.#pipSkyAtmosphere = null;
      }
    }
  }

  detachPipViewEnvironment(pipView: RedGPU.Display.View3D): void {
    if (pipView.skybox) {
      clearViewSkybox(pipView);
    }
    if (pipView.ibl) {
      clearViewIbl(pipView);
    }
    if (pipView.skyAtmosphere) {
      clearViewSkyAtmosphere(pipView);
    }
    if (this.#pipSkyAtmosphere) {
      this.#pipSkyAtmosphere.destroy();
      this.#pipSkyAtmosphere = null;
    }
  }

  syncOrthoViewEnvironment(auxView: RedGPU.Display.View3D): void {
    const state = this.#environmentState;
    auxView.toneMappingManager.mode = state.toneMappingMode;
    auxView.toneMappingManager.contrast = state.toneMappingContrast;
    auxView.toneMappingManager.brightness = state.toneMappingBrightness;
    if (this.#activeIbl) {
      auxView.ibl = this.#activeIbl;
    } else if (auxView.ibl) {
      clearViewIbl(auxView);
    }
  }

  detachOrthoViewEnvironment(auxView: RedGPU.Display.View3D): void {
    if (auxView.ibl) {
      clearViewIbl(auxView);
    }
  }

  applyEnvironmentAsset(
    hdrAsset: {
      assetId: string;
      source: string | [string, string, string, string, string, string];
    } | null
  ): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const view = this.#deps.getView();
    if (!ctx || !view) return false;

    this.#environmentAssetId = null;
    if (this.#activeIbl) {
      clearViewSkybox(view);
      clearViewIbl(view);
      this.#activeIbl = null;
    }

    if (hdrAsset === null) {
      const pipState = this.#deps.getPipViewState?.() ?? null;
      if (pipState) {
        this.syncPipViewEnvironment(pipState.view, pipState.isOrthographic);
      }
      const orthoViews = this.#deps.getOrthoAuxViews?.();
      if (orthoViews) {
        for (let i = 0; i < orthoViews.length; i += 1) {
          this.syncOrthoViewEnvironment(orthoViews[i]);
        }
      }
      this.#deps.syncLibraryAssetRefCounts();
      return true;
    }

    let cached = this.#iblCache.get(hdrAsset.assetId);
    if (!cached) {
      const ibl = new RedGPU.Resource.IBL(ctx, hdrAsset.source);
      const skybox = new RedGPU.Display.SkyBox(ctx, ibl.environmentTexture);
      cached = { ibl, skybox };
      this.#iblCache.set(hdrAsset.assetId, cached);
    }

    cached.ibl.luminance = this.#environmentState.iblLuminance;
    cached.ibl.intensityMultiplier = this.#environmentState.iblIntensity;
    this.#applySkyboxParams(cached.skybox, this.#environmentState);
    view.ibl = cached.ibl;
    if (
      this.#environmentState.skyMode === SKY_MODE.SKYBOX &&
      this.#environmentState.showSkybox
    ) {
      view.skybox = cached.skybox;
    } else {
      clearViewSkybox(view);
    }
    this.#activeIbl = cached.ibl;
    this.#environmentAssetId = hdrAsset.assetId;
    const pipState = this.#deps.getPipViewState?.() ?? null;
    if (pipState) {
      this.syncPipViewEnvironment(pipState.view, pipState.isOrthographic);
    }
    const orthoViews = this.#deps.getOrthoAuxViews?.();
    if (orthoViews) {
      for (let i = 0; i < orthoViews.length; i += 1) {
        this.syncOrthoViewEnvironment(orthoViews[i]);
      }
    }
    this.#deps.syncLibraryAssetRefCounts();
    return true;
  }

  evictIblCache(assetIds: string[]): void {
    for (let i = 0; i < assetIds.length; i += 1) {
      this.#iblCache.delete(assetIds[i]);
    }
  }

  setGBufferDebugShadingMode(mode: ShadingMode): void {
    const nextChannel = resolveGBufferDebugChannel(mode);
    if (this.#gbufferDebugChannel === nextChannel) return;
    this.#gbufferDebugChannel = nextChannel;
    const ctx = this.#deps.getRedGPUContext();
    const view = this.#deps.getView();
    if (ctx && view) {
      this.#postEffectBridge.apply(ctx, view, this.#postEffectState, this.#gbufferDebugChannel);
    }
  }

  getPostEffectState(): PostEffectSnapshot {
    return clonePostEffectSnapshot(this.#postEffectState);
  }

  applyPostEffectState(nextState: PostEffectSnapshot): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const view = this.#deps.getView();
    const normalized = clonePostEffectSnapshot(nextState);
    this.#postEffectState = normalized;

    if (!ctx || !view) return false;
    this.#postEffectBridge.apply(ctx, view, normalized, this.#gbufferDebugChannel);
    return true;
  }

  getWindState(): WindSnapshot {
    return cloneWindSnapshot(this.#windState);
  }

  applyWindState(nextState: WindSnapshot): boolean {
    const normalized = cloneWindSnapshot(nextState);
    this.#windState = normalized;
    const scene = this.#deps.getScene();
    if (!scene) return false;

    const wm = scene.windManager;
    wm.enabled = normalized.enabled;
    wm.directionAngle = normalized.directionAngle;
    wm.speed = Math.max(0, normalized.speed);
    wm.strength = Math.max(0, normalized.strength);
    return true;
  }

  resetOnUnmount(): void {
    const pipState = this.#deps.getPipViewState?.() ?? null;
    if (pipState) {
      this.detachPipViewEnvironment(pipState.view);
    } else if (this.#pipSkyAtmosphere) {
      this.#pipSkyAtmosphere.destroy();
      this.#pipSkyAtmosphere = null;
    }
    const orthoViews = this.#deps.getOrthoAuxViews?.();
    if (orthoViews) {
      for (let i = 0; i < orthoViews.length; i += 1) {
        this.detachOrthoViewEnvironment(orthoViews[i]);
      }
    }
    const view = this.#deps.getView();
    if (view) {
      clearViewSkybox(view);
      clearViewIbl(view);
    }
    this.#activeIbl = null;
    for (const cached of this.#iblCache.values()) {
      cached.ibl.destroy();
    }
    this.#iblCache.clear();
    if (this.#skyAtmosphere) {
      if (view) {
        clearViewSkyAtmosphere(view);
      }
      this.#skyAtmosphere.destroy();
      this.#skyAtmosphere = null;
    }
    this.#environmentAssetId = null;
    this.#environmentState = createDefaultEnvironmentSnapshot();
    this.#windState = createDefaultWindSnapshot();
    this.#postEffectBridge.reset();
    this.#postEffectState = createDefaultPostEffectSnapshot();
    this.#trackedLightNodes.clear();
  }
}
