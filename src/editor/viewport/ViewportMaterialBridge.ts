import * as RedGPU from 'redgpu';
import {
  createDefaultPBRMaterialSnapshot,
  linearRgb01ToSrgbHex,
  normalizeHexColor,
  rgb01ToHex,
  TINT_BLEND_MODE_KEYS,
  type EmbeddedPbrTextureLabels,
  type PBRMaterialSnapshot,
  type PBRTextureChannel,
  type TintBlendModeKey,
} from '../core/LookDevTypes';
import {
  DEFAULT_MESH_RENDER_STATE,
  MESH_CULL_MODE,
  NODE_KIND,
  isGltfSubnodeMetadata,
  type EditorNodeMetadata,
  type MeshCullMode,
  type MeshRenderStateSnapshot,
} from '../core/PrimitiveTypes';
import { SHADING_MODE, type ShadingMode } from '../core/RenderDiagnosticsTypes';
import { applyPbrSamplerProps, readPbrSamplerState } from './ViewportSamplerBridge';

let scratchColorRgb: RedGPU.Color.ColorRGB | null = null;

function hexToRedGPULinear3(hex: string, fallback: string = '#ffffff'): [number, number, number] {
  if (!scratchColorRgb) {
    scratchColorRgb = new RedGPU.Color.ColorRGB();
  }
  scratchColorRgb.setColorByHEX(normalizeHexColor(hex, fallback));
  const lin = scratchColorRgb.rgbNormalLinear;
  return [lin[0], lin[1], lin[2]];
}

export interface EmbeddedPbrTextures {
  baseColorTexture: RedGPU.Resource.BitmapTexture | null;
  normalTexture: RedGPU.Resource.BitmapTexture | null;
  metallicRoughnessTexture: RedGPU.Resource.BitmapTexture | null;
  occlusionTexture: RedGPU.Resource.BitmapTexture | null;
  emissiveTexture: RedGPU.Resource.BitmapTexture | null;
  clearcoatTexture: RedGPU.Resource.BitmapTexture | null;
  clearcoatRoughnessTexture: RedGPU.Resource.BitmapTexture | null;
  clearcoatNormalTexture: RedGPU.Resource.BitmapTexture | null;
  transmissionTexture: RedGPU.Resource.BitmapTexture | null;
  thicknessTexture: RedGPU.Resource.BitmapTexture | null;
  diffuseTransmissionTexture: RedGPU.Resource.BitmapTexture | null;
  diffuseTransmissionColorTexture: RedGPU.Resource.BitmapTexture | null;
  sheenColorTexture: RedGPU.Resource.BitmapTexture | null;
  sheenRoughnessTexture: RedGPU.Resource.BitmapTexture | null;
  iridescenceTexture: RedGPU.Resource.BitmapTexture | null;
  iridescenceThicknessTexture: RedGPU.Resource.BitmapTexture | null;
  specularTexture: RedGPU.Resource.BitmapTexture | null;
  specularColorTexture: RedGPU.Resource.BitmapTexture | null;
  anisotropyTexture: RedGPU.Resource.BitmapTexture | null;
}

export function captureEmbeddedPbrTextures(
  mat: RedGPU.Material.PBRMaterial
): EmbeddedPbrTextures {
  return {
    baseColorTexture: mat.baseColorTexture ?? null,
    normalTexture: mat.normalTexture ?? null,
    metallicRoughnessTexture: mat.metallicRoughnessTexture ?? null,
    occlusionTexture: mat.occlusionTexture ?? null,
    emissiveTexture: mat.emissiveTexture ?? null,
    clearcoatTexture: mat.KHR_clearcoatTexture ?? null,
    clearcoatRoughnessTexture: mat.KHR_clearcoatRoughnessTexture ?? null,
    clearcoatNormalTexture: mat.KHR_clearcoatNormalTexture ?? null,
    transmissionTexture: mat.KHR_transmissionTexture ?? null,
    thicknessTexture: mat.KHR_thicknessTexture ?? null,
    diffuseTransmissionTexture: mat.KHR_diffuseTransmissionTexture ?? null,
    diffuseTransmissionColorTexture: mat.KHR_diffuseTransmissionColorTexture ?? null,
    sheenColorTexture: mat.KHR_sheenColorTexture ?? null,
    sheenRoughnessTexture: mat.KHR_sheenRoughnessTexture ?? null,
    iridescenceTexture: mat.KHR_iridescenceTexture ?? null,
    iridescenceThicknessTexture: mat.KHR_iridescenceThicknessTexture ?? null,
    specularTexture: mat.KHR_specularTexture ?? null,
    specularColorTexture: mat.KHR_specularColorTexture ?? null,
    anisotropyTexture: mat.KHR_anisotropyTexture ?? null,
  };
}

