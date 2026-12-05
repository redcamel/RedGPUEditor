import type { PBRMaterialSnapshot } from '../../../../editor/core/LookDevTypes';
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
  hasEmbeddedTextures?: boolean;
}

export function resolvePbrDependencyState(
  pbr: PBRMaterialSnapshot,
  options?: PbrDependencyOptions
): PbrDependencyState {
  const hasEmbedded = Boolean(options?.hasEmbeddedTextures);
  const unlitReason = pbr.unlit ? 'Ignored while Unlit' : null;

  const activeMapCount =
    (pbr.baseColorTextureId ? 1 : 0) +
    (pbr.normalTextureId ? 1 : 0) +
    (pbr.metallicRoughnessTextureId ? 1 : 0) +
    (pbr.occlusionTextureId ? 1 : 0) +
    (pbr.emissiveTextureId ? 1 : 0);

  const normalScaleReason =
    unlitReason ?? (!pbr.normalTextureId && !hasEmbedded ? 'Requires Normal Map' : null);
  const aoStrengthReason =
    unlitReason ?? (!pbr.occlusionTextureId && !hasEmbedded ? 'Requires Occlusion Map' : null);
  const coatNormalReason =
    unlitReason ??
    (!pbr.clearcoatNormalTextureId && !hasEmbedded ? 'Requires Coat Norm Map' : null);

  const hasEmissiveSource =
    isHexColorModified(pbr.emissiveHex, '#000000') || Boolean(pbr.emissiveTextureId) || hasEmbedded;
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
    activeMapCount === 0 && !hasEmbedded ? 'No texture map assigned' : null;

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
