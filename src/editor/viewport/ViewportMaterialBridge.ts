import * as RedGPU from 'redgpu';
import {
  createDefaultPBRMaterialSnapshot,
  hexToRgb01,
  type PBRMaterialSnapshot,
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
import { colorFloatArrayToHex } from '../shader/ShaderUniformUtils';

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

export function normalizeCullMode(raw: unknown): MeshCullMode {
  if (raw === MESH_CULL_MODE.FRONT) return MESH_CULL_MODE.FRONT;
  if (raw === MESH_CULL_MODE.NONE) return MESH_CULL_MODE.NONE;
  return MESH_CULL_MODE.BACK;
}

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
  };

  const baseColorHex =
    Array.isArray(raw.baseColorFactor) && raw.baseColorFactor.length >= 3
      ? colorFloatArrayToHex(raw.baseColorFactor)
      : defaults.baseColorHex;
  const opacity =
    typeof raw.opacity === 'number' && Number.isFinite(raw.opacity)
      ? Math.max(0, Math.min(1, raw.opacity))
      : Array.isArray(raw.baseColorFactor) && typeof raw.baseColorFactor[3] === 'number'
        ? Math.max(0, Math.min(1, raw.baseColorFactor[3]))
        : defaults.opacity;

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
        ? colorFloatArrayToHex(raw.emissiveFactor)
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
        ? colorFloatArrayToHex(raw.KHR_attenuationColor)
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
        ? colorFloatArrayToHex(raw.KHR_diffuseTransmissionColorFactor)
        : defaults.diffuseTransmissionColorHex,
    useSheen: Boolean(raw.useKHR_materials_sheen),
    sheenColorHex:
      Array.isArray(raw.KHR_sheenColorFactor) && raw.KHR_sheenColorFactor.length >= 3
        ? colorFloatArrayToHex(raw.KHR_sheenColorFactor)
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
        ? colorFloatArrayToHex(raw.KHR_specularColorFactor)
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

