import * as RedGPU from 'redgpu';
import {
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
} from '../core/LookDevTypes';
import { NODE_KIND, type EditorNodeMetadata } from '../core/PrimitiveTypes';
import {
  clonePostEffectSnapshot,
  createDefaultPostEffectSnapshot,
  type PostEffectSnapshot,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneLakeSnapshot,
  cloneLandscapeSnapshot,
  cloneParticleEmitterSnapshot,
  cloneWindSnapshot,
  createDefaultLakeSnapshot,
  createDefaultLandscapeSnapshot,
  createDefaultParticleEmitterSnapshot,
  createDefaultWindSnapshot,
  type LakeSnapshot,
  type LandscapeSnapshot,
  type ParticleEmitterSnapshot,
  type WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import { ViewportPostEffectBridge } from './ViewportPostEffectBridge';

export type DynamicLightInstance =
  | RedGPU.Light.PointLight
  | RedGPU.Light.SpotLight
  | RedGPU.Light.DirectionalLight;

export interface LightBinding {
  kind: 'pointLight' | 'spotLight' | 'directionalLight';
  light: DynamicLightInstance;
}

export interface ViewportEnvSimDeps {
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getScene: () => RedGPU.Display.Scene | null;
  getView: () => RedGPU.Display.View3D | null;
  syncNodeFlags: (node: object) => void;
  syncLibraryAssetRefCounts: () => boolean;
}

export class ViewportEnvSimBridge {
  #deps: ViewportEnvSimDeps;
  #nodeLightMap: WeakMap<object, LightBinding> = new WeakMap();
  #trackedLightNodes: Set<RedGPU.Display.Mesh> = new Set();

  #iblCache: Map<string, { ibl: RedGPU.Resource.IBL; skybox: RedGPU.Display.SkyBox }> = new Map();
  #environmentAssetId: string | null = null;
  #activeIbl: RedGPU.Resource.IBL | null = null;
  #skyAtmosphere: RedGPU.Display.SkyAtmosphere | null = null;
  #environmentState: EnvironmentSnapshot = createDefaultEnvironmentSnapshot();

  #postEffectState: PostEffectSnapshot = createDefaultPostEffectSnapshot();
  #postEffectBridge: ViewportPostEffectBridge = new ViewportPostEffectBridge();

  #windState: WindSnapshot = createDefaultWindSnapshot();
  #landscapeState: LandscapeSnapshot = createDefaultLandscapeSnapshot();
  #landscape: RedGPU.Landscape.Landscape | null = null;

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
        light.x = proxy.x;
        light.y = proxy.y;
        light.z = proxy.z;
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
    binding.light.enableDebugger = state.enableDebugger;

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
    }

    if (view.skybox) {
      view.skybox.blur = normalized.skyboxBlur;
      view.skybox.opacity = normalized.skyboxOpacity;
      view.skybox.intensityMultiplier = normalized.skyboxIntensity;
    }

    if (normalized.useSkyAtmosphere) {
      if (!this.#skyAtmosphere) {
        this.#skyAtmosphere = new RedGPU.Display.SkyAtmosphere(ctx);
        view.skyAtmosphere = this.#skyAtmosphere;
      }
      this.#skyAtmosphere.cloudCoverage = normalized.cloudCoverage;
      this.#skyAtmosphere.cloudDensity = normalized.cloudDensity;
      this.#skyAtmosphere.sunSize = normalized.sunSize;
    } else if (this.#skyAtmosphere) {
      view.skyAtmosphere = null as unknown as RedGPU.Display.SkyAtmosphere;
      this.#skyAtmosphere.destroy();
      this.#skyAtmosphere = null;
    }

    return true;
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
      view.skybox = null as unknown as RedGPU.Display.SkyBox;
      view.ibl = null as unknown as RedGPU.Resource.IBL;
      this.#activeIbl = null;
    }

    if (hdrAsset === null) {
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

    cached.skybox.blur = this.#environmentState.skyboxBlur;
    cached.skybox.opacity = this.#environmentState.skyboxOpacity;
    cached.skybox.intensityMultiplier = this.#environmentState.skyboxIntensity;
    view.ibl = cached.ibl;
    view.skybox = cached.skybox;
    this.#activeIbl = cached.ibl;
    this.#environmentAssetId = hdrAsset.assetId;
    this.#deps.syncLibraryAssetRefCounts();
    return true;
  }

  evictIblCache(assetIds: string[]): void {
    for (let i = 0; i < assetIds.length; i += 1) {
      this.#iblCache.delete(assetIds[i]);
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
    this.#postEffectBridge.apply(ctx, view, normalized);
    return true;
  }

  syncWaterRegistration(node: object, attached: boolean): void {
    const scene = this.#deps.getScene();
    if (!scene) return;

    const meta = this.#deps.nodeMetaMap.get(node);
    if (meta?.nodeKind === NODE_KIND.WATER_LAKE) {
      const lake = node as unknown as RedGPU.Water.Lake;
      const lakeAsChild = node as unknown as RedGPU.Display.Mesh;
      if (attached) {
        if (scene.children.includes(lakeAsChild) && !scene.waterChildren.includes(lake)) {
          scene.addWater(lake);
        }
      } else if (scene.waterChildren.includes(lake)) {
        if (scene.children.includes(lakeAsChild)) {
          scene.removeWater(lake);
        } else {
          const prevParent = (
            lakeAsChild as unknown as {
              parent?: { addChild?: (child: RedGPU.Display.Mesh) => unknown } | null;
            }
          ).parent;
          scene.addChild(lakeAsChild);
          scene.removeWater(lake);
          if (
            prevParent &&
            prevParent !== (scene as unknown) &&
            typeof prevParent.addChild === 'function'
          ) {
            prevParent.addChild(lakeAsChild);
          }
        }
      }
    }

    const container = node as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.syncWaterRegistration(container.children[i], attached);
      }
    }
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

  getLandscapeState(): LandscapeSnapshot {
    return cloneLandscapeSnapshot(this.#landscapeState);
  }

  applyLandscapeState(nextState: LandscapeSnapshot): boolean {
    const normalized = cloneLandscapeSnapshot(nextState);
    const prevWorldSize = this.#landscapeState.worldSize;
    this.#landscapeState = normalized;
    const ctx = this.#deps.getRedGPUContext();
    const scene = this.#deps.getScene();
    if (!ctx || !scene) return false;

    if (!normalized.enabled) {
      if (this.#landscape) {
        scene.landscape = null;
        this.#landscape.destroy();
        this.#landscape = null;
      }
      return true;
    }

    if (this.#landscape && prevWorldSize !== normalized.worldSize) {
      scene.landscape = null;
      this.#landscape.destroy();
      this.#landscape = null;
    }

    if (!this.#landscape) {
      const worldSize = Math.max(32, normalized.worldSize);
      this.#landscape = new RedGPU.Landscape.Landscape(ctx, worldSize);
      scene.landscape = this.#landscape;
    }

    this.#landscape.heightScale = Math.max(0, normalized.heightScale);
    this.#landscape.debuggerManager.landscapeWireframe = normalized.wireframe;
    return true;
  }

  getParticleState(mesh: RedGPU.Display.Mesh): ParticleEmitterSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.PARTICLE_EMITTER) return null;
    return meta.particleState
      ? cloneParticleEmitterSnapshot(meta.particleState)
      : createDefaultParticleEmitterSnapshot();
  }

  applyParticleState(mesh: RedGPU.Display.Mesh, nextState: ParticleEmitterSnapshot): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.PARTICLE_EMITTER) return false;
    const normalized = cloneParticleEmitterSnapshot(nextState);
    meta.particleState = normalized;

    const emitter = mesh as unknown as {
      particleNum: number;
      minLife: number;
      maxLife: number;
      minStartScale: number;
      maxStartScale: number;
      minEndScale: number;
      maxEndScale: number;
      minEndY: number;
      maxEndY: number;
      useBillboard: boolean;
    };
    emitter.particleNum = Math.max(1, Math.min(50000, Math.round(normalized.particleNum)));
    emitter.minLife = Math.max(0.05, normalized.minLife);
    emitter.maxLife = Math.max(emitter.minLife, normalized.maxLife);
    emitter.minStartScale = Math.max(0.01, normalized.minStartScale);
    emitter.maxStartScale = Math.max(emitter.minStartScale, normalized.maxStartScale);
    emitter.minEndScale = Math.max(0, normalized.minEndScale);
    emitter.maxEndScale = Math.max(emitter.minEndScale, normalized.maxEndScale);
    emitter.minEndY = normalized.minEndY;
    emitter.maxEndY = Math.max(normalized.minEndY, normalized.maxEndY);
    emitter.useBillboard = normalized.useBillboard;
    return true;
  }

  getLakeState(mesh: RedGPU.Display.Mesh): LakeSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.WATER_LAKE) return null;
    return meta.lakeState ? cloneLakeSnapshot(meta.lakeState) : createDefaultLakeSnapshot();
  }

  applyLakeState(mesh: RedGPU.Display.Mesh, nextState: LakeSnapshot): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.WATER_LAKE) return false;
    const normalized = cloneLakeSnapshot(nextState);
    meta.lakeState = normalized;

    const lake = mesh as unknown as RedGPU.Water.Lake;
    lake.waveAmplitude = Math.max(0, normalized.waveAmplitude);
    lake.waveWavelength = Math.max(0.1, normalized.waveWavelength);
    lake.interactionEnabled = normalized.interactionEnabled;
    lake.material.baseColor.setColorByHEX(normalized.baseColorHex);
    lake.material.deepColor.setColorByHEX(normalized.deepColorHex);
    lake.material.opacity = Math.max(0, Math.min(1, normalized.opacity));
    lake.material.roughness = Math.max(0, Math.min(1, normalized.roughness));
    lake.material.refractionStrength = Math.max(0, Math.min(1, normalized.refractionStrength));
    lake.material.flowRateScale = Math.max(0, normalized.flowRateScale);
    return true;
  }

  resetOnUnmount(): void {
    const view = this.#deps.getView();
    if (view) {
      view.skybox = null as unknown as RedGPU.Display.SkyBox;
      view.ibl = null as unknown as RedGPU.Resource.IBL;
    }
    this.#activeIbl = null;
    for (const cached of this.#iblCache.values()) {
      cached.ibl.destroy();
    }
    this.#iblCache.clear();
    if (this.#skyAtmosphere) {
      if (view) {
        view.skyAtmosphere = null as unknown as RedGPU.Display.SkyAtmosphere;
      }
      this.#skyAtmosphere.destroy();
      this.#skyAtmosphere = null;
    }
    this.#environmentAssetId = null;
    this.#environmentState = createDefaultEnvironmentSnapshot();
    if (this.#landscape) {
      const scene = this.#deps.getScene();
      if (scene) {
        scene.landscape = null;
      }
      this.#landscape.destroy();
      this.#landscape = null;
    }
    this.#windState = createDefaultWindSnapshot();
    this.#landscapeState = createDefaultLandscapeSnapshot();
    this.#postEffectBridge.reset();
    this.#postEffectState = createDefaultPostEffectSnapshot();
    this.#trackedLightNodes.clear();
  }
}
