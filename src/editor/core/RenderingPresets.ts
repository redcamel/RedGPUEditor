import type { ToneMappingModeValue } from './LookDevTypes';
import {
  createGeneralPostEffectEntry,
  type GeneralPostEffectKind,
  type GeneralPostEffectParamValue,
} from './PostEffectCatalog';
import {
  bloomModePresetsStore,
  dofModePresetsStore,
  filmGrainModePresetsStore,
  lensFlareModePresetsStore,
  renderingPresetsStore,
} from './PresetStore';
import {
  clonePostEffectSnapshot,
  createDefaultPostEffectSnapshot,
  type PostEffectSnapshot,
} from './RenderDiagnosticsTypes';

export const RENDERING_PRESET_ID = Object.freeze({
  CLEAN_NEUTRAL: 'clean-neutral',
  STUDIO_LOOKDEV: 'studio-lookdev',
  WARM_CINEMA: 'warm-cinema',
  ANAMORPHIC_ACTION: 'anamorphic-action',
  FILM_NOIR: 'film-noir',
  NEON_CYBER: 'neon-cyber',
  DREAMY_PASTEL: 'dreamy-pastel',
  ATMOSPHERIC_MIST: 'atmospheric-mist',
} as const);

export type RenderingPresetId = (typeof RENDERING_PRESET_ID)[keyof typeof RENDERING_PRESET_ID];

export interface RenderingPresetToneMapping {
  toneMappingMode: ToneMappingModeValue;
  toneMappingContrast: number;
  toneMappingBrightness: number;
}

export interface RenderingPresetGeneralSpec {
  kind: GeneralPostEffectKind;
  params?: Record<string, GeneralPostEffectParamValue>;
}

export interface RenderingPresetDefinition {
  id: string;
  label: string;
  group: string;
  badge: string;
  description: string;
  toneMapping: RenderingPresetToneMapping;
  postEffect: Partial<Omit<PostEffectSnapshot, 'aaMode' | 'generalEffects'>>;
  generalEffects: RenderingPresetGeneralSpec[];
}

export const RENDERING_PRESETS: RenderingPresetDefinition[] = renderingPresetsStore;

export function getRenderingPresetById(id: string): RenderingPresetDefinition | null {
  for (let i = 0; i < RENDERING_PRESETS.length; i += 1) {
    if (RENDERING_PRESETS[i].id === id) {
      return RENDERING_PRESETS[i];
    }
  }
  return null;
}

export function buildRenderingPresetPostEffect(
  preset: RenderingPresetDefinition,
  current: PostEffectSnapshot
): PostEffectSnapshot {
  const base = createDefaultPostEffectSnapshot();
  const generalEffects = preset.generalEffects.map((spec) => {
    const entry = createGeneralPostEffectEntry(spec.kind);
    if (spec.params) {
      entry.params = { ...entry.params, ...spec.params };
    }
    return entry;
  });

  return clonePostEffectSnapshot({
    ...base,
    aaMode: current.aaMode,
    useAutoExposure: current.useAutoExposure,
    autoExposureCompensation: current.autoExposureCompensation,
    autoExposureMeteringMode: current.autoExposureMeteringMode,
    autoExposureMinEV100: current.autoExposureMinEV100,
    autoExposureMaxEV100: current.autoExposureMaxEV100,
    autoExposureSpeedUp: current.autoExposureSpeedUp,
    autoExposureSpeedDown: current.autoExposureSpeedDown,
    autoExposureDebugOverlay: current.autoExposureDebugOverlay,
    ...preset.postEffect,
    generalEffects,
  });
}

export function countActiveBuiltInPostEffects(state: PostEffectSnapshot): number {
  let count = 0;
  if (state.useBloom) count += 1;
  if (state.useSSAO) count += 1;
  if (state.useSSR) count += 1;
  if (state.useDOF) count += 1;
  if (state.useFog) count += 1;
  if (state.useHeightFog) count += 1;
  if (state.useLensFlare) count += 1;
  if (state.useLensDistortion) count += 1;
  if (state.useVignetting) count += 1;
  if (state.useChromaticAberration) count += 1;
  if (state.useFilmGrain) count += 1;
  return count;
}

export function countActivePostEffects(state: PostEffectSnapshot): number {
  let count = countActiveBuiltInPostEffects(state);
  for (let i = 0; i < state.generalEffects.length; i += 1) {
    if (state.generalEffects[i].enabled) {
      count += 1;
    }
  }
  return count;
}

export interface BuiltInEffectModePreset {
  id: string;
  label: string;
  patch: Partial<PostEffectSnapshot>;
}

export const BLOOM_MODE_PRESETS: BuiltInEffectModePreset[] = bloomModePresetsStore;
export const DOF_MODE_PRESETS: BuiltInEffectModePreset[] = dofModePresetsStore;
export const LENS_FLARE_MODE_PRESETS: BuiltInEffectModePreset[] = lensFlareModePresetsStore;
export const FILM_GRAIN_MODE_PRESETS: BuiltInEffectModePreset[] = filmGrainModePresetsStore;

export function detectBuiltInEffectModePreset(
  state: PostEffectSnapshot,
  presets: BuiltInEffectModePreset[]
): string {
  for (let i = 0; i < presets.length; i += 1) {
    const preset = presets[i];
    let matches = true;
    for (const [key, expected] of Object.entries(preset.patch)) {
      const actual = state[key as keyof PostEffectSnapshot];
      if (typeof expected === 'number' && typeof actual === 'number') {
        if (Math.abs(actual - expected) > 1e-4) {
          matches = false;
          break;
        }
      } else if (typeof expected === 'string' && typeof actual === 'string') {
        if (actual.toLowerCase() !== expected.toLowerCase()) {
          matches = false;
          break;
        }
      } else if (actual !== expected) {
        matches = false;
        break;
      }
    }
    if (matches) return preset.id;
  }
  return '';
}
