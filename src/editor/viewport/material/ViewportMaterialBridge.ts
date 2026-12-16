import * as RedGPU from 'redgpu';
import {
  MATERIAL_TYPE,
  isClearedTextureId,
  normalizeHexColor,
  type MaterialType,
  type PBRMaterialSnapshot,
  type TintSnapshot,
} from '../../core/LookDevTypes';
import {
  SHADER_PRESET_ID,
  createDefaultCustomShaderSnapshot,
  type CustomShaderSnapshot,
} from '../../core/ShaderTypes';
import { buildRedGpuUniformMap } from '../../core/ShaderUniformUtils';
import type { MeshRenderStateSnapshot } from '../../core/PrimitiveTypes';
import { SHADING_MODE, type ShadingMode } from '../../core/RenderDiagnosticsTypes';
import {
  asMeshRenderStateHost,
  asNullableBitmapTexture,
  setPbrEmissiveStrength,
} from '../redgpuInternalTypes';
import type { EmbeddedPbrTextures } from './ViewportMaterialExtractor';
import { applyPbrSamplerProps } from './ViewportSamplerBridge';

export {
  buildEmbeddedPbrTextureLabels,
  captureEmbeddedPbrTextures,
  captureLiveMeshRenderState,
  captureLivePBRMaterialState,
  normalizeCullMode,
  type EmbeddedPbrTextures,
} from './ViewportMaterialExtractor';

let scratchColorRgb: RedGPU.Color.ColorRGB | null = null;
const DEFAULT_BITMAP_TEXTURE_URL = `${import.meta.env.BASE_URL}textures/default_bitmap_uv.png`;
export const DEFAULT_SPRITE_SHEET_TEXTURE_URL = `${import.meta.env.BASE_URL}textures/default_sprite_sheet.png`;
const defaultBitmapTextureCache = new WeakMap<
  RedGPU.Context.RedGPUContext,
  RedGPU.Resource.BitmapTexture
>();

export interface TintableRedGPUMaterial {
  useTint?: boolean;
  tint?: { setColorByHEX: (hex: string) => void; a: number };
  tintBlendMode?: string;
}

export function applyTintToRedGPUMaterial(
  material: TintableRedGPUMaterial | null | undefined,
  next: TintSnapshot,
  prev: TintSnapshot | null
): void {
  if (!material) return;
  if (!prev || next.useTint !== prev.useTint) {
    material.useTint = next.useTint;
  }
  if (
    material.tint &&
    (!prev || next.tintHex !== prev.tintHex || next.tintAlpha !== prev.tintAlpha)
  ) {
    material.tint.setColorByHEX(next.tintHex);
    material.tint.a = Math.max(0, Math.min(1, next.tintAlpha));
  }
  if (!prev || next.tintBlendMode !== prev.tintBlendMode) {
    material.tintBlendMode = next.tintBlendMode;
  }
}

export function getDefaultBitmapTexture(
  ctx: RedGPU.Context.RedGPUContext
): RedGPU.Resource.BitmapTexture {
  let cached = defaultBitmapTextureCache.get(ctx);
  if (!cached) {
    cached = new RedGPU.Resource.BitmapTexture(ctx, DEFAULT_BITMAP_TEXTURE_URL);
    defaultBitmapTextureCache.set(ctx, cached);
  }
  return cached;
}

