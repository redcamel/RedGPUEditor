import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  countActivePbrExtensions,
  type PBRMaterialSnapshot,
} from '../../../../editor/core/LookDevTypes';
import { PBR_PRESETS, buildPbrPresetPatch } from '../../../../editor/core/PbrPresets';
import { AssetSlot } from '../../../components/AssetSlot';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { MaterialPreviewSphere } from '../../../components/MaterialPreviewSphere';
import { PropertyRow } from '../../../components/PropertyRow';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from '../InspectorPanel.module.css';

const PBR_PRESET_OPTIONS: SelectOption<string>[] = PBR_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
  group: preset.group,
}));

interface InspectorMaterialSectionProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  textureAssets: AssetEntry[];
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
}

export function InspectorMaterialSection({
  targetId,
  pbrState,
  textureAssets,
  isLocked,
  onUpdatePbr,
}: InspectorMaterialSectionProps) {
  const activeExtCount = countActivePbrExtensions(pbrState);
  const hasActiveExtensions = activeExtCount > 0;

  return (
    <CollapsibleSection title="Material (PBR)" defaultOpen={true}>
      <MaterialPreviewSphere pbr={pbrState} />

      <PropertyRow label="Preset">
        <SelectInput
          value=""
          placeholder="Apply Preset..."
          ariaLabel="Material PBR Preset"
          title="Apply PBR Material Preset"
          disabled={isLocked}
          options={PBR_PRESET_OPTIONS}
          dataTestId="pbr-preset-select"
          onChange={(presetId) => {
            const patch = buildPbrPresetPatch(presetId);
            if (patch) {
              onUpdatePbr(patch);
            }
          }}
        />
      </PropertyRow>

      <PropertyRow label="Base Color">
        <ColorInput
          value={pbrState.baseColorHex}
          disabled={isLocked}
          mergeKeyPrefix={`mat-base-${targetId}`}
          ariaLabel="Base Color"
          onChange={(hex, mk) => onUpdatePbr({ baseColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Opacity">
        <SliderInput
          value={pbrState.opacity}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`mat-opacity-${targetId}`}
          ariaLabel="Opacity"
          onChange={(val, mk) => onUpdatePbr({ opacity: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Metallic">
        <SliderInput
          value={pbrState.metallicFactor}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`mat-metallic-${targetId}`}
          ariaLabel="Metallic"
          onChange={(val, mk) => onUpdatePbr({ metallicFactor: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Roughness">
        <SliderInput
          value={pbrState.roughnessFactor}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`mat-roughness-${targetId}`}
          ariaLabel="Roughness"
          onChange={(val, mk) => onUpdatePbr({ roughnessFactor: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Emissive">
        <ColorInput
          value={pbrState.emissiveHex}
          disabled={isLocked}
          mergeKeyPrefix={`mat-emissive-${targetId}`}
          ariaLabel="Emissive Color"
          onChange={(hex, mk) => onUpdatePbr({ emissiveHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Emissive Str">
        <SliderInput
          value={pbrState.emissiveStrength}
          min={0}
          max={10}
          step={0.1}
          disabled={isLocked}
          mergeKeyPrefix={`mat-emissive-str-${targetId}`}
          ariaLabel="Emissive Strength"
          onChange={(val, mk) => onUpdatePbr({ emissiveStrength: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Normal Scale">
        <SliderInput
          value={pbrState.normalScale}
          min={0}
          max={2}
          step={0.05}
          disabled={isLocked}
          mergeKeyPrefix={`mat-normal-scale-${targetId}`}
          ariaLabel="Normal Scale"
          onChange={(val, mk) => onUpdatePbr({ normalScale: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="AO Strength">
        <SliderInput
          value={pbrState.occlusionStrength}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`mat-ao-str-${targetId}`}
          ariaLabel="Occlusion Strength"
          onChange={(val, mk) => onUpdatePbr({ occlusionStrength: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="IOR">
        <SliderInput
          value={pbrState.ior}
          min={1}
          max={2.5}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`mat-ior-${targetId}`}
          ariaLabel="Index of Refraction"
          onChange={(val, mk) => onUpdatePbr({ ior: val }, mk)}
        />
      </PropertyRow>

      <PropertyRow label="Double Sided">
        <ToggleInput
          checked={pbrState.doubleSided}
          disabled={isLocked}
          label={pbrState.doubleSided ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ doubleSided: checked })}
        />
      </PropertyRow>
      <PropertyRow label="Unlit">
        <ToggleInput
          checked={pbrState.unlit}
          disabled={isLocked}
          label={pbrState.unlit ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ unlit: checked })}
        />
      </PropertyRow>

      <CollapsibleSection title="Texture Maps" defaultOpen={true} compact={true}>
        <PropertyRow label="Base Color">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.baseColorTextureId}
            assets={textureAssets}
            placeholder="None (Drop Texture)"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ baseColorTextureId: assetId })}
          />
        </PropertyRow>
        <PropertyRow label="Normal">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.normalTextureId}
            assets={textureAssets}
            placeholder="None (Normal)"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ normalTextureId: assetId })}
          />
        </PropertyRow>
        <PropertyRow label="Metal / Rough">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.metallicRoughnessTextureId}
            assets={textureAssets}
            placeholder="None (ORM)"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ metallicRoughnessTextureId: assetId })}
          />
        </PropertyRow>
        <PropertyRow label="Occlusion">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.occlusionTextureId}
            assets={textureAssets}
            placeholder="None (AO)"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ occlusionTextureId: assetId })}
          />
        </PropertyRow>
        <PropertyRow label="Emissive">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.emissiveTextureId}
            assets={textureAssets}
            placeholder="None (Emissive)"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ emissiveTextureId: assetId })}
          />
        </PropertyRow>
      </CollapsibleSection>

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
                disabled={isLocked}
                mergeKeyPrefix={`mat-vol-col-${targetId}`}
                onChange={(hex, mk) => onUpdatePbr({ attenuationColorHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Thickness Map">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={pbrState.thicknessTextureId}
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
                disabled={isLocked}
                mergeKeyPrefix={`mat-dtrans-col-${targetId}`}
                onChange={(hex, mk) => onUpdatePbr({ diffuseTransmissionColorHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Diff Map">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={pbrState.diffuseTransmissionTextureId}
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
                disabled={isLocked}
                mergeKeyPrefix={`mat-sheen-col-${targetId}`}
                onChange={(hex, mk) => onUpdatePbr({ sheenColorHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Sheen Rough">
              <SliderInput
                value={pbrState.sheenRoughnessFactor}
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
                disabled={isLocked}
                mergeKeyPrefix={`mat-spec-col-${targetId}`}
                onChange={(hex, mk) => onUpdatePbr({ specularColorHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Spec Map">
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={pbrState.specularTextureId}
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
                assets={textureAssets}
                placeholder="None (Anisotropy)"
                disabled={isLocked}
                onChange={(assetId) => onUpdatePbr({ anisotropyTextureId: assetId })}
              />
            </PropertyRow>
          </>
        ) : null}
      </CollapsibleSection>
    </CollapsibleSection>
  );
}
