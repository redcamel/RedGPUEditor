import type {
  EnvironmentSnapshot,
  LightSnapshot,
  MaterialType,
  PBRMaterialSnapshot,
  ToneMappingModeValue,
} from './LookDevTypes';
import type {
  GeneralPostEffectKind,
  GeneralPostEffectParamValue,
} from './PostEffectCatalog';
import type { ParticleColorStopSnapshot, ParticleEmitterSnapshot } from './ParticleTypes';
import type { PostEffectSnapshot } from './RenderDiagnosticsTypes';
import type { TextField3DSnapshot } from './RuntimeSimulationTypes';

export interface EnvironmentPresetDefinition {
  id: string;
  label: string;
  group: 'Studio' | 'Outdoor' | 'Night & Mood';
  environment: Partial<EnvironmentSnapshot>;
  directionalLight: Partial<
    Pick<LightSnapshot, 'colorHex' | 'intensity' | 'elevation' | 'azimuth'>
  >;
}

export type PbrPresetBackdrop = 'checker' | 'black' | 'white';

export interface StandardMaterialPresetDefinition {
  id: string;
  label: string;
  materialType: MaterialType;
  metaTag: string;
  previewBackdrop: PbrPresetBackdrop;
  values: Partial<PBRMaterialSnapshot>;
}

export interface PbrPresetDefinition {
  id: string;
  label: string;
  group: 'Dielectric' | 'Metal' | 'Glass' | 'Coated & Fabric';
  previewBackdrop: PbrPresetBackdrop;
  values: Partial<PBRMaterialSnapshot>;
}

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

export interface BuiltInEffectModePreset {
  id: string;
  label: string;
  patch: Partial<PostEffectSnapshot>;
}

export interface LightKelvinPresetDefinition {
  id: string;
  kelvin: number;
  label: string;
  hex: string;
}

export interface PointLightPresetDefinition {
  id: string;
  label: string;
  group: string;
  description?: string;
  patch: {
    colorHex: string;
    intensity: number;
    radius: number;
  };
}

export interface SpotLightPresetDefinition {
  id: string;
  label: string;
  group: string;
  description?: string;
  patch: {
    colorHex: string;
    intensity: number;
    radius: number;
    innerCutoff: number;
    outerCutoff: number;
  };
}

export interface ParticlePresetDefinition {
  id: string;
  label: string;
  group: string;
  description: string;
  thumbnail?: string;
  patch: Partial<ParticleEmitterSnapshot>;
}

export interface ParticleGradientPresetDefinition {
  id: string;
  label: string;
  group: string;
  description?: string;
  stops: ParticleColorStopSnapshot[];
}

export interface TextFieldPresetDefinition {
  id: string;
  label: string;
  group: string;
  description?: string;
  patch: Partial<TextField3DSnapshot>;
}
