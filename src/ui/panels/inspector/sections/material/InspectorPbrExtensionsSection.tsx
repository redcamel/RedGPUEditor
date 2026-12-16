import { memo, useState } from 'react';
import { ASSET_KIND, type AssetEntry } from '../../../../../editor/core/AssetRegistry';
import {
  type EmbeddedPbrTextureLabels,
  type PBRMaterialSnapshot,
  type PbrSamplerChannel,
} from '../../../../../editor/core/LookDevTypes';
import { AssetSlot } from '../../../../components/inputs/AssetSlot';
import { ColorInput } from '../../../../components/inputs/ColorInput';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../../components/inputs/propertyResetUtils';
import { SliderInput } from '../../../../components/inputs/SliderInput';
import type { MixedFieldMap } from '../../multiSelectUtils';
import styles from './InspectorMaterial.module.css';
import {
  DEFAULT_PBR_EXT as DEFAULT_PBR,
  ExtensionGroupCard,
} from './InspectorPbrExtensionShared';
import { InspectorPbrMicrofacetExtensions } from './InspectorPbrMicrofacetExtensions';
import { InspectorPbrTransmissionExtensions } from './InspectorPbrTransmissionExtensions';
import type { PbrDependencyState } from './pbrDependencyRules';

interface InspectorPbrExtensionsSectionProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  mixedFields?: MixedFieldMap<PBRMaterialSnapshot>;
  embeddedTextures?: EmbeddedPbrTextureLabels;
  deps: PbrDependencyState;
  textureAssets: AssetEntry[];
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
}