export function applyPBRStateToMaterial(
  material: RedGPU.Material.PBRMaterial,
  state: PBRMaterialSnapshot,
  acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null,
  embeddedFallback?: EmbeddedPbrTextures,
  forceTransparent: boolean = false
): void {
  const baseRgb = hexToRgb01(state.baseColorHex);
  const emissiveRgb = hexToRgb01(state.emissiveHex);
  const attenuationRgb = hexToRgb01(state.attenuationColorHex);
  const diffTransRgb = hexToRgb01(state.diffuseTransmissionColorHex);
  const sheenRgb = hexToRgb01(state.sheenColorHex);
  const specularRgb = hexToRgb01(state.specularColorHex);

  material.baseColorFactor = [baseRgb[0], baseRgb[1], baseRgb[2], state.opacity];
  material.opacity = state.opacity;
  material.transparent = forceTransparent || state.opacity < 0.999;
  material.metallicFactor = state.metallicFactor;
  material.roughnessFactor = state.roughnessFactor;
  material.emissiveFactor = emissiveRgb;
  (material as unknown as { emissiveStrength: number }).emissiveStrength = state.emissiveStrength;
  material.normalScale = state.normalScale;
  material.occlusionStrength = state.occlusionStrength;
  material.doubleSided = state.doubleSided;
  material.useKHR_materials_unlit = state.unlit;
  material.KHR_materials_ior = state.ior;

  material.useKHR_materials_clearcoat = state.useClearcoat;
  material.KHR_clearcoatFactor = state.clearcoatFactor;
  material.KHR_clearcoatRoughnessFactor = state.clearcoatRoughnessFactor;
  material.KHR_clearcoatNormalScale = state.clearcoatNormalScale;

  material.useKHR_materials_transmission = state.useTransmission;
  material.KHR_transmissionFactor = state.transmissionFactor;

  material.useKHR_materials_volume = state.useVolume;
  material.KHR_thicknessFactor = state.thicknessFactor;
  material.KHR_attenuationDistance = state.attenuationDistance;
  material.KHR_attenuationColor = attenuationRgb;

  material.KHR_dispersion = state.dispersion;

  material.useKHR_materials_diffuse_transmission = state.useDiffuseTransmission;
  material.KHR_diffuseTransmissionFactor = state.diffuseTransmissionFactor;
  material.KHR_diffuseTransmissionColorFactor = diffTransRgb;

  material.useKHR_materials_sheen = state.useSheen;
  material.KHR_sheenColorFactor = sheenRgb;
  material.KHR_sheenRoughnessFactor = state.sheenRoughnessFactor;

  material.useKHR_materials_iridescence = state.useIridescence;
  material.KHR_iridescenceFactor = state.iridescenceFactor;
  material.KHR_iridescenceIor = state.iridescenceIor;
  material.KHR_iridescenceThicknessMinimum = state.iridescenceThicknessMin;
  material.KHR_iridescenceThicknessMaximum = Math.max(
    state.iridescenceThicknessMin,
    state.iridescenceThicknessMax
  );

  material.useKHR_materials_specular = state.useSpecular;
  material.KHR_specularFactor = state.specularFactor;
  material.KHR_specularColorFactor = specularRgb;

  material.useKHR_materials_anisotropy = state.useAnisotropy;
  material.KHR_anisotropyStrength = state.anisotropyStrength;
  material.KHR_anisotropyRotation = state.anisotropyRotation;

  const baseColorTex = acquireBitmapTexture(state.baseColorTextureId);
  const normalTex = acquireBitmapTexture(state.normalTextureId);
  const mrTex = acquireBitmapTexture(state.metallicRoughnessTextureId);
  const aoTex = acquireBitmapTexture(state.occlusionTextureId);
  const emissiveTex = acquireBitmapTexture(state.emissiveTextureId);

  const clearcoatTex = acquireBitmapTexture(state.clearcoatTextureId);
  const clearcoatRoughTex = acquireBitmapTexture(state.clearcoatRoughnessTextureId);
  const clearcoatNormalTex = acquireBitmapTexture(state.clearcoatNormalTextureId);
  const transmissionTex = acquireBitmapTexture(state.transmissionTextureId);
  const thicknessTex = acquireBitmapTexture(state.thicknessTextureId);
  const diffTransTex = acquireBitmapTexture(state.diffuseTransmissionTextureId);
  const diffTransColorTex = acquireBitmapTexture(state.diffuseTransmissionColorTextureId);
  const sheenColorTex = acquireBitmapTexture(state.sheenColorTextureId);
  const sheenRoughTex = acquireBitmapTexture(state.sheenRoughnessTextureId);
  const iridTex = acquireBitmapTexture(state.iridescenceTextureId);
  const iridThickTex = acquireBitmapTexture(state.iridescenceThicknessTextureId);
  const specTex = acquireBitmapTexture(state.specularTextureId);
  const specColorTex = acquireBitmapTexture(state.specularColorTextureId);
  const anisoTex = acquireBitmapTexture(state.anisotropyTextureId);

  const asTex = (
    explicit: RedGPU.Resource.BitmapTexture | null,
    fallback: RedGPU.Resource.BitmapTexture | null | undefined
  ) => (explicit ?? fallback ?? null) as unknown as RedGPU.Resource.BitmapTexture;

  const resolvedNormal = asTex(normalTex, embeddedFallback?.normalTexture);
  material.baseColorTexture = asTex(baseColorTex, embeddedFallback?.baseColorTexture);
  material.normalTexture = resolvedNormal;
  material.useNormalTexture = Boolean(resolvedNormal);
  material.metallicRoughnessTexture = asTex(mrTex, embeddedFallback?.metallicRoughnessTexture);
  material.occlusionTexture = asTex(aoTex, embeddedFallback?.occlusionTexture);
  material.emissiveTexture = asTex(emissiveTex, embeddedFallback?.emissiveTexture);

  material.KHR_clearcoatTexture = asTex(clearcoatTex, embeddedFallback?.clearcoatTexture);
  material.KHR_clearcoatRoughnessTexture = asTex(
    clearcoatRoughTex,
    embeddedFallback?.clearcoatRoughnessTexture
  );
  material.KHR_clearcoatNormalTexture = asTex(
    clearcoatNormalTex,
    embeddedFallback?.clearcoatNormalTexture
  );
  material.KHR_transmissionTexture = asTex(transmissionTex, embeddedFallback?.transmissionTexture);
  material.KHR_thicknessTexture = asTex(thicknessTex, embeddedFallback?.thicknessTexture);
  material.KHR_diffuseTransmissionTexture = asTex(
    diffTransTex,
    embeddedFallback?.diffuseTransmissionTexture
  );
  material.KHR_diffuseTransmissionColorTexture = asTex(
    diffTransColorTex,
    embeddedFallback?.diffuseTransmissionColorTexture
  );
  material.KHR_sheenColorTexture = asTex(sheenColorTex, embeddedFallback?.sheenColorTexture);
  material.KHR_sheenRoughnessTexture = asTex(
    sheenRoughTex,
    embeddedFallback?.sheenRoughnessTexture
  );
  material.KHR_iridescenceTexture = asTex(iridTex, embeddedFallback?.iridescenceTexture);
  material.KHR_iridescenceThicknessTexture = asTex(
    iridThickTex,
    embeddedFallback?.iridescenceThicknessTexture
  );
  material.KHR_specularTexture = asTex(specTex, embeddedFallback?.specularTexture);
  material.KHR_specularColorTexture = asTex(specColorTex, embeddedFallback?.specularColorTexture);
  material.KHR_anisotropyTexture = asTex(anisoTex, embeddedFallback?.anisotropyTexture);

  if (mrTex || aoTex) {
    void material.setupPackORMTexture().catch(() => {});
  }
  if (clearcoatTex || clearcoatRoughTex || transmissionTex || thicknessTex) {
    void material.setupPackedKHR_clearcoatTexture_transmission().catch(() => {});
  }
  if (diffTransTex || diffTransColorTex) {
    void material.setupPackedKHR_diffuse_transmission().catch(() => {});
  }
  if (sheenColorTex || sheenRoughTex) {
    void material.setupPackedKHR_sheen().catch(() => {});
  }
  if (iridTex || iridThickTex) {
    void material.setupPackedKHR_iridescence().catch(() => {});
  }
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
