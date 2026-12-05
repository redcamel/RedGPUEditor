export interface TransformSnapshot {
  x: number;
  y: number;
  z: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

export const MESH_CULL_MODE = Object.freeze({
  BACK: 'back',
  FRONT: 'front',
  NONE: 'none',
} as const);

export type MeshCullMode = (typeof MESH_CULL_MODE)[keyof typeof MESH_CULL_MODE];

export interface MeshRenderStateSnapshot {
  transparent: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  cullMode: MeshCullMode;
  ignoreFrustumCulling: boolean;
}

export const DEFAULT_MESH_RENDER_STATE: MeshRenderStateSnapshot = Object.freeze({
  transparent: false,
  castShadow: true,
  receiveShadow: true,
  cullMode: MESH_CULL_MODE.BACK,
  ignoreFrustumCulling: false,
});

export function cloneMeshRenderState(state: MeshRenderStateSnapshot): MeshRenderStateSnapshot {
  return {
    transparent: state.transparent,
    castShadow: state.castShadow,
    receiveShadow: state.receiveShadow,
    cullMode: state.cullMode,
    ignoreFrustumCulling: state.ignoreFrustumCulling,
  };
}

export const TONE_MAPPING_MODES = Object.freeze({
  LINEAR: 'linear',
  KHRONOS_PBR_NEUTRAL: 'khronosPBRNeutral',
  ACES_FILMIC_HILL: 'ACESFilmicHill',
  ACES_FILMIC_NARKOWICZ: 'ACESFilmicNarkowicz',
} as const);

export type ToneMappingModeValue =
  (typeof TONE_MAPPING_MODES)[keyof typeof TONE_MAPPING_MODES];

export type PBRTextureChannel =
  | 'baseColorTextureId'
  | 'normalTextureId'
  | 'metallicRoughnessTextureId'
  | 'occlusionTextureId'
  | 'emissiveTextureId'
  | 'clearcoatTextureId'
  | 'clearcoatRoughnessTextureId'
  | 'clearcoatNormalTextureId'
  | 'transmissionTextureId'
  | 'thicknessTextureId'
  | 'diffuseTransmissionTextureId'
  | 'diffuseTransmissionColorTextureId'
  | 'sheenColorTextureId'
  | 'sheenRoughnessTextureId'
  | 'iridescenceTextureId'
  | 'iridescenceThicknessTextureId'
  | 'specularTextureId'
  | 'specularColorTextureId'
  | 'anisotropyTextureId';

export type EmbeddedPbrTextureLabels = Partial<Record<PBRTextureChannel, string>>;

export const PBR_TEXTURE_NONE = '__none__' as const;

export function isClearedTextureId(assetId: string | null | undefined): boolean {
  return assetId === PBR_TEXTURE_NONE;
}

export function isExternalTextureAssetId(assetId: string | null | undefined): assetId is string {
  return Boolean(assetId) && assetId !== PBR_TEXTURE_NONE;
}

export const PBR_TEXTURE_CHANNELS: PBRTextureChannel[] = [
  'baseColorTextureId',
  'normalTextureId',
  'metallicRoughnessTextureId',
  'occlusionTextureId',
  'emissiveTextureId',
  'clearcoatTextureId',
  'clearcoatRoughnessTextureId',
  'clearcoatNormalTextureId',
  'transmissionTextureId',
  'thicknessTextureId',
  'diffuseTransmissionTextureId',
  'diffuseTransmissionColorTextureId',
  'sheenColorTextureId',
  'sheenRoughnessTextureId',
  'iridescenceTextureId',
  'iridescenceThicknessTextureId',
  'specularTextureId',
  'specularColorTextureId',
  'anisotropyTextureId',
];

export const TINT_BLEND_MODE_KEYS = [
  'NORMAL',
  'MULTIPLY',
  'LIGHTEN',
  'SCREEN',
  'LINEAR_DODGE',
  'SUBTRACT',
  'DARKEN',
  'OVERLAY',
  'COLOR_DODGE',
  'COLOR_BURN',
  'HARD_LIGHT',
  'SOFT_LIGHT',
  'DIFFERENCE',
  'EXCLUSION',
  'DIVIDE',
  'VIVID_LIGHT',
  'LINEAR_BURN',
  'PIN_LIGHT',
  'SATURATION',
  'HUE',
  'LUMINOSITY',
  'COLOR',
  'NEGATION',
] as const;

export type TintBlendModeKey = (typeof TINT_BLEND_MODE_KEYS)[number];

export const SAMPLER_ADDRESS_MODE = Object.freeze({
  CLAMP_TO_EDGE: 'clamp-to-edge',
  REPEAT: 'repeat',
  MIRROR_REPEAT: 'mirror-repeat',
} as const);

export type SamplerAddressMode =
  (typeof SAMPLER_ADDRESS_MODE)[keyof typeof SAMPLER_ADDRESS_MODE];

export const SAMPLER_FILTER_MODE = Object.freeze({
  LINEAR: 'linear',
  NEAREST: 'nearest',
} as const);

export type SamplerFilterMode =
  (typeof SAMPLER_FILTER_MODE)[keyof typeof SAMPLER_FILTER_MODE];

export const PBR_SAMPLER_CHANNEL = Object.freeze({
  BASE_COLOR: 'baseColor',
  NORMAL: 'normal',
  EMISSIVE: 'emissive',
  SPECULAR: 'specular',
  SPECULAR_COLOR: 'specularColor',
} as const);

export type PbrSamplerChannel =
  (typeof PBR_SAMPLER_CHANNEL)[keyof typeof PBR_SAMPLER_CHANNEL];

export interface TextureSamplerConfig {
  addressModeU: SamplerAddressMode;
  addressModeV: SamplerAddressMode;
  filter: SamplerFilterMode;
  mipmapFilter: SamplerFilterMode;
  maxAnisotropy: number;
}

export const DEFAULT_TEXTURE_SAMPLER_CONFIG: TextureSamplerConfig = Object.freeze({
  addressModeU: SAMPLER_ADDRESS_MODE.CLAMP_TO_EDGE,
  addressModeV: SAMPLER_ADDRESS_MODE.CLAMP_TO_EDGE,
  filter: SAMPLER_FILTER_MODE.LINEAR,
  mipmapFilter: SAMPLER_FILTER_MODE.LINEAR,
  maxAnisotropy: 1,
});

export type PbrSamplerOverrides = Partial<Record<PbrSamplerChannel, TextureSamplerConfig>>;

export interface PBRMaterialSnapshot {
  baseColorHex: string;
  opacity: number;
  metallicFactor: number;
  roughnessFactor: number;
  emissiveHex: string;
  emissiveStrength: number;
  normalScale: number;
  occlusionStrength: number;
  doubleSided: boolean;
  unlit: boolean;
  ior: number;
  textureOffsetU: number;
  textureOffsetV: number;
  textureScaleU: number;
  textureScaleV: number;
  samplerOverrides?: PbrSamplerOverrides;
  alphaBlend: number;
  useCutOff: boolean;
  cutOff: number;
  use2PathRender: boolean;
  useVertexColor: boolean;
  useTint: boolean;
  tintHex: string;
  tintAlpha: number;
  tintBlendMode: TintBlendModeKey;
  useClearcoat: boolean;
  clearcoatFactor: number;
  clearcoatRoughnessFactor: number;
  clearcoatNormalScale: number;
  useTransmission: boolean;
  transmissionFactor: number;
  useVolume: boolean;
  thicknessFactor: number;
  attenuationDistance: number;
  attenuationColorHex: string;
  dispersion: number;
  useDiffuseTransmission: boolean;
  diffuseTransmissionFactor: number;
  diffuseTransmissionColorHex: string;
  useSheen: boolean;
  sheenColorHex: string;
  sheenRoughnessFactor: number;
  useIridescence: boolean;
  iridescenceFactor: number;
  iridescenceIor: number;
  iridescenceThicknessMin: number;
  iridescenceThicknessMax: number;
  useSpecular: boolean;
  specularFactor: number;
  specularColorHex: string;
  useAnisotropy: boolean;
  anisotropyStrength: number;
  anisotropyRotation: number;
  baseColorTextureId: string | null;
  normalTextureId: string | null;
  metallicRoughnessTextureId: string | null;
  occlusionTextureId: string | null;
  emissiveTextureId: string | null;
  clearcoatTextureId: string | null;
  clearcoatRoughnessTextureId: string | null;
  clearcoatNormalTextureId: string | null;
  transmissionTextureId: string | null;
  thicknessTextureId: string | null;
  diffuseTransmissionTextureId: string | null;
  diffuseTransmissionColorTextureId: string | null;
  sheenColorTextureId: string | null;
  sheenRoughnessTextureId: string | null;
  iridescenceTextureId: string | null;
  iridescenceThicknessTextureId: string | null;
  specularTextureId: string | null;
  specularColorTextureId: string | null;
  anisotropyTextureId: string | null;
}

export type LightKind = 'directionalLight' | 'pointLight' | 'spotLight';

export interface LightSnapshot {
  kind: LightKind;
  colorHex: string;
  intensity: number;
  radius: number;
  innerCutoff: number;
  outerCutoff: number;
  elevation: number;
  azimuth: number;
  enableDebugger: boolean;
}

export interface EnvironmentSnapshot {
  skyboxBlur: number;
  skyboxOpacity: number;
  skyboxIntensity: number;
  useSkyAtmosphere: boolean;
  cloudCoverage: number;
  cloudDensity: number;
  sunSize: number;
  toneMappingMode: ToneMappingModeValue;
  toneMappingContrast: number;
  toneMappingBrightness: number;
  useAmbientLight: boolean;
  ambientColorHex: string;
  ambientLux: number;
  shadowBias: number;
  shadowStrength: number;
}

export function normalizeHexColor(hex: string, fallback: string = '#ffffff'): string {
  const trimmed = typeof hex === 'string' ? hex.trim() : '';
  const body = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-fA-F]{6}$/.test(body)) {
    return `#${body.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(body)) {
    const r = body[0] + body[0];
    const g = body[1] + body[1];
    const b = body[2] + body[2];
    return `#${r}${g}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgb01(hex: string): [number, number, number] {
  const normalized = normalizeHexColor(hex, '#ffffff');
  const num = Number.parseInt(normalized.slice(1), 16);
  const r = ((num >> 16) & 0xff) / 255;
  const g = ((num >> 8) & 0xff) / 255;
  const b = (num & 0xff) / 255;
  return [r, g, b];
}

