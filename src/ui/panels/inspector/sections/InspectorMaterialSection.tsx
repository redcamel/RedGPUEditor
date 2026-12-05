import { Share2, Unlink2 } from 'lucide-react';
import { useState } from 'react';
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
import type { MixedFieldMap } from '../multiSelectUtils';
import { InspectorPbrExtensionsSection } from './InspectorPbrExtensionsSection';

const PBR_PRESET_OPTIONS: SelectOption<string>[] = PBR_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
  group: preset.group,
}));

const MATERIAL_TAB = {
  BASE: 'base',
  MAPS: 'maps',
  EXTENSIONS: 'extensions',
} as const;

type MaterialTab = (typeof MATERIAL_TAB)[keyof typeof MATERIAL_TAB];

interface InspectorMaterialSectionProps {
  targetId: string;
  pbrState: PBRMaterialSnapshot;
  mixedFields?: MixedFieldMap<PBRMaterialSnapshot>;
  materialName?: string | null;
  materialTitleMixed?: boolean;
  textureAssets: AssetEntry[];
  sharedMaterials: AssetEntry[];
  sharedMaterialId: string | null;
  sharedMaterialMixed?: boolean;
  canClearSharedMaterial?: boolean;
  sharedMaterialUserCount?: number;
  allowSharedMaterial?: boolean;
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
  onAssignSharedMaterial: (sharedMaterialId: string | null) => void;
  onSaveAsSharedMaterial: () => void;
}

