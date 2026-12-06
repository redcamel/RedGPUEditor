import { Share2, Unlink2 } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { ASSET_KIND, type AssetEntry } from '../../../../editor/core/AssetRegistry';
import {
  MATERIAL_TYPE,
  countActivePbrExtensions,
  normalizeMaterialType,
  type EmbeddedPbrTextureLabels,
  type MaterialType,
  type PBRMaterialSnapshot,
} from '../../../../editor/core/LookDevTypes';
import { PBR_PRESETS, buildPbrPresetPatch } from '../../../../editor/core/PbrPresets';
import {
  PREVIEW_BACKDROP,
  type PreviewBackdrop,
} from '../../../../editor/viewport/OffscreenPreviewRenderer';
import { AssetSlot } from '../../../components/AssetSlot';
import { EditorTooltip } from '../../../components/EditorTooltip';
import { MaterialPreviewSphere } from '../../../components/MaterialPreviewSphere';
import { PropertyRow } from '../../../components/PropertyRow';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import panelStyles from '../InspectorPanel.module.css';
import styles from './InspectorMaterial.module.css';
import type { MixedFieldMap } from '../multiSelectUtils';
import { InspectorMaterialBaseTab } from './InspectorMaterialBaseTab';
import { InspectorMaterialMapsTab } from './InspectorMaterialMapsTab';
import { InspectorNonPbrTabs } from './InspectorNonPbrTabs';
import { InspectorPbrExtensionsSection } from './InspectorPbrExtensionsSection';
import { resolvePbrDependencyState } from './pbrDependencyRules';
import { usePresetRevision } from '../../../hooks/usePresetRevision';
import { usePresetThumbnails } from '../../../hooks/usePresetThumbnails';

const MATERIAL_TYPE_OPTIONS: SelectOption[] = [
  { value: MATERIAL_TYPE.PBR, label: 'PBR (Physically Based)' },
  { value: MATERIAL_TYPE.PHONG, label: 'Phong (Classic Lighting)' },
  { value: MATERIAL_TYPE.COLOR, label: 'Color (Unlit Solid)' },
  { value: MATERIAL_TYPE.BITMAP, label: 'Bitmap (Unlit Texture)' },
];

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
  isStandaloneAsset?: boolean;
  embeddedTextures?: EmbeddedPbrTextureLabels;
  isLocked: boolean;
  onUpdatePbr: (patch: Partial<PBRMaterialSnapshot>, mergeKey?: string) => void;
  onAssignSharedMaterial?: (sharedMaterialId: string | null) => void;
  onSaveAsSharedMaterial?: () => void;
  onRenderPreview?: (pbr: PBRMaterialSnapshot) => Promise<string | null>;
  onRenderPresetPreview?: (
    pbr: PBRMaterialSnapshot,
    backdrop?: PreviewBackdrop
  ) => Promise<string | null>;
  previewBackdrop?: PreviewBackdrop;
  onChangePreviewBackdrop?: (mode: PreviewBackdrop) => void;
  previewRevision?: string | number;
}