const EMBEDDED_TEXTURE_CHANNEL_PAIRS: Array<[keyof EmbeddedPbrTextures, PBRTextureChannel]> = [
  ['baseColorTexture', 'baseColorTextureId'],
  ['normalTexture', 'normalTextureId'],
  ['metallicRoughnessTexture', 'metallicRoughnessTextureId'],
  ['occlusionTexture', 'occlusionTextureId'],
  ['emissiveTexture', 'emissiveTextureId'],
  ['clearcoatTexture', 'clearcoatTextureId'],
  ['clearcoatRoughnessTexture', 'clearcoatRoughnessTextureId'],
  ['clearcoatNormalTexture', 'clearcoatNormalTextureId'],
  ['transmissionTexture', 'transmissionTextureId'],
  ['thicknessTexture', 'thicknessTextureId'],
  ['diffuseTransmissionTexture', 'diffuseTransmissionTextureId'],
  ['diffuseTransmissionColorTexture', 'diffuseTransmissionColorTextureId'],
  ['sheenColorTexture', 'sheenColorTextureId'],
  ['sheenRoughnessTexture', 'sheenRoughnessTextureId'],
  ['iridescenceTexture', 'iridescenceTextureId'],
  ['iridescenceThicknessTexture', 'iridescenceThicknessTextureId'],
  ['specularTexture', 'specularTextureId'],
  ['specularColorTexture', 'specularColorTextureId'],
  ['anisotropyTexture', 'anisotropyTextureId'],
];

function formatEmbeddedTextureLabel(tex: RedGPU.Resource.BitmapTexture): string {
  const raw = tex as unknown as {
    width?: number;
    height?: number;
    gpuTexture?: { width?: number; height?: number } | null;
  };
  const width =
    typeof raw.width === 'number' && raw.width > 0
      ? raw.width
      : typeof raw.gpuTexture?.width === 'number' && raw.gpuTexture.width > 0
        ? raw.gpuTexture.width
        : 0;
  const height =
    typeof raw.height === 'number' && raw.height > 0
      ? raw.height
      : typeof raw.gpuTexture?.height === 'number' && raw.gpuTexture.height > 0
        ? raw.gpuTexture.height
        : 0;
  if (width > 0 && height > 0) {
    return `Embedded (GLB · ${width}×${height})`;
  }
  return 'Embedded (GLB)';
}

export function buildEmbeddedPbrTextureLabels(
  embedded: EmbeddedPbrTextures | undefined
): EmbeddedPbrTextureLabels {
  const labels: EmbeddedPbrTextureLabels = {};
  if (!embedded) return labels;
  for (let i = 0; i < EMBEDDED_TEXTURE_CHANNEL_PAIRS.length; i += 1) {
    const [propKey, channelKey] = EMBEDDED_TEXTURE_CHANNEL_PAIRS[i];
    const tex = embedded[propKey];
    if (tex) {
      labels[channelKey] = formatEmbeddedTextureLabel(tex);
    }
  }
  return labels;
}

export function normalizeCullMode(raw: unknown): MeshCullMode {
  if (raw === MESH_CULL_MODE.FRONT) return MESH_CULL_MODE.FRONT;
  if (raw === MESH_CULL_MODE.NONE) return MESH_CULL_MODE.NONE;
  return MESH_CULL_MODE.BACK;
}

const TINT_BLEND_MODE_SET = new Set<string>(TINT_BLEND_MODE_KEYS);

