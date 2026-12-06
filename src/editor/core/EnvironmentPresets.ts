import {
  SKY_MODE,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type ShadowMapSize,
} from './LookDevTypes';

export interface EnvironmentPresetDefinition {
  id: string;
  label: string;
  group: 'Studio' | 'Outdoor' | 'Night & Mood';
  environment: Partial<EnvironmentSnapshot>;
  directionalLight: Partial<Pick<LightSnapshot, 'colorHex' | 'intensity' | 'elevation' | 'azimuth'>>;
}

export const ENVIRONMENT_PRESETS: EnvironmentPresetDefinition[] = [
  {
    id: 'studio',
    label: 'Studio Dark',
    group: 'Studio',
    environment: {
      skyMode: SKY_MODE.SOLID,
      showSkybox: false,
      useSkyAtmosphere: false,
      useCustomBackground: true,
      backgroundHex: '#161922',
      iblLuminance: 25000,
      iblIntensity: 1.0,
      skyboxLuminance: 25000,
      skyboxBlur: 0,
      skyboxOpacity: 1,
      skyboxIntensity: 1,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#fff8f0',
      intensity: 65000,
      elevation: 48,
      azimuth: 38,
    },
  },
  {
    id: 'studio-bright',
    label: 'Studio Bright',
    group: 'Studio',
    environment: {
      skyMode: SKY_MODE.SOLID,
      showSkybox: false,
      useSkyAtmosphere: false,
      useCustomBackground: true,
      backgroundHex: '#d8dde6',
      iblLuminance: 30000,
      iblIntensity: 1.0,
      skyboxLuminance: 30000,
      skyboxBlur: 0,
      skyboxOpacity: 1,
      skyboxIntensity: 1,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#ffffff',
      intensity: 55000,
      elevation: 60,
      azimuth: 30,
    },
  },
  {
    id: 'neutral',
    label: 'Neutral Gray',
    group: 'Studio',
    environment: {
      skyMode: SKY_MODE.SOLID,
      showSkybox: false,
      useSkyAtmosphere: false,
      useCustomBackground: true,
      backgroundHex: '#2b2f38',
      iblLuminance: 25000,
      iblIntensity: 1.0,
      skyboxLuminance: 25000,
      skyboxBlur: 0,
      skyboxOpacity: 1,
      skyboxIntensity: 1,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#ffffff',
      intensity: 80000,
      elevation: 45,
      azimuth: 45,
    },
  },
  {
    id: 'dawn',
    label: 'Dawn / Sunrise',
    group: 'Outdoor',
    environment: {
      skyMode: SKY_MODE.ATMOSPHERE,
      showSkybox: false,
      useSkyAtmosphere: true,
      useCustomBackground: false,
      iblLuminance: 18000,
      iblIntensity: 0,
      cloudCoverage: 0.3,
      cloudDensity: 0.58,
      cloudHeight: 5.5,
      cloudTimeMultiplier: 0,
      sunSize: 0.7,
      sunLimbDarkening: 0.55,
      mieAnisotropy: 0.88,
      multiScatteringFactor: 1.05,
      aerialPerspectiveDistanceScale: 120,
      aerialPerspectiveStartDepth: 0,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#ffb07a',
      intensity: 35000,
      elevation: 4,
      azimuth: 78,
    },
  },
  {
    id: 'outdoor-day',
    label: 'Clear Noon',
    group: 'Outdoor',
    environment: {
      skyMode: SKY_MODE.ATMOSPHERE,
      showSkybox: false,
      useSkyAtmosphere: true,
      useCustomBackground: false,
      iblLuminance: 30000,
      iblIntensity: 0,
      cloudCoverage: 0.25,
      cloudDensity: 0.6,
      cloudHeight: 5,
      cloudTimeMultiplier: 0,
      sunSize: 0.533,
      sunLimbDarkening: 0.5,
      mieAnisotropy: 0.8,
      multiScatteringFactor: 1.0,
      aerialPerspectiveDistanceScale: 100,
      aerialPerspectiveStartDepth: 0,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#fffaf0',
      intensity: 95000,
      elevation: 58,
      azimuth: 135,
    },
  },
  {
    id: 'overcast',
    label: 'Overcast / Cloudy',
    group: 'Outdoor',
    environment: {
      skyMode: SKY_MODE.ATMOSPHERE,
      showSkybox: false,
      useSkyAtmosphere: true,
      useCustomBackground: false,
      iblLuminance: 20000,
      iblIntensity: 0,
      cloudCoverage: 0.85,
      cloudDensity: 0.9,
      cloudHeight: 3.5,
      cloudTimeMultiplier: 0,
      sunSize: 0.533,
      sunLimbDarkening: 0.4,
      mieAnisotropy: 0.65,
      multiScatteringFactor: 1.25,
      aerialPerspectiveDistanceScale: 80,
      aerialPerspectiveStartDepth: 0,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#e8eef5',
      intensity: 45000,
      elevation: 42,
      azimuth: 160,
    },
  },
  {
    id: 'golden-hour',
    label: 'Golden Hour',
    group: 'Outdoor',
    environment: {
      skyMode: SKY_MODE.ATMOSPHERE,
      showSkybox: false,
      useSkyAtmosphere: true,
      useCustomBackground: false,
      iblLuminance: 22000,
      iblIntensity: 0,
      cloudCoverage: 0.38,
      cloudDensity: 0.65,
      cloudHeight: 4.8,
      cloudTimeMultiplier: 0,
      sunSize: 0.65,
      sunLimbDarkening: 0.55,
      mieAnisotropy: 0.84,
      multiScatteringFactor: 1.05,
      aerialPerspectiveDistanceScale: 115,
      aerialPerspectiveStartDepth: 0,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#ffc278',
      intensity: 60000,
      elevation: 14,
      azimuth: 235,
    },
  },
  {
    id: 'sunset',
    label: 'Sunset / Dusk',
    group: 'Outdoor',
    environment: {
      skyMode: SKY_MODE.ATMOSPHERE,
      showSkybox: false,
      useSkyAtmosphere: true,
      useCustomBackground: false,
      iblLuminance: 16000,
      iblIntensity: 0,
      cloudCoverage: 0.52,
      cloudDensity: 0.72,
      cloudHeight: 4.5,
      cloudTimeMultiplier: 0,
      sunSize: 0.8,
      sunLimbDarkening: 0.6,
      mieAnisotropy: 0.9,
      multiScatteringFactor: 1.1,
      aerialPerspectiveDistanceScale: 130,
      aerialPerspectiveStartDepth: 0,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#ff7e3b',
      intensity: 35000,
      elevation: 5,
      azimuth: 255,
    },
  },
  {
    id: 'blue-hour',
    label: 'Blue Hour / Twilight',
    group: 'Night & Mood',
    environment: {
      skyMode: SKY_MODE.ATMOSPHERE,
      showSkybox: false,
      useSkyAtmosphere: true,
      useCustomBackground: false,
      iblLuminance: 8000,
      iblIntensity: 0,
      cloudCoverage: 0.45,
      cloudDensity: 0.65,
      cloudHeight: 5.0,
      cloudTimeMultiplier: 0,
      sunSize: 0.6,
      sunLimbDarkening: 0.5,
      mieAnisotropy: 0.82,
      multiScatteringFactor: 1.2,
      aerialPerspectiveDistanceScale: 140,
      aerialPerspectiveStartDepth: 0,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#7da4ff',
      intensity: 18000,
      elevation: -2,
      azimuth: 265,
    },
  },
  {
    id: 'night',
    label: 'Moonlight Night',
    group: 'Night & Mood',
    environment: {
      skyMode: SKY_MODE.SOLID,
      showSkybox: false,
      useSkyAtmosphere: false,
      useCustomBackground: true,
      backgroundHex: '#070b14',
      iblLuminance: 4000,
      iblIntensity: 0.5,
      skyboxLuminance: 4000,
      skyboxBlur: 0,
      skyboxOpacity: 1,
      skyboxIntensity: 0.5,
      useAmbientLight: false,
    },
    directionalLight: {
      colorHex: '#8fb4ff',
      intensity: 12000,
      elevation: 34,
      azimuth: 215,
    },
  },
];

