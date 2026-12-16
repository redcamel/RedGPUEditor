import { ICON_SIZE } from '../../iconSizes';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Import,
  LayoutGrid,
  List,
  PanelLeft,
} from 'lucide-react';
import { DropdownMenu, Slider } from 'radix-ui';
import type { PBRMaterialSnapshot } from '../../../editor/core/LookDevTypes';
import type { PreviewBackdrop } from '../../../editor/viewport/material/OffscreenPreviewRenderer';
import { FilterChip } from '../../components/inputs/FilterChip';
import { PanelSearchInput } from '../../components/inputs/PanelSearchInput';
import { AddMaterialPresetMenu } from './AddMaterialPresetMenu';
import {
  ASSET_CARD_SIZE_MAX,
  ASSET_CARD_SIZE_MIN,
  ASSET_LIST_ROW_HEIGHT_MAX,
  ASSET_LIST_ROW_HEIGHT_MIN,
  ASSET_LIST_ROW_HEIGHT_STEP,
  ASSET_SORT_BY,
  ASSET_SORT_DIR,
  ASSET_VIEW_MODE,
  MATERIAL_SUB_FILTER_ALL,
  MODEL_SUB_FILTER_ALL,
  getMaterialSubFilterDisplayLabel,
  getModelSubFilterDisplayLabel,
  type AssetBrowserPrefs,
  type AssetSortBy,
  type MaterialSubFilterGroups,
  type MaterialSubFilterKey,
  type ModelSubFilterGroups,
  type ModelSubFilterKey,
} from './assetBrowserUtils';
import styles from './AssetBrowserPanel.module.css';

export const ASSET_FILTER_MODE = Object.freeze({
  ALL: 'all',
  MODELS: 'models',
  TEXTURES: 'textures',
  HDR: 'hdr',
  MATERIALS: 'materials',
  UNUSED: 'unused',
} as const);

export type AssetFilterMode = (typeof ASSET_FILTER_MODE)[keyof typeof ASSET_FILTER_MODE];

interface SubFilterOption<K extends string> {
  key: K;
  label: string;
  count: number;
}

interface AssetSubFilterDropdownProps<K extends string> {
  active: boolean;
  triggerLabel: string;
  triggerTestId: string;
  menuTestId: string;
  itemTestIdPrefix: string;
  allKey: K;
  allLabel: string;
  totalCount: number;
  selectedKey: K;
  primaryOptions: SubFilterOption<K>[];
  secondaryOptions?: SubFilterOption<K>[];
  onSelect: (key: K) => void;
}

