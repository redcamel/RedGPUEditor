import { TONE_MAPPING_MODES, type ToneMappingModeValue } from './LookDevTypes';
import {
  GENERAL_POST_EFFECT_KIND,
  createGeneralPostEffectEntry,
  type GeneralPostEffectKind,
  type GeneralPostEffectParamValue,
} from './PostEffectCatalog';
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
  id: RenderingPresetId;
  label: string;
  group: string;
  badge: string;
  description: string;
  toneMapping: RenderingPresetToneMapping;
  postEffect: Partial<Omit<PostEffectSnapshot, 'aaMode' | 'generalEffects'>>;
  generalEffects: RenderingPresetGeneralSpec[];
}

export const RENDERING_PRESETS: RenderingPresetDefinition[] = [
  {
    id: RENDERING_PRESET_ID.CLEAN_NEUTRAL,
    label: 'Clean Neutral',
    group: 'Standard',
    badge: 'Neutral',
    description: 'Khronos PBR Neutral tone mapping with all post-effects off',
    toneMapping: {
      toneMappingMode: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL,
      toneMappingContrast: 1.0,
      toneMappingBrightness: 0.0,
    },
    postEffect: {},
    generalEffects: [],
  },
  {
    id: RENDERING_PRESET_ID.STUDIO_LOOKDEV,
    label: 'Studio Look-Dev',
    group: 'Standard',
    badge: 'Studio',
    description: 'Balanced ACES Filmic look with Subtle Bloom, Multi-Bounce SSAO, and light vignette',
    toneMapping: {
      toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
      toneMappingContrast: 1.04,
      toneMappingBrightness: 0.0,
    },
    postEffect: {
      useBloom: true,
      bloomThreshold: 1.4,
      bloomSoftKnee: 0.5,
      bloomIntensity: 0.35,
      bloomRadius: 0.45,
      bloomMaxBrightness: 32,
      bloomTintHex: '#ffffff',
      useSSAO: true,
      ssaoIntensity: 0.85,
      ssaoRadius: 0.5,
      ssaoContrast: 1.05,
      ssaoUseBlur: true,
      ssaoUseMultiBounce: true,
      useVignetting: true,
      vignettingIntensity: 0.18,
    },
    generalEffects: [],
  },
  {
    id: RENDERING_PRESET_ID.WARM_CINEMA,
    label: 'Warm Cinema',
    group: 'Cinematic',
    badge: 'Film',
    description: 'Warm Cinematic Bloom, 85mm f/1.4 Auto-Focus DOF, subtle vignette, and film grain',
    toneMapping: {
      toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
      toneMappingContrast: 1.1,
      toneMappingBrightness: 0.02,
    },
    postEffect: {
      useBloom: true,
      bloomThreshold: 0.8,
      bloomSoftKnee: 0.65,
      bloomIntensity: 1.0,
      bloomRadius: 0.78,
      bloomMaxBrightness: 32,
      bloomTintHex: '#fff8ee',
      useSSAO: true,
      ssaoIntensity: 0.8,
      ssaoRadius: 0.5,
      ssaoUseBlur: true,
      ssaoUseMultiBounce: true,
      useDOF: true,
      dofUseAutoFocus: true,
      dofFocusDistance: 10,
      dofFocalLength: 85,
      dofAperture: 1.4,
      dofBladeCount: 8,
      dofBokehBrightness: 2.2,
      useVignetting: true,
      vignettingIntensity: 0.4,
      useFilmGrain: true,
      filmGrainIntensity: 0.035,
      filmGrainResponse: 1.2,
      filmGrainScale: 1.1,
      filmGrainColored: 0.08,
      filmGrainSaturation: 0.15,
    },
    generalEffects: [],
  },
  {
    id: RENDERING_PRESET_ID.ANAMORPHIC_ACTION,
    label: 'Anamorphic Action',
    group: 'Cinematic',
    badge: 'Lens',
    description: 'Horizontal anamorphic lens flare, Natural Bloom, and edge chromatic aberration',
    toneMapping: {
      toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
      toneMappingContrast: 1.08,
      toneMappingBrightness: 0.0,
    },
    postEffect: {
      useBloom: true,
      bloomThreshold: 1.0,
      bloomSoftKnee: 0.5,
      bloomIntensity: 0.675,
      bloomRadius: 0.65,
      bloomMaxBrightness: 32,
      bloomTintHex: '#ffffff',
      useLensFlare: true,
      lensFlareIntensity: 1.15,
      lensFlareThreshold: 2.0,
      lensFlareGhostCount: 6,
      lensFlareGhostSpacing: 0.38,
      lensFlareGhostIntensity: 0.7,
      lensFlareHaloRadius: 0.5,
      lensFlareHaloThickness: 0.12,
      lensFlareHaloIntensity: 0.35,
      lensFlareChromaticAberration: 0.012,
      lensFlareBladeCount: 6,
      lensFlareStarburstIntensity: 0.5,
      lensFlareAnamorphicIntensity: 2.0,
      lensFlareLensDirtIntensity: 0.2,
      lensFlareBlurSize: 10,
      useChromaticAberration: true,
      chromaticIntensity: 0.18,
      chromaticStartOffset: 0.45,
      useVignetting: true,
      vignettingIntensity: 0.35,
    },
    generalEffects: [],
  },
  {
    id: RENDERING_PRESET_ID.FILM_NOIR,
    label: 'Film Noir',
    group: 'Cinematic',
    badge: 'Mono',
    description: 'High-contrast monochrome look with deep SSAO, strong vignette, and mono grain',
    toneMapping: {
      toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_NARKOWICZ,
      toneMappingContrast: 1.28,
      toneMappingBrightness: -0.04,
    },
    postEffect: {
      useSSAO: true,
      ssaoIntensity: 1.3,
      ssaoRadius: 0.6,
      ssaoContrast: 1.5,
      ssaoUseBlur: true,
      ssaoUseMultiBounce: false,
      useVignetting: true,
      vignettingIntensity: 0.7,
      useFilmGrain: true,
      filmGrainIntensity: 0.075,
      filmGrainResponse: 1.4,
      filmGrainScale: 1.3,
      filmGrainColored: 0,
      filmGrainSaturation: 0,
    },
    generalEffects: [{ kind: GENERAL_POST_EFFECT_KIND.GRAYSCALE }],
  },
  {
    id: RENDERING_PRESET_ID.NEON_CYBER,
    label: 'Neon Cyber',
    group: 'Stylized',
    badge: 'Neon',
    description: 'High-intensity Neon Glow Bloom with Solar Flare and edge chromatic aberration',
    toneMapping: {
      toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
      toneMappingContrast: 1.14,
      toneMappingBrightness: 0.0,
    },
    postEffect: {
      useBloom: true,
      bloomThreshold: 1.0,
      bloomSoftKnee: 0.35,
      bloomIntensity: 1.6,
      bloomRadius: 0.72,
      bloomMaxBrightness: 64,
      bloomTintHex: '#ffffff',
      useLensFlare: true,
      lensFlareIntensity: 1.1,
      lensFlareThreshold: 1.5,
      lensFlareGhostCount: 8,
      lensFlareGhostSpacing: 0.34,
      lensFlareGhostIntensity: 1.15,
      lensFlareHaloRadius: 0.46,
      lensFlareHaloThickness: 0.16,
      lensFlareHaloIntensity: 0.65,
      lensFlareChromaticAberration: 0.018,
      lensFlareBladeCount: 8,
      lensFlareStarburstIntensity: 1.2,
      lensFlareAnamorphicIntensity: 0.4,
      lensFlareLensDirtIntensity: 0.3,
      lensFlareBlurSize: 12,
      useChromaticAberration: true,
      chromaticIntensity: 0.25,
      chromaticStartOffset: 0.35,
      useVignetting: true,
      vignettingIntensity: 0.35,
    },
    generalEffects: [],
  },
  {
    id: RENDERING_PRESET_ID.DREAMY_PASTEL,
    label: 'Dreamy Pastel',
    group: 'Stylized',
    badge: 'Dreamy',
    description: 'Soft wide Dreamy Bloom with circular portrait bokeh DOF and gentle vignette',
    toneMapping: {
      toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
      toneMappingContrast: 0.96,
      toneMappingBrightness: 0.04,
    },
    postEffect: {
      useBloom: true,
      bloomThreshold: 0.6,
      bloomSoftKnee: 0.85,
      bloomIntensity: 1.25,
      bloomRadius: 0.85,
      bloomMaxBrightness: 16,
      bloomTintHex: '#fff5fa',
      useDOF: true,
      dofUseAutoFocus: true,
      dofFocusDistance: 7.5,
      dofFocalLength: 85,
      dofAperture: 1.4,
      dofBladeCount: 0,
      dofBokehBrightness: 1.8,
      useVignetting: true,
      vignettingIntensity: 0.22,
    },
    generalEffects: [],
  },
  {
    id: RENDERING_PRESET_ID.ATMOSPHERIC_MIST,
    label: 'Atmospheric Mist',
    group: 'Stylized',
    badge: 'Fog',
    description: 'Exponential-squared Height Fog with Multi-Bounce SSAO and Subtle Bloom',
    toneMapping: {
      toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
      toneMappingContrast: 1.02,
      toneMappingBrightness: 0.0,
    },
    postEffect: {
      useBloom: true,
      bloomThreshold: 1.4,
      bloomSoftKnee: 0.5,
      bloomIntensity: 0.35,
      bloomRadius: 0.45,
      bloomMaxBrightness: 32,
      bloomTintHex: '#ffffff',
      useSSAO: true,
      ssaoIntensity: 0.9,
      ssaoRadius: 0.6,
      ssaoUseBlur: true,
      ssaoUseMultiBounce: true,
      useHeightFog: true,
      heightFogType: 1,
      heightFogDensity: 0.025,
      heightFogBaseHeight: 0,
      heightFogHeight: 18,
      heightFogNear: 2,
      heightFogFar: 60,
      heightFogMaxOpacity: 0.88,
      heightFogColorHex: '#b8c8e8',
    },
    generalEffects: [],
  },
];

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

