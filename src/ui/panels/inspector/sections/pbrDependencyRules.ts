import type {
  EmbeddedPbrTextureLabels,
  PBRMaterialSnapshot,
} from '../../../../editor/core/LookDevTypes';
import { isHexColorModified } from '../../../components/propertyResetUtils';

export interface PbrDependencyState {
  unlitReason: string | null;
  normalScaleReason: string | null;
  aoStrengthReason: string | null;
  coatNormalReason: string | null;
  emissiveStrengthReason: string | null;
  volumeReason: string | null;
  dispersionReason: string | null;
  auto2PassReason: string | null;
  cullModeOverrideReason: string | null;
  transparentAutoReason: string | null;
  uvTransformHint: string | null;
  activeMapCount: number;
}

export interface PbrDependencyOptions {
  embeddedTextures?: EmbeddedPbrTextureLabels;
}

export function resolvePbrDependencyState(
  pbr: PBRMaterialSnapshot,
  options?: PbrDependencyOptions
): PbrDependencyState {
  const embedded = options?.embeddedTextures;
  const unlitReason = pbr.unlit ? 'Ignored while Unlit' : null;

  const hasBaseColorMap = Boolean(pbr.baseColorTextureId || embedded?.baseColorTextureId);
  const hasNormalMap = Boolean(pbr.normalTextureId || embedded?.normalTextureId);
  const hasMetallicRoughnessMap = Boolean(
    pbr.metallicRoughnessTextureId || embedded?.metallicRoughnessTextureId
  );
  const hasOcclusionMap = Boolean(pbr.occlusionTextureId || embedded?.occlusionTextureId);
  const hasEmissiveMap = Boolean(pbr.emissiveTextureId || embedded?.emissiveTextureId);
  const hasCoatNormalMap = Boolean(
    pbr.clearcoatNormalTextureId || embedded?.clearcoatNormalTextureId
  );

  const activeMapCount =
    (hasBaseColorMap ? 1 : 0) +
    (hasNormalMap ? 1 : 0) +
    (hasMetallicRoughnessMap ? 1 : 0) +
    (hasOcclusionMap ? 1 : 0) +
    (hasEmissiveMap ? 1 : 0);

  const hasAnyEmbeddedMap = Boolean(embedded && Object.keys(embedded).length > 0);

  const normalScaleReason = unlitReason ?? (!hasNormalMap ? 'Requires Normal Map' : null);
  const aoStrengthReason = unlitReason ?? (!hasOcclusionMap ? 'Requires Occlusion Map' : null);
  const coatNormalReason =
    unlitReason ?? (!hasCoatNormalMap ? 'Requires Coat Norm Map' : null);

  const hasEmissiveSource =
    isHexColorModified(pbr.emissiveHex, '#000000') || hasEmissiveMap;
  const emissiveStrengthReason =
    unlitReason ?? (!hasEmissiveSource ? 'Requires Emissive Color or Map' : null);

  const volumeReason =
    unlitReason ?? (!pbr.useTransmission ? 'Requires Transmission' : null);
  const dispersionReason =
    unlitReason ??
    (!(pbr.useTransmission && pbr.useVolume) ? 'Requires Transmission · Volume' : null);

  const auto2PassReason =
    pbr.useTransmission && pbr.useVolume
      ? 'Required by Transmission · Volume'
      : pbr.useTransmission
        ? 'Required by Transmission'
        : pbr.useVolume
          ? 'Required by Volume'
          : null;

  const cullModeOverrideReason = pbr.doubleSided ? 'Overridden by Double Sided' : null;

  const transparentReasons: string[] = [];
  if (pbr.opacity < 0.999) transparentReasons.push('Opacity < 1');
  if (pbr.alphaBlend === 2) transparentReasons.push('Alpha Blend');
  if (pbr.useVolume) transparentReasons.push('Volume');
  const transparentAutoReason =
    transparentReasons.length > 0 ? `Required by ${transparentReasons.join(' · ')}` : null;

  const uvTransformHint =
    activeMapCount === 0 && !hasAnyEmbeddedMap ? 'No texture map assigned' : null;

  return {
    unlitReason,
    normalScaleReason,
    aoStrengthReason,
    coatNormalReason,
    emissiveStrengthReason,
    volumeReason,
    dispersionReason,
    auto2PassReason,
    cullModeOverrideReason,
    transparentAutoReason,
    uvTransformHint,
    activeMapCount,
  };
}