function AssetSubFilterDropdown<K extends string>({
  active,
  triggerLabel,
  triggerTestId,
  menuTestId,
  itemTestIdPrefix,
  allKey,
  allLabel,
  totalCount,
  selectedKey,
  primaryOptions,
  secondaryOptions,
  onSelect,
}: AssetSubFilterDropdownProps<K>) {
  const renderOption = (option: SubFilterOption<K>) => {
    const isSelected = active && selectedKey === option.key;
    return (
      <DropdownMenu.Item
        key={option.key}
        className={`${styles.modelMenuItem} ${isSelected ? styles.modelMenuItemActive : ''}`}
        data-testid={`${itemTestIdPrefix}-${option.key}`}
        onSelect={() => onSelect(option.key)}
      >
        <span className={styles.modelMenuItemLeft}>
          <span className={styles.modelMenuCheckSlot}>
            {isSelected ? <Check size={ICON_SIZE.XS} /> : null}
          </span>
          <span>{option.label}</span>
        </span>
        <span className={styles.modelMenuCount}>{option.count}</span>
      </DropdownMenu.Item>
    );
  };

  const isAllSelected = active && selectedKey === allKey;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <FilterChip active={active} tone="accent" dataTestId={triggerTestId}>
          <span className={styles.modelTriggerInner}>
            <span>{triggerLabel}</span>
            <ChevronDown size={ICON_SIZE.XS} />
          </span>
        </FilterChip>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={styles.modelMenuContent}
          sideOffset={4}
          align="start"
          data-testid={menuTestId}
        >
          <DropdownMenu.Item
            className={`${styles.modelMenuItem} ${isAllSelected ? styles.modelMenuItemActive : ''}`}
            data-testid={`${itemTestIdPrefix}-${allKey}`}
            onSelect={() => onSelect(allKey)}
          >
            <span className={styles.modelMenuItemLeft}>
              <span className={styles.modelMenuCheckSlot}>
                {isAllSelected ? <Check size={ICON_SIZE.XS} /> : null}
              </span>
              <span>{allLabel}</span>
            </span>
            <span className={styles.modelMenuCount}>{totalCount}</span>
          </DropdownMenu.Item>

          {primaryOptions.map(renderOption)}

          {secondaryOptions && secondaryOptions.length > 0 ? (
            <>
              <DropdownMenu.Separator className={styles.modelMenuSeparator} />
              {secondaryOptions.map(renderOption)}
            </>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export interface AssetBrowserToolbarProps {
  showFolderTree: boolean;
  totalCount: number;
  unusedCount: number;
  filterMode: AssetFilterMode;
  modelSubFilter: ModelSubFilterKey;
  modelSubFilterGroups: ModelSubFilterGroups;
  materialSubFilter: MaterialSubFilterKey;
  materialSubFilterGroups: MaterialSubFilterGroups;
  searchQuery: string;
  prefs: AssetBrowserPrefs;
  onToggleFolderTree: () => void;
  onClickImportFiles: () => void;
  onCreateMaterial: (
    name?: string,
    initialPbr?: PBRMaterialSnapshot,
    previewBackdrop?: PreviewBackdrop
  ) => void;
  onRenderPresetPreview: (
    pbr: PBRMaterialSnapshot,
    backdrop?: PreviewBackdrop
  ) => Promise<string | null>;
  onChangeFilterMode: (mode: AssetFilterMode) => void;
  onSelectModelSubFilter: (subFilter: ModelSubFilterKey) => void;
  onSelectMaterialSubFilter: (subFilter: MaterialSubFilterKey) => void;
  onChangeSearchQuery: (query: string) => void;
  onUpdatePrefs: (patch: Partial<AssetBrowserPrefs>) => void;
}

export function AssetBrowserToolbar({
  showFolderTree,
  totalCount,
  unusedCount,
  filterMode,
  modelSubFilter,
  modelSubFilterGroups,
  materialSubFilter,
  materialSubFilterGroups,
  searchQuery,
  prefs,
  onToggleFolderTree,
  onClickImportFiles,
  onCreateMaterial,
  onRenderPresetPreview,
  onChangeFilterMode,
  onSelectModelSubFilter,
  onSelectMaterialSubFilter,
  onChangeSearchQuery,
  onUpdatePrefs,
}: AssetBrowserToolbarProps) {
  const modelsTriggerLabel =
    filterMode === ASSET_FILTER_MODE.MODELS && modelSubFilter !== MODEL_SUB_FILTER_ALL
      ? `Models · ${getModelSubFilterDisplayLabel(modelSubFilter)}`
      : 'Models';

  const materialsTriggerLabel =
    filterMode === ASSET_FILTER_MODE.MATERIALS && materialSubFilter !== MATERIAL_SUB_FILTER_ALL
      ? `Materials · ${getMaterialSubFilterDisplayLabel(materialSubFilter)}`
      : 'Materials';

  return (
    <div className={styles.toolbar}>
      <button
        type="button"
        className={`${styles.iconToggleBtn} ${showFolderTree ? styles.iconToggleBtnActive : ''}`}
        title={showFolderTree ? 'Hide Folders' : 'Show Folders'}
        aria-label={showFolderTree ? 'Hide Folders' : 'Show Folders'}
        aria-pressed={showFolderTree}
        data-testid="asset-folder-toggle-btn"
        onClick={onToggleFolderTree}
      >
        <PanelLeft size={14} />
      </button>

      <button type="button" className={styles.actionButton} onClick={onClickImportFiles}>
        <Import size={14} />
        <span>Import</span>
      </button>

      <AddMaterialPresetMenu
        onCreateMaterial={onCreateMaterial}
        onRenderPresetPreview={onRenderPresetPreview}
      />

      <div className={styles.filterGroup}>
        <FilterChip
          active={filterMode === ASSET_FILTER_MODE.ALL}
          tone="accent"
          onClick={() => onChangeFilterMode(ASSET_FILTER_MODE.ALL)}
        >
          All ({totalCount})
        </FilterChip>

        <AssetSubFilterDropdown
          active={filterMode === ASSET_FILTER_MODE.MODELS}
          triggerLabel={modelsTriggerLabel}
          triggerTestId="asset-filter-models-btn"
          menuTestId="asset-model-subfilter-menu"
          itemTestIdPrefix="asset-model-subfilter"
          allKey={MODEL_SUB_FILTER_ALL}
          allLabel="All Models"
          totalCount={modelSubFilterGroups.totalCount}
          selectedKey={modelSubFilter}
          primaryOptions={modelSubFilterGroups.formatOptions}
          secondaryOptions={modelSubFilterGroups.badgeOptions}
          onSelect={onSelectModelSubFilter}
        />

        <AssetSubFilterDropdown
          active={filterMode === ASSET_FILTER_MODE.MATERIALS}
          triggerLabel={materialsTriggerLabel}
          triggerTestId="asset-filter-materials-btn"
          menuTestId="asset-material-subfilter-menu"
          itemTestIdPrefix="asset-material-subfilter"
          allKey={MATERIAL_SUB_FILTER_ALL}
          allLabel="All Materials"
          totalCount={materialSubFilterGroups.totalCount}
          selectedKey={materialSubFilter}
          primaryOptions={materialSubFilterGroups.typeOptions}
          onSelect={onSelectMaterialSubFilter}
        />

        <FilterChip
          active={filterMode === ASSET_FILTER_MODE.TEXTURES}
          tone="accent"
          onClick={() => onChangeFilterMode(ASSET_FILTER_MODE.TEXTURES)}
        >
          Textures
        </FilterChip>
        <FilterChip
          active={filterMode === ASSET_FILTER_MODE.HDR}
          tone="accent"
          onClick={() => onChangeFilterMode(ASSET_FILTER_MODE.HDR)}
        >
          HDR
        </FilterChip>
        <FilterChip
          active={filterMode === ASSET_FILTER_MODE.UNUSED}
          tone="accent"
          onClick={() => onChangeFilterMode(ASSET_FILTER_MODE.UNUSED)}
        >
          Unused ({unusedCount})
        </FilterChip>
      </div>

      <PanelSearchInput
        value={searchQuery}
        onChange={onChangeSearchQuery}
        placeholder="Search assets..."
        ariaLabel="Search assets"
        clearAriaLabel="Clear asset search"
        minWidth={140}
        maxWidth={240}
      />

      <div className={styles.toolbarSpacer} />

      <div className={styles.viewControls}>
        <select
          className={styles.sortSelect}
          aria-label="Sort assets by"
          data-testid="asset-sort-select"
          value={prefs.sortBy}
          onChange={(event) => {
            const nextSortBy = event.target.value as AssetSortBy;
            onUpdatePrefs({
              sortBy: nextSortBy,
              sortDir:
                nextSortBy === ASSET_SORT_BY.NAME ? ASSET_SORT_DIR.ASC : ASSET_SORT_DIR.DESC,
            });
          }}
        >
          <option value={ASSET_SORT_BY.NAME}>Name</option>
          <option value={ASSET_SORT_BY.RECENT}>Recent</option>
          <option value={ASSET_SORT_BY.SIZE}>Size</option>
          <option value={ASSET_SORT_BY.USAGE}>Usage</option>
        </select>

        <button
          type="button"
          className={styles.iconToggleBtn}
          title={prefs.sortDir === ASSET_SORT_DIR.ASC ? 'Sort Ascending' : 'Sort Descending'}
          aria-label={prefs.sortDir === ASSET_SORT_DIR.ASC ? 'Sort Ascending' : 'Sort Descending'}
          data-testid="asset-sort-dir-btn"
          onClick={() =>
            onUpdatePrefs({
              sortDir:
                prefs.sortDir === ASSET_SORT_DIR.ASC ? ASSET_SORT_DIR.DESC : ASSET_SORT_DIR.ASC,
            })
          }
        >
          {prefs.sortDir === ASSET_SORT_DIR.ASC ? <ArrowUp size={ICON_SIZE.SM} /> : <ArrowDown size={ICON_SIZE.SM} />}
        </button>

        {prefs.viewMode === ASSET_VIEW_MODE.GRID ? (
          <Slider.Root
            className={styles.zoomSliderRoot}
            min={ASSET_CARD_SIZE_MIN}
            max={ASSET_CARD_SIZE_MAX}
            step={8}
            value={[prefs.cardSize]}
            title={`Thumbnail size: ${prefs.cardSize}px (Ctrl+Wheel)`}
            aria-label="Thumbnail size"
            data-testid="asset-zoom-slider"
            onValueChange={(vals) => {
              const next = vals[0];
              if (typeof next === 'number' && Number.isFinite(next)) {
                onUpdatePrefs({ cardSize: next });
              }
            }}
          >
            <Slider.Track className={styles.zoomSliderTrack}>
              <Slider.Range className={styles.zoomSliderRange} />
            </Slider.Track>
            <Slider.Thumb className={styles.zoomSliderThumb} aria-label="Thumbnail size" />
          </Slider.Root>
        ) : (
          <Slider.Root
            className={styles.zoomSliderRoot}
            min={ASSET_LIST_ROW_HEIGHT_MIN}
            max={ASSET_LIST_ROW_HEIGHT_MAX}
            step={ASSET_LIST_ROW_HEIGHT_STEP}
            value={[prefs.listRowHeight]}
            title={`List row size: ${prefs.listRowHeight}px (Ctrl+Wheel)`}
            aria-label="List row size"
            data-testid="asset-zoom-slider"
            onValueChange={(vals) => {
              const next = vals[0];
              if (typeof next === 'number' && Number.isFinite(next)) {
                onUpdatePrefs({ listRowHeight: next });
              }
            }}
          >
            <Slider.Track className={styles.zoomSliderTrack}>
              <Slider.Range className={styles.zoomSliderRange} />
            </Slider.Track>
            <Slider.Thumb className={styles.zoomSliderThumb} aria-label="List row size" />
          </Slider.Root>
        )}

        <button
          type="button"
          className={`${styles.iconToggleBtn} ${prefs.viewMode === ASSET_VIEW_MODE.GRID ? styles.iconToggleBtnActive : ''}`}
          title="Grid View"
          aria-label="Grid View"
          aria-pressed={prefs.viewMode === ASSET_VIEW_MODE.GRID}
          data-testid="asset-view-grid-btn"
          onClick={() => onUpdatePrefs({ viewMode: ASSET_VIEW_MODE.GRID })}
        >
          <LayoutGrid size={ICON_SIZE.SM} />
        </button>

        <button
          type="button"
          className={`${styles.iconToggleBtn} ${prefs.viewMode === ASSET_VIEW_MODE.LIST ? styles.iconToggleBtnActive : ''}`}
          title="List View"
          aria-label="List View"
          aria-pressed={prefs.viewMode === ASSET_VIEW_MODE.LIST}
          data-testid="asset-view-list-btn"
          onClick={() => onUpdatePrefs({ viewMode: ASSET_VIEW_MODE.LIST })}
        >
          <List size={ICON_SIZE.SM} />
        </button>
      </div>
    </div>
  );
}