function unitFloatToByte(v: number): number {
  const scaled = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return Math.max(0, Math.min(255, scaled));
}

export function rgb01ToHex(rgb: number[]): string {
  const r = unitFloatToByte(rgb[0] ?? 1).toString(16).padStart(2, '0');
  const g = unitFloatToByte(rgb[1] ?? 1).toString(16).padStart(2, '0');
  const b = unitFloatToByte(rgb[2] ?? 1).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

function linearChannelToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

export function linearRgb01ToSrgbHex(rgb: number[]): string {
  return rgb01ToHex([
    linearChannelToSrgb(rgb[0] ?? 1),
    linearChannelToSrgb(rgb[1] ?? 1),
    linearChannelToSrgb(rgb[2] ?? 1),
  ]);
}

export function createDefaultPBRMaterialSnapshot(
  baseColorHex: string = '#5b8def'
): PBRMaterialSnapshot {
  return {
    baseColorHex: normalizeHexColor(baseColorHex, '#5b8def'),
    opacity: 1,
    metallicFactor: 0,
    roughnessFactor: 0.45,
    emissiveHex: '#000000',
    emissiveStrength: 1,
    normalScale: 1,
    occlusionStrength: 1,
    doubleSided: false,
    unlit: false,
    ior: 1.5,
    textureOffsetU: 0,
    textureOffsetV: 0,
    textureScaleU: 1,
    textureScaleV: 1,
    alphaBlend: 0,
    useCutOff: false,
    cutOff: 0.5,
    use2PathRender: false,
    useVertexColor: false,
    useTint: false,
    tintHex: '#ff0000',
    tintAlpha: 1,
    tintBlendMode: 'MULTIPLY',
    useClearcoat: false,
    clearcoatFactor: 0.5,
    clearcoatRoughnessFactor: 0.1,
    clearcoatNormalScale: 1,
    useTransmission: false,
    transmissionFactor: 0.5,
    useVolume: false,
    thicknessFactor: 0,
    attenuationDistance: 1000,
    attenuationColorHex: '#ffffff',
    dispersion: 0,
    useDiffuseTransmission: false,
    diffuseTransmissionFactor: 0,
    diffuseTransmissionColorHex: '#ffffff',
    useSheen: false,
    sheenColorHex: '#ffffff',
    sheenRoughnessFactor: 0.4,
    useIridescence: false,
    iridescenceFactor: 0.5,
    iridescenceIor: 1.3,
    iridescenceThicknessMin: 100,
    iridescenceThicknessMax: 400,
    useSpecular: false,
    specularFactor: 1,
    specularColorHex: '#ffffff',
    useAnisotropy: false,
    anisotropyStrength: 0.5,
    anisotropyRotation: 0,
    baseColorTextureId: null,
    normalTextureId: null,
    metallicRoughnessTextureId: null,
    occlusionTextureId: null,
    emissiveTextureId: null,
    clearcoatTextureId: null,
    clearcoatRoughnessTextureId: null,
    clearcoatNormalTextureId: null,
    transmissionTextureId: null,
    thicknessTextureId: null,
    diffuseTransmissionTextureId: null,
    diffuseTransmissionColorTextureId: null,
    sheenColorTextureId: null,
    sheenRoughnessTextureId: null,
    iridescenceTextureId: null,
    iridescenceThicknessTextureId: null,
    specularTextureId: null,
    specularColorTextureId: null,
    anisotropyTextureId: null,
  };
}

function cloneTextureSamplerConfig(src: TextureSamplerConfig): TextureSamplerConfig {
  return {
    addressModeU: src.addressModeU,
    addressModeV: src.addressModeV,
    filter: src.filter,
    mipmapFilter: src.mipmapFilter,
    maxAnisotropy: src.maxAnisotropy,
  };
}

export function clonePBRMaterialSnapshot(
  src: Partial<PBRMaterialSnapshot>
): PBRMaterialSnapshot {
  let clonedOverrides: PbrSamplerOverrides | undefined;
  if (src.samplerOverrides) {
    const next: PbrSamplerOverrides = {};
    let count = 0;
    const keys = Object.keys(src.samplerOverrides) as PbrSamplerChannel[];
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      const cfg = src.samplerOverrides[k];
      if (cfg) {
        next[k] = cloneTextureSamplerConfig(cfg);
        count += 1;
      }
    }
    if (count > 0) {
      clonedOverrides = next;
    }
  }
  return {
    ...createDefaultPBRMaterialSnapshot(src.baseColorHex),
    ...src,
    ...(clonedOverrides ? { samplerOverrides: clonedOverrides } : { samplerOverrides: undefined }),
  };
}