export function captureLivePBRMaterialState(
  material: RedGPU.Material.PBRMaterial
): PBRMaterialSnapshot {
  const defaults = createDefaultPBRMaterialSnapshot('#ffffff');
  const raw = material as unknown as {
    baseColorFactor?: number[];
    opacity?: number;
    metallicFactor?: number;
    roughnessFactor?: number;
    emissiveFactor?: number[];
    emissiveStrength?: number;
    normalScale?: number;
    occlusionStrength?: number;
    doubleSided?: boolean;
    useKHR_materials_unlit?: boolean;
    KHR_materials_ior?: number;
    useKHR_materials_clearcoat?: boolean;
    KHR_clearcoatFactor?: number;
    KHR_clearcoatRoughnessFactor?: number;
    KHR_clearcoatNormalScale?: number;
    useKHR_materials_transmission?: boolean;
    KHR_transmissionFactor?: number;
    useKHR_materials_volume?: boolean;
    KHR_thicknessFactor?: number;
    KHR_attenuationDistance?: number;
    KHR_attenuationColor?: number[];
    KHR_dispersion?: number;
    useKHR_materials_diffuse_transmission?: boolean;
    KHR_diffuseTransmissionFactor?: number;
    KHR_diffuseTransmissionColorFactor?: number[];
    useKHR_materials_sheen?: boolean;
    KHR_sheenColorFactor?: number[];
    KHR_sheenRoughnessFactor?: number;
    useKHR_materials_iridescence?: boolean;
    KHR_iridescenceFactor?: number;
    KHR_iridescenceIor?: number;
    KHR_iridescenceThicknessMinimum?: number;
    KHR_iridescenceThicknessMaximum?: number;
    useKHR_materials_specular?: boolean;
    KHR_specularFactor?: number;
    KHR_specularColorFactor?: number[];
    useKHR_materials_anisotropy?: boolean;
    KHR_anisotropyStrength?: number;
    KHR_anisotropyRotation?: number;
    textureOffset?: number[];
    textureScale?: number[];
    alphaBlend?: number;
    useCutOff?: boolean;
    cutOff?: number;
    use2PathRender?: boolean;
    useVertexColor?: boolean;
    useTint?: boolean;
    tint?: { r?: number; g?: number; b?: number; a?: number; hex?: string };
    tintBlendMode?: string;
  };

  const tintHex =
    typeof raw.tint?.hex === 'string'
      ? normalizeHexColor(raw.tint.hex, defaults.tintHex)
      : typeof raw.tint?.r === 'number' &&
          typeof raw.tint?.g === 'number' &&
          typeof raw.tint?.b === 'number'
        ? rgb01ToHex([raw.tint.r / 255, raw.tint.g / 255, raw.tint.b / 255])
        : defaults.tintHex;
  const tintAlpha =
    typeof raw.tint?.a === 'number' && Number.isFinite(raw.tint.a)
      ? Math.max(0, Math.min(1, raw.tint.a))
      : defaults.tintAlpha;
  const tintBlendMode: TintBlendModeKey =
    typeof raw.tintBlendMode === 'string' && TINT_BLEND_MODE_SET.has(raw.tintBlendMode)
      ? (raw.tintBlendMode as TintBlendModeKey)
      : defaults.tintBlendMode;

  const baseColorHex =
    Array.isArray(raw.baseColorFactor) && raw.baseColorFactor.length >= 3
      ? linearRgb01ToSrgbHex(raw.baseColorFactor)
      : defaults.baseColorHex;
  const opacity =
    typeof raw.opacity === 'number' && Number.isFinite(raw.opacity)
      ? Math.max(0, Math.min(1, raw.opacity))
      : Array.isArray(raw.baseColorFactor) && typeof raw.baseColorFactor[3] === 'number'
        ? Math.max(0, Math.min(1, raw.baseColorFactor[3]))
        : defaults.opacity;

  const samplerOverrides = readPbrSamplerState(material);

  return {
    ...defaults,
    baseColorHex,
    opacity,
    metallicFactor:
      typeof raw.metallicFactor === 'number' ? raw.metallicFactor : defaults.metallicFactor,
    roughnessFactor:
      typeof raw.roughnessFactor === 'number' ? raw.roughnessFactor : defaults.roughnessFactor,
    emissiveHex:
      Array.isArray(raw.emissiveFactor) && raw.emissiveFactor.length >= 3
        ? linearRgb01ToSrgbHex(raw.emissiveFactor)
        : defaults.emissiveHex,
    emissiveStrength:
      typeof raw.emissiveStrength === 'number' ? raw.emissiveStrength : defaults.emissiveStrength,
    normalScale: typeof raw.normalScale === 'number' ? raw.normalScale : defaults.normalScale,
    occlusionStrength:
      typeof raw.occlusionStrength === 'number'
        ? raw.occlusionStrength
        : defaults.occlusionStrength,
    doubleSided: typeof raw.doubleSided === 'boolean' ? raw.doubleSided : defaults.doubleSided,
    unlit:
      typeof raw.useKHR_materials_unlit === 'boolean'
        ? raw.useKHR_materials_unlit
        : defaults.unlit,
    ior: typeof raw.KHR_materials_ior === 'number' ? raw.KHR_materials_ior : defaults.ior,
    textureOffsetU:
      Array.isArray(raw.textureOffset) && typeof raw.textureOffset[0] === 'number'
        ? raw.textureOffset[0]
        : defaults.textureOffsetU,
    textureOffsetV:
      Array.isArray(raw.textureOffset) && typeof raw.textureOffset[1] === 'number'
        ? raw.textureOffset[1]
        : defaults.textureOffsetV,
    textureScaleU:
      Array.isArray(raw.textureScale) && typeof raw.textureScale[0] === 'number'
        ? raw.textureScale[0]
        : defaults.textureScaleU,
    textureScaleV:
      Array.isArray(raw.textureScale) && typeof raw.textureScale[1] === 'number'
        ? raw.textureScale[1]
        : defaults.textureScaleV,
    ...(samplerOverrides ? { samplerOverrides } : {}),
    alphaBlend:
      typeof raw.alphaBlend === 'number' && Number.isFinite(raw.alphaBlend)
        ? Math.max(0, Math.min(2, Math.round(raw.alphaBlend)))
        : defaults.alphaBlend,
    useCutOff: typeof raw.useCutOff === 'boolean' ? raw.useCutOff : defaults.useCutOff,
    cutOff:
      typeof raw.cutOff === 'number' && Number.isFinite(raw.cutOff)
        ? Math.max(0, Math.min(1, raw.cutOff))
        : defaults.cutOff,
    use2PathRender:
      typeof raw.use2PathRender === 'boolean' ? raw.use2PathRender : defaults.use2PathRender,
    useVertexColor:
      typeof raw.useVertexColor === 'boolean' ? raw.useVertexColor : defaults.useVertexColor,
    useTint: typeof raw.useTint === 'boolean' ? raw.useTint : defaults.useTint,
    tintHex,
    tintAlpha,
    tintBlendMode,
    useClearcoat: Boolean(raw.useKHR_materials_clearcoat),
    clearcoatFactor:
      typeof raw.KHR_clearcoatFactor === 'number'
        ? raw.KHR_clearcoatFactor
        : defaults.clearcoatFactor,
    clearcoatRoughnessFactor:
      typeof raw.KHR_clearcoatRoughnessFactor === 'number'
        ? raw.KHR_clearcoatRoughnessFactor
        : defaults.clearcoatRoughnessFactor,
    clearcoatNormalScale:
      typeof raw.KHR_clearcoatNormalScale === 'number'
        ? raw.KHR_clearcoatNormalScale
        : defaults.clearcoatNormalScale,
    useTransmission: Boolean(raw.useKHR_materials_transmission),
    transmissionFactor:
      typeof raw.KHR_transmissionFactor === 'number'
        ? raw.KHR_transmissionFactor
        : defaults.transmissionFactor,
    useVolume: Boolean(raw.useKHR_materials_volume),
    thicknessFactor:
      typeof raw.KHR_thicknessFactor === 'number'
        ? raw.KHR_thicknessFactor
        : defaults.thicknessFactor,
    attenuationDistance:
      typeof raw.KHR_attenuationDistance === 'number' && Number.isFinite(raw.KHR_attenuationDistance)
        ? Math.min(1000, Math.max(0.01, raw.KHR_attenuationDistance))
        : defaults.attenuationDistance,
    attenuationColorHex:
      Array.isArray(raw.KHR_attenuationColor) && raw.KHR_attenuationColor.length >= 3
        ? linearRgb01ToSrgbHex(raw.KHR_attenuationColor)
        : defaults.attenuationColorHex,
    dispersion:
      typeof raw.KHR_dispersion === 'number' && Number.isFinite(raw.KHR_dispersion)
        ? Math.max(0, raw.KHR_dispersion)
        : defaults.dispersion,
    useDiffuseTransmission: Boolean(raw.useKHR_materials_diffuse_transmission),
    diffuseTransmissionFactor:
      typeof raw.KHR_diffuseTransmissionFactor === 'number'
        ? raw.KHR_diffuseTransmissionFactor
        : defaults.diffuseTransmissionFactor,
    diffuseTransmissionColorHex:
      Array.isArray(raw.KHR_diffuseTransmissionColorFactor) &&
      raw.KHR_diffuseTransmissionColorFactor.length >= 3
        ? linearRgb01ToSrgbHex(raw.KHR_diffuseTransmissionColorFactor)
        : defaults.diffuseTransmissionColorHex,
    useSheen: Boolean(raw.useKHR_materials_sheen),
    sheenColorHex:
      Array.isArray(raw.KHR_sheenColorFactor) && raw.KHR_sheenColorFactor.length >= 3
        ? linearRgb01ToSrgbHex(raw.KHR_sheenColorFactor)
        : defaults.sheenColorHex,
    sheenRoughnessFactor:
      typeof raw.KHR_sheenRoughnessFactor === 'number'
        ? raw.KHR_sheenRoughnessFactor
        : defaults.sheenRoughnessFactor,
    useIridescence: Boolean(raw.useKHR_materials_iridescence),
    iridescenceFactor:
      typeof raw.KHR_iridescenceFactor === 'number'
        ? raw.KHR_iridescenceFactor
        : defaults.iridescenceFactor,
    iridescenceIor:
      typeof raw.KHR_iridescenceIor === 'number'
        ? raw.KHR_iridescenceIor
        : defaults.iridescenceIor,
    iridescenceThicknessMin:
      typeof raw.KHR_iridescenceThicknessMinimum === 'number'
        ? raw.KHR_iridescenceThicknessMinimum
        : defaults.iridescenceThicknessMin,
    iridescenceThicknessMax:
      typeof raw.KHR_iridescenceThicknessMaximum === 'number'
        ? raw.KHR_iridescenceThicknessMaximum
        : defaults.iridescenceThicknessMax,
    useSpecular: Boolean(raw.useKHR_materials_specular),
    specularFactor:
      typeof raw.KHR_specularFactor === 'number'
        ? raw.KHR_specularFactor
        : defaults.specularFactor,
    specularColorHex:
      Array.isArray(raw.KHR_specularColorFactor) && raw.KHR_specularColorFactor.length >= 3
        ? linearRgb01ToSrgbHex(raw.KHR_specularColorFactor)
        : defaults.specularColorHex,
    useAnisotropy: Boolean(raw.useKHR_materials_anisotropy),
    anisotropyStrength:
      typeof raw.KHR_anisotropyStrength === 'number'
        ? raw.KHR_anisotropyStrength
        : defaults.anisotropyStrength,
    anisotropyRotation:
      typeof raw.KHR_anisotropyRotation === 'number'
        ? raw.KHR_anisotropyRotation
        : defaults.anisotropyRotation,
  };
}