export const InspectorPbrExtensionsSection = memo(function InspectorPbrExtensionsSection({
  targetId,
  pbrState,
  mixedFields,
  embeddedTextures,
  deps,
  textureAssets,
  isLocked,
  onUpdatePbr,
}: InspectorPbrExtensionsSectionProps) {
  const unlitDisabled = isLocked || deps.unlitReason !== null;
  const [expandedSamplerChannel, setExpandedSamplerChannel] = useState<PbrSamplerChannel | null>(
    null
  );
  const toggleSamplerChannel = (channel: PbrSamplerChannel) => {
    setExpandedSamplerChannel((prev) => (prev === channel ? null : channel));
  };

  return (
    <div className={styles.extCardList}>
      <ExtensionGroupCard
        title="Unlit"
        checked={pbrState.unlit}
        mixed={Boolean(mixedFields?.unlit)}
        disabled={isLocked}
        onToggle={(checked) => onUpdatePbr({ unlit: checked })}
      />
      {deps.unlitReason ? (
        <div className={styles.extInfoBanner} data-testid="pbr-unlit-ext-banner">
          Unlit is enabled — other KHR extensions are bypassed in the shader.
        </div>
      ) : null}
      <ExtensionGroupCard
        title="Clearcoat"
        checked={pbrState.useClearcoat}
        mixed={Boolean(mixedFields?.useClearcoat)}
        disabled={unlitDisabled}
        onToggle={(checked) => onUpdatePbr({ useClearcoat: checked })}
      >
          <PropertyRow
            label="Coat Factor"
            isModified={
              Boolean(mixedFields?.clearcoatFactor) ||
              isNumberModified(pbrState.clearcoatFactor, DEFAULT_PBR.clearcoatFactor)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ clearcoatFactor: DEFAULT_PBR.clearcoatFactor })}
          >
            <SliderInput
              value={pbrState.clearcoatFactor}
              mixed={Boolean(mixedFields?.clearcoatFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-cc-factor-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ clearcoatFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Coat Rough"
            isModified={
              Boolean(mixedFields?.clearcoatRoughnessFactor) ||
              isNumberModified(
                pbrState.clearcoatRoughnessFactor,
                DEFAULT_PBR.clearcoatRoughnessFactor
              )
            }
            resetDisabled={unlitDisabled}
            onReset={() =>
              onUpdatePbr({ clearcoatRoughnessFactor: DEFAULT_PBR.clearcoatRoughnessFactor })
            }
          >
            <SliderInput
              value={pbrState.clearcoatRoughnessFactor}
              mixed={Boolean(mixedFields?.clearcoatRoughnessFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-cc-rough-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ clearcoatRoughnessFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Coat Normal"
            isModified={
              Boolean(mixedFields?.clearcoatNormalScale) ||
              isNumberModified(pbrState.clearcoatNormalScale, 1)
            }
            resetDisabled={unlitDisabled || deps.coatNormalReason !== null}
            disabledReason={deps.coatNormalReason}
            onReset={() => onUpdatePbr({ clearcoatNormalScale: 1 })}
          >
            <SliderInput
              value={pbrState.clearcoatNormalScale}
              mixed={Boolean(mixedFields?.clearcoatNormalScale)}
              min={0}
              max={2}
              hardMax={10}
              step={0.02}
              disabled={unlitDisabled || deps.coatNormalReason !== null}
              mergeKeyPrefix={`mat-cc-nscale-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ clearcoatNormalScale: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Coat Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.clearcoatTextureId}
              embeddedLabel={embeddedTextures?.clearcoatTextureId}
              mixed={Boolean(mixedFields?.clearcoatTextureId)}
              assets={textureAssets}
              placeholder="None (Clearcoat)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ clearcoatTextureId: assetId })}
            />
          </PropertyRow>
          <PropertyRow label="Coat Rough Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.clearcoatRoughnessTextureId}
              embeddedLabel={embeddedTextures?.clearcoatRoughnessTextureId}
              mixed={Boolean(mixedFields?.clearcoatRoughnessTextureId)}
              assets={textureAssets}
              placeholder="None (Clearcoat Rough)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ clearcoatRoughnessTextureId: assetId })}
            />
          </PropertyRow>
          <PropertyRow label="Coat Norm Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.clearcoatNormalTextureId}
              embeddedLabel={embeddedTextures?.clearcoatNormalTextureId}
              mixed={Boolean(mixedFields?.clearcoatNormalTextureId)}
              assets={textureAssets}
              placeholder="None (Clearcoat Normal)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ clearcoatNormalTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>

      <InspectorPbrTransmissionExtensions
        targetId={targetId}
        pbrState={pbrState}
        mixedFields={mixedFields}
        embeddedTextures={embeddedTextures}
        deps={deps}
        textureAssets={textureAssets}
        unlitDisabled={unlitDisabled}
        expandedSamplerChannel={expandedSamplerChannel}
        toggleSamplerChannel={toggleSamplerChannel}
        onUpdatePbr={onUpdatePbr}
      />

      <ExtensionGroupCard
        title="Sheen"
        checked={pbrState.useSheen}
        mixed={Boolean(mixedFields?.useSheen)}
        disabled={unlitDisabled}
        onToggle={(checked) => onUpdatePbr({ useSheen: checked })}
      >
          <PropertyRow
            label="Sheen Color"
            isModified={
              Boolean(mixedFields?.sheenColorHex) ||
              isHexColorModified(pbrState.sheenColorHex, DEFAULT_PBR.sheenColorHex)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ sheenColorHex: DEFAULT_PBR.sheenColorHex })}
          >
            <ColorInput
              value={pbrState.sheenColorHex}
              mixed={Boolean(mixedFields?.sheenColorHex)}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-sheen-col-${targetId}`}
              onChange={(hex, mk) => onUpdatePbr({ sheenColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Sheen Rough"
            isModified={
              Boolean(mixedFields?.sheenRoughnessFactor) ||
              isNumberModified(pbrState.sheenRoughnessFactor, DEFAULT_PBR.sheenRoughnessFactor)
            }
            resetDisabled={unlitDisabled}
            onReset={() =>
              onUpdatePbr({ sheenRoughnessFactor: DEFAULT_PBR.sheenRoughnessFactor })
            }
          >
            <SliderInput
              value={pbrState.sheenRoughnessFactor}
              mixed={Boolean(mixedFields?.sheenRoughnessFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-sheen-rough-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ sheenRoughnessFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Sheen Col Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.sheenColorTextureId}
              embeddedLabel={embeddedTextures?.sheenColorTextureId}
              mixed={Boolean(mixedFields?.sheenColorTextureId)}
              assets={textureAssets}
              placeholder="None (Sheen Color)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ sheenColorTextureId: assetId })}
            />
          </PropertyRow>
          <PropertyRow label="Sheen Rgh Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.sheenRoughnessTextureId}
              embeddedLabel={embeddedTextures?.sheenRoughnessTextureId}
              mixed={Boolean(mixedFields?.sheenRoughnessTextureId)}
              assets={textureAssets}
              placeholder="None (Sheen Rough)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ sheenRoughnessTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>

      <ExtensionGroupCard
        title="Iridescence"
        checked={pbrState.useIridescence}
        mixed={Boolean(mixedFields?.useIridescence)}
        disabled={unlitDisabled}
        onToggle={(checked) => onUpdatePbr({ useIridescence: checked })}
      >
          <PropertyRow
            label="Irid Factor"
            isModified={
              Boolean(mixedFields?.iridescenceFactor) ||
              isNumberModified(pbrState.iridescenceFactor, DEFAULT_PBR.iridescenceFactor)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ iridescenceFactor: DEFAULT_PBR.iridescenceFactor })}
          >
            <SliderInput
              value={pbrState.iridescenceFactor}
              mixed={Boolean(mixedFields?.iridescenceFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-irid-fac-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ iridescenceFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Irid IOR"
            isModified={
              Boolean(mixedFields?.iridescenceIor) ||
              isNumberModified(pbrState.iridescenceIor, DEFAULT_PBR.iridescenceIor)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ iridescenceIor: DEFAULT_PBR.iridescenceIor })}
          >
            <SliderInput
              value={pbrState.iridescenceIor}
              mixed={Boolean(mixedFields?.iridescenceIor)}
              min={1}
              max={2.5}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-irid-ior-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ iridescenceIor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Thick Min"
            isModified={
              Boolean(mixedFields?.iridescenceThicknessMin) ||
              isNumberModified(
                pbrState.iridescenceThicknessMin,
                DEFAULT_PBR.iridescenceThicknessMin
              )
            }
            resetDisabled={unlitDisabled}
            onReset={() =>
              onUpdatePbr({
                iridescenceThicknessMin: DEFAULT_PBR.iridescenceThicknessMin,
                iridescenceThicknessMax: Math.max(
                  DEFAULT_PBR.iridescenceThicknessMin,
                  pbrState.iridescenceThicknessMax
                ),
              })
            }
          >
            <SliderInput
              value={pbrState.iridescenceThicknessMin}
              mixed={Boolean(mixedFields?.iridescenceThicknessMin)}
              min={0}
              max={1000}
              step={10}
              precision={0}
              unit="nm"
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-irid-tmin-${targetId}`}
              onChange={(val, mk) =>
                onUpdatePbr(
                  {
                    iridescenceThicknessMin: val,
                    iridescenceThicknessMax: Math.max(val, pbrState.iridescenceThicknessMax),
                  },
                  mk
                )
              }
            />
          </PropertyRow>
          <PropertyRow
            label="Thick Max"
            isModified={
              Boolean(mixedFields?.iridescenceThicknessMax) ||
              isNumberModified(
                pbrState.iridescenceThicknessMax,
                DEFAULT_PBR.iridescenceThicknessMax
              )
            }
            resetDisabled={unlitDisabled}
            onReset={() =>
              onUpdatePbr({
                iridescenceThicknessMax: Math.max(
                  pbrState.iridescenceThicknessMin,
                  DEFAULT_PBR.iridescenceThicknessMax
                ),
              })
            }
          >
            <SliderInput
              value={pbrState.iridescenceThicknessMax}
              mixed={Boolean(mixedFields?.iridescenceThicknessMax)}
              min={0}
              max={1200}
              step={10}
              precision={0}
              unit="nm"
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-irid-tmax-${targetId}`}
              onChange={(val, mk) =>
                onUpdatePbr(
                  { iridescenceThicknessMax: Math.max(pbrState.iridescenceThicknessMin, val) },
                  mk
                )
              }
            />
          </PropertyRow>
          <PropertyRow label="Irid Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.iridescenceTextureId}
              embeddedLabel={embeddedTextures?.iridescenceTextureId}
              mixed={Boolean(mixedFields?.iridescenceTextureId)}
              assets={textureAssets}
              placeholder="None (Iridescence)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ iridescenceTextureId: assetId })}
            />
          </PropertyRow>
          <PropertyRow label="Irid Thick Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.iridescenceThicknessTextureId}
              embeddedLabel={embeddedTextures?.iridescenceThicknessTextureId}
              mixed={Boolean(mixedFields?.iridescenceThicknessTextureId)}
              assets={textureAssets}
              placeholder="None (Irid Thickness)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ iridescenceThicknessTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>

      <InspectorPbrMicrofacetExtensions
        targetId={targetId}
        pbrState={pbrState}
        mixedFields={mixedFields}
        embeddedTextures={embeddedTextures}
        deps={deps}
        textureAssets={textureAssets}
        unlitDisabled={unlitDisabled}
        expandedSamplerChannel={expandedSamplerChannel}
        toggleSamplerChannel={toggleSamplerChannel}
        onUpdatePbr={onUpdatePbr}
      />
    </div>
  );
});