export interface ResolvedEnvironmentPreset {
  environment: EnvironmentSnapshot;
  directionalLight: LightSnapshot | null;
}

export function resolveEnvironmentPreset(
  presetId: string,
  currentEnv: EnvironmentSnapshot,
  currentLight: LightSnapshot | null
): ResolvedEnvironmentPreset | null {
  const preset = ENVIRONMENT_PRESETS.find((item) => item.id === presetId);
  if (!preset) return null;

  // Preserve Rendering panel ToneMapping & CSM shadow quality; fully overwrite sky/IBL/lighting.
  const environment = cloneEnvironmentSnapshot({
    ...preset.environment,
    toneMappingMode: currentEnv.toneMappingMode,
    toneMappingContrast: currentEnv.toneMappingContrast,
    toneMappingBrightness: currentEnv.toneMappingBrightness,
    shadowBias: currentEnv.shadowBias,
    shadowStrength: currentEnv.shadowStrength,
    shadowMapSize: currentEnv.shadowMapSize,
    shadowCascadeCount: currentEnv.shadowCascadeCount,
    shadowMaxDistance: currentEnv.shadowMaxDistance,
  });

  const directionalLight =
    currentLight && currentLight.kind === 'directionalLight'
      ? cloneLightSnapshot({
          ...currentLight,
          ...preset.directionalLight,
          kind: 'directionalLight',
        })
      : null;

  return { environment, directionalLight };
}