function applyPbrCoreAndAlphaProps(
  material: RedGPU.Material.PBRMaterial,
  state: PBRMaterialSnapshot,
  prev: PBRMaterialSnapshot | null,
  forceTransparent: boolean,
  effectiveVolume: boolean,
  prevEffectiveVolume: boolean
): void {
  const needs2Pass = state.use2PathRender || state.useTransmission || effectiveVolume;
  const prevNeeds2Pass = prev
    ? prev.use2PathRender || prev.useTransmission || prevEffectiveVolume
    : !needs2Pass;

  if (!prev || state.baseColorHex !== prev.baseColorHex) {
    const baseRgb = hexToRedGPULinear3(state.baseColorHex);
    material.baseColorFactor = [baseRgb[0], baseRgb[1], baseRgb[2], 1];
  }
  if (!prev || state.opacity !== prev.opacity) {
    material.opacity = state.opacity;
  }

  const nextTransparent =
    forceTransparent || state.opacity < 0.999 || state.alphaBlend === 2 || effectiveVolume;
  const prevTransparent = prev
    ? forceTransparent || prev.opacity < 0.999 || prev.alphaBlend === 2 || prevEffectiveVolume
    : !nextTransparent;
  if (!prev || nextTransparent !== prevTransparent) {
    material.transparent = nextTransparent;
  }

  if (!prev || state.metallicFactor !== prev.metallicFactor) {
    material.metallicFactor = state.metallicFactor;
  }
  if (!prev || state.roughnessFactor !== prev.roughnessFactor) {
    material.roughnessFactor = state.roughnessFactor;
  }
  if (!prev || state.emissiveHex !== prev.emissiveHex) {
    material.emissiveFactor = hexToRedGPULinear3(state.emissiveHex, '#000000');
  }
  if (!prev || state.emissiveStrength !== prev.emissiveStrength) {
    (material as unknown as { emissiveStrength: number }).emissiveStrength = state.emissiveStrength;
  }
  if (!prev || state.normalScale !== prev.normalScale) {
    material.normalScale = state.normalScale;
  }
  if (!prev || state.occlusionStrength !== prev.occlusionStrength) {
    material.occlusionStrength = state.occlusionStrength;
  }
  if (!prev || state.doubleSided !== prev.doubleSided) {
    material.doubleSided = state.doubleSided;
  }
  if (!prev || state.unlit !== prev.unlit) {
    material.useKHR_materials_unlit = state.unlit;
  }
  if (!prev || state.ior !== prev.ior) {
    material.KHR_materials_ior = state.ior;
  }

  if (
    !prev ||
    state.textureOffsetU !== prev.textureOffsetU ||
    state.textureOffsetV !== prev.textureOffsetV
  ) {
    material.textureOffset = [state.textureOffsetU, state.textureOffsetV];
  }
  if (
    !prev ||
    state.textureScaleU !== prev.textureScaleU ||
    state.textureScaleV !== prev.textureScaleV
  ) {
    material.textureScale = [state.textureScaleU, state.textureScaleV];
  }
  if (!prev || state.alphaBlend !== prev.alphaBlend) {
    material.alphaBlend = state.alphaBlend;
  }
  if (!prev || state.useCutOff !== prev.useCutOff) {
    material.useCutOff = state.useCutOff;
  }
  if (!prev || state.cutOff !== prev.cutOff) {
    material.cutOff = state.cutOff;
  }
  if (!prev || needs2Pass !== prevNeeds2Pass) {
    material.use2PathRender = needs2Pass;
    material.dirtyPipeline = true;
  }
  if (!prev || state.useVertexColor !== prev.useVertexColor) {
    material.useVertexColor = state.useVertexColor;
  }
  if (!prev || state.useTint !== prev.useTint) {
    material.useTint = state.useTint;
  }
  if (
    material.tint &&
    (!prev || state.tintHex !== prev.tintHex || state.tintAlpha !== prev.tintAlpha)
  ) {
    material.tint.setColorByHEX(normalizeHexColor(state.tintHex, '#ff0000'));
    material.tint.a = state.tintAlpha;
  }
  if (!prev || state.tintBlendMode !== prev.tintBlendMode) {
    material.tintBlendMode = state.tintBlendMode;
  }
}