export function countActivePbrExtensions(pbr: PBRMaterialSnapshot): number {
  let count = 0;
  if (pbr.unlit) count += 1;
  if (pbr.useClearcoat) count += 1;
  if (pbr.useTransmission) count += 1;
  if (pbr.useVolume) count += 1;
  if (pbr.dispersion > 0.0001) count += 1;
  if (pbr.useDiffuseTransmission) count += 1;
  if (pbr.useSheen) count += 1;
  if (pbr.useIridescence) count += 1;
  if (pbr.useSpecular) count += 1;
  if (pbr.useAnisotropy) count += 1;
  return count;
}

export function createDefaultLightSnapshot(
  kind: LightKind,
  colorHex?: string
): LightSnapshot {
  if (kind === 'directionalLight') {
    return {
      kind,
      colorHex: normalizeHexColor(colorHex ?? '#ffffff', '#ffffff'),
      intensity: 100000,
      radius: 10,
      innerCutoff: 15,
      outerCutoff: 30,
      elevation: 50,
      azimuth: 35,
      enableDebugger: true,
    };
  }
  if (kind === 'spotLight') {
    return {
      kind,
      colorHex: normalizeHexColor(colorHex ?? '#ffffff', '#ffffff'),
      intensity: 1500,
      radius: 15,
      innerCutoff: 18,
      outerCutoff: 32,
      elevation: 45,
      azimuth: 0,
      enableDebugger: true,
    };
  }
  return {
    kind: 'pointLight',
    colorHex: normalizeHexColor(colorHex ?? '#fff4cc', '#fff4cc'),
    intensity: 1200,
    radius: 10,
    innerCutoff: 15,
    outerCutoff: 30,
    elevation: 45,
    azimuth: 0,
    enableDebugger: true,
  };
}

export function cloneLightSnapshot(src: LightSnapshot): LightSnapshot {
  return { ...src };
}

export function createDefaultEnvironmentSnapshot(): EnvironmentSnapshot {
  return {
    skyboxBlur: 0,
    skyboxOpacity: 1,
    skyboxIntensity: 1,
    useSkyAtmosphere: false,
    cloudCoverage: 0.4,
    cloudDensity: 0.7,
    sunSize: 0.533,
    toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
    toneMappingContrast: 1,
    toneMappingBrightness: 0,
    useAmbientLight: true,
    ambientColorHex: '#add8e6',
    ambientLux: 50,
    shadowBias: 0.005,
    shadowStrength: 1,
  };
}

export function cloneEnvironmentSnapshot(src: EnvironmentSnapshot): EnvironmentSnapshot {
  return {
    ...src,
    useAmbientLight: src.useAmbientLight !== false,
  };
}