function hexToRedGPULinear3(hex: string, fallback: string = '#ffffff'): [number, number, number] {
  if (!scratchColorRgb) {
    scratchColorRgb = new RedGPU.Color.ColorRGB();
  }
  scratchColorRgb.setColorByHEX(normalizeHexColor(hex, fallback));
  const lin = scratchColorRgb.rgbNormalLinear;
  return [lin[0], lin[1], lin[2]];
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
    setPbrEmissiveStrength(material, state.emissiveStrength);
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
  const resolveTex = (
    assetId: string | null,
    fallback: RedGPU.Resource.BitmapTexture | null | undefined
  ) =>
    asNullableBitmapTexture(
      isClearedTextureId(assetId)
        ? null
        : (acquireBitmapTexture(assetId) ?? fallback ?? null)
    );

  if (!prev || state.baseColorTextureId !== prev.baseColorTextureId) {
    material.baseColorTexture = resolveTex(
      state.baseColorTextureId,
      embeddedFallback?.baseColorTexture
    );
  }
  if (!prev || state.normalTextureId !== prev.normalTextureId) {
    const resolvedNormal = resolveTex(state.normalTextureId, embeddedFallback?.normalTexture);
    material.normalTexture = resolvedNormal;
    material.useNormalTexture = Boolean(resolvedNormal);
  }

  const mrChanged = !prev || state.metallicRoughnessTextureId !== prev.metallicRoughnessTextureId;
  const aoChanged = !prev || state.occlusionTextureId !== prev.occlusionTextureId;
  if (mrChanged || aoChanged) {
    if (mrChanged) {
      material.metallicRoughnessTexture = resolveTex(
        state.metallicRoughnessTextureId,
        embeddedFallback?.metallicRoughnessTexture
      );
    }
    if (aoChanged) {
      material.occlusionTexture = resolveTex(
        state.occlusionTextureId,
        embeddedFallback?.occlusionTexture
      );
    }
    if (material.metallicRoughnessTexture || material.occlusionTexture) {
      void material.setupPackORMTexture().catch(() => {});
    }
  }

  if (!prev || state.emissiveTextureId !== prev.emissiveTextureId) {
    material.emissiveTexture = resolveTex(
      state.emissiveTextureId,
      embeddedFallback?.emissiveTexture
    );
  }

  const ccChanged = !prev || state.clearcoatTextureId !== prev.clearcoatTextureId;
  const ccRoughChanged =
    !prev || state.clearcoatRoughnessTextureId !== prev.clearcoatRoughnessTextureId;
  const transChanged = !prev || state.transmissionTextureId !== prev.transmissionTextureId;
  const thickChanged = !prev || state.thicknessTextureId !== prev.thicknessTextureId;
  if (ccChanged || ccRoughChanged || transChanged || thickChanged) {
    if (ccChanged) {
      material.KHR_clearcoatTexture = resolveTex(
        state.clearcoatTextureId,
        embeddedFallback?.clearcoatTexture
      );
    }
    if (ccRoughChanged) {
      material.KHR_clearcoatRoughnessTexture = resolveTex(
        state.clearcoatRoughnessTextureId,
        embeddedFallback?.clearcoatRoughnessTexture
      );
    }
    if (transChanged) {
      material.KHR_transmissionTexture = resolveTex(
        state.transmissionTextureId,
        embeddedFallback?.transmissionTexture
      );
    }
    if (thickChanged) {
      material.KHR_thicknessTexture = resolveTex(
        state.thicknessTextureId,
        embeddedFallback?.thicknessTexture
      );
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
    material.KHR_clearcoatNormalTexture = resolveTex(
      state.clearcoatNormalTextureId,
      embeddedFallback?.clearcoatNormalTexture
    );
  }

  const dtChanged =
    !prev || state.diffuseTransmissionTextureId !== prev.diffuseTransmissionTextureId;
  const dtColorChanged =
    !prev || state.diffuseTransmissionColorTextureId !== prev.diffuseTransmissionColorTextureId;
  if (dtChanged || dtColorChanged) {
    if (dtChanged) {
      material.KHR_diffuseTransmissionTexture = resolveTex(
        state.diffuseTransmissionTextureId,
        embeddedFallback?.diffuseTransmissionTexture
      );
    }
    if (dtColorChanged) {
      material.KHR_diffuseTransmissionColorTexture = resolveTex(
        state.diffuseTransmissionColorTextureId,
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
    if (sheenColorChanged) {
      material.KHR_sheenColorTexture = resolveTex(
        state.sheenColorTextureId,
        embeddedFallback?.sheenColorTexture
      );
    }
    if (sheenRoughChanged) {
      material.KHR_sheenRoughnessTexture = resolveTex(
        state.sheenRoughnessTextureId,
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
    if (iridChanged) {
      material.KHR_iridescenceTexture = resolveTex(
        state.iridescenceTextureId,
        embeddedFallback?.iridescenceTexture
      );
    }
    if (iridThickChanged) {
      material.KHR_iridescenceThicknessTexture = resolveTex(
        state.iridescenceThicknessTextureId,
        embeddedFallback?.iridescenceThicknessTexture
      );
    }
    if (material.KHR_iridescenceTexture || material.KHR_iridescenceThicknessTexture) {
      void material.setupPackedKHR_iridescence().catch(() => {});
    }
  }

  if (!prev || state.specularTextureId !== prev.specularTextureId) {
    material.KHR_specularTexture = resolveTex(
      state.specularTextureId,
      embeddedFallback?.specularTexture
    );
  }
  if (!prev || state.specularColorTextureId !== prev.specularColorTextureId) {
    material.KHR_specularColorTexture = resolveTex(
      state.specularColorTextureId,
      embeddedFallback?.specularColorTexture
    );
  }
  if (!prev || state.anisotropyTextureId !== prev.anisotropyTextureId) {
    material.KHR_anisotropyTexture = resolveTex(
      state.anisotropyTextureId,
      embeddedFallback?.anisotropyTexture
    );
  }
}

export type EditableRedGPUMaterial =
  | RedGPU.Material.PBRMaterial
  | RedGPU.Material.PhongMaterial
  | RedGPU.Material.ColorMaterial
  | RedGPU.Material.BitmapMaterial
  | RedGPU.Material.ShaderMaterial;

export function isMatchingRedGPUMaterialType(
  material: unknown,
  materialType: MaterialType
): material is EditableRedGPUMaterial {
  switch (materialType) {
    case MATERIAL_TYPE.PHONG:
      return material instanceof RedGPU.Material.PhongMaterial;
    case MATERIAL_TYPE.COLOR:
      return material instanceof RedGPU.Material.ColorMaterial;
    case MATERIAL_TYPE.BITMAP:
      return material instanceof RedGPU.Material.BitmapMaterial;
    case MATERIAL_TYPE.SHADER:
      return material instanceof RedGPU.Material.ShaderMaterial;
    default:
      return material instanceof RedGPU.Material.PBRMaterial;
  }
}

export function createShaderMaterialFromSnapshot(
  ctx: RedGPU.Context.RedGPUContext,
  shaderSnapshot?: CustomShaderSnapshot | null,
  acquireBitmapTexture?: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null
): RedGPU.Material.ShaderMaterial {
  const effective =
    shaderSnapshot ?? createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.PLASMA_WAVE, true);
  const buildFrom = (snap: CustomShaderSnapshot): RedGPU.Material.ShaderMaterial => {
    const uniforms = buildRedGpuUniformMap(snap.uniforms, snap.fragmentBody);
    const textures: Record<string, RedGPU.Resource.BitmapTexture | null> = {};
    let hasTextures = false;
    for (let i = 0; i < snap.uniforms.length; i += 1) {
      const entry = snap.uniforms[i];
      if (entry.kind !== 'texture') continue;
      const cleanName = entry.name.trim();
      if (!cleanName) continue;
      const texAssetId = typeof entry.value === 'string' ? entry.value : null;
      textures[cleanName] = acquireBitmapTexture
        ? acquireBitmapTexture(texAssetId) ?? getDefaultBitmapTexture(ctx)
        : getDefaultBitmapTexture(ctx);
      hasTextures = true;
    }
    return new RedGPU.Material.ShaderMaterial(ctx, {
      label: snap.label || 'CustomShader',
      fragmentBody: snap.fragmentBody,
      ...(snap.helpers.trim() ? { helpers: snap.helpers.trim() } : {}),
      uniforms,
      ...(hasTextures ? { textures } : {}),
      transparent: snap.transparent,
    });
  };
  try {
    return buildFrom(effective);
  } catch {
    return buildFrom(createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.PLASMA_WAVE, true));
  }
}

function assertNeverMaterialType(materialType: never): never {
  throw new Error(`Unhandled MaterialType: ${String(materialType)}`);
}

export function createRedGPUMaterialForType(
  ctx: RedGPU.Context.RedGPUContext,
  materialType: MaterialType,
  initialColorHex: string = '#5b8def',
  customShader?: CustomShaderSnapshot | null,
  acquireBitmapTexture?: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null
): EditableRedGPUMaterial {
  switch (materialType) {
    case MATERIAL_TYPE.PBR:
      return new RedGPU.Material.PBRMaterial(ctx);
    case MATERIAL_TYPE.PHONG:
      return new RedGPU.Material.PhongMaterial(
        ctx,
        normalizeHexColor(initialColorHex, '#60a5fa')
      );
    case MATERIAL_TYPE.COLOR:
      return new RedGPU.Material.ColorMaterial(
        ctx,
        normalizeHexColor(initialColorHex, '#f59e0b')
      );
    case MATERIAL_TYPE.BITMAP:
      return new RedGPU.Material.BitmapMaterial(ctx);
    case MATERIAL_TYPE.SHADER:
      return createShaderMaterialFromSnapshot(ctx, customShader, acquireBitmapTexture);
    default:
      return assertNeverMaterialType(materialType);
  }
}

function applyCommonBaseTintAndAlpha(
  material: RedGPU.Material.Core.ABaseMaterial,
  state: PBRMaterialSnapshot,
  forceTransparent: boolean,
  prev: PBRMaterialSnapshot | null
): void {
  if (!prev || state.opacity !== prev.opacity) {
    material.opacity = state.opacity;
  }
  const nextTransparent = forceTransparent || state.opacity < 0.999 || state.alphaBlend === 2;
  if (!prev || material.transparent !== nextTransparent) {
    material.transparent = nextTransparent;
  }
  if (!prev || state.useTint !== prev.useTint) {
    material.useTint = state.useTint;
  }
  if (
    state.useTint &&
    material.tint &&
    (!prev ||
      !prev.useTint ||
      state.tintHex !== prev.tintHex ||
      state.tintAlpha !== prev.tintAlpha)
  ) {
    material.tint.setColorByHEX(normalizeHexColor(state.tintHex, '#ff0000'));
    material.tint.a = Math.max(0, Math.min(1, state.tintAlpha));
  }
  if (!prev || state.tintBlendMode !== prev.tintBlendMode) {
    material.tintBlendMode = state.tintBlendMode;
  }
}

function applySamplerConfigToSingleSampler(
  sampler: RedGPU.Resource.Sampler | null | undefined,
  cfg: {
    addressModeU: 'clamp-to-edge' | 'repeat' | 'mirror-repeat';
    addressModeV: 'clamp-to-edge' | 'repeat' | 'mirror-repeat';
    filter: 'linear' | 'nearest';
    mipmapFilter: 'linear' | 'nearest';
    maxAnisotropy: number;
  } | null | undefined
): void {
  if (!sampler || !cfg) return;
  sampler.addressModeU = cfg.addressModeU;
  sampler.addressModeV = cfg.addressModeV;
  sampler.minFilter = cfg.filter;
  sampler.magFilter = cfg.filter;
  sampler.mipmapFilter = cfg.mipmapFilter;
  sampler.maxAnisotropy = cfg.maxAnisotropy;
}

export function applyMaterialStateToRedGPUMaterial(
  material: EditableRedGPUMaterial,
  state: PBRMaterialSnapshot,
  acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null,
  embeddedFallback?: EmbeddedPbrTextures,
  forceTransparent: boolean = false,
  prevState?: PBRMaterialSnapshot | null
): void {
  const customMatName = state.materialName?.trim();
  if (customMatName) {
    material.name = customMatName;
  }
  if (material instanceof RedGPU.Material.ShaderMaterial) {
    const shader = state.customShader;
    if (shader) {
      for (let i = 0; i < shader.uniforms.length; i += 1) {
        const entry = shader.uniforms[i];
        const cleanName = entry.name.trim();
        if (!cleanName || cleanName === 'opacity') continue;
        if (entry.kind === 'texture') {
          const texAssetId = typeof entry.value === 'string' ? entry.value : null;
          const tex =
            acquireBitmapTexture(texAssetId) ?? getDefaultBitmapTexture(material.redGPUContext);
          material.setTexture(cleanName, tex);
        } else if (typeof entry.value === 'number' || Array.isArray(entry.value)) {
          material.setUniform(cleanName, entry.value);
        }
      }
      const nextTransparent = forceTransparent || Boolean(shader.transparent);
      if (material.transparent !== nextTransparent) {
        material.transparent = nextTransparent;
      }
    }
    return;
  }

  if (material instanceof RedGPU.Material.PBRMaterial) {
    applyPBRStateToMaterial(
      material,
      state,
      acquireBitmapTexture,
      embeddedFallback,
      forceTransparent,
      prevState
    );
    return;
  }

  const prev = prevState ?? null;
  const resolveTex = (
    assetId: string | null,
    fallback: RedGPU.Resource.BitmapTexture | null | undefined
  ): RedGPU.Resource.BitmapTexture | null => {
    if (isClearedTextureId(assetId)) return null;
    if (assetId) return acquireBitmapTexture(assetId);
    return fallback ?? null;
  };

  applyCommonBaseTintAndAlpha(material, state, forceTransparent, prev);

  if (material instanceof RedGPU.Material.ColorMaterial) {
    if (!prev || state.baseColorHex !== prev.baseColorHex) {
      material.color.setColorByHEX(normalizeHexColor(state.baseColorHex, '#f59e0b'));
    }
    return;
  }

  if (material instanceof RedGPU.Material.BitmapMaterial) {
    if (!prev || state.baseColorTextureId !== prev.baseColorTextureId) {
      const tex = resolveTex(state.baseColorTextureId, embeddedFallback?.baseColorTexture);
      material.diffuseTexture = tex ?? getDefaultBitmapTexture(material.redGPUContext);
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
    if (!prev || state.samplerOverrides?.baseColor !== prev.samplerOverrides?.baseColor) {
      applySamplerConfigToSingleSampler(
        material.diffuseTextureSampler,
        state.samplerOverrides?.baseColor
      );
    }
    return;
  }

  if (material instanceof RedGPU.Material.PhongMaterial) {
    if (!prev || state.baseColorHex !== prev.baseColorHex) {
      material.color.setColorByHEX(normalizeHexColor(state.baseColorHex, '#60a5fa'));
    }
    if (!prev || state.shininess !== prev.shininess) {
      material.shininess = Math.max(1, Math.min(256, state.shininess));
    }
    if (!prev || state.specularColorHex !== prev.specularColorHex) {
      material.specularColor.setColorByHEX(normalizeHexColor(state.specularColorHex, '#ffffff'));
    }
    if (!prev || state.specularFactor !== prev.specularFactor) {
      material.specularStrength = Math.max(0, state.specularFactor);
    }
    if (!prev || state.emissiveHex !== prev.emissiveHex) {
      material.emissiveColor.setColorByHEX(normalizeHexColor(state.emissiveHex, '#000000'));
    }
    if (!prev || state.emissiveStrength !== prev.emissiveStrength) {
      material.emissiveStrength = Math.max(0, state.emissiveStrength);
    }
    if (!prev || state.normalScale !== prev.normalScale) {
      material.normalScale = state.normalScale;
    }
    if (!prev || state.baseColorTextureId !== prev.baseColorTextureId) {
      material.diffuseTexture = resolveTex(
        state.baseColorTextureId,
        embeddedFallback?.baseColorTexture
      ) as RedGPU.Resource.BitmapTexture;
    }
    if (!prev || state.normalTextureId !== prev.normalTextureId) {
      material.normalTexture = resolveTex(
        state.normalTextureId,
        embeddedFallback?.normalTexture
      ) as RedGPU.Resource.BitmapTexture;
    }
    if (!prev || state.specularTextureId !== prev.specularTextureId) {
      material.specularTexture = resolveTex(
        state.specularTextureId,
        embeddedFallback?.specularTexture
      ) as RedGPU.Resource.BitmapTexture;
    }
    if (!prev || state.emissiveTextureId !== prev.emissiveTextureId) {
      material.emissiveTexture = resolveTex(
        state.emissiveTextureId,
        embeddedFallback?.emissiveTexture
      ) as RedGPU.Resource.BitmapTexture;
    }
    if (!prev || state.occlusionTextureId !== prev.occlusionTextureId) {
      material.aoTexture = resolveTex(
        state.occlusionTextureId,
        embeddedFallback?.occlusionTexture
      ) as RedGPU.Resource.BitmapTexture;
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
    if (!prev || state.samplerOverrides?.baseColor !== prev.samplerOverrides?.baseColor) {
      applySamplerConfigToSingleSampler(
        material.diffuseTextureSampler,
        state.samplerOverrides?.baseColor
      );
    }
    if (!prev || state.samplerOverrides?.normal !== prev.samplerOverrides?.normal) {
      applySamplerConfigToSingleSampler(
        material.normalTextureSampler,
        state.samplerOverrides?.normal
      );
    }
    if (!prev || state.samplerOverrides?.specular !== prev.samplerOverrides?.specular) {
      applySamplerConfigToSingleSampler(
        material.specularTextureSampler,
        state.samplerOverrides?.specular
      );
    }
    if (!prev || state.samplerOverrides?.emissive !== prev.samplerOverrides?.emissive) {
      applySamplerConfigToSingleSampler(
        material.emissiveTextureSampler,
        state.samplerOverrides?.emissive
      );
    }
  }
}

function applyPBRStateToMaterial(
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

export function applyRenderStateToSingleMesh(
  target: RedGPU.Display.Mesh,
  state: MeshRenderStateSnapshot,
  shadingMode: ShadingMode,
  savedWireCastShadow: WeakMap<object, boolean>
): void {
  const raw = asMeshRenderStateHost(target);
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