function applyPbrKhrExtensionProps(
  material: RedGPU.Material.PBRMaterial,
  state: PBRMaterialSnapshot,
  prev: PBRMaterialSnapshot | null,
  effectiveVolume: boolean,
  prevEffectiveVolume: boolean
): void {
  if (!prev || state.useClearcoat !== prev.useClearcoat) {
    material.useKHR_materials_clearcoat = state.useClearcoat;
  }
  if (
    !prev ||
    state.useClearcoat !== prev.useClearcoat ||
    state.clearcoatFactor !== prev.clearcoatFactor
  ) {
    material.KHR_clearcoatFactor = state.useClearcoat ? state.clearcoatFactor : 0;
  }
  if (!prev || state.clearcoatRoughnessFactor !== prev.clearcoatRoughnessFactor) {
    material.KHR_clearcoatRoughnessFactor = state.clearcoatRoughnessFactor;
  }
  if (!prev || state.clearcoatNormalScale !== prev.clearcoatNormalScale) {
    material.KHR_clearcoatNormalScale = state.clearcoatNormalScale;
  }

  if (!prev || state.useTransmission !== prev.useTransmission) {
    material.useKHR_materials_transmission = state.useTransmission;
  }
  if (
    !prev ||
    state.useTransmission !== prev.useTransmission ||
    state.transmissionFactor !== prev.transmissionFactor
  ) {
    material.KHR_transmissionFactor = state.useTransmission ? state.transmissionFactor : 0;
  }

  if (!prev || effectiveVolume !== prevEffectiveVolume) {
    material.useKHR_materials_volume = effectiveVolume;
  }
  if (
    !prev ||
    effectiveVolume !== prevEffectiveVolume ||
    state.thicknessFactor !== prev.thicknessFactor
  ) {
    material.KHR_thicknessFactor = effectiveVolume ? state.thicknessFactor : 0;
  }
  if (!prev || state.attenuationDistance !== prev.attenuationDistance) {
    material.KHR_attenuationDistance = state.attenuationDistance;
  }
  if (!prev || state.attenuationColorHex !== prev.attenuationColorHex) {
    material.KHR_attenuationColor = hexToRedGPULinear3(state.attenuationColorHex);
  }
  if (
    !prev ||
    effectiveVolume !== prevEffectiveVolume ||
    state.dispersion !== prev.dispersion
  ) {
    material.KHR_dispersion = effectiveVolume ? state.dispersion : 0;
  }

  if (!prev || state.useDiffuseTransmission !== prev.useDiffuseTransmission) {
    material.useKHR_materials_diffuse_transmission = state.useDiffuseTransmission;
  }
  if (
    !prev ||
    state.useDiffuseTransmission !== prev.useDiffuseTransmission ||
    state.diffuseTransmissionFactor !== prev.diffuseTransmissionFactor
  ) {
    material.KHR_diffuseTransmissionFactor = state.useDiffuseTransmission
      ? state.diffuseTransmissionFactor
      : 0;
  }
  if (!prev || state.diffuseTransmissionColorHex !== prev.diffuseTransmissionColorHex) {
    material.KHR_diffuseTransmissionColorFactor = hexToRedGPULinear3(
      state.diffuseTransmissionColorHex
    );
  }

  if (!prev || state.useSheen !== prev.useSheen) {
    material.useKHR_materials_sheen = state.useSheen;
  }
  if (!prev || state.sheenColorHex !== prev.sheenColorHex) {
    material.KHR_sheenColorFactor = hexToRedGPULinear3(state.sheenColorHex, '#000000');
  }
  if (!prev || state.sheenRoughnessFactor !== prev.sheenRoughnessFactor) {
    material.KHR_sheenRoughnessFactor = state.sheenRoughnessFactor;
  }

  if (!prev || state.useIridescence !== prev.useIridescence) {
    material.useKHR_materials_iridescence = state.useIridescence;
  }
  if (
    !prev ||
    state.useIridescence !== prev.useIridescence ||
    state.iridescenceFactor !== prev.iridescenceFactor
  ) {
    material.KHR_iridescenceFactor = state.useIridescence ? state.iridescenceFactor : 0;
  }
  if (!prev || state.iridescenceIor !== prev.iridescenceIor) {
    material.KHR_iridescenceIor = state.iridescenceIor;
  }
  if (!prev || state.iridescenceThicknessMin !== prev.iridescenceThicknessMin) {
    material.KHR_iridescenceThicknessMinimum = state.iridescenceThicknessMin;
  }
  if (
    !prev ||
    state.iridescenceThicknessMin !== prev.iridescenceThicknessMin ||
    state.iridescenceThicknessMax !== prev.iridescenceThicknessMax
  ) {
    material.KHR_iridescenceThicknessMaximum = Math.max(
      state.iridescenceThicknessMin,
      state.iridescenceThicknessMax
    );
  }

  if (!prev || state.useSpecular !== prev.useSpecular) {
    material.useKHR_materials_specular = state.useSpecular;
  }
  if (!prev || state.specularFactor !== prev.specularFactor) {
    material.KHR_specularFactor = state.specularFactor;
  }
  if (!prev || state.specularColorHex !== prev.specularColorHex) {
    material.KHR_specularColorFactor = hexToRedGPULinear3(state.specularColorHex);
  }

  if (!prev || state.useAnisotropy !== prev.useAnisotropy) {
    material.useKHR_materials_anisotropy = state.useAnisotropy;
  }
  if (
    !prev ||
    state.useAnisotropy !== prev.useAnisotropy ||
    state.anisotropyStrength !== prev.anisotropyStrength
  ) {
    material.KHR_anisotropyStrength = state.useAnisotropy ? state.anisotropyStrength : 0;
  }
  if (!prev || state.anisotropyRotation !== prev.anisotropyRotation) {
    material.KHR_anisotropyRotation = state.anisotropyRotation;
  }
}