export const SHADOW_QUALITY_PRESET_ID = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  ULTRA: 'ultra',
  CUSTOM: 'custom',
} as const);

export type ShadowQualityPresetId =
  (typeof SHADOW_QUALITY_PRESET_ID)[keyof typeof SHADOW_QUALITY_PRESET_ID];

export interface ShadowQualityPresetDefinition {
  id: Exclude<ShadowQualityPresetId, 'custom'>;
  label: string;
  shadowMapSize: ShadowMapSize;
  shadowCascadeCount: number;
  shadowMaxDistance: number;
}

export const SHADOW_QUALITY_PRESETS: ShadowQualityPresetDefinition[] = [
  {
    id: SHADOW_QUALITY_PRESET_ID.LOW,
    label: 'Low',
    shadowMapSize: 512,
    shadowCascadeCount: 2,
    shadowMaxDistance: 80,
  },
  {
    id: SHADOW_QUALITY_PRESET_ID.MEDIUM,
    label: 'Med',
    shadowMapSize: 1024,
    shadowCascadeCount: 3,
    shadowMaxDistance: 140,
  },
  {
    id: SHADOW_QUALITY_PRESET_ID.HIGH,
    label: 'High',
    shadowMapSize: 2048,
    shadowCascadeCount: 4,
    shadowMaxDistance: 200,
  },
  {
    id: SHADOW_QUALITY_PRESET_ID.ULTRA,
    label: 'Ultra',
    shadowMapSize: 4096,
    shadowCascadeCount: 4,
    shadowMaxDistance: 350,
  },
];

export function detectShadowQualityPreset(
  env: Pick<EnvironmentSnapshot, 'shadowMapSize' | 'shadowCascadeCount' | 'shadowMaxDistance'>
): ShadowQualityPresetId {
  for (let i = 0; i < SHADOW_QUALITY_PRESETS.length; i += 1) {
    const p = SHADOW_QUALITY_PRESETS[i];
    if (
      env.shadowMapSize === p.shadowMapSize &&
      env.shadowCascadeCount === p.shadowCascadeCount &&
      Math.abs(env.shadowMaxDistance - p.shadowMaxDistance) < 0.5
    ) {
      return p.id;
    }
  }
  return SHADOW_QUALITY_PRESET_ID.CUSTOM;
}

/**
 * RedGPU DirectionalShadowManager always allocates a 4-layer depth32float 2D-Array texture.
 * Exact VRAM bytes = size * size * 4 layers * 4 bytes (float32).
 */
export function estimateShadowVramMb(shadowMapSize: ShadowMapSize): number {
  return (shadowMapSize * shadowMapSize * 4 * 4) / (1024 * 1024);
}
