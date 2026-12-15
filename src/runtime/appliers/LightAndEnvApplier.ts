import * as RedGPU from 'redgpu';
import type {
  EnvironmentSnapshot,
  LightKind,
  LightSnapshot,
} from '../../editor/core/LookDevTypes';
import type { WindSnapshot } from '../../editor/core/RuntimeSimulationTypes';

export type RedGPUDynamicLight =
  | RedGPU.Light.DirectionalLight
  | RedGPU.Light.PointLight
  | RedGPU.Light.SpotLight;

export function applyLightSnapshotToRedGPULight(
  kind: LightKind,
  light: RedGPUDynamicLight,
  state: LightSnapshot
): void {
  light.color.setColorByHEX(state.colorHex);
  if (kind === 'directionalLight') {
    const dirLight = light as RedGPU.Light.DirectionalLight;
    dirLight.lux = state.intensity;
    dirLight.elevation = state.elevation;
    dirLight.azimuth = state.azimuth;
  } else if (kind === 'pointLight') {
    const pointLight = light as RedGPU.Light.PointLight;
    pointLight.lumen = state.intensity;
    pointLight.radius = state.radius;
  } else {
    const spotLight = light as RedGPU.Light.SpotLight;
    spotLight.lumen = state.intensity;
    spotLight.radius = state.radius;
    spotLight.innerCutoff = state.innerCutoff;
    spotLight.outerCutoff = Math.max(state.innerCutoff, state.outerCutoff);
  }
}

export function applyToneMappingParams(
  view: RedGPU.Display.View3D,
  state: EnvironmentSnapshot
): void {
  if (!view.toneMappingManager) return;
  view.toneMappingManager.mode = state.toneMappingMode;
  view.toneMappingManager.contrast = state.toneMappingContrast;
  view.toneMappingManager.brightness = state.toneMappingBrightness;
}

export function applyAmbientLightParams(
  scene: RedGPU.Display.Scene,
  state: EnvironmentSnapshot
): void {
  if (!scene.lightManager) return;
  const effectiveAmbientLux = state.useAmbientLight ? state.ambientLux : 0;
  const ambientMultiplier = state.useAmbientLight ? 1 : 0;
  if (!scene.lightManager.ambientLight) {
    const ambientLight = new RedGPU.Light.AmbientLight(
      state.ambientColorHex,
      effectiveAmbientLux
    );
    ambientLight.intensityMultiplier = ambientMultiplier;
    scene.lightManager.ambientLight = ambientLight;
  } else {
    scene.lightManager.ambientLight.color.setColorByHEX(state.ambientColorHex);
    scene.lightManager.ambientLight.lux = effectiveAmbientLux;
    scene.lightManager.ambientLight.intensityMultiplier = ambientMultiplier;
  }
}

export function applyDirectionalShadowParams(
  scene: RedGPU.Display.Scene,
  state: EnvironmentSnapshot
): void {
  const dirShadow = scene.shadowManager?.directionalShadowManager;
  if (!dirShadow) return;
  dirShadow.bias = state.shadowBias;
  dirShadow.strength = state.shadowStrength;
  if (dirShadow.shadowDepthTextureSize !== state.shadowMapSize) {
    dirShadow.shadowDepthTextureSize = state.shadowMapSize;
  }
  if (dirShadow.cascadeCount !== state.shadowCascadeCount) {
    dirShadow.cascadeCount = state.shadowCascadeCount;
  }
  if (dirShadow.maxShadowDistance !== state.shadowMaxDistance) {
    dirShadow.maxShadowDistance = state.shadowMaxDistance;
  }
}

export function applySkyBoxParams(
  skybox: RedGPU.Display.SkyBox,
  state: EnvironmentSnapshot
): void {
  skybox.luminance = state.skyboxLuminance;
  skybox.blur = state.skyboxBlur;
  skybox.opacity = state.skyboxOpacity;
  skybox.intensityMultiplier = state.skyboxIntensity;
}

export function applySkyAtmosphereParams(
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

export function applyWindParams(
  scene: RedGPU.Display.Scene,
  wind?: Partial<WindSnapshot>
): void {
  if (!wind || !scene.windManager) return;
  const wm = scene.windManager;
  if (typeof wind.enabled === 'boolean') wm.enabled = wind.enabled;
  if (typeof wind.directionAngle === 'number') wm.directionAngle = wind.directionAngle;
  if (typeof wind.speed === 'number') wm.speed = Math.max(0, wind.speed);
  if (typeof wind.strength === 'number') wm.strength = Math.max(0, wind.strength);
}
