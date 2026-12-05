import { memo, useState, type ReactNode } from 'react';
import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  PBR_SAMPLER_CHANNEL,
  type PBRMaterialSnapshot,
  type PbrSamplerChannel,
} from '../../../../editor/core/LookDevTypes';
import { AssetSlot } from '../../../components/AssetSlot';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import type { MixedFieldMap } from '../multiSelectUtils';
import styles from '../InspectorPanel.module.css';
import { ChannelSamplerButton, ChannelSamplerDrawer } from './ChannelSamplerControls';
import type { PbrDependencyState } from './pbrDependencyRules';

interface ExtensionGroupCardProps {
  title: string;
  checked: boolean;
  mixed: boolean;
  disabled: boolean;
  disabledReason?: string;
  onToggle: (checked: boolean) => void;
  children?: ReactNode;
}

function ExtensionGroupCard({
  title,
  checked,
  mixed,
  disabled,
  disabledReason,
  onToggle,
  children,
}: ExtensionGroupCardProps) {
  return (
    <div className={checked ? `${styles.extCard} ${styles.extCardActive}` : styles.extCard}>
      <div className={styles.extCardHeader}>
        <div className={styles.extCardHeaderLead}>
          <ToggleInput
            checked={checked}
            mixed={mixed}
            disabled={disabled}
            ariaLabel={`Toggle ${title}`}
            onChange={onToggle}
          />
          <span className={styles.extCardTitle}>{title}</span>
        </div>
        {disabledReason ? <span className={styles.extCardReason}>{disabledReason}</span> : null}
      </div>
      {checked && children ? <div className={styles.extCardBody}>{children}</div> : null}
    </div>
  );
}

interface InspectorPbrExtensionsSectionProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  mixedFields?: MixedFieldMap<PBRMaterialSnapshot>;
  deps: PbrDependencyState;
  textureAssets: AssetEntry[];
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
}

