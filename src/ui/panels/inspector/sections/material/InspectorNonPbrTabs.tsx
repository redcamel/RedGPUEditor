import { Code2 } from 'lucide-react';
import { ASSET_KIND, type AssetEntry } from '../../../../../editor/core/AssetRegistry';
import {
  MATERIAL_TYPE,
  isClearedTextureId,
  isExternalTextureAssetId,
  type EmbeddedPbrTextureLabels,
  type PBRMaterialSnapshot,
  type PBRTextureChannel,
} from '../../../../../editor/core/LookDevTypes';
import {
  SHADER_PRESET_ID,
  createDefaultCustomShaderSnapshot,
} from '../../../../../editor/core/ShaderTypes';
import { AssetSlot } from '../../../../components/inputs/AssetSlot';
import { ColorInput } from '../../../../components/inputs/ColorInput';
import { NumberScrubber } from '../../../../components/inputs/NumberScrubber';
import { PanelCard } from '../../../../components/inputs/PanelCard';
import { PropertyDivider } from '../../../../components/inputs/PropertyDivider';
import { PropertyRow } from '../../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../../components/inputs/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../../components/inputs/SelectInput';
import { SliderInput } from '../../../../components/inputs/SliderInput';
import { ToggleInput } from '../../../../components/inputs/ToggleInput';
import { InspectorTintCard } from '../InspectorTintCard';
import styles from './InspectorMaterial.module.css';

const ALPHA_BLEND_OPTIONS: SelectOption<string>[] = [
  { value: '0', label: 'Opaque' },
  { value: '1', label: 'Mask' },
  { value: '2', label: 'Blend' },
];

export interface InspectorNonPbrTabsProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  embeddedTextures?: EmbeddedPbrTextureLabels;
  textureAssets: AssetEntry[];
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
  onOpenShaderEditor?: () => void;
}

