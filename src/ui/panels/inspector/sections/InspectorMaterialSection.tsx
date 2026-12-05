import { Share2, Unlink2 } from 'lucide-react';
import { useState } from 'react';
import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  countActivePbrExtensions,
  createDefaultPBRMaterialSnapshot,
  TINT_BLEND_MODE_KEYS,
  type PBRMaterialSnapshot,
  type TintBlendModeKey,
} from '../../../../editor/core/LookDevTypes';
import { PBR_PRESETS, buildPbrPresetPatch } from '../../../../editor/core/PbrPresets';
import { AssetSlot } from '../../../components/AssetSlot';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { MaterialPreviewSphere } from '../../../components/MaterialPreviewSphere';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PropertyRow } from '../../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from '../InspectorPanel.module.css';
import type { MixedFieldMap } from '../multiSelectUtils';
import { InspectorPbrExtensionsSection } from './InspectorPbrExtensionsSection';
import { resolvePbrDependencyState } from './pbrDependencyRules';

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

const MATERIAL_TAB_STORAGE_KEY = 'redgpu-editor-ui-material-tab';

function loadSavedMaterialTab(): MaterialTab {
  if (typeof localStorage === 'undefined') return MATERIAL_TAB.BASE;
  try {
    const saved = localStorage.getItem(MATERIAL_TAB_STORAGE_KEY);
    if (
      saved === MATERIAL_TAB.BASE ||
      saved === MATERIAL_TAB.MAPS ||
      saved === MATERIAL_TAB.EXTENSIONS
    ) {
      return saved;
    }
  } catch {
    // ignore storage access errors
  }
  return MATERIAL_TAB.BASE;
}

const DEFAULT_PBR = Object.freeze(createDefaultPBRMaterialSnapshot('#ffffff'));

const ALPHA_BLEND_OPTIONS: SelectOption<string>[] = [
  { value: '0', label: 'Opaque' },
  { value: '1', label: 'Mask (CutOff)' },
  { value: '2', label: 'Blend' },
];

