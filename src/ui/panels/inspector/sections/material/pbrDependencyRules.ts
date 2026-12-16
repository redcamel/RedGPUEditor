import {
  PBR_TEXTURE_CHANNELS,
  isClearedTextureId,
  isExternalTextureAssetId,
  type EmbeddedPbrTextureLabels,
  type PBRMaterialSnapshot,
} from '../../../../../editor/core/LookDevTypes';
import { isHexColorModified } from '../../../../components/inputs/propertyResetUtils';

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

function hasChannelMap(
  assetId: string | null,
  embeddedLabel: string | undefined
): boolean {
  if (isClearedTextureId(assetId)) return false;
  return isExternalTextureAssetId(assetId) || Boolean(embeddedLabel);
}

export function resolvePbrDependencyState(
  pbr: PBRMaterialSnapshot,
  options?: PbrDependencyOptions
): PbrDependencyState {
  const embedded = options?.embeddedTextures;
  const unlitReason = pbr.unlit ? 'Ignored while Unlit' : null;

  const hasBaseColorMap = hasChannelMap(pbr.baseColorTextureId, embedded?.baseColorTextureId);
  const hasNormalMap = hasChannelMap(pbr.normalTextureId, embedded?.normalTextureId);
  const hasMetallicRoughnessMap = hasChannelMap(
    pbr.metallicRoughnessTextureId,
    embedded?.metallicRoughnessTextureId
  );
  const hasOcclusionMap = hasChannelMap(pbr.occlusionTextureId, embedded?.occlusionTextureId);
  const hasEmissiveMap = hasChannelMap(pbr.emissiveTextureId, embedded?.emissiveTextureId);
  const hasCoatNormalMap = hasChannelMap(
    pbr.clearcoatNormalTextureId,
    embedded?.clearcoatNormalTextureId
  );

  const activeMapCount =
    (hasBaseColorMap ? 1 : 0) +
    (hasNormalMap ? 1 : 0) +
    (hasMetallicRoughnessMap ? 1 : 0) +
    (hasOcclusionMap ? 1 : 0) +
    (hasEmissiveMap ? 1 : 0);

  let hasAnyActiveMap = activeMapCount > 0;
  if (!hasAnyActiveMap) {
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      const ch = PBR_TEXTURE_CHANNELS[i];
      if (hasChannelMap(pbr[ch], embedded?.[ch])) {
        hasAnyActiveMap = true;
        break;
      }
    }
  }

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

  const uvTransformHint = !hasAnyActiveMap ? 'No texture map assigned' : null;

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
