import {
  SHADER_PRESET_ID,
  cloneCustomShaderSnapshot,
  createDefaultCustomShaderSnapshot,
  type CustomShaderSnapshot,
} from './ShaderTypes';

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

const VALID_TINT_BLEND_MODES: Set<string> = new Set(TINT_BLEND_MODE_KEYS);

export interface TintSnapshot {
  useTint: boolean;
  tintHex: string;
  tintAlpha: number;
  tintBlendMode: TintBlendModeKey;
}

export const DEFAULT_TINT_SNAPSHOT: TintSnapshot = Object.freeze({
  useTint: false,
  tintHex: '#ff0000',
  tintAlpha: 1,
  tintBlendMode: 'MULTIPLY',
});

export function cloneTintSnapshot(src?: Partial<TintSnapshot> | null): TintSnapshot {
  if (!src) return { ...DEFAULT_TINT_SNAPSHOT };
  const rawAlpha = src.tintAlpha;
  const clampedAlpha =
    typeof rawAlpha === 'number' && Number.isFinite(rawAlpha)
      ? Math.max(0, Math.min(1, rawAlpha))
      : DEFAULT_TINT_SNAPSHOT.tintAlpha;
  return {
    useTint: src.useTint === undefined ? DEFAULT_TINT_SNAPSHOT.useTint : Boolean(src.useTint),
    tintHex: normalizeHexColor(
      src.tintHex ?? DEFAULT_TINT_SNAPSHOT.tintHex,
      DEFAULT_TINT_SNAPSHOT.tintHex
    ),
    tintAlpha: clampedAlpha,
    tintBlendMode:
      typeof src.tintBlendMode === 'string' && VALID_TINT_BLEND_MODES.has(src.tintBlendMode)
        ? (src.tintBlendMode as TintBlendModeKey)
        : DEFAULT_TINT_SNAPSHOT.tintBlendMode,
  };
}

export function areTintSnapshotsEqual(a: TintSnapshot, b: TintSnapshot): boolean {
  return (
    a.useTint === b.useTint &&
    a.tintHex === b.tintHex &&
    a.tintAlpha === b.tintAlpha &&
    a.tintBlendMode === b.tintBlendMode
  );
}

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

export const MATERIAL_TYPE = Object.freeze({
  PBR: 'pbr',
  PHONG: 'phong',
  COLOR: 'color',
  BITMAP: 'bitmap',
  SHADER: 'shader',
} as const);

export type MaterialType = (typeof MATERIAL_TYPE)[keyof typeof MATERIAL_TYPE];

export function normalizeMaterialType(value: unknown): MaterialType {
  if (
    value === MATERIAL_TYPE.PHONG ||
    value === MATERIAL_TYPE.COLOR ||
    value === MATERIAL_TYPE.BITMAP ||
    value === MATERIAL_TYPE.SHADER
  ) {
    return value;
  }
  return MATERIAL_TYPE.PBR;
}

