import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  countActivePbrExtensions,
  type PBRMaterialSnapshot,
} from '../../../../editor/core/LookDevTypes';
import { AssetSlot } from '../../../components/AssetSlot';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import type { MixedFieldMap } from '../multiSelectUtils';
import styles from '../InspectorPanel.module.css';

interface InspectorPbrExtensionsSectionProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  mixedFields?: MixedFieldMap<PBRMaterialSnapshot>;
  textureAssets: AssetEntry[];
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
}

export function InspectorPbrExtensionsSection({
  targetId,
  pbrState,
  mixedFields,
  textureAssets,
  isLocked,
  onUpdatePbr,
}: InspectorPbrExtensionsSectionProps) {
  const activeExtCount = countActivePbrExtensions(pbrState);
  const hasActiveExtensions = activeExtCount > 0;

  return (
    <CollapsibleSection
      title="PBR Extensions (KHR)"
      badge={
        hasActiveExtensions ? (
          <span className={styles.kindBadge}>{activeExtCount} active</span>
        ) : undefined
      }
      defaultOpen={true}
      storageKey="redgpu-editor-ui-pbr-khr-open"
      compact={true}
    >
      <PropertyRow label="Clearcoat">
        <ToggleInput
          checked={pbrState.useClearcoat}
          mixed={Boolean(mixedFields?.useClearcoat)}
          disabled={isLocked}
          label={pbrState.useClearcoat ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ useClearcoat: checked })}
        />
      </PropertyRow>
      {pbrState.useClearcoat ? (
        <>
          <PropertyRow label="Coat Factor">
            <SliderInput
              value={pbrState.clearcoatFactor}
              mixed={Boolean(mixedFields?.clearcoatFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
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
              disabled={isLocked}
              mergeKeyPrefix={`mat-cc-rough-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ clearcoatRoughnessFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Coat Normal">
            <SliderInput
              value={pbrState.clearcoatNormalScale}
              mixed={Boolean(mixedFields?.clearcoatNormalScale)}
              min={0}
              max={3}
              step={0.05}
              disabled={isLocked}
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
              disabled={isLocked}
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
              disabled={isLocked}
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
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ clearcoatNormalTextureId: assetId })}
            />
          </PropertyRow>
        </>
      ) : null}

      <PropertyRow label="Transmission">
        <ToggleInput
          checked={pbrState.useTransmission}
          mixed={Boolean(mixedFields?.useTransmission)}
          disabled={isLocked}
          label={pbrState.useTransmission ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ useTransmission: checked })}
        />
      </PropertyRow>
      {pbrState.useTransmission ? (
        <>
          <PropertyRow label="Trans Factor">
            <SliderInput
              value={pbrState.transmissionFactor}
              mixed={Boolean(mixedFields?.transmissionFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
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
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ transmissionTextureId: assetId })}
            />
          </PropertyRow>
        </>
      ) : null}

      <PropertyRow label="Volume">
        <ToggleInput
          checked={pbrState.useVolume}
          mixed={Boolean(mixedFields?.useVolume)}
          disabled={isLocked}
          label={pbrState.useVolume ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ useVolume: checked })}
        />
      </PropertyRow>
      {pbrState.useVolume ? (
        <>
          <PropertyRow label="Thickness">
            <SliderInput
              value={pbrState.thicknessFactor}
              mixed={Boolean(mixedFields?.thicknessFactor)}
              min={0}
              max={10}
              step={0.05}
              disabled={isLocked}
              mergeKeyPrefix={`mat-vol-thick-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ thicknessFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Atten Dist">
            <SliderInput
              value={pbrState.attenuationDistance}
              mixed={Boolean(mixedFields?.attenuationDistance)}
              min={0.01}
              max={100}
              step={0.1}
              disabled={isLocked}
              mergeKeyPrefix={`mat-vol-dist-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ attenuationDistance: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Atten Color">
            <ColorInput
              value={pbrState.attenuationColorHex}
              mixed={Boolean(mixedFields?.attenuationColorHex)}
              disabled={isLocked}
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
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ thicknessTextureId: assetId })}
            />
          </PropertyRow>
        </>
      ) : null}

      <PropertyRow label="Dispersion">
        <SliderInput
          value={pbrState.dispersion}
          mixed={Boolean(mixedFields?.dispersion)}
          min={0}
          max={10}
          step={0.05}
          disabled={isLocked}
          mergeKeyPrefix={`mat-disp-${targetId}`}
          ariaLabel="Dispersion"
          onChange={(val, mk) => onUpdatePbr({ dispersion: val }, mk)}
        />
      </PropertyRow>

      <PropertyRow label="Diffuse Trans">
        <ToggleInput
          checked={pbrState.useDiffuseTransmission}
          mixed={Boolean(mixedFields?.useDiffuseTransmission)}
          disabled={isLocked}
          label={pbrState.useDiffuseTransmission ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ useDiffuseTransmission: checked })}
        />
      </PropertyRow>
      {pbrState.useDiffuseTransmission ? (
        <>
          <PropertyRow label="Diff Factor">
            <SliderInput
              value={pbrState.diffuseTransmissionFactor}
              mixed={Boolean(mixedFields?.diffuseTransmissionFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mat-dtrans-fac-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ diffuseTransmissionFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Diff Color">
            <ColorInput
              value={pbrState.diffuseTransmissionColorHex}
              mixed={Boolean(mixedFields?.diffuseTransmissionColorHex)}
              disabled={isLocked}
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
              disabled={isLocked}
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
              disabled={isLocked}
              onChange={(assetId) =>
                onUpdatePbr({ diffuseTransmissionColorTextureId: assetId })
              }
            />
          </PropertyRow>
        </>
      ) : null}

      <PropertyRow label="Sheen">
        <ToggleInput
          checked={pbrState.useSheen}
          mixed={Boolean(mixedFields?.useSheen)}
          disabled={isLocked}
          label={pbrState.useSheen ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ useSheen: checked })}
        />
      </PropertyRow>
      {pbrState.useSheen ? (
        <>
          <PropertyRow label="Sheen Color">
            <ColorInput
              value={pbrState.sheenColorHex}
              mixed={Boolean(mixedFields?.sheenColorHex)}
              disabled={isLocked}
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
              disabled={isLocked}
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
              disabled={isLocked}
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
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ sheenRoughnessTextureId: assetId })}
            />
          </PropertyRow>
        </>
      ) : null}

      <PropertyRow label="Iridescence">
        <ToggleInput
          checked={pbrState.useIridescence}
          mixed={Boolean(mixedFields?.useIridescence)}
          disabled={isLocked}
          label={pbrState.useIridescence ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ useIridescence: checked })}
        />
      </PropertyRow>
      {pbrState.useIridescence ? (
        <>
          <PropertyRow label="Irid Factor">
            <SliderInput
              value={pbrState.iridescenceFactor}
              mixed={Boolean(mixedFields?.iridescenceFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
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
              step={0.02}
              disabled={isLocked}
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
              disabled={isLocked}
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
              disabled={isLocked}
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
              disabled={isLocked}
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
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ iridescenceThicknessTextureId: assetId })}
            />
          </PropertyRow>
        </>
      ) : null}

      <PropertyRow label="Specular">
        <ToggleInput
          checked={pbrState.useSpecular}
          mixed={Boolean(mixedFields?.useSpecular)}
          disabled={isLocked}
          label={pbrState.useSpecular ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ useSpecular: checked })}
        />
      </PropertyRow>
      {pbrState.useSpecular ? (
        <>
          <PropertyRow label="Spec Factor">
            <SliderInput
              value={pbrState.specularFactor}
              mixed={Boolean(mixedFields?.specularFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mat-spec-fac-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ specularFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Spec Color">
            <ColorInput
              value={pbrState.specularColorHex}
              mixed={Boolean(mixedFields?.specularColorHex)}
              disabled={isLocked}
              mergeKeyPrefix={`mat-spec-col-${targetId}`}
              onChange={(hex, mk) => onUpdatePbr({ specularColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Spec Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.specularTextureId}
              mixed={Boolean(mixedFields?.specularTextureId)}
              assets={textureAssets}
              placeholder="None (Specular)"
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ specularTextureId: assetId })}
            />
          </PropertyRow>
          <PropertyRow label="Spec Col Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.specularColorTextureId}
              mixed={Boolean(mixedFields?.specularColorTextureId)}
              assets={textureAssets}
              placeholder="None (Specular Color)"
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ specularColorTextureId: assetId })}
            />
          </PropertyRow>
        </>
      ) : null}

      <PropertyRow label="Anisotropy">
        <ToggleInput
          checked={pbrState.useAnisotropy}
          mixed={Boolean(mixedFields?.useAnisotropy)}
          disabled={isLocked}
          label={pbrState.useAnisotropy ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ useAnisotropy: checked })}
        />
      </PropertyRow>
      {pbrState.useAnisotropy ? (
        <>
          <PropertyRow label="Aniso Str">
            <SliderInput
              value={pbrState.anisotropyStrength}
              mixed={Boolean(mixedFields?.anisotropyStrength)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked}
              mergeKeyPrefix={`mat-aniso-str-${targetId}`}
              onChange={(val, mk) => onUpdatePbr({ anisotropyStrength: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Aniso Rot">
            <SliderInput
              value={pbrState.anisotropyRotation}
              mixed={Boolean(mixedFields?.anisotropyRotation)}
              min={-3.14}
              max={3.14}
              step={0.02}
              unit="rad"
              disabled={isLocked}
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
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ anisotropyTextureId: assetId })}
            />
          </PropertyRow>
        </>
      ) : null}
    </CollapsibleSection>
  );
}