export const BLOOM_MODE_PRESETS: BuiltInEffectModePreset[] = [
  {
    id: 'natural',
    label: 'Natural',
    patch: {
      bloomThreshold: 1,
      bloomSoftKnee: 0.5,
      bloomIntensity: 0.675,
      bloomRadius: 0.65,
      bloomMaxBrightness: 32,
      bloomTintHex: '#ffffff',
    },
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    patch: {
      bloomThreshold: 0.8,
      bloomSoftKnee: 0.65,
      bloomIntensity: 1,
      bloomRadius: 0.78,
      bloomMaxBrightness: 32,
      bloomTintHex: '#fff8ee',
    },
  },
  {
    id: 'neon-glow',
    label: 'Neon Glow',
    patch: {
      bloomThreshold: 1,
      bloomSoftKnee: 0.35,
      bloomIntensity: 1.6,
      bloomRadius: 0.72,
      bloomMaxBrightness: 64,
      bloomTintHex: '#ffffff',
    },
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    patch: {
      bloomThreshold: 0.6,
      bloomSoftKnee: 0.85,
      bloomIntensity: 1.25,
      bloomRadius: 0.85,
      bloomMaxBrightness: 16,
      bloomTintHex: '#fff5fa',
    },
  },
  {
    id: 'subtle',
    label: 'Subtle',
    patch: {
      bloomThreshold: 1.4,
      bloomSoftKnee: 0.5,
      bloomIntensity: 0.35,
      bloomRadius: 0.45,
      bloomMaxBrightness: 32,
      bloomTintHex: '#ffffff',
    },
  },
];

