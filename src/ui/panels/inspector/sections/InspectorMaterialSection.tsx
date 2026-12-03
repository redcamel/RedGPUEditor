import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import type { PBRMaterialSnapshot } from '../../../../editor/core/LookDevTypes';
import { AssetSlot } from '../../../components/AssetSlot';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { MaterialPreviewSphere } from '../../../components/MaterialPreviewSphere';
import { PropertyRow } from '../../../components/PropertyRow';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';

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
  return (
    <CollapsibleSection title="Material (PBR)" defaultOpen={true}>
      <MaterialPreviewSphere pbr={pbrState} />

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

      <CollapsibleSection title="PBR Extensions (KHR)" defaultOpen={false} compact={true}>
        <PropertyRow label="Clearcoat">
          <ToggleInput
            checked={pbrState.useClearcoat}
            disabled={isLocked}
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
          </>
        ) : null}

        <PropertyRow label="Transmission">
          <ToggleInput
            checked={pbrState.useTransmission}
            disabled={isLocked}
            onChange={(checked) => onUpdatePbr({ useTransmission: checked })}
          />
        </PropertyRow>
        {pbrState.useTransmission ? (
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
        ) : null}

        <PropertyRow label="Sheen">
          <ToggleInput
            checked={pbrState.useSheen}
            disabled={isLocked}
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
          </>
        ) : null}

        <PropertyRow label="Iridescence">
          <ToggleInput
            checked={pbrState.useIridescence}
            disabled={isLocked}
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
          </>
        ) : null}

        <PropertyRow label="Specular">
          <ToggleInput
            checked={pbrState.useSpecular}
            disabled={isLocked}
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
          </>
        ) : null}

        <PropertyRow label="Anisotropy">
          <ToggleInput
            checked={pbrState.useAnisotropy}
            disabled={isLocked}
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
          </>
        ) : null}
      </CollapsibleSection>
    </CollapsibleSection>
  );
}
