import { memo } from 'react';
import { ASSET_KIND } from '../../../../../editor/core/AssetRegistry';
import { AssetSlot } from '../../../../components/inputs/AssetSlot';
import { ColorInput } from '../../../../components/inputs/ColorInput';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../../components/inputs/propertyResetUtils';
import { SliderInput } from '../../../../components/inputs/SliderInput';
import styles from './InspectorMaterial.module.css';
import {
  DEFAULT_PBR_EXT as DEFAULT_PBR,
  ExtensionGroupCard,
  type InspectorPbrExtensionGroupProps,
} from './InspectorPbrExtensionShared';

export const InspectorPbrTransmissionExtensions = memo(function InspectorPbrTransmissionExtensions({
  targetId,
  pbrState,
  mixedFields,
  embeddedTextures,
  deps,
  textureAssets,
  unlitDisabled,
  onUpdatePbr,
}: InspectorPbrExtensionGroupProps) {
  return (
    <>
      <ExtensionGroupCard
        title="Transmission"
        checked={pbrState.useTransmission}
        mixed={Boolean(mixedFields?.useTransmission)}
        disabled={unlitDisabled}
        onToggle={(checked) =>
          onUpdatePbr(
            checked
              ? { useTransmission: true, use2PathRender: true }
              : { useTransmission: false, useVolume: false, use2PathRender: false }
          )
        }
      >
          <PropertyRow
            label="Trans Factor"
            isModified={
              Boolean(mixedFields?.transmissionFactor) ||
              isNumberModified(pbrState.transmissionFactor, DEFAULT_PBR.transmissionFactor)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ transmissionFactor: DEFAULT_PBR.transmissionFactor })}
          >
            <SliderInput
              value={pbrState.transmissionFactor}
              mixed={Boolean(mixedFields?.transmissionFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-trans-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ transmissionFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Trans Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.transmissionTextureId}
              embeddedLabel={embeddedTextures?.transmissionTextureId}
              mixed={Boolean(mixedFields?.transmissionTextureId)}
              assets={textureAssets}
              placeholder="None (Transmission)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ transmissionTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>

      <ExtensionGroupCard
        title="Diffuse Transmission"
        checked={pbrState.useDiffuseTransmission}
        mixed={Boolean(mixedFields?.useDiffuseTransmission)}
        disabled={unlitDisabled}
        onToggle={(checked) => onUpdatePbr({ useDiffuseTransmission: checked })}
      >
          <PropertyRow
            label="Diff Factor"
            isModified={
              Boolean(mixedFields?.diffuseTransmissionFactor) ||
              isNumberModified(
                pbrState.diffuseTransmissionFactor,
                DEFAULT_PBR.diffuseTransmissionFactor
              )
            }
            resetDisabled={unlitDisabled}
            onReset={() =>
              onUpdatePbr({
                diffuseTransmissionFactor: DEFAULT_PBR.diffuseTransmissionFactor,
              })
            }
          >
            <SliderInput
              value={pbrState.diffuseTransmissionFactor}
              mixed={Boolean(mixedFields?.diffuseTransmissionFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-dtrans-fac-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ diffuseTransmissionFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Diff Color"
            isModified={
              Boolean(mixedFields?.diffuseTransmissionColorHex) ||
              isHexColorModified(
                pbrState.diffuseTransmissionColorHex,
                DEFAULT_PBR.diffuseTransmissionColorHex
              )
            }
            resetDisabled={unlitDisabled}
            onReset={() =>
              onUpdatePbr({
                diffuseTransmissionColorHex: DEFAULT_PBR.diffuseTransmissionColorHex,
              })
            }
          >
            <ColorInput
              value={pbrState.diffuseTransmissionColorHex}
              mixed={Boolean(mixedFields?.diffuseTransmissionColorHex)}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-dtrans-col-${targetId}`}
              onChange={(hex, mk) => onUpdatePbr({ diffuseTransmissionColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Diff Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.diffuseTransmissionTextureId}
              embeddedLabel={embeddedTextures?.diffuseTransmissionTextureId}
              mixed={Boolean(mixedFields?.diffuseTransmissionTextureId)}
              assets={textureAssets}
              placeholder="None (Diffuse Trans)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ diffuseTransmissionTextureId: assetId })}
            />
          </PropertyRow>
          <PropertyRow label="Diff Color Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.diffuseTransmissionColorTextureId}
              embeddedLabel={embeddedTextures?.diffuseTransmissionColorTextureId}
              mixed={Boolean(mixedFields?.diffuseTransmissionColorTextureId)}
              assets={textureAssets}
              placeholder="None (Diff Trans Color)"
              disabled={unlitDisabled}
              onChange={(assetId) =>
                onUpdatePbr({ diffuseTransmissionColorTextureId: assetId })
              }
            />
          </PropertyRow>
      </ExtensionGroupCard>

      <ExtensionGroupCard
        title="Volume"
        checked={pbrState.useVolume}
        mixed={Boolean(mixedFields?.useVolume)}
        disabled={unlitDisabled || (deps.volumeReason !== null && !pbrState.useVolume)}
        disabledReason={deps.volumeReason ?? undefined}
        onToggle={(checked) =>
          onUpdatePbr(
            checked
              ? {
                  useVolume: true,
                  use2PathRender: true,
                  thicknessFactor: pbrState.thicknessFactor <= 0 ? 1 : pbrState.thicknessFactor,
                  attenuationDistance:
                    pbrState.attenuationDistance > 100 ? 2 : pbrState.attenuationDistance,
                }
              : { useVolume: false }
          )
        }
      >
          <PropertyRow
            label="Thickness"
            isModified={
              Boolean(mixedFields?.thicknessFactor) ||
              isNumberModified(pbrState.thicknessFactor, DEFAULT_PBR.thicknessFactor)
            }
            resetDisabled={unlitDisabled || !pbrState.useTransmission}
            onReset={() => onUpdatePbr({ thicknessFactor: DEFAULT_PBR.thicknessFactor })}
          >
            <SliderInput
              value={pbrState.thicknessFactor}
              mixed={Boolean(mixedFields?.thicknessFactor)}
              min={0}
              max={5}
              hardMax={100}
              step={0.02}
              unit="m"
              disabled={unlitDisabled || !pbrState.useTransmission}
              mergeKeyPrefix={`mat-vol-thick-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ thicknessFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Atten Dist"
            isModified={
              Boolean(mixedFields?.attenuationDistance) ||
              isNumberModified(pbrState.attenuationDistance, DEFAULT_PBR.attenuationDistance)
            }
            resetDisabled={unlitDisabled || !pbrState.useTransmission}
            onReset={() => onUpdatePbr({ attenuationDistance: DEFAULT_PBR.attenuationDistance })}
          >
            <SliderInput
              value={pbrState.attenuationDistance}
              mixed={Boolean(mixedFields?.attenuationDistance)}
              min={0.01}
              max={10}
              hardMax={1000}
              step={0.05}
              unit="m"
              disabled={unlitDisabled || !pbrState.useTransmission}
              mergeKeyPrefix={`mat-vol-dist-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ attenuationDistance: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Atten Color"
            isModified={
              Boolean(mixedFields?.attenuationColorHex) ||
              isHexColorModified(pbrState.attenuationColorHex, DEFAULT_PBR.attenuationColorHex)
            }
            resetDisabled={unlitDisabled || !pbrState.useTransmission}
            onReset={() => onUpdatePbr({ attenuationColorHex: DEFAULT_PBR.attenuationColorHex })}
          >
            <ColorInput
              value={pbrState.attenuationColorHex}
              mixed={Boolean(mixedFields?.attenuationColorHex)}
              disabled={unlitDisabled || !pbrState.useTransmission}
              mergeKeyPrefix={`mat-vol-col-${targetId}`}
              onChange={(hex, mk) => onUpdatePbr({ attenuationColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Thickness Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.thicknessTextureId}
              embeddedLabel={embeddedTextures?.thicknessTextureId}
              mixed={Boolean(mixedFields?.thicknessTextureId)}
              assets={textureAssets}
              placeholder="None (Thickness)"
              disabled={unlitDisabled || !pbrState.useTransmission}
              onChange={(assetId) => onUpdatePbr({ thicknessTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>

      <div
        className={
          deps.dispersionReason === null && isNumberModified(pbrState.dispersion, 0)
            ? `${styles.extCard} ${styles.extCardActive} ${styles.extCardSolo}`
            : `${styles.extCard} ${styles.extCardSolo}`
        }
      >
        {deps.dispersionReason ? (
          <div className={styles.extCardHeader}>
            <span className={styles.extCardTitle}>Dispersion</span>
            <span className={styles.extCardReason}>{deps.dispersionReason}</span>
          </div>
        ) : (
          <PropertyRow
            label="Dispersion"
            isModified={
              Boolean(mixedFields?.dispersion) || isNumberModified(pbrState.dispersion, 0)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ dispersion: 0 })}
          >
            <SliderInput
              value={pbrState.dispersion}
              mixed={Boolean(mixedFields?.dispersion)}
              min={0}
              max={3}
              hardMax={20}
              step={0.02}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-disp-${targetId}`}
              ariaLabel="Dispersion"
              onChange={(val, mk) => onUpdatePbr({ dispersion: val }, mk)}
            />
          </PropertyRow>
        )}
      </div>
    </>
  );
});