function applyPbrTextureChannels(
  material: RedGPU.Material.PBRMaterial,
  state: PBRMaterialSnapshot,
  prev: PBRMaterialSnapshot | null,
  acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null,
  embeddedFallback?: EmbeddedPbrTextures
): void {
  const asTex = (
    explicit: RedGPU.Resource.BitmapTexture | null,
    fallback: RedGPU.Resource.BitmapTexture | null | undefined
  ) => (explicit ?? fallback ?? null) as unknown as RedGPU.Resource.BitmapTexture;

  if (!prev || state.baseColorTextureId !== prev.baseColorTextureId) {
    material.baseColorTexture = asTex(
      acquireBitmapTexture(state.baseColorTextureId),
      embeddedFallback?.baseColorTexture
    );
  }
  if (!prev || state.normalTextureId !== prev.normalTextureId) {
    const resolvedNormal = asTex(
      acquireBitmapTexture(state.normalTextureId),
      embeddedFallback?.normalTexture
    );
    material.normalTexture = resolvedNormal;
    material.useNormalTexture = Boolean(resolvedNormal);
  }

  const mrChanged = !prev || state.metallicRoughnessTextureId !== prev.metallicRoughnessTextureId;
  const aoChanged = !prev || state.occlusionTextureId !== prev.occlusionTextureId;
  if (mrChanged || aoChanged) {
    const mrTex = mrChanged ? acquireBitmapTexture(state.metallicRoughnessTextureId) : null;
    const aoTex = aoChanged ? acquireBitmapTexture(state.occlusionTextureId) : null;
    if (mrChanged) {
      material.metallicRoughnessTexture = asTex(mrTex, embeddedFallback?.metallicRoughnessTexture);
    }
    if (aoChanged) {
      material.occlusionTexture = asTex(aoTex, embeddedFallback?.occlusionTexture);
    }
    if (material.metallicRoughnessTexture || material.occlusionTexture) {
      void material.setupPackORMTexture().catch(() => {});
    }
  }

  if (!prev || state.emissiveTextureId !== prev.emissiveTextureId) {
    material.emissiveTexture = asTex(
      acquireBitmapTexture(state.emissiveTextureId),
      embeddedFallback?.emissiveTexture
    );
  }

  const ccChanged = !prev || state.clearcoatTextureId !== prev.clearcoatTextureId;
  const ccRoughChanged =
    !prev || state.clearcoatRoughnessTextureId !== prev.clearcoatRoughnessTextureId;
  const transChanged = !prev || state.transmissionTextureId !== prev.transmissionTextureId;
  const thickChanged = !prev || state.thicknessTextureId !== prev.thicknessTextureId;
  if (ccChanged || ccRoughChanged || transChanged || thickChanged) {
    const ccTex = ccChanged ? acquireBitmapTexture(state.clearcoatTextureId) : null;
    const ccRoughTex = ccRoughChanged
      ? acquireBitmapTexture(state.clearcoatRoughnessTextureId)
      : null;
    const transTex = transChanged ? acquireBitmapTexture(state.transmissionTextureId) : null;
    const thickTex = thickChanged ? acquireBitmapTexture(state.thicknessTextureId) : null;
    if (ccChanged) {
      material.KHR_clearcoatTexture = asTex(ccTex, embeddedFallback?.clearcoatTexture);
    }
    if (ccRoughChanged) {
      material.KHR_clearcoatRoughnessTexture = asTex(
        ccRoughTex,
        embeddedFallback?.clearcoatRoughnessTexture
      );
    }
    if (transChanged) {
      material.KHR_transmissionTexture = asTex(transTex, embeddedFallback?.transmissionTexture);
    }
    if (thickChanged) {
      material.KHR_thicknessTexture = asTex(thickTex, embeddedFallback?.thicknessTexture);
    }
    if (
      material.KHR_clearcoatTexture ||
      material.KHR_clearcoatRoughnessTexture ||
      material.KHR_transmissionTexture ||
      material.KHR_thicknessTexture
    ) {
      void material.setupPackedKHR_clearcoatTexture_transmission().catch(() => {});
    }
  }

  if (!prev || state.clearcoatNormalTextureId !== prev.clearcoatNormalTextureId) {
    material.KHR_clearcoatNormalTexture = asTex(
      acquireBitmapTexture(state.clearcoatNormalTextureId),
      embeddedFallback?.clearcoatNormalTexture
    );
  }

  const dtChanged =
    !prev || state.diffuseTransmissionTextureId !== prev.diffuseTransmissionTextureId;
  const dtColorChanged =
    !prev || state.diffuseTransmissionColorTextureId !== prev.diffuseTransmissionColorTextureId;
  if (dtChanged || dtColorChanged) {
    const dtTex = dtChanged ? acquireBitmapTexture(state.diffuseTransmissionTextureId) : null;
    const dtColorTex = dtColorChanged
      ? acquireBitmapTexture(state.diffuseTransmissionColorTextureId)
      : null;
    if (dtChanged) {
      material.KHR_diffuseTransmissionTexture = asTex(
        dtTex,
        embeddedFallback?.diffuseTransmissionTexture
      );
    }
    if (dtColorChanged) {
      material.KHR_diffuseTransmissionColorTexture = asTex(
        dtColorTex,
        embeddedFallback?.diffuseTransmissionColorTexture
      );
    }
    if (material.KHR_diffuseTransmissionTexture || material.KHR_diffuseTransmissionColorTexture) {
      void material.setupPackedKHR_diffuse_transmission().catch(() => {});
    }
  }

  const sheenColorChanged = !prev || state.sheenColorTextureId !== prev.sheenColorTextureId;
  const sheenRoughChanged = !prev || state.sheenRoughnessTextureId !== prev.sheenRoughnessTextureId;
  if (sheenColorChanged || sheenRoughChanged) {
    const sheenColorTex = sheenColorChanged
      ? acquireBitmapTexture(state.sheenColorTextureId)
      : null;
    const sheenRoughTex = sheenRoughChanged
      ? acquireBitmapTexture(state.sheenRoughnessTextureId)
      : null;
    if (sheenColorChanged) {
      material.KHR_sheenColorTexture = asTex(sheenColorTex, embeddedFallback?.sheenColorTexture);
    }
    if (sheenRoughChanged) {
      material.KHR_sheenRoughnessTexture = asTex(
        sheenRoughTex,
        embeddedFallback?.sheenRoughnessTexture
      );
    }
    if (material.KHR_sheenColorTexture || material.KHR_sheenRoughnessTexture) {
      void material.setupPackedKHR_sheen().catch(() => {});
    }
  }

  const iridChanged = !prev || state.iridescenceTextureId !== prev.iridescenceTextureId;
  const iridThickChanged =
    !prev || state.iridescenceThicknessTextureId !== prev.iridescenceThicknessTextureId;
  if (iridChanged || iridThickChanged) {
    const iridTex = iridChanged ? acquireBitmapTexture(state.iridescenceTextureId) : null;
    const iridThickTex = iridThickChanged
      ? acquireBitmapTexture(state.iridescenceThicknessTextureId)
      : null;
    if (iridChanged) {
      material.KHR_iridescenceTexture = asTex(iridTex, embeddedFallback?.iridescenceTexture);
    }
    if (iridThickChanged) {
      material.KHR_iridescenceThicknessTexture = asTex(
        iridThickTex,
        embeddedFallback?.iridescenceThicknessTexture
      );
    }
    if (material.KHR_iridescenceTexture || material.KHR_iridescenceThicknessTexture) {
      void material.setupPackedKHR_iridescence().catch(() => {});
    }
  }

  if (!prev || state.specularTextureId !== prev.specularTextureId) {
    material.KHR_specularTexture = asTex(
      acquireBitmapTexture(state.specularTextureId),
      embeddedFallback?.specularTexture
    );
  }
  if (!prev || state.specularColorTextureId !== prev.specularColorTextureId) {
    material.KHR_specularColorTexture = asTex(
      acquireBitmapTexture(state.specularColorTextureId),
      embeddedFallback?.specularColorTexture
    );
  }
  if (!prev || state.anisotropyTextureId !== prev.anisotropyTextureId) {
    material.KHR_anisotropyTexture = asTex(
      acquireBitmapTexture(state.anisotropyTextureId),
      embeddedFallback?.anisotropyTexture
    );
  }
}