export const InspectorPbrExtensionsSection = memo(function InspectorPbrExtensionsSection({
  targetId,
  pbrState,
  mixedFields,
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
          <PropertyRow label="Coat Factor">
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
          <PropertyRow label="Coat Rough">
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
              mixed={Boolean(mixedFields?.clearcoatNormalTextureId)}
              assets={textureAssets}
              placeholder="None (Clearcoat Normal)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ clearcoatNormalTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>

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
          <PropertyRow label="Trans Factor">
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
          <PropertyRow label="Diff Factor">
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
          <PropertyRow label="Diff Color">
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
          <PropertyRow label="Thickness">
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
          <PropertyRow label="Atten Dist">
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
          <PropertyRow label="Atten Color">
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

      <ExtensionGroupCard
        title="Sheen"
        checked={pbrState.useSheen}
        mixed={Boolean(mixedFields?.useSheen)}
        disabled={unlitDisabled}
        onToggle={(checked) => onUpdatePbr({ useSheen: checked })}
      >
          <PropertyRow label="Sheen Color">
            <ColorInput
              value={pbrState.sheenColorHex}
              mixed={Boolean(mixedFields?.sheenColorHex)}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-sheen-col-${targetId}`}
              onChange={(hex, mk) => onUpdatePbr({ sheenColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Sheen Rough">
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
          <PropertyRow label="Irid Factor">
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
          <PropertyRow label="Irid IOR">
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
          <PropertyRow label="Thick Min">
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
          <PropertyRow label="Thick Max">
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
              mixed={Boolean(mixedFields?.iridescenceThicknessTextureId)}
              assets={textureAssets}
              placeholder="None (Irid Thickness)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ iridescenceThicknessTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>

      <ExtensionGroupCard
        title="Specular"
        checked={pbrState.useSpecular}
        mixed={Boolean(mixedFields?.useSpecular)}
        disabled={unlitDisabled}
        onToggle={(checked) => onUpdatePbr({ useSpecular: checked })}
      >
          <PropertyRow label="Spec Factor">
            <SliderInput
              value={pbrState.specularFactor}
              mixed={Boolean(mixedFields?.specularFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-spec-fac-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ specularFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Spec Color">
            <ColorInput
              value={pbrState.specularColorHex}
              mixed={Boolean(mixedFields?.specularColorHex)}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-spec-col-${targetId}`}
              onChange={(hex, mk) => onUpdatePbr({ specularColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Spec Map">
            <div className={styles.mapSlotRow}>
              <div className={styles.mapSlotGrow}>
                <AssetSlot
                  acceptKind={ASSET_KIND.TEXTURE}
                  assetId={pbrState.specularTextureId}
                  mixed={Boolean(mixedFields?.specularTextureId)}
                  assets={textureAssets}
                  placeholder="None (Specular)"
                  disabled={unlitDisabled}
                  onChange={(assetId) => onUpdatePbr({ specularTextureId: assetId })}
                />
              </div>
              <ChannelSamplerButton
                channel={PBR_SAMPLER_CHANNEL.SPECULAR}
                label="Specular"
                isCustom={Boolean(pbrState.samplerOverrides?.[PBR_SAMPLER_CHANNEL.SPECULAR])}
                isOpen={expandedSamplerChannel === PBR_SAMPLER_CHANNEL.SPECULAR}
                disabled={unlitDisabled}
                onToggle={() => toggleSamplerChannel(PBR_SAMPLER_CHANNEL.SPECULAR)}
              />
            </div>
          </PropertyRow>
          {expandedSamplerChannel === PBR_SAMPLER_CHANNEL.SPECULAR ? (
            <ChannelSamplerDrawer
              channel={PBR_SAMPLER_CHANNEL.SPECULAR}
              label="Specular"
              pbrState={pbrState}
              disabled={unlitDisabled}
              onUpdatePbr={onUpdatePbr}
            />
          ) : null}
          <PropertyRow label="Spec Col Map">
            <div className={styles.mapSlotRow}>
              <div className={styles.mapSlotGrow}>
                <AssetSlot
                  acceptKind={ASSET_KIND.TEXTURE}
                  assetId={pbrState.specularColorTextureId}
                  mixed={Boolean(mixedFields?.specularColorTextureId)}
                  assets={textureAssets}
                  placeholder="None (Specular Color)"
                  disabled={unlitDisabled}
                  onChange={(assetId) => onUpdatePbr({ specularColorTextureId: assetId })}
                />
              </div>
              <ChannelSamplerButton
                channel={PBR_SAMPLER_CHANNEL.SPECULAR_COLOR}
                label="Specular Color"
                isCustom={Boolean(pbrState.samplerOverrides?.[PBR_SAMPLER_CHANNEL.SPECULAR_COLOR])}
                isOpen={expandedSamplerChannel === PBR_SAMPLER_CHANNEL.SPECULAR_COLOR}
                disabled={unlitDisabled}
                onToggle={() => toggleSamplerChannel(PBR_SAMPLER_CHANNEL.SPECULAR_COLOR)}
              />
            </div>
          </PropertyRow>
          {expandedSamplerChannel === PBR_SAMPLER_CHANNEL.SPECULAR_COLOR ? (
            <ChannelSamplerDrawer
              channel={PBR_SAMPLER_CHANNEL.SPECULAR_COLOR}
              label="Specular Color"
              pbrState={pbrState}
              disabled={unlitDisabled}
              onUpdatePbr={onUpdatePbr}
            />
          ) : null}
      </ExtensionGroupCard>

      <ExtensionGroupCard
        title="Anisotropy"
        checked={pbrState.useAnisotropy}
        mixed={Boolean(mixedFields?.useAnisotropy)}
        disabled={unlitDisabled}
        onToggle={(checked) => onUpdatePbr({ useAnisotropy: checked })}
      >
          <PropertyRow label="Aniso Str">
            <SliderInput
              value={pbrState.anisotropyStrength}
              mixed={Boolean(mixedFields?.anisotropyStrength)}
              min={0}
              max={1}
              step={0.01}
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-aniso-str-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ anisotropyStrength: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Aniso Rot">
            <SliderInput
              value={pbrState.anisotropyRotation}
              mixed={Boolean(mixedFields?.anisotropyRotation)}
              min={0}
              max={6.28}
              step={0.01}
              unit="rad"
              disabled={unlitDisabled}
              mergeKeyPrefix={`mat-aniso-rot-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ anisotropyRotation: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Aniso Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.anisotropyTextureId}
              mixed={Boolean(mixedFields?.anisotropyTextureId)}
              assets={textureAssets}
              placeholder="None (Anisotropy)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ anisotropyTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>
    </div>
  );
});