export const DOF_MODE_PRESETS: BuiltInEffectModePreset[] = [
  {
    id: 'game-default',
    label: 'Game Default',
    patch: {
      dofFocusDistance: 10,
      dofFocalLength: 65,
      dofAperture: 2,
      dofBladeCount: 6,
      dofBokehBrightness: 1.5,
    },
  },
  {
    id: 'cinematic',
    label: 'Cinematic (85mm f/1.4)',
    patch: {
      dofFocusDistance: 10,
      dofFocalLength: 85,
      dofAperture: 1.4,
      dofBladeCount: 8,
      dofBokehBrightness: 2.2,
    },
  },
  {
    id: 'portrait',
    label: 'Portrait (85mm f/1.4)',
    patch: {
      dofFocusDistance: 7.5,
      dofFocalLength: 85,
      dofAperture: 1.4,
      dofBladeCount: 0,
      dofBokehBrightness: 1.8,
    },
  },
  {
    id: 'landscape',
    label: 'Landscape (24mm f/8)',
    patch: {
      dofFocusDistance: 25,
      dofFocalLength: 24,
      dofAperture: 8,
      dofBladeCount: 6,
      dofBokehBrightness: 1,
    },
  },
  {
    id: 'macro',
    label: 'Macro (105mm f/2)',
    patch: {
      dofFocusDistance: 4.2,
      dofFocalLength: 105,
      dofAperture: 2,
      dofBladeCount: 0,
      dofBokehBrightness: 2.4,
    },
  },
  {
    id: 'sports',
    label: 'Sports (135mm f/2.8)',
    patch: {
      dofFocusDistance: 18,
      dofFocalLength: 135,
      dofAperture: 2.8,
      dofBladeCount: 6,
      dofBokehBrightness: 1.4,
    },
  },
  {
    id: 'night-mode',
    label: 'Night Mode (75mm f/1.2)',
    patch: {
      dofFocusDistance: 9,
      dofFocalLength: 75,
      dofAperture: 1.2,
      dofBladeCount: 6,
      dofBokehBrightness: 3.5,
    },
  },
];

