import { memo } from 'react';
import { ASSET_KIND } from '../../../../../editor/core/AssetRegistry';
import { PBR_SAMPLER_CHANNEL } from '../../../../../editor/core/LookDevTypes';
import { AssetSlot } from '../../../../components/inputs/AssetSlot';
import { ColorInput } from '../../../../components/inputs/ColorInput';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../../components/inputs/propertyResetUtils';
import { SliderInput } from '../../../../components/inputs/SliderInput';
import styles from './InspectorMaterial.module.css';
import { ChannelSamplerButton, ChannelSamplerDrawer } from './ChannelSamplerControls';
import {
  DEFAULT_PBR_EXT as DEFAULT_PBR,
  ExtensionGroupCard,
  type InspectorPbrExtensionGroupProps,
} from './InspectorPbrExtensionShared';

export const InspectorPbrMicrofacetExtensions = memo(function InspectorPbrMicrofacetExtensions({
  targetId,
  pbrState,
  mixedFields,
  embeddedTextures,
  textureAssets,
  unlitDisabled,
  expandedSamplerChannel,
  toggleSamplerChannel,
  onUpdatePbr,
}: InspectorPbrExtensionGroupProps) {
  return (
    <>
      <ExtensionGroupCard
        title="Specular"
        checked={pbrState.useSpecular}
        mixed={Boolean(mixedFields?.useSpecular)}
        disabled={unlitDisabled}
        onToggle={(checked) => onUpdatePbr({ useSpecular: checked })}
      >
          <PropertyRow
            label="Spec Factor"
            isModified={
              Boolean(mixedFields?.specularFactor) ||
              isNumberModified(pbrState.specularFactor, DEFAULT_PBR.specularFactor)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ specularFactor: DEFAULT_PBR.specularFactor })}
          >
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
          <PropertyRow
            label="Spec Color"
            isModified={
              Boolean(mixedFields?.specularColorHex) ||
              isHexColorModified(pbrState.specularColorHex, DEFAULT_PBR.specularColorHex)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ specularColorHex: DEFAULT_PBR.specularColorHex })}
          >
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
                  embeddedLabel={embeddedTextures?.specularTextureId}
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
                  embeddedLabel={embeddedTextures?.specularColorTextureId}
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
          <PropertyRow
            label="Aniso Str"
            isModified={
              Boolean(mixedFields?.anisotropyStrength) ||
              isNumberModified(pbrState.anisotropyStrength, DEFAULT_PBR.anisotropyStrength)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ anisotropyStrength: DEFAULT_PBR.anisotropyStrength })}
          >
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
          <PropertyRow
            label="Aniso Rot"
            isModified={
              Boolean(mixedFields?.anisotropyRotation) ||
              isNumberModified(pbrState.anisotropyRotation, DEFAULT_PBR.anisotropyRotation)
            }
            resetDisabled={unlitDisabled}
            onReset={() => onUpdatePbr({ anisotropyRotation: DEFAULT_PBR.anisotropyRotation })}
          >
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
              embeddedLabel={embeddedTextures?.anisotropyTextureId}
              mixed={Boolean(mixedFields?.anisotropyTextureId)}
              assets={textureAssets}
              placeholder="None (Anisotropy)"
              disabled={unlitDisabled}
              onChange={(assetId) => onUpdatePbr({ anisotropyTextureId: assetId })}
            />
          </PropertyRow>
      </ExtensionGroupCard>
    </>
  );
});
