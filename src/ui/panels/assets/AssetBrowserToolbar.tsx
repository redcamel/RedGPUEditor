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
import { DropdownMenu } from 'radix-ui';
import type { PBRMaterialSnapshot } from '../../../editor/core/LookDevTypes';
import type { PreviewBackdrop } from '../../../editor/viewport/OffscreenPreviewRenderer';
import { FilterChip } from '../../components/FilterChip';
import { PanelSearchInput } from '../../components/PanelSearchInput';
import { AddMaterialPresetMenu } from './AddMaterialPresetMenu';
import {
  ASSET_CARD_SIZE_MAX,
  ASSET_CARD_SIZE_MIN,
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
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <FilterChip
              active={filterMode === ASSET_FILTER_MODE.MODELS}
              tone="accent"
              dataTestId="asset-filter-models-btn"
            >
              <span className={styles.modelTriggerInner}>
                <span>
                  {filterMode === ASSET_FILTER_MODE.MODELS &&
                  modelSubFilter !== MODEL_SUB_FILTER_ALL
                    ? `Models · ${getModelSubFilterDisplayLabel(modelSubFilter)}`
                    : 'Models'}
                </span>
                <ChevronDown size={11} />
              </span>
            </FilterChip>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className={styles.modelMenuContent}
              sideOffset={4}
              align="start"
              data-testid="asset-model-subfilter-menu"
            >
              <DropdownMenu.Item
                className={`${styles.modelMenuItem} ${filterMode === ASSET_FILTER_MODE.MODELS && modelSubFilter === MODEL_SUB_FILTER_ALL ? styles.modelMenuItemActive : ''}`}
                data-testid="asset-model-subfilter-all"
                onSelect={() => onSelectModelSubFilter(MODEL_SUB_FILTER_ALL)}
              >
                <span className={styles.modelMenuItemLeft}>
                  <span className={styles.modelMenuCheckSlot}>
                    {filterMode === ASSET_FILTER_MODE.MODELS &&
                    modelSubFilter === MODEL_SUB_FILTER_ALL ? (
                      <Check size={11} />
                    ) : null}
                  </span>
                  <span>All Models</span>
                </span>
                <span className={styles.modelMenuCount}>{modelSubFilterGroups.totalCount}</span>
              </DropdownMenu.Item>

              {modelSubFilterGroups.formatOptions.map((option) => {
                const isSelected =
                  filterMode === ASSET_FILTER_MODE.MODELS && modelSubFilter === option.key;
                return (
                  <DropdownMenu.Item
                    key={option.key}
                    className={`${styles.modelMenuItem} ${isSelected ? styles.modelMenuItemActive : ''}`}
                    data-testid={`asset-model-subfilter-${option.key}`}
                    onSelect={() => onSelectModelSubFilter(option.key)}
                  >
                    <span className={styles.modelMenuItemLeft}>
                      <span className={styles.modelMenuCheckSlot}>
                        {isSelected ? <Check size={11} /> : null}
                      </span>
                      <span>{option.label}</span>
                    </span>
                    <span className={styles.modelMenuCount}>{option.count}</span>
                  </DropdownMenu.Item>
                );
              })}

              {modelSubFilterGroups.badgeOptions.length > 0 ? (
                <>
                  <DropdownMenu.Separator className={styles.modelMenuSeparator} />
                  {modelSubFilterGroups.badgeOptions.map((option) => {
                    const isSelected =
                      filterMode === ASSET_FILTER_MODE.MODELS && modelSubFilter === option.key;
                    return (
                      <DropdownMenu.Item
                        key={option.key}
                        className={`${styles.modelMenuItem} ${isSelected ? styles.modelMenuItemActive : ''}`}
                        data-testid={`asset-model-subfilter-${option.key}`}
                        onSelect={() => onSelectModelSubFilter(option.key)}
                      >
                        <span className={styles.modelMenuItemLeft}>
                          <span className={styles.modelMenuCheckSlot}>
                            {isSelected ? <Check size={11} /> : null}
                          </span>
                          <span>{option.label}</span>
                        </span>
                        <span className={styles.modelMenuCount}>{option.count}</span>
                      </DropdownMenu.Item>
                    );
                  })}
                </>
              ) : null}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <FilterChip
              active={filterMode === ASSET_FILTER_MODE.MATERIALS}
              tone="accent"
              dataTestId="asset-filter-materials-btn"
            >
              <span className={styles.modelTriggerInner}>
                <span>
                  {filterMode === ASSET_FILTER_MODE.MATERIALS &&
                  materialSubFilter !== MATERIAL_SUB_FILTER_ALL
                    ? `Materials · ${getMaterialSubFilterDisplayLabel(materialSubFilter)}`
                    : 'Materials'}
                </span>
                <ChevronDown size={11} />
              </span>
            </FilterChip>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className={styles.modelMenuContent}
              sideOffset={4}
              align="start"
              data-testid="asset-material-subfilter-menu"
            >
              <DropdownMenu.Item
                className={`${styles.modelMenuItem} ${filterMode === ASSET_FILTER_MODE.MATERIALS && materialSubFilter === MATERIAL_SUB_FILTER_ALL ? styles.modelMenuItemActive : ''}`}
                data-testid="asset-material-subfilter-all"
                onSelect={() => onSelectMaterialSubFilter(MATERIAL_SUB_FILTER_ALL)}
              >
                <span className={styles.modelMenuItemLeft}>
                  <span className={styles.modelMenuCheckSlot}>
                    {filterMode === ASSET_FILTER_MODE.MATERIALS &&
                    materialSubFilter === MATERIAL_SUB_FILTER_ALL ? (
                      <Check size={11} />
                    ) : null}
                  </span>
                  <span>All Materials</span>
                </span>
                <span className={styles.modelMenuCount}>
                  {materialSubFilterGroups.totalCount}
                </span>
              </DropdownMenu.Item>

              {materialSubFilterGroups.typeOptions.map((option) => {
                const isSelected =
                  filterMode === ASSET_FILTER_MODE.MATERIALS && materialSubFilter === option.key;
                return (
                  <DropdownMenu.Item
                    key={option.key}
                    className={`${styles.modelMenuItem} ${isSelected ? styles.modelMenuItemActive : ''}`}
                    data-testid={`asset-material-subfilter-${option.key}`}
                    onSelect={() => onSelectMaterialSubFilter(option.key)}
                  >
                    <span className={styles.modelMenuItemLeft}>
                      <span className={styles.modelMenuCheckSlot}>
                        {isSelected ? <Check size={11} /> : null}
                      </span>
                      <span>{option.label}</span>
                    </span>
                    <span className={styles.modelMenuCount}>{option.count}</span>
                  </DropdownMenu.Item>
                );
              })}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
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
          {prefs.sortDir === ASSET_SORT_DIR.ASC ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
        </button>

        {prefs.viewMode === ASSET_VIEW_MODE.GRID ? (
          <input
            type="range"
            className={styles.zoomSlider}
            min={ASSET_CARD_SIZE_MIN}
            max={ASSET_CARD_SIZE_MAX}
            step={8}
            value={prefs.cardSize}
            title={`Thumbnail size: ${prefs.cardSize}px`}
            aria-label="Thumbnail size"
            data-testid="asset-zoom-slider"
            onChange={(event) => onUpdatePrefs({ cardSize: Number(event.target.value) })}
          />
        ) : null}

        <button
          type="button"
          className={`${styles.iconToggleBtn} ${prefs.viewMode === ASSET_VIEW_MODE.GRID ? styles.iconToggleBtnActive : ''}`}
          title="Grid View"
          aria-label="Grid View"
          aria-pressed={prefs.viewMode === ASSET_VIEW_MODE.GRID}
          data-testid="asset-view-grid-btn"
          onClick={() => onUpdatePrefs({ viewMode: ASSET_VIEW_MODE.GRID })}
        >
          <LayoutGrid size={13} />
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
          <List size={13} />
        </button>
      </div>
    </div>
  );
}