export const LENS_FLARE_MODE_PRESETS: BuiltInEffectModePreset[] = [
  {
    id: 'natural',
    label: 'Natural',
    patch: {
      lensFlareIntensity: 1,
      lensFlareThreshold: 2,
      lensFlareGhostCount: 8,
      lensFlareGhostSpacing: 0.35,
      lensFlareGhostIntensity: 1,
      lensFlareHaloRadius: 0.45,
      lensFlareHaloThickness: 0.15,
      lensFlareHaloIntensity: 0.5,
      lensFlareChromaticAberration: 0.01,
      lensFlareBladeCount: 8,
      lensFlareStarburstIntensity: 0.8,
      lensFlareAnamorphicIntensity: 0,
      lensFlareLensDirtIntensity: 0.2,
      lensFlareBlurSize: 12,
    },
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    patch: {
      lensFlareIntensity: 1.1,
      lensFlareThreshold: 1.8,
      lensFlareGhostCount: 8,
      lensFlareGhostSpacing: 0.34,
      lensFlareGhostIntensity: 1.15,
      lensFlareHaloRadius: 0.46,
      lensFlareHaloThickness: 0.16,
      lensFlareHaloIntensity: 0.65,
      lensFlareChromaticAberration: 0.015,
      lensFlareBladeCount: 8,
      lensFlareStarburstIntensity: 1,
      lensFlareAnamorphicIntensity: 0,
      lensFlareLensDirtIntensity: 0.25,
      lensFlareBlurSize: 14,
    },
  },
  {
    id: 'anamorphic',
    label: 'Anamorphic',
    patch: {
      lensFlareIntensity: 1.15,
      lensFlareThreshold: 2,
      lensFlareGhostCount: 6,
      lensFlareGhostSpacing: 0.38,
      lensFlareGhostIntensity: 0.7,
      lensFlareHaloRadius: 0.5,
      lensFlareHaloThickness: 0.12,
      lensFlareHaloIntensity: 0.35,
      lensFlareChromaticAberration: 0.012,
      lensFlareBladeCount: 6,
      lensFlareStarburstIntensity: 0.5,
      lensFlareAnamorphicIntensity: 2,
      lensFlareLensDirtIntensity: 0.2,
      lensFlareBlurSize: 10,
    },
  },
  {
    id: 'solar-max',
    label: 'Solar Max',
    patch: {
      lensFlareIntensity: 1.4,
      lensFlareThreshold: 1.5,
      lensFlareGhostCount: 10,
      lensFlareGhostSpacing: 0.32,
      lensFlareGhostIntensity: 1.35,
      lensFlareHaloRadius: 0.44,
      lensFlareHaloThickness: 0.18,
      lensFlareHaloIntensity: 0.85,
      lensFlareChromaticAberration: 0.02,
      lensFlareBladeCount: 8,
      lensFlareStarburstIntensity: 1.6,
      lensFlareAnamorphicIntensity: 0.35,
      lensFlareLensDirtIntensity: 0.45,
      lensFlareBlurSize: 12,
    },
  },
  {
    id: 'subtle',
    label: 'Subtle',
    patch: {
      lensFlareIntensity: 0.55,
      lensFlareThreshold: 3,
      lensFlareGhostCount: 4,
      lensFlareGhostSpacing: 0.4,
      lensFlareGhostIntensity: 0.5,
      lensFlareHaloRadius: 0.45,
      lensFlareHaloThickness: 0.12,
      lensFlareHaloIntensity: 0.25,
      lensFlareChromaticAberration: 0.006,
      lensFlareBladeCount: 6,
      lensFlareStarburstIntensity: 0.45,
      lensFlareAnamorphicIntensity: 0,
      lensFlareLensDirtIntensity: 0.1,
      lensFlareBlurSize: 16,
    },
  },
];

export const FILM_GRAIN_MODE_PRESETS: BuiltInEffectModePreset[] = [
  {
    id: 'subtle',
    label: 'Subtle',
    patch: {
      filmGrainIntensity: 0.03,
      filmGrainResponse: 1.2,
      filmGrainScale: 1.2,
      filmGrainColored: 0.05,
      filmGrainSaturation: 0.1,
    },
  },
  {
    id: 'medium',
    label: 'Medium',
    patch: {
      filmGrainIntensity: 0.06,
      filmGrainResponse: 1.0,
      filmGrainScale: 1.6,
      filmGrainColored: 0.15,
      filmGrainSaturation: 0.3,
    },
  },
  {
    id: 'heavy',
    label: 'Heavy',
    patch: {
      filmGrainIntensity: 0.1,
      filmGrainResponse: 0.8,
      filmGrainScale: 2.2,
      filmGrainColored: 0.25,
      filmGrainSaturation: 0.5,
    },
  },
  {
    id: 'vintage',
    label: 'Vintage',
    patch: {
      filmGrainIntensity: 0.16,
      filmGrainResponse: 0.6,
      filmGrainScale: 3.0,
      filmGrainColored: 0.6,
      filmGrainSaturation: 0.8,
    },
  },
];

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