function formatTintBlendLabel(key: TintBlendModeKey): string {
  return key
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

const TINT_BLEND_OPTIONS: SelectOption<TintBlendModeKey>[] = TINT_BLEND_MODE_KEYS.map((key) => ({
  value: key,
  label: formatTintBlendLabel(key),
}));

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
  hasEmbeddedTextures?: boolean;
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
  onAssignSharedMaterial: (sharedMaterialId: string | null) => void;
  onSaveAsSharedMaterial: () => void;
  onRenderPreview?: (pbr: PBRMaterialSnapshot) => Promise<string | null>;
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
  hasEmbeddedTextures = false,
  isLocked,
  onUpdatePbr,
  onAssignSharedMaterial,
  onSaveAsSharedMaterial,
  onRenderPreview,
}: InspectorMaterialSectionProps) {
  const [activeTab, setActiveTabState] = useState<MaterialTab>(() => loadSavedMaterialTab());
  const setActiveTab = (nextTab: MaterialTab) => {
    setActiveTabState(nextTab);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(MATERIAL_TAB_STORAGE_KEY, nextTab);
      } catch {
        // ignore storage access errors
      }
    }
  };
  const isShared = allowSharedMaterial && Boolean(sharedMaterialId) && !sharedMaterialMixed;
  const sharedMaterialName = isShared
    ? sharedMaterials.find((entry) => entry.id === sharedMaterialId)?.name
    : undefined;
  const resolvedMaterialTitle = sharedMaterialName || materialName?.trim() || undefined;
  const isTitleMixed = materialTitleMixed ?? sharedMaterialMixed;
  const deps = resolvePbrDependencyState(pbrState, { hasEmbeddedTextures });
  const activeMapCount = deps.activeMapCount;
  const activeExtCount = countActivePbrExtensions(pbrState);
  const auto2PassReason = deps.auto2PassReason;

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
        renderPreview={onRenderPreview}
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
          <PropertyRow
            label="Base Color"
            isModified={
              Boolean(mixedFields?.baseColorHex) ||
              isHexColorModified(pbrState.baseColorHex, DEFAULT_PBR.baseColorHex)
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ baseColorHex: DEFAULT_PBR.baseColorHex })}
          >
            <ColorInput
              value={pbrState.baseColorHex}
              mixed={Boolean(mixedFields?.baseColorHex)}
              disabled={isLocked}
              mergeKeyPrefix={`mat-base-${targetId}`}
              ariaLabel="Base Color"
              onChange={(hex, mk) => onUpdatePbr({ baseColorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Opacity"
            isModified={
              Boolean(mixedFields?.opacity) ||
              isNumberModified(pbrState.opacity, DEFAULT_PBR.opacity)
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ opacity: DEFAULT_PBR.opacity })}
          >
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
          <PropertyRow
            label="Metallic"
            isModified={
              Boolean(mixedFields?.metallicFactor) ||
              isNumberModified(pbrState.metallicFactor, DEFAULT_PBR.metallicFactor)
            }
            resetDisabled={isLocked || deps.unlitReason !== null}
            disabledReason={deps.unlitReason}
            onReset={() => onUpdatePbr({ metallicFactor: DEFAULT_PBR.metallicFactor })}
          >
            <SliderInput
              value={pbrState.metallicFactor}
              mixed={Boolean(mixedFields?.metallicFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked || deps.unlitReason !== null}
              mergeKeyPrefix={`mat-metallic-${targetId}`}
              ariaLabel="Metallic"
              onChange={(val, mk) => onUpdatePbr({ metallicFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Roughness"
            isModified={
              Boolean(mixedFields?.roughnessFactor) ||
              isNumberModified(pbrState.roughnessFactor, DEFAULT_PBR.roughnessFactor)
            }
            resetDisabled={isLocked || deps.unlitReason !== null}
            disabledReason={deps.unlitReason}
            onReset={() => onUpdatePbr({ roughnessFactor: DEFAULT_PBR.roughnessFactor })}
          >
            <SliderInput
              value={pbrState.roughnessFactor}
              mixed={Boolean(mixedFields?.roughnessFactor)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked || deps.unlitReason !== null}
              mergeKeyPrefix={`mat-roughness-${targetId}`}
              ariaLabel="Roughness"
              onChange={(val, mk) => onUpdatePbr({ roughnessFactor: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="IOR"
            isModified={
              Boolean(mixedFields?.ior) || isNumberModified(pbrState.ior, DEFAULT_PBR.ior)
            }
            resetDisabled={isLocked || deps.unlitReason !== null}
            disabledReason={deps.unlitReason}
            onReset={() => onUpdatePbr({ ior: DEFAULT_PBR.ior })}
          >
            <SliderInput
              value={pbrState.ior}
              mixed={Boolean(mixedFields?.ior)}
              min={1}
              max={2.5}
              step={0.01}
              disabled={isLocked || deps.unlitReason !== null}
              mergeKeyPrefix={`mat-ior-${targetId}`}
              ariaLabel="Index of Refraction"
              onChange={(val, mk) => onUpdatePbr({ ior: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Emissive"
            isModified={
              Boolean(mixedFields?.emissiveHex) ||
              isHexColorModified(pbrState.emissiveHex, DEFAULT_PBR.emissiveHex)
            }
            resetDisabled={isLocked || deps.unlitReason !== null}
            disabledReason={deps.unlitReason}
            onReset={() => onUpdatePbr({ emissiveHex: DEFAULT_PBR.emissiveHex })}
          >
            <ColorInput
              value={pbrState.emissiveHex}
              mixed={Boolean(mixedFields?.emissiveHex)}
              disabled={isLocked || deps.unlitReason !== null}
              mergeKeyPrefix={`mat-emissive-${targetId}`}
              ariaLabel="Emissive Color"
              onChange={(hex, mk) => onUpdatePbr({ emissiveHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Emissive Str"
            isModified={
              Boolean(mixedFields?.emissiveStrength) ||
              isNumberModified(pbrState.emissiveStrength, DEFAULT_PBR.emissiveStrength)
            }
            resetDisabled={isLocked || deps.emissiveStrengthReason !== null}
            disabledReason={deps.emissiveStrengthReason}
            onReset={() => onUpdatePbr({ emissiveStrength: DEFAULT_PBR.emissiveStrength })}
          >
            <SliderInput
              value={pbrState.emissiveStrength}
              mixed={Boolean(mixedFields?.emissiveStrength)}
              min={0}
              max={10}
              step={0.1}
              disabled={isLocked || deps.emissiveStrengthReason !== null}
              mergeKeyPrefix={`mat-emissive-str-${targetId}`}
              ariaLabel="Emissive Strength"
              onChange={(val, mk) => onUpdatePbr({ emissiveStrength: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Normal Scale"
            isModified={
              Boolean(mixedFields?.normalScale) ||
              isNumberModified(pbrState.normalScale, DEFAULT_PBR.normalScale)
            }
            resetDisabled={isLocked || deps.normalScaleReason !== null}
            disabledReason={deps.normalScaleReason}
            onReset={() => onUpdatePbr({ normalScale: DEFAULT_PBR.normalScale })}
          >
            <SliderInput
              value={pbrState.normalScale}
              mixed={Boolean(mixedFields?.normalScale)}
              min={0}
              max={2}
              step={0.05}
              disabled={isLocked || deps.normalScaleReason !== null}
              mergeKeyPrefix={`mat-normal-scale-${targetId}`}
              ariaLabel="Normal Scale"
              onChange={(val, mk) => onUpdatePbr({ normalScale: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="AO Strength"
            isModified={
              Boolean(mixedFields?.occlusionStrength) ||
              isNumberModified(pbrState.occlusionStrength, DEFAULT_PBR.occlusionStrength)
            }
            resetDisabled={isLocked || deps.aoStrengthReason !== null}
            disabledReason={deps.aoStrengthReason}
            onReset={() => onUpdatePbr({ occlusionStrength: DEFAULT_PBR.occlusionStrength })}
          >
            <SliderInput
              value={pbrState.occlusionStrength}
              mixed={Boolean(mixedFields?.occlusionStrength)}
              min={0}
              max={1}
              step={0.01}
              disabled={isLocked || deps.aoStrengthReason !== null}
              mergeKeyPrefix={`mat-ao-str-${targetId}`}
              ariaLabel="Occlusion Strength"
              onChange={(val, mk) => onUpdatePbr({ occlusionStrength: val }, mk)}
            />
          </PropertyRow>

          <PropertyRow
            label="Double Sided"
            isModified={
              Boolean(mixedFields?.doubleSided) ||
              pbrState.doubleSided !== DEFAULT_PBR.doubleSided
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ doubleSided: DEFAULT_PBR.doubleSided })}
          >
            <ToggleInput
              checked={pbrState.doubleSided}
              mixed={Boolean(mixedFields?.doubleSided)}
              disabled={isLocked}
              label={pbrState.doubleSided ? 'Enabled' : 'Disabled'}
              onChange={(checked) => onUpdatePbr({ doubleSided: checked })}
            />
          </PropertyRow>
          <PropertyRow
            label="Unlit"
            isModified={
              Boolean(mixedFields?.unlit) || pbrState.unlit !== DEFAULT_PBR.unlit
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ unlit: DEFAULT_PBR.unlit })}
          >
            <ToggleInput
              checked={pbrState.unlit}
              mixed={Boolean(mixedFields?.unlit)}
              disabled={isLocked}
              label={pbrState.unlit ? 'Enabled' : 'Disabled'}
              onChange={(checked) => onUpdatePbr({ unlit: checked })}
            />
          </PropertyRow>

          <div className={styles.extCard}>
            <div className={styles.extCardHeader}>
              <span className={styles.extCardTitle}>Alpha &amp; Shading</span>
            </div>
            <div className={styles.extCardBody}>
              <PropertyRow
                label="Alpha Mode"
                isModified={
                  Boolean(mixedFields?.alphaBlend) ||
                  pbrState.alphaBlend !== DEFAULT_PBR.alphaBlend
                }
                resetDisabled={isLocked}
                onReset={() =>
                  onUpdatePbr({
                    alphaBlend: DEFAULT_PBR.alphaBlend,
                    useCutOff: DEFAULT_PBR.useCutOff,
                  })
                }
              >
                <SelectInput
                  value={String(pbrState.alphaBlend)}
                  mixed={Boolean(mixedFields?.alphaBlend)}
                  options={ALPHA_BLEND_OPTIONS}
                  disabled={isLocked}
                  ariaLabel="Alpha Blend Mode"
                  onChange={(val) => {
                    const nextBlend = Number(val);
                    onUpdatePbr({
                      alphaBlend: nextBlend,
                      useCutOff: nextBlend === 1 ? true : nextBlend === 0 ? false : pbrState.useCutOff,
                    });
                  }}
                />
              </PropertyRow>
              {pbrState.alphaBlend === 2 ? (
                <PropertyRow
                  label="Use CutOff"
                  isModified={
                    Boolean(mixedFields?.useCutOff) ||
                    pbrState.useCutOff !== DEFAULT_PBR.useCutOff
                  }
                  resetDisabled={isLocked}
                  onReset={() => onUpdatePbr({ useCutOff: DEFAULT_PBR.useCutOff })}
                >
                  <ToggleInput
                    checked={pbrState.useCutOff}
                    mixed={Boolean(mixedFields?.useCutOff)}
                    disabled={isLocked}
                    label={pbrState.useCutOff ? 'Enabled' : 'Disabled'}
                    onChange={(checked) => onUpdatePbr({ useCutOff: checked })}
                  />
                </PropertyRow>
              ) : null}
              {pbrState.alphaBlend === 1 || pbrState.useCutOff ? (
                <PropertyRow
                  label="CutOff"
                  isModified={
                    Boolean(mixedFields?.cutOff) ||
                    isNumberModified(pbrState.cutOff, DEFAULT_PBR.cutOff)
                  }
                  resetDisabled={isLocked}
                  onReset={() => onUpdatePbr({ cutOff: DEFAULT_PBR.cutOff })}
                >
                  <SliderInput
                    value={pbrState.cutOff}
                    mixed={Boolean(mixedFields?.cutOff)}
                    min={0}
                    max={1}
                    step={0.01}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-cutoff-${targetId}`}
                    ariaLabel="Alpha CutOff Threshold"
                    onChange={(val, mk) => onUpdatePbr({ cutOff: val }, mk)}
                  />
                </PropertyRow>
              ) : null}
              <PropertyRow
                label="2-Pass Render"
                isModified={
                  Boolean(mixedFields?.use2PathRender) ||
                  pbrState.use2PathRender !== DEFAULT_PBR.use2PathRender ||
                  auto2PassReason !== null
                }
                resetDisabled={isLocked || auto2PassReason !== null}
                onReset={() => onUpdatePbr({ use2PathRender: DEFAULT_PBR.use2PathRender })}
              >
                <ToggleInput
                  checked={pbrState.use2PathRender || auto2PassReason !== null}
                  mixed={Boolean(mixedFields?.use2PathRender)}
                  disabled={isLocked || auto2PassReason !== null}
                  label={
                    auto2PassReason ?? (pbrState.use2PathRender ? 'Enabled' : 'Disabled')
                  }
                  onChange={(checked) => onUpdatePbr({ use2PathRender: checked })}
                />
              </PropertyRow>
              <PropertyRow
                label="Vertex Color"
                isModified={
                  Boolean(mixedFields?.useVertexColor) ||
                  pbrState.useVertexColor !== DEFAULT_PBR.useVertexColor
                }
                resetDisabled={isLocked}
                onReset={() => onUpdatePbr({ useVertexColor: DEFAULT_PBR.useVertexColor })}
              >
                <ToggleInput
                  checked={pbrState.useVertexColor}
                  mixed={Boolean(mixedFields?.useVertexColor)}
                  disabled={isLocked}
                  label={pbrState.useVertexColor ? 'Enabled' : 'Disabled'}
                  onChange={(checked) => onUpdatePbr({ useVertexColor: checked })}
                />
              </PropertyRow>
            </div>
          </div>

          <div
            className={
              pbrState.useTint ? `${styles.extCard} ${styles.extCardActive}` : styles.extCard
            }
          >
            <div className={styles.extCardHeader}>
              <span className={styles.extCardTitle}>Tint</span>
              <div className={styles.extCardHeaderRight}>
                {deps.unlitReason ? (
                  <span className={styles.extCardReason}>{deps.unlitReason}</span>
                ) : null}
                <ToggleInput
                  checked={pbrState.useTint}
                  mixed={Boolean(mixedFields?.useTint)}
                  disabled={isLocked || deps.unlitReason !== null}
                  ariaLabel="Toggle Material Tint"
                  onChange={(checked) => onUpdatePbr({ useTint: checked })}
                />
              </div>
            </div>
            {pbrState.useTint ? (
              <div className={styles.extCardBody}>
                <PropertyRow
                  label="Tint Color"
                  isModified={
                    Boolean(mixedFields?.tintHex) ||
                    isHexColorModified(pbrState.tintHex, DEFAULT_PBR.tintHex)
                  }
                  resetDisabled={isLocked}
                  onReset={() => onUpdatePbr({ tintHex: DEFAULT_PBR.tintHex })}
                >
                  <ColorInput
                    value={pbrState.tintHex}
                    mixed={Boolean(mixedFields?.tintHex)}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-tint-col-${targetId}`}
                    ariaLabel="Tint Color"
                    onChange={(hex, mk) => onUpdatePbr({ tintHex: hex }, mk)}
                  />
                </PropertyRow>
                <PropertyRow
                  label="Tint Alpha"
                  isModified={
                    Boolean(mixedFields?.tintAlpha) ||
                    isNumberModified(pbrState.tintAlpha, DEFAULT_PBR.tintAlpha)
                  }
                  resetDisabled={isLocked}
                  onReset={() => onUpdatePbr({ tintAlpha: DEFAULT_PBR.tintAlpha })}
                >
                  <SliderInput
                    value={pbrState.tintAlpha}
                    mixed={Boolean(mixedFields?.tintAlpha)}
                    min={0}
                    max={1}
                    step={0.01}
                    disabled={isLocked}
                    mergeKeyPrefix={`mat-tint-alpha-${targetId}`}
                    ariaLabel="Tint Alpha"
                    onChange={(val, mk) => onUpdatePbr({ tintAlpha: val }, mk)}
                  />
                </PropertyRow>
                <PropertyRow
                  label="Blend Mode"
                  isModified={
                    Boolean(mixedFields?.tintBlendMode) ||
                    pbrState.tintBlendMode !== DEFAULT_PBR.tintBlendMode
                  }
                  resetDisabled={isLocked}
                  onReset={() => onUpdatePbr({ tintBlendMode: DEFAULT_PBR.tintBlendMode })}
                >
                  <SelectInput
                    value={pbrState.tintBlendMode}
                    mixed={Boolean(mixedFields?.tintBlendMode)}
                    options={TINT_BLEND_OPTIONS}
                    disabled={isLocked}
                    ariaLabel="Tint Blend Mode"
                    onChange={(tintBlendMode) => onUpdatePbr({ tintBlendMode })}
                  />
                </PropertyRow>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {activeTab === MATERIAL_TAB.MAPS ? (
        <div className={styles.materialTabPanel} role="tabpanel">
          <div
            className={
              isNumberModified(pbrState.textureOffsetU, DEFAULT_PBR.textureOffsetU) ||
              isNumberModified(pbrState.textureOffsetV, DEFAULT_PBR.textureOffsetV) ||
              isNumberModified(pbrState.textureScaleU, DEFAULT_PBR.textureScaleU) ||
              isNumberModified(pbrState.textureScaleV, DEFAULT_PBR.textureScaleV)
                ? `${styles.extCard} ${styles.extCardActive}`
                : styles.extCard
            }
          >
            <div className={styles.extCardHeader}>
              <span className={styles.extCardTitle}>UV Transform</span>
              {deps.uvTransformHint ? (
                <span className={styles.extCardReason}>{deps.uvTransformHint}</span>
              ) : null}
            </div>
            <div className={styles.extCardBody}>
              <PropertyRow
                label="UV Offset"
                isModified={
                  Boolean(mixedFields?.textureOffsetU || mixedFields?.textureOffsetV) ||
                  isNumberModified(pbrState.textureOffsetU, DEFAULT_PBR.textureOffsetU) ||
                  isNumberModified(pbrState.textureOffsetV, DEFAULT_PBR.textureOffsetV)
                }
                resetDisabled={isLocked}
                onReset={() =>
                  onUpdatePbr({
                    textureOffsetU: DEFAULT_PBR.textureOffsetU,
                    textureOffsetV: DEFAULT_PBR.textureOffsetV,
                  })
                }
              >
                <div className={styles.uvPairGrid}>
                  <NumberScrubber
                    label="U"
                    value={pbrState.textureOffsetU}
                    mixed={Boolean(mixedFields?.textureOffsetU)}
                    step={0.05}
                    accentColor="var(--ed-axis-x)"
                    disabled={isLocked}
                    onChange={(val, mk) =>
                      onUpdatePbr(
                        { textureOffsetU: val },
                        mk ? `mat-uv-off-u-${targetId}-${mk}` : undefined
                      )
                    }
                  />
                  <NumberScrubber
                    label="V"
                    value={pbrState.textureOffsetV}
                    mixed={Boolean(mixedFields?.textureOffsetV)}
                    step={0.05}
                    accentColor="var(--ed-axis-y)"
                    disabled={isLocked}
                    onChange={(val, mk) =>
                      onUpdatePbr(
                        { textureOffsetV: val },
                        mk ? `mat-uv-off-v-${targetId}-${mk}` : undefined
                      )
                    }
                  />
                </div>
              </PropertyRow>
              <PropertyRow
                label="UV Scale"
                isModified={
                  Boolean(mixedFields?.textureScaleU || mixedFields?.textureScaleV) ||
                  isNumberModified(pbrState.textureScaleU, DEFAULT_PBR.textureScaleU) ||
                  isNumberModified(pbrState.textureScaleV, DEFAULT_PBR.textureScaleV)
                }
                resetDisabled={isLocked}
                onReset={() =>
                  onUpdatePbr({
                    textureScaleU: DEFAULT_PBR.textureScaleU,
                    textureScaleV: DEFAULT_PBR.textureScaleV,
                  })
                }
              >
                <div className={styles.uvPairGrid}>
                  <NumberScrubber
                    label="U"
                    value={pbrState.textureScaleU}
                    mixed={Boolean(mixedFields?.textureScaleU)}
                    step={0.1}
                    accentColor="var(--ed-axis-x)"
                    disabled={isLocked}
                    onChange={(val, mk) =>
                      onUpdatePbr(
                        { textureScaleU: val },
                        mk ? `mat-uv-scl-u-${targetId}-${mk}` : undefined
                      )
                    }
                  />
                  <NumberScrubber
                    label="V"
                    value={pbrState.textureScaleV}
                    mixed={Boolean(mixedFields?.textureScaleV)}
                    step={0.1}
                    accentColor="var(--ed-axis-y)"
                    disabled={isLocked}
                    onChange={(val, mk) =>
                      onUpdatePbr(
                        { textureScaleV: val },
                        mk ? `mat-uv-scl-v-${targetId}-${mk}` : undefined
                      )
                    }
                  />
                </div>
              </PropertyRow>
            </div>
          </div>

          <PropertyRow
            label="Base Color"
            isModified={
              Boolean(mixedFields?.baseColorTextureId) || pbrState.baseColorTextureId !== null
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ baseColorTextureId: null })}
          >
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
          <PropertyRow
            label="Normal"
            isModified={
              Boolean(mixedFields?.normalTextureId) || pbrState.normalTextureId !== null
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ normalTextureId: null })}
          >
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
          <PropertyRow
            label="Metal / Rough"
            isModified={
              Boolean(mixedFields?.metallicRoughnessTextureId) ||
              pbrState.metallicRoughnessTextureId !== null
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ metallicRoughnessTextureId: null })}
          >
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
          <PropertyRow
            label="Occlusion"
            isModified={
              Boolean(mixedFields?.occlusionTextureId) || pbrState.occlusionTextureId !== null
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ occlusionTextureId: null })}
          >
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
          <PropertyRow
            label="Emissive"
            isModified={
              Boolean(mixedFields?.emissiveTextureId) || pbrState.emissiveTextureId !== null
            }
            resetDisabled={isLocked}
            onReset={() => onUpdatePbr({ emissiveTextureId: null })}
          >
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
            deps={deps}
            textureAssets={textureAssets}
            isLocked={isLocked}
            onUpdatePbr={onUpdatePbr}
          />
        </div>
      ) : null}
    </CollapsibleSection>
  );
}