export interface PBRMaterialSnapshot {
  materialType: MaterialType;
  shininess: number;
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
  materialName?: string;
  customShader?: CustomShaderSnapshot;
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

export const SKY_MODE = Object.freeze({
  SOLID: 'solid',
  SKYBOX: 'skybox',
  ATMOSPHERE: 'atmosphere',
} as const);

export type SkyMode = (typeof SKY_MODE)[keyof typeof SKY_MODE];

export function formatSkyModeBadge(mode: SkyMode | undefined): string {
  if (mode === SKY_MODE.ATMOSPHERE) return 'Atmosphere';
  if (mode === SKY_MODE.SKYBOX) return 'SkyBox';
  return 'Solid';
}

export const SHADOW_MAP_SIZES = Object.freeze([512, 1024, 2048, 4096] as const);

export type ShadowMapSize = (typeof SHADOW_MAP_SIZES)[number];

export interface EnvironmentSnapshot {
  skyMode: SkyMode;
  useCustomBackground: boolean;
  backgroundHex: string;
  showSkybox: boolean;
  iblLuminance: number;
  iblIntensity: number;
  skyboxLuminance: number;
  skyboxBlur: number;
  skyboxOpacity: number;
  skyboxIntensity: number;
  useSkyAtmosphere: boolean;
  cloudCoverage: number;
  cloudDensity: number;
  cloudHeight: number;
  cloudTimeMultiplier: number;
  sunSize: number;
  sunLimbDarkening: number;
  mieAnisotropy: number;
  multiScatteringFactor: number;
  aerialPerspectiveDistanceScale: number;
  aerialPerspectiveStartDepth: number;
  toneMappingMode: ToneMappingModeValue;
  toneMappingContrast: number;
  toneMappingBrightness: number;
  useAmbientLight: boolean;
  ambientColorHex: string;
  ambientLux: number;
  shadowBias: number;
  shadowStrength: number;
  shadowMapSize: ShadowMapSize;
  shadowCascadeCount: number;
  shadowMaxDistance: number;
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
  baseColorHex: string = '#5b8def',
  materialType: MaterialType = MATERIAL_TYPE.PBR
): PBRMaterialSnapshot {
  return {
    materialType: normalizeMaterialType(materialType),
    shininess: 32,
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
  const resolvedMaterialType = normalizeMaterialType(src.materialType);
  const trimmedMaterialName =
    typeof src.materialName === 'string' ? src.materialName.trim() : '';
  const clonedCustomShader = src.customShader
    ? cloneCustomShaderSnapshot(src.customShader)
    : resolvedMaterialType === MATERIAL_TYPE.SHADER
      ? createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.PLASMA_WAVE, true)
      : undefined;
  const base: PBRMaterialSnapshot = {
    ...createDefaultPBRMaterialSnapshot(src.baseColorHex, resolvedMaterialType),
    ...src,
    materialType: resolvedMaterialType,
    shininess:
      typeof src.shininess === 'number' && Number.isFinite(src.shininess)
        ? Math.max(1, Math.min(256, src.shininess))
        : 32,
    ...(clonedOverrides ? { samplerOverrides: clonedOverrides } : { samplerOverrides: undefined }),
    ...(clonedCustomShader ? { customShader: clonedCustomShader } : {}),
  };
  if (trimmedMaterialName) {
    base.materialName = trimmedMaterialName;
  } else {
    delete base.materialName;
  }
  return base;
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

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function normalizeShadowMapSize(value: unknown, fallback: ShadowMapSize): ShadowMapSize {
  if (value === 512 || value === 1024 || value === 2048 || value === 4096) {
    return value;
  }
  return fallback;
}

export function createDefaultEnvironmentSnapshot(): EnvironmentSnapshot {
  return {
    skyMode: SKY_MODE.SKYBOX,
    useCustomBackground: false,
    backgroundHex: '#12151c',
    showSkybox: true,
    iblLuminance: 25000,
    iblIntensity: 1,
    skyboxLuminance: 25000,
    skyboxBlur: 0,
    skyboxOpacity: 1,
    skyboxIntensity: 1,
    useSkyAtmosphere: false,
    cloudCoverage: 0.4,
    cloudDensity: 0.7,
    cloudHeight: 5,
    cloudTimeMultiplier: 0,
    sunSize: 0.533,
    sunLimbDarkening: 0.5,
    mieAnisotropy: 0.8,
    multiScatteringFactor: 1,
    aerialPerspectiveDistanceScale: 100,
    aerialPerspectiveStartDepth: 0,
    toneMappingMode: TONE_MAPPING_MODES.ACES_FILMIC_HILL,
    toneMappingContrast: 1,
    toneMappingBrightness: 0,
    useAmbientLight: false,
    ambientColorHex: '#add8e6',
    ambientLux: 50,
    shadowBias: 0.005,
    shadowStrength: 1,
    shadowMapSize: 2048,
    shadowCascadeCount: 4,
    shadowMaxDistance: 200,
  };
}

/**
 * Frozen read-only default environment snapshot for UI diff/reset comparisons.
 * Core/persistence code that mutates state MUST call `createDefaultEnvironmentSnapshot()`.
 */
export const DEFAULT_ENVIRONMENT_SNAPSHOT: EnvironmentSnapshot = Object.freeze(
  createDefaultEnvironmentSnapshot()
);

export function cloneEnvironmentSnapshot(
  src: Partial<EnvironmentSnapshot>
): EnvironmentSnapshot {
  const defaults = createDefaultEnvironmentSnapshot();
  const explicitMode =
    src.skyMode === SKY_MODE.SOLID ||
    src.skyMode === SKY_MODE.SKYBOX ||
    src.skyMode === SKY_MODE.ATMOSPHERE
      ? src.skyMode
      : undefined;
  let resolvedSkyMode: SkyMode;
  if (src.useSkyAtmosphere === true && (!explicitMode || explicitMode === defaults.skyMode)) {
    resolvedSkyMode = SKY_MODE.ATMOSPHERE;
  } else if (explicitMode) {
    resolvedSkyMode = explicitMode;
  } else {
    resolvedSkyMode = defaults.skyMode;
  }
  const resolvedUseSkyAtmosphere = resolvedSkyMode === SKY_MODE.ATMOSPHERE;

  return {
    ...defaults,
    ...src,
    skyMode: resolvedSkyMode,
    useSkyAtmosphere: resolvedUseSkyAtmosphere,
    useCustomBackground: Boolean(src.useCustomBackground ?? defaults.useCustomBackground),
    backgroundHex: normalizeHexColor(
      src.backgroundHex ?? defaults.backgroundHex,
      defaults.backgroundHex
    ),
    showSkybox: src.showSkybox !== false,
    iblLuminance: clampFinite(src.iblLuminance, defaults.iblLuminance, 0, 500000),
    iblIntensity: clampFinite(src.iblIntensity, defaults.iblIntensity, 0, 20),
    skyboxLuminance: clampFinite(src.skyboxLuminance, defaults.skyboxLuminance, 0, 500000),
    skyboxBlur: clampFinite(src.skyboxBlur, defaults.skyboxBlur, 0, 1),
    skyboxOpacity: clampFinite(src.skyboxOpacity, defaults.skyboxOpacity, 0, 1),
    skyboxIntensity: clampFinite(src.skyboxIntensity, defaults.skyboxIntensity, 0, 20),
    cloudCoverage: clampFinite(src.cloudCoverage, defaults.cloudCoverage, 0, 1),
    cloudDensity: clampFinite(src.cloudDensity, defaults.cloudDensity, 0, 1),
    cloudHeight: clampFinite(src.cloudHeight, defaults.cloudHeight, 0.1, 20),
    cloudTimeMultiplier: clampFinite(src.cloudTimeMultiplier, defaults.cloudTimeMultiplier, -50, 50),
    sunSize: clampFinite(src.sunSize, defaults.sunSize, 0.01, 10),
    sunLimbDarkening: clampFinite(src.sunLimbDarkening, defaults.sunLimbDarkening, 0, 10),
    mieAnisotropy: clampFinite(src.mieAnisotropy, defaults.mieAnisotropy, 0, 0.999),
    multiScatteringFactor: clampFinite(
      src.multiScatteringFactor,
      defaults.multiScatteringFactor,
      0,
      10
    ),
    aerialPerspectiveDistanceScale: clampFinite(
      src.aerialPerspectiveDistanceScale,
      defaults.aerialPerspectiveDistanceScale,
      1,
      1000
    ),
    aerialPerspectiveStartDepth: clampFinite(
      src.aerialPerspectiveStartDepth,
      defaults.aerialPerspectiveStartDepth,
      0,
      100
    ),
    useAmbientLight: src.useAmbientLight === true,
    ambientColorHex: normalizeHexColor(
      src.ambientColorHex ?? defaults.ambientColorHex,
      defaults.ambientColorHex
    ),
    ambientLux: clampFinite(src.ambientLux, defaults.ambientLux, 0, 100000),
    shadowBias: clampFinite(src.shadowBias, defaults.shadowBias, 0, 1),
    shadowStrength: clampFinite(src.shadowStrength, defaults.shadowStrength, 0, 1),
    shadowMapSize: normalizeShadowMapSize(src.shadowMapSize, defaults.shadowMapSize),
    shadowCascadeCount: Math.round(
      clampFinite(src.shadowCascadeCount, defaults.shadowCascadeCount, 1, 4)
    ),
    shadowMaxDistance: clampFinite(src.shadowMaxDistance, defaults.shadowMaxDistance, 1, 1000),
  };
}