export function InspectorNonPbrTabs({
  targetId,
  pbrState,
  embeddedTextures,
  textureAssets,
  isLocked,
  onUpdatePbr,
  onOpenShaderEditor,
}: InspectorNonPbrTabsProps) {
  const matType = pbrState.materialType;

  const hasChannelTexture = (channel: PBRTextureChannel): boolean => {
    const id = pbrState[channel];
    if (isExternalTextureAssetId(id)) return true;
    if (isClearedTextureId(id)) return false;
    return Boolean(embeddedTextures?.[channel]);
  };

  const renderOpacity = () => (
    <>
      <PropertyRow
        label="Opacity"
        isModified={isNumberModified(pbrState.opacity, 1)}
        onReset={() => onUpdatePbr({ opacity: 1 })}
      >
        <SliderInput
          value={pbrState.opacity}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`pbr-opacity:${targetId}`}
          onChange={(v, mk) => onUpdatePbr({ opacity: v }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Alpha Mode">
        <SelectInput
          value={String(pbrState.alphaBlend)}
          ariaLabel="Alpha Mode"
          options={ALPHA_BLEND_OPTIONS}
          disabled={isLocked}
          onChange={(v) => onUpdatePbr({ alphaBlend: Number(v) })}
        />
      </PropertyRow>
    </>
  );

  const renderTintCard = () => (
    <InspectorTintCard
      storageKey="inspector-mat:tint"
      state={pbrState}
      isLocked={isLocked}
      mergePrefix={`mat-tint-${targetId}`}
      onChange={onUpdatePbr}
    />
  );

  const renderUvControls = () => (
    <>
      <PropertyRow
        label="UV Offset"
        isModified={
          isNumberModified(pbrState.textureOffsetU, 0) ||
          isNumberModified(pbrState.textureOffsetV, 0)
        }
        onReset={() => onUpdatePbr({ textureOffsetU: 0, textureOffsetV: 0 })}
      >
        <div className={styles.uvPairGrid}>
          <NumberScrubber
            label="U"
            value={pbrState.textureOffsetU}
            step={0.01}
            disabled={isLocked}
            onChange={(v) => onUpdatePbr({ textureOffsetU: v }, `pbr-uv-off-u:${targetId}`)}
          />
          <NumberScrubber
            label="V"
            value={pbrState.textureOffsetV}
            step={0.01}
            disabled={isLocked}
            onChange={(v) => onUpdatePbr({ textureOffsetV: v }, `pbr-uv-off-v:${targetId}`)}
          />
        </div>
      </PropertyRow>
      <PropertyRow
        label="UV Scale"
        isModified={
          isNumberModified(pbrState.textureScaleU, 1) ||
          isNumberModified(pbrState.textureScaleV, 1)
        }
        onReset={() => onUpdatePbr({ textureScaleU: 1, textureScaleV: 1 })}
      >
        <div className={styles.uvPairGrid}>
          <NumberScrubber
            label="U"
            value={pbrState.textureScaleU}
            step={0.05}
            disabled={isLocked}
            onChange={(v) => onUpdatePbr({ textureScaleU: v }, `pbr-uv-sc-u:${targetId}`)}
          />
          <NumberScrubber
            label="V"
            value={pbrState.textureScaleV}
            step={0.05}
            disabled={isLocked}
            onChange={(v) => onUpdatePbr({ textureScaleV: v }, `pbr-uv-sc-v:${targetId}`)}
          />
        </div>
      </PropertyRow>
    </>
  );

  if (matType === MATERIAL_TYPE.SHADER) {
    const shader =
      pbrState.customShader ?? createDefaultCustomShaderSnapshot(SHADER_PRESET_ID.PLASMA_WAVE, true);
    return (
      <div className={styles.materialTabPanel} role="tabpanel">
        <PanelCard title="Custom WGSL Shader" storageKey="inspector-mat-shader">
          <PropertyRow label="Shader Label">
            <span className={styles.shaderReadonlyValue}>{shader.label || 'Custom WGSL'}</span>
          </PropertyRow>
          <PropertyRow label="Uniforms">
            <span className={styles.shaderReadonlyValue}>{shader.uniforms.length} bound</span>
          </PropertyRow>
          <PropertyRow label="Transparent">
            <ToggleInput
              checked={shader.transparent}
              disabled={isLocked}
              ariaLabel="Shader Material Transparent"
              onChange={(transparent) =>
                onUpdatePbr({
                  customShader: {
                    ...shader,
                    enabled: true,
                    transparent,
                  },
                })
              }
            />
          </PropertyRow>
          {onOpenShaderEditor ? (
            <button
              type="button"
              className={styles.shaderEditBtn}
              data-testid="inspector-edit-shader-btn"
              disabled={isLocked}
              onClick={onOpenShaderEditor}
            >
              <Code2 size={14} />
              <span>Edit in Shader Studio</span>
            </button>
          ) : null}
        </PanelCard>
      </div>
    );
  }

  if (matType === MATERIAL_TYPE.COLOR) {
    return (
      <div className={styles.materialTabPanel} role="tabpanel">
        <PanelCard title="Color Material (Unlit)" storageKey="inspector-mat-color">
          <PropertyRow
            label="Color"
            isModified={isHexColorModified(pbrState.baseColorHex, '#f59e0b')}
            onReset={() => onUpdatePbr({ baseColorHex: '#f59e0b' })}
          >
            <ColorInput
              value={pbrState.baseColorHex}
              disabled={isLocked}
              mergeKeyPrefix={`pbr-base-color:${targetId}`}
              onChange={(hex, mk) => onUpdatePbr({ baseColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyDivider />
          {renderOpacity()}
        </PanelCard>
        {renderTintCard()}
      </div>
    );
  }

  if (matType === MATERIAL_TYPE.BITMAP) {
    return (
      <div className={styles.materialTabPanel} role="tabpanel">
        <PanelCard title="Bitmap Material (Unlit)" storageKey="inspector-mat-bitmap">
          <PropertyRow label="Diffuse Map">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.baseColorTextureId}
              embeddedLabel={embeddedTextures?.baseColorTextureId}
              assets={textureAssets}
              placeholder="None (Select Texture)"
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ baseColorTextureId: assetId })}
            />
          </PropertyRow>
          <PropertyDivider />
          {renderUvControls()}
          <PropertyDivider />
          {renderOpacity()}
        </PanelCard>
        {renderTintCard()}
      </div>
    );
  }

  // Phong Material
  const hasDiffuseMap = hasChannelTexture('baseColorTextureId');
  const hasNormalMap = hasChannelTexture('normalTextureId');
  const hasEmissiveMap = hasChannelTexture('emissiveTextureId');
  const phongColorReason = hasDiffuseMap
    ? 'Overridden by Diffuse Map (clear Diffuse Map to use Color)'
    : null;
  const phongEmissiveStrengthReason =
    !isHexColorModified(pbrState.emissiveHex, '#000000') && !hasEmissiveMap
      ? 'Requires Emissive Color or Map'
      : null;

  return (
    <div className={styles.materialTabPanel} role="tabpanel">
      <PanelCard title="Phong Surface" storageKey="inspector-mat-phong-surface">
        <PropertyRow
          label="Color"
          isModified={isHexColorModified(pbrState.baseColorHex, '#60a5fa')}
          resetDisabled={isLocked || phongColorReason !== null}
          disabledReason={phongColorReason}
          onReset={() => onUpdatePbr({ baseColorHex: '#60a5fa' })}
        >
          <ColorInput
            value={pbrState.baseColorHex}
            disabled={isLocked || phongColorReason !== null}
            mergeKeyPrefix={`pbr-base-color:${targetId}`}
            onChange={(hex, mk) => onUpdatePbr({ baseColorHex: hex }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Shininess"
          isModified={isNumberModified(pbrState.shininess, 32)}
          onReset={() => onUpdatePbr({ shininess: 32 })}
        >
          <SliderInput
            value={pbrState.shininess}
            min={1}
            max={256}
            step={1}
            precision={0}
            disabled={isLocked}
            mergeKeyPrefix={`phong-shininess:${targetId}`}
            onChange={(v, mk) => onUpdatePbr({ shininess: v }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Specular Color"
          isModified={isHexColorModified(pbrState.specularColorHex, '#ffffff')}
          onReset={() => onUpdatePbr({ specularColorHex: '#ffffff' })}
        >
          <ColorInput
            value={pbrState.specularColorHex}
            disabled={isLocked}
            mergeKeyPrefix={`pbr-spec-color:${targetId}`}
            onChange={(hex, mk) => onUpdatePbr({ specularColorHex: hex }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Specular Str."
          isModified={isNumberModified(pbrState.specularFactor, 1)}
          onReset={() => onUpdatePbr({ specularFactor: 1 })}
        >
          <SliderInput
            value={pbrState.specularFactor}
            min={0}
            max={4}
            step={0.05}
            disabled={isLocked}
            mergeKeyPrefix={`pbr-spec-factor:${targetId}`}
            onChange={(v, mk) => onUpdatePbr({ specularFactor: v }, mk)}
          />
        </PropertyRow>
        <PropertyDivider />
        <PropertyRow
          label="Emissive"
          isModified={isHexColorModified(pbrState.emissiveHex, '#000000')}
          onReset={() => onUpdatePbr({ emissiveHex: '#000000' })}
        >
          <ColorInput
            value={pbrState.emissiveHex}
            disabled={isLocked}
            mergeKeyPrefix={`pbr-emissive:${targetId}`}
            onChange={(hex, mk) => onUpdatePbr({ emissiveHex: hex }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Emissive Str."
          isModified={isNumberModified(pbrState.emissiveStrength, 1)}
          resetDisabled={isLocked || phongEmissiveStrengthReason !== null}
          disabledReason={phongEmissiveStrengthReason}
          onReset={() => onUpdatePbr({ emissiveStrength: 1 })}
        >
          <SliderInput
            value={pbrState.emissiveStrength}
            min={0}
            max={10}
            step={0.05}
            disabled={isLocked || phongEmissiveStrengthReason !== null}
            mergeKeyPrefix={`pbr-emissive-str:${targetId}`}
            onChange={(v, mk) => onUpdatePbr({ emissiveStrength: v }, mk)}
          />
        </PropertyRow>
        <PropertyDivider />
        {renderOpacity()}
      </PanelCard>
      {renderTintCard()}

      <PanelCard title="Phong Maps & UV" storageKey="inspector-mat-phong-maps">
        <PropertyRow label="Diffuse Map">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.baseColorTextureId}
            embeddedLabel={embeddedTextures?.baseColorTextureId}
            assets={textureAssets}
            placeholder="None"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ baseColorTextureId: assetId })}
          />
        </PropertyRow>
        <PropertyRow label="Normal Map">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.normalTextureId}
            embeddedLabel={embeddedTextures?.normalTextureId}
            assets={textureAssets}
            placeholder="None"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ normalTextureId: assetId })}
          />
        </PropertyRow>
        {hasNormalMap ? (
          <PropertyRow
            label="Normal Scale"
            isModified={isNumberModified(pbrState.normalScale, 1)}
            onReset={() => onUpdatePbr({ normalScale: 1 })}
          >
            <SliderInput
              value={pbrState.normalScale}
              min={0}
              max={4}
              step={0.05}
              disabled={isLocked}
              mergeKeyPrefix={`pbr-normal-scale:${targetId}`}
              onChange={(v, mk) => onUpdatePbr({ normalScale: v }, mk)}
            />
          </PropertyRow>
        ) : null}
        <PropertyRow label="Specular Map">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.specularTextureId}
            embeddedLabel={embeddedTextures?.specularTextureId}
            assets={textureAssets}
            placeholder="None"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ specularTextureId: assetId })}
          />
        </PropertyRow>
        <PropertyRow label="Emissive Map">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.emissiveTextureId}
            embeddedLabel={embeddedTextures?.emissiveTextureId}
            assets={textureAssets}
            placeholder="None"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ emissiveTextureId: assetId })}
          />
        </PropertyRow>
        <PropertyRow label="AO Map">
          <AssetSlot
            acceptKind={ASSET_KIND.TEXTURE}
            assetId={pbrState.occlusionTextureId}
            embeddedLabel={embeddedTextures?.occlusionTextureId}
            assets={textureAssets}
            placeholder="None"
            disabled={isLocked}
            onChange={(assetId) => onUpdatePbr({ occlusionTextureId: assetId })}
          />
        </PropertyRow>
        {renderUvControls()}
      </PanelCard>
    </div>
  );
}
