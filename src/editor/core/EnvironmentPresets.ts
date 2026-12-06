import {
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type ShadowMapSize,
} from './LookDevTypes';
import { environmentPresetsStore } from './PresetStore';

export interface EnvironmentPresetDefinition {
  id: string;
  label: string;
  group: 'Studio' | 'Outdoor' | 'Night & Mood';
  environment: Partial<EnvironmentSnapshot>;
  directionalLight: Partial<
    Pick<LightSnapshot, 'colorHex' | 'intensity' | 'elevation' | 'azimuth'>
  >;
}

export const ENVIRONMENT_PRESETS: EnvironmentPresetDefinition[] = environmentPresetsStore;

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