export function applyPBRStateToMaterial(
  material: RedGPU.Material.PBRMaterial,
  state: PBRMaterialSnapshot,
  acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null,
  embeddedFallback?: EmbeddedPbrTextures,
  forceTransparent: boolean = false,
  prevState?: PBRMaterialSnapshot | null
): void {
  const prev = prevState ?? null;
  const effectiveVolume = state.useTransmission && state.useVolume;
  const prevEffectiveVolume = prev ? prev.useTransmission && prev.useVolume : !effectiveVolume;
  applyPbrCoreAndAlphaProps(
    material,
    state,
    prev,
    forceTransparent,
    effectiveVolume,
    prevEffectiveVolume
  );
  applyPbrKhrExtensionProps(material, state, prev, effectiveVolume, prevEffectiveVolume);
  applyPbrTextureChannels(material, state, prev, acquireBitmapTexture, embeddedFallback);
  applyPbrSamplerProps(material, state, prev);
}

export function captureLiveMeshRenderState(
  mesh: RedGPU.Display.Mesh,
  meta: EditorNodeMetadata | undefined,
  subnodes: Map<string, RedGPU.Display.Mesh> | undefined,
  savedWireCastShadow: WeakMap<object, boolean>
): MeshRenderStateSnapshot {
  const rawMesh = mesh as unknown as {
    castShadow?: boolean;
    receiveShadow?: boolean;
    ignoreFrustumCulling?: boolean;
    material?: { transparent?: boolean };
    primitiveState?: { cullMode?: string };
  };
  let sampleMat = rawMesh.material;
  let samplePrimitive = rawMesh.primitiveState;
  if (
    (!sampleMat || !samplePrimitive) &&
    meta?.nodeKind === NODE_KIND.GLTF_MODEL &&
    !isGltfSubnodeMetadata(meta) &&
    subnodes
  ) {
    for (const sub of subnodes.values()) {
      const s = sub as unknown as {
        material?: { transparent?: boolean };
        primitiveState?: { cullMode?: string };
      };
      if (!sampleMat && s.material) sampleMat = s.material;
      if (!samplePrimitive && s.primitiveState) samplePrimitive = s.primitiveState;
      if (sampleMat && samplePrimitive) break;
    }
  }

  const savedWireCast = savedWireCastShadow.get(mesh);

  return {
    transparent: Boolean(sampleMat?.transparent ?? DEFAULT_MESH_RENDER_STATE.transparent),
    castShadow:
      savedWireCast !== undefined
        ? savedWireCast
        : typeof rawMesh.castShadow === 'boolean'
          ? rawMesh.castShadow
          : DEFAULT_MESH_RENDER_STATE.castShadow,
    receiveShadow:
      typeof rawMesh.receiveShadow === 'boolean'
        ? rawMesh.receiveShadow
        : DEFAULT_MESH_RENDER_STATE.receiveShadow,
    cullMode: normalizeCullMode(samplePrimitive?.cullMode),
    ignoreFrustumCulling: Boolean(
      rawMesh.ignoreFrustumCulling ?? DEFAULT_MESH_RENDER_STATE.ignoreFrustumCulling
    ),
  };
}

export function applyRenderStateToSingleMesh(
  target: RedGPU.Display.Mesh,
  state: MeshRenderStateSnapshot,
  shadingMode: ShadingMode,
  savedWireCastShadow: WeakMap<object, boolean>
): void {
  const raw = target as unknown as {
    castShadow?: boolean;
    receiveShadow?: boolean;
    ignoreFrustumCulling?: boolean;
    material?: { transparent?: boolean };
    primitiveState?: { cullMode?: string };
  };
  raw.receiveShadow = state.receiveShadow;
  raw.ignoreFrustumCulling = state.ignoreFrustumCulling;
  if (shadingMode === SHADING_MODE.WIREFRAME) {
    savedWireCastShadow.set(target, state.castShadow);
    raw.castShadow = false;
  } else {
    raw.castShadow = state.castShadow;
  }
  if (raw.material) {
    raw.material.transparent = state.transparent;
  }
  if (raw.primitiveState) {
    raw.primitiveState.cullMode = state.cullMode;
  }
}
