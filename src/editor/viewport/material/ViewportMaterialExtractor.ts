import type * as RedGPU from 'redgpu';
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
} from '../../core/LookDevTypes';
import {
  DEFAULT_MESH_RENDER_STATE,
  MESH_CULL_MODE,
  NODE_KIND,
  isGltfSubnodeMetadata,
  type EditorNodeMetadata,
  type MeshCullMode,
  type MeshRenderStateSnapshot,
} from '../../core/PrimitiveTypes';
import {
  asMeshRenderStateHost,
  asRawBitmapTexture,
  asRecordHost,
} from '../redgpuInternalTypes';
import { readPbrSamplerState } from './ViewportSamplerBridge';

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
  const raw = asRawBitmapTexture(tex);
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

interface RawLivePbrMaterial {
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
}

function extractPbrTintState(raw: RawLivePbrMaterial, defaults: PBRMaterialSnapshot) {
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
  return {
    useTint: typeof raw.useTint === 'boolean' ? raw.useTint : defaults.useTint,
    tintHex,
    tintAlpha,
    tintBlendMode,
  };
}

function extractPbrKhrExtensions(raw: RawLivePbrMaterial, defaults: PBRMaterialSnapshot) {
  return {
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

export function captureLivePBRMaterialState(
  material: RedGPU.Material.PBRMaterial
): PBRMaterialSnapshot {
  const defaults = createDefaultPBRMaterialSnapshot('#ffffff');
  const raw = asRecordHost<RawLivePbrMaterial>(material);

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
  const liveName = typeof material.name === 'string' ? material.name.trim() : '';

  return {
    ...defaults,
    ...(liveName ? { materialName: liveName } : {}),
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
    ...extractPbrTintState(raw, defaults),
    ...extractPbrKhrExtensions(raw, defaults),
  };
}

export function captureLiveMeshRenderState(
  mesh: RedGPU.Display.Mesh,
  meta: EditorNodeMetadata | undefined,
  subnodes: Map<string, RedGPU.Display.Mesh> | undefined,
  savedWireCastShadow: WeakMap<object, boolean>
): MeshRenderStateSnapshot {
  const rawMesh = asMeshRenderStateHost(mesh);
  let sampleMat = rawMesh.material;
  let samplePrimitive = rawMesh.primitiveState;
  if (
    (!sampleMat || !samplePrimitive) &&
    meta?.nodeKind === NODE_KIND.GLTF_MODEL &&
    !isGltfSubnodeMetadata(meta) &&
    subnodes
  ) {
    for (const sub of subnodes.values()) {
      const s = asMeshRenderStateHost(sub);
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