export const InspectorMaterialSection = memo(function InspectorMaterialSection({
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
  isStandaloneAsset = false,
  embeddedTextures,
  isLocked,
  onUpdatePbr,
  onAssignSharedMaterial,
  onSaveAsSharedMaterial,
  onRenderPreview,
  onRenderPresetPreview,
  previewBackdrop = PREVIEW_BACKDROP.CHECKER,
  onChangePreviewBackdrop,
  previewRevision = 0,
}: InspectorMaterialSectionProps) {
  const [activeTab, setActiveTabState] = useState<MaterialTab>(() => loadSavedMaterialTab());
  const setActiveTab = useCallback((nextTab: MaterialTab) => {
    setActiveTabState(nextTab);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(MATERIAL_TAB_STORAGE_KEY, nextTab);
      } catch {
        // ignore storage access errors
      }
    }
  }, []);
  const handleJumpToExtensions = useCallback(() => {
    setActiveTab(MATERIAL_TAB.EXTENSIONS);
  }, [setActiveTab]);

  const presetRevision = usePresetRevision();
  const { thumbnails: presetThumbnails, ensureLoaded: ensurePresetThumbnails } =
    usePresetThumbnails(onRenderPresetPreview);

  const presetOptions = useMemo<SelectOption<string>[]>(
    () =>
      PBR_PRESETS.map((preset) => {
        const thumbUrl = presetThumbnails[preset.id];
        return {
          value: preset.id,
          label: preset.label,
          group: preset.group,
          icon: thumbUrl ? (
            <img
              src={thumbUrl}
              alt=""
              width={36}
              height={36}
              className={styles.presetThumb}
            />
          ) : (
            <span className={styles.presetThumbPlaceholder} aria-hidden="true" />
          ),
        };
      }),
    [presetThumbnails, presetRevision]
  );

  const handlePresetOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        ensurePresetThumbnails();
      }
    },
    [ensurePresetThumbnails]
  );

  const isShared =
    (allowSharedMaterial || isStandaloneAsset) && Boolean(sharedMaterialId) && !sharedMaterialMixed;
  const sharedMaterialName = isShared
    ? sharedMaterials.find((entry) => entry.id === sharedMaterialId)?.name
    : undefined;
  const resolvedMaterialTitle = sharedMaterialName || materialName?.trim() || undefined;
  const isTitleMixed = materialTitleMixed ?? sharedMaterialMixed;
  const deps = resolvePbrDependencyState(pbrState, { embeddedTextures });
  const activeMapCount = deps.activeMapCount;
  const activeExtCount = countActivePbrExtensions(pbrState);

  const sharedBadge = isShared ? (
    <span className={panelStyles.kindBadge} data-testid="shared-material-badge">
      Shared · {sharedMaterialUserCount}
    </span>
  ) : undefined;

  const sharedAction =
    !allowSharedMaterial || isStandaloneAsset ? undefined : isShared ? (
      <EditorTooltip content="Unlink from Shared Material (Make Unique)">
        <button
          type="button"
          className={panelStyles.sectionActionButton}
          data-testid="material-make-unique-btn"
          disabled={isLocked}
          onClick={() => onAssignSharedMaterial?.(null)}
        >
          <Unlink2 size={13} />
          <span>Make Unique</span>
        </button>
      </EditorTooltip>
    ) : (
      <EditorTooltip content="Promote to Shared Material Asset in Asset Browser">
        <button
          type="button"
          className={panelStyles.sectionActionButton}
          data-testid="material-save-shared-btn"
          disabled={isLocked}
          onClick={() => onSaveAsSharedMaterial?.()}
        >
          <Share2 size={13} />
          <span>Save as Shared</span>
        </button>
      </EditorTooltip>
    );

  return (
    <div className={styles.materialWorkspace} data-testid="inspector-material-workspace">
      <div className={styles.materialSummaryCard}>
        <MaterialPreviewSphere
          pbr={pbrState}
          mixedFields={mixedFields}
          materialMixed={isTitleMixed}
          materialTitle={resolvedMaterialTitle}
          badge={sharedBadge}
          actions={sharedAction}
          onExtensionTagClick={handleJumpToExtensions}
          renderPreview={onRenderPreview}
          previewBackdrop={previewBackdrop}
          onChangePreviewBackdrop={onChangePreviewBackdrop}
          previewRevision={`${targetId}:${previewRevision}`}
        />

        <div className={styles.materialSummaryRows}>
          {allowSharedMaterial && !isStandaloneAsset && onAssignSharedMaterial ? (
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

          <PropertyRow label="Type">
            <SelectInput
              value={normalizeMaterialType(pbrState.materialType)}
              ariaLabel="Material Type"
              title="Material Shader Type"
              disabled={isLocked}
              options={MATERIAL_TYPE_OPTIONS}
              dataTestId="material-type-select"
              onChange={(nextType) => {
                onUpdatePbr({ materialType: nextType as MaterialType });
              }}
            />
          </PropertyRow>

          {normalizeMaterialType(pbrState.materialType) === MATERIAL_TYPE.PBR ? (
            <PropertyRow label="Preset">
              <SelectInput
                value=""
                placeholder="Apply Preset..."
                ariaLabel="Material PBR Preset"
                title="Apply PBR Material Preset"
                disabled={isLocked}
                options={presetOptions}
                dataTestId="pbr-preset-select"
                onOpenChange={handlePresetOpenChange}
                onChange={(presetId) => {
                  const patch = buildPbrPresetPatch(presetId, {
                    embeddedTextures,
                    clearAllEmbedded: targetId === 'multi' && !allowSharedMaterial,
                  });
                  if (patch) {
                    onUpdatePbr(patch);
                  }
                }}
              />
            </PropertyRow>
          ) : null}
        </div>
      </div>

      {normalizeMaterialType(pbrState.materialType) !== MATERIAL_TYPE.PBR ? (
        <InspectorNonPbrTabs
          targetId={targetId}
          pbrState={pbrState}
          textureAssets={textureAssets}
          isLocked={isLocked}
          onUpdatePbr={onUpdatePbr}
        />
      ) : (
        <>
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
            <InspectorMaterialBaseTab
              targetId={targetId}
              pbrState={pbrState}
              mixedFields={mixedFields}
              deps={deps}
              isLocked={isLocked}
              onUpdatePbr={onUpdatePbr}
            />
          ) : null}

          {activeTab === MATERIAL_TAB.MAPS ? (
            <InspectorMaterialMapsTab
              targetId={targetId}
              pbrState={pbrState}
              mixedFields={mixedFields}
              embeddedTextures={embeddedTextures}
              deps={deps}
              textureAssets={textureAssets}
              isLocked={isLocked}
              onUpdatePbr={onUpdatePbr}
            />
          ) : null}

          {activeTab === MATERIAL_TAB.EXTENSIONS ? (
            <div className={styles.materialTabPanel} role="tabpanel">
              <InspectorPbrExtensionsSection
                targetId={targetId}
                pbrState={pbrState}
                mixedFields={mixedFields}
                embeddedTextures={embeddedTextures}
                deps={deps}
                textureAssets={textureAssets}
                isLocked={isLocked}
                onUpdatePbr={onUpdatePbr}
              />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
});