export function InspectorMaterialSection({
  targetId,
  pbrState,
  mixedFields,
  materialName,
  materialTitleMixed,
  textureAssets,
  sharedMaterials,
  sharedMaterialId,
  sharedMaterialMixed = false,
  canClearSharedMaterial = Boolean(sharedMaterialId),
  sharedMaterialUserCount = 0,
  allowSharedMaterial = true,
  isLocked,
  onUpdatePbr,
  onAssignSharedMaterial,
  onSaveAsSharedMaterial,
}: InspectorMaterialSectionProps) {
  const [activeTab, setActiveTab] = useState<MaterialTab>(MATERIAL_TAB.BASE);
  const isShared = allowSharedMaterial && Boolean(sharedMaterialId) && !sharedMaterialMixed;
  const sharedMaterialName = isShared
    ? sharedMaterials.find((entry) => entry.id === sharedMaterialId)?.name
    : undefined;
  const resolvedMaterialTitle = sharedMaterialName || materialName?.trim() || undefined;
  const isTitleMixed = materialTitleMixed ?? sharedMaterialMixed;
  const activeMapCount =
    (pbrState.baseColorTextureId ? 1 : 0) +
    (pbrState.normalTextureId ? 1 : 0) +
    (pbrState.metallicRoughnessTextureId ? 1 : 0) +
    (pbrState.occlusionTextureId ? 1 : 0) +
    (pbrState.emissiveTextureId ? 1 : 0);
  const activeExtCount = countActivePbrExtensions(pbrState);

  return (
    <CollapsibleSection
      title="Material (PBR)"
      defaultOpen={true}
      badge={
        isShared ? (
          <span className={styles.kindBadge} data-testid="shared-material-badge">
            Shared · {sharedMaterialUserCount}
          </span>
        ) : undefined
      }
      headerActions={
        !allowSharedMaterial ? undefined : isShared ? (
          <button
            type="button"
            className={styles.sectionActionButton}
            data-testid="material-make-unique-btn"
            title="Unlink from Shared Material (Make Unique)"
            disabled={isLocked}
            onClick={() => onAssignSharedMaterial(null)}
          >
            <Unlink2 size={13} />
            <span>Make Unique</span>
          </button>
        ) : (
          <button
            type="button"
            className={styles.sectionActionButton}
            data-testid="material-save-shared-btn"
            title="Promote to Shared Material Asset in Asset Browser"
            disabled={isLocked}
            onClick={onSaveAsSharedMaterial}
          >
            <Share2 size={13} />
            <span>Save as Shared</span>
          </button>
        )
      }
    >
      <MaterialPreviewSphere
        pbr={pbrState}
        mixedFields={mixedFields}
        materialMixed={isTitleMixed}
        materialTitle={resolvedMaterialTitle}
        onExtensionTagClick={() => setActiveTab(MATERIAL_TAB.EXTENSIONS)}
      />

      {allowSharedMaterial ? (
        <PropertyRow label="Shared Asset">
          <AssetSlot
            acceptKind={ASSET_KIND.MATERIAL}
            assetId={sharedMaterialId}
            mixed={sharedMaterialMixed}
            canClear={canClearSharedMaterial}
            assets={sharedMaterials}
            placeholder="Inline (Unique)"
            disabled={isLocked}
            onChange={onAssignSharedMaterial}
          />
        </PropertyRow>
      ) : null}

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

      <div className={styles.materialTabBar} role="tablist" aria-label="Material Property Groups">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === MATERIAL_TAB.BASE}
          data-testid="material-tab-base"
          className={`${styles.materialTab} ${
            activeTab === MATERIAL_TAB.BASE ? styles.materialTabActive : ''
          }`}
          onClick={() => setActiveTab(MATERIAL_TAB.BASE)}
        >
          <span>Base</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === MATERIAL_TAB.MAPS}
          data-testid="material-tab-maps"
          className={`${styles.materialTab} ${
            activeTab === MATERIAL_TAB.MAPS ? styles.materialTabActive : ''
          }`}
          onClick={() => setActiveTab(MATERIAL_TAB.MAPS)}
        >
          <span>Maps</span>
          {activeMapCount > 0 ? (
            <span className={`${styles.materialTabCount} ${styles.materialTabCountActive}`}>
              {activeMapCount}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === MATERIAL_TAB.EXTENSIONS}
          data-testid="material-tab-extensions"
          className={`${styles.materialTab} ${
            activeTab === MATERIAL_TAB.EXTENSIONS ? styles.materialTabActive : ''
          }`}
          onClick={() => setActiveTab(MATERIAL_TAB.EXTENSIONS)}
        >
          <span>Extensions</span>
          {activeExtCount > 0 ? (
            <span className={`${styles.materialTabCount} ${styles.materialTabCountActive}`}>
              {activeExtCount}
            </span>
          ) : null}
        </button>
      </div>

      {activeTab === MATERIAL_TAB.BASE ? (
        <div className={styles.materialTabPanel} role="tabpanel">
          <PropertyRow label="Base Color">
            <ColorInput
          value={pbrState.baseColorHex}
          mixed={Boolean(mixedFields?.baseColorHex)}
          disabled={isLocked}
          mergeKeyPrefix={`mat-base-${targetId}`}
          ariaLabel="Base Color"
          onChange={(hex, mk) => onUpdatePbr({ baseColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Opacity">
        <SliderInput
          value={pbrState.opacity}
          mixed={Boolean(mixedFields?.opacity)}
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
          mixed={Boolean(mixedFields?.metallicFactor)}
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
          mixed={Boolean(mixedFields?.roughnessFactor)}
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
          mixed={Boolean(mixedFields?.emissiveHex)}
          disabled={isLocked}
          mergeKeyPrefix={`mat-emissive-${targetId}`}
          ariaLabel="Emissive Color"
          onChange={(hex, mk) => onUpdatePbr({ emissiveHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Emissive Str">
        <SliderInput
          value={pbrState.emissiveStrength}
          mixed={Boolean(mixedFields?.emissiveStrength)}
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
          mixed={Boolean(mixedFields?.normalScale)}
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
          mixed={Boolean(mixedFields?.occlusionStrength)}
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
          mixed={Boolean(mixedFields?.ior)}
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
          mixed={Boolean(mixedFields?.doubleSided)}
          disabled={isLocked}
          label={pbrState.doubleSided ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ doubleSided: checked })}
        />
      </PropertyRow>
      <PropertyRow label="Unlit">
        <ToggleInput
          checked={pbrState.unlit}
          mixed={Boolean(mixedFields?.unlit)}
          disabled={isLocked}
          label={pbrState.unlit ? 'Enabled' : 'Disabled'}
          onChange={(checked) => onUpdatePbr({ unlit: checked })}
        />
      </PropertyRow>
        </div>
      ) : null}

      {activeTab === MATERIAL_TAB.MAPS ? (
        <div className={styles.materialTabPanel} role="tabpanel">
          <PropertyRow label="Base Color">
            <AssetSlot
              acceptKind={ASSET_KIND.TEXTURE}
              assetId={pbrState.baseColorTextureId}
              mixed={Boolean(mixedFields?.baseColorTextureId)}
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
              mixed={Boolean(mixedFields?.normalTextureId)}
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
              mixed={Boolean(mixedFields?.metallicRoughnessTextureId)}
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
              mixed={Boolean(mixedFields?.occlusionTextureId)}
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
              mixed={Boolean(mixedFields?.emissiveTextureId)}
              assets={textureAssets}
              placeholder="None (Emissive)"
              disabled={isLocked}
              onChange={(assetId) => onUpdatePbr({ emissiveTextureId: assetId })}
            />
          </PropertyRow>
        </div>
      ) : null}

      {activeTab === MATERIAL_TAB.EXTENSIONS ? (
        <div className={styles.materialTabPanel} role="tabpanel">
          <InspectorPbrExtensionsSection
            targetId={targetId}
            pbrState={pbrState}
            mixedFields={mixedFields}
            textureAssets={textureAssets}
            isLocked={isLocked}
            onUpdatePbr={onUpdatePbr}
          />
        </div>
      ) : null}
    </CollapsibleSection>
  );
}
