import { ICON_SIZE } from '../../iconSizes';
import { ChevronRight, FolderUp, Loader2 } from 'lucide-react';
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSET_IMPORT_ACCEPT,
  type AssetImportSource,
} from '../../../editor/assets/AssetImporter';
import { ASSET_KIND, type AssetEntry } from '../../../editor/core/AssetRegistry';
import { MATERIAL_TYPE } from '../../../editor/core/LookDevTypes';
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  useBackgroundTasks,
  useSelectedAssetId,
  useSelectedIds,
} from '../../hooks/useEditorState';
import { useVirtualRows } from '../../hooks/useVirtualRows';
import { isExternalFileDrag } from '../../utils/assetDragPayload';
import {
  collectDroppedAssetSources,
  collectInputAssetSources,
} from '../../utils/droppedFilesCollector';
import {
  ASSET_FILTER_MODE,
  AssetBrowserToolbar,
  type AssetFilterMode,
} from './AssetBrowserToolbar';
import { AssetCard } from './AssetCard';
import {
  AssetFolderTree,
  VIRTUAL_FOLDER_ALL,
  VIRTUAL_FOLDER_ROOT,
} from './AssetFolderTree';
import { AssetListView } from './AssetListView';
import {
  ASSET_SORT_BY,
  ASSET_SORT_DIR,
  ASSET_VIEW_MODE,
  MATERIAL_SUB_FILTER_ALL,
  MODEL_SUB_FILTER_ALL,
  computeVirtualGridMetrics,
  computeVirtualListMetrics,
  loadAssetBrowserPrefs,
  saveAssetBrowserPrefs,
  type AssetBrowserPrefs,
  type AssetSortBy,
  type MaterialSubFilterKey,
  type ModelSubFilterKey,
} from './assetBrowserUtils';
import { buildAssetContextMenu } from './buildAssetContextMenu';
import { useAssetDeleteConfirm } from './useAssetDeleteConfirm';
import { useAssetGridArea } from './useAssetGridArea';
import { useAssetLibraryQuery } from './useAssetLibraryQuery';
import { useAssetMarqueeSelection } from './useAssetMarqueeSelection';
import { useAssetSelectionAndRename } from './useAssetSelectionAndRename';
import styles from './AssetBrowserPanel.module.css';

export function AssetBrowserPanel() {
  const app = useEditorApp();
  const assetsRevision = useAssetsRevision();
  const selectedAssetId = useSelectedAssetId();
  const selectedIds = useSelectedIds();
  const backgroundTasks = useBackgroundTasks();
  const activeAssetTask = useMemo(() => {
    for (let i = backgroundTasks.length - 1; i >= 0; i -= 1) {
      if (backgroundTasks[i].category === 'asset') {
        return backgroundTasks[i];
      }
    }
    return null;
  }, [backgroundTasks]);

  const [filterMode, setFilterMode] = useState<AssetFilterMode>(ASSET_FILTER_MODE.ALL);
  const [modelSubFilter, setModelSubFilter] = useState<ModelSubFilterKey>(MODEL_SUB_FILTER_ALL);
  const [materialSubFilter, setMaterialSubFilter] = useState<MaterialSubFilterKey>(
    MATERIAL_SUB_FILTER_ALL
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [prefs, setPrefs] = useState<AssetBrowserPrefs>(() => loadAssetBrowserPrefs());
  const [showFolderTree, setShowFolderTree] = useState(true);
  const [activeFolderKey, setActiveFolderKey] = useState<string>(VIRTUAL_FOLDER_ALL);
  const [isDragOver, setIsDragOver] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const gridAreaRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handleAssetsRemovedRef = useRef<(removedIds: Set<string>) => void>(() => {});

  const updatePrefs = useCallback((patch: Partial<AssetBrowserPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveAssetBrowserPrefs(next);
      return next;
    });
  }, []);

  const handleCardSizeChange = useCallback(
    (nextSize: number) => updatePrefs({ cardSize: nextSize }),
    [updatePrefs]
  );

  const handleListRowHeightChange = useCallback(
    (nextHeight: number) => updatePrefs({ listRowHeight: nextHeight }),
    [updatePrefs]
  );

  const gridAreaWidth = useAssetGridArea({
    gridAreaRef,
    viewMode: prefs.viewMode,
    cardSize: prefs.cardSize,
    listRowHeight: prefs.listRowHeight,
    onChangeCardSize: handleCardSizeChange,
    onChangeListRowHeight: handleListRowHeightChange,
  });

  useEffect(() => {
    const el = gridAreaRef.current;
    if (el) {
      el.scrollTop = 0;
    }
  }, [activeFolderKey, filterMode, modelSubFilter, materialSubFilter, searchQuery, prefs.viewMode]);

  const resetModelSubFilter = useCallback(() => setModelSubFilter(MODEL_SUB_FILTER_ALL), []);
  const resetMaterialSubFilter = useCallback(
    () => setMaterialSubFilter(MATERIAL_SUB_FILTER_ALL),
    []
  );

  const {
    libraryAssets,
    folders,
    activeFolderId,
    breadcrumbFolders,
    rootAssetCount,
    folderAssetCounts,
    getFolderName,
    modelSubFilterGroups,
    materialSubFilterGroups,
    filteredAssets,
    unusedCount,
  } = useAssetLibraryQuery({
    app,
    assetsRevision,
    activeFolderKey,
    filterMode,
    modelSubFilter,
    materialSubFilter,
    searchQuery,
    sortBy: prefs.sortBy,
    sortDir: prefs.sortDir,
    onResetModelSubFilter: resetModelSubFilter,
    onResetMaterialSubFilter: resetMaterialSubFilter,
  });

  const handleToggleSort = useCallback(
    (column: AssetSortBy) => {
      setPrefs((prev) => {
        const next: AssetBrowserPrefs =
          prev.sortBy === column
            ? {
                ...prev,
                sortDir:
                  prev.sortDir === ASSET_SORT_DIR.ASC
                    ? ASSET_SORT_DIR.DESC
                    : ASSET_SORT_DIR.ASC,
              }
            : {
                ...prev,
                sortBy: column,
                sortDir: column === ASSET_SORT_BY.NAME ? ASSET_SORT_DIR.ASC : ASSET_SORT_DIR.DESC,
              };
        saveAssetBrowserPrefs(next);
        return next;
      });
    },
    []
  );

  const importSourcesIntoCurrentFolder = async (sources: AssetImportSource[]) => {
    if (sources.length === 0) return;
    const imported = await app.importAssetFiles(sources);
    if (activeFolderId && imported.length > 0) {
      for (let i = 0; i < imported.length; i += 1) {
        app.setAssetFolder(imported[i].id, activeFolderId);
      }
    }
  };

  const handleActivateAsset = (entry: AssetEntry) => {
    void app.preloadAssetBuffer(entry.id);
    if (entry.kind === ASSET_KIND.GLTF) {
      void app.instantiateGltfAsset(entry.id);
    } else if (entry.kind === ASSET_KIND.MATERIAL) {
      app.inspectMaterialAsset(entry.id);
      if (entry.metadata?.materialType === MATERIAL_TYPE.SHADER) {
        app.openShaderEditor({ assetId: entry.id });
      }
    } else if (entry.kind === ASSET_KIND.HDR) {
      app.applyEnvironmentAsset(entry.id);
    }
  };

  const gridMetrics = useMemo(
    () => computeVirtualGridMetrics(gridAreaWidth, filteredAssets.length, prefs.cardSize),
    [gridAreaWidth, filteredAssets.length, prefs.cardSize]
  );

  const listMetrics = useMemo(
    () => computeVirtualListMetrics(gridAreaWidth, filteredAssets.length, prefs.listRowHeight),
    [gridAreaWidth, filteredAssets.length, prefs.listRowHeight]
  );

  const virtualGrid = useVirtualRows({
    count: prefs.viewMode === ASSET_VIEW_MODE.GRID ? gridMetrics.rowCount : 0,
    rowHeight: gridMetrics.rowHeight,
    overscan: 3,
    scrollRef: gridAreaRef,
  });

  const visibleGridAssets = useMemo(() => {
    if (prefs.viewMode !== ASSET_VIEW_MODE.GRID) return [];
    const startItem = virtualGrid.startIndex * gridMetrics.columns;
    const endItem = Math.min(filteredAssets.length, virtualGrid.endIndex * gridMetrics.columns);
    return filteredAssets.slice(startItem, endItem);
  }, [
    filteredAssets,
    gridMetrics.columns,
    prefs.viewMode,
    virtualGrid.endIndex,
    virtualGrid.startIndex,
  ]);

  const handleAssetsRemovedForwarder = useCallback((removedIds: Set<string>) => {
    handleAssetsRemovedRef.current(removedIds);
  }, []);

  const {
    confirmContent,
    requestDeleteAssets,
    confirmDeleteAll,
    confirmDeleteUnusedOnly,
    cancelDeleteConfirm,
  } = useAssetDeleteConfirm({
    app,
    onAssetsRemoved: handleAssetsRemovedForwarder,
  });

  const {
    selectedAssetIds,
    selectedAssetIdSet,
    renamingAssetId,
    renameDraft,
    renameInputRef,
    setRenameDraft,
    handleSelectAsset,
    applySelectionIds,
    clearSelection,
    handleAssetsRemoved,
    startRenameAsset,
    commitRenameAsset,
    cancelRenameAsset,
  } = useAssetSelectionAndRename({
    app,
    selectedAssetId,
    filteredAssets,
    panelRef,
    onRequestDeleteAssets: requestDeleteAssets,
  });
  handleAssetsRemovedRef.current = handleAssetsRemoved;

  const { marqueeRect, handleGridPointerDown, consumeSuppressClick } = useAssetMarqueeSelection({
    gridAreaRef,
    panelRef,
    assets: filteredAssets,
    viewMode: prefs.viewMode,
    gridAreaWidth,
    gridMetrics,
    listColumns: listMetrics.columns,
    listRowHeight: listMetrics.rowHeight,
    selectedAssetIds,
    onApplySelection: applySelectionIds,
  });

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      className={styles.panel}
      data-testid="asset-browser-panel"
      onDragOver={(event) => {
        if (isExternalFileDrag(event.dataTransfer)) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          if (!isDragOver) setIsDragOver(true);
        } else if (isDragOver) {
          setIsDragOver(false);
        }
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        if (isDragOver) setIsDragOver(false);
      }}
      onDrop={(event) => {
        setIsDragOver(false);
        if (!isExternalFileDrag(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation();
        const readTaskId = app.beginBackgroundTask({
          category: 'asset',
          label: 'Reading dropped files',
        });
        void collectDroppedAssetSources(event.dataTransfer)
          .then((sources) => {
            app.endBackgroundTask(readTaskId);
            return importSourcesIntoCurrentFolder(sources);
          })
          .catch(() => {
            app.endBackgroundTask(readTaskId);
          });
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ASSET_IMPORT_ACCEPT}
        className={styles.hiddenInput}
        onChange={(event) => {
          const files = event.target.files;
          if (files && files.length > 0) {
            const snapshot = Array.from(files);
            event.target.value = '';
            const readTaskId = app.beginBackgroundTask({
              category: 'asset',
              label: 'Reading files',
              total: snapshot.length,
            });
            void collectInputAssetSources(snapshot)
              .then((sources) => {
                app.endBackgroundTask(readTaskId);
                return importSourcesIntoCurrentFolder(sources);
              })
              .catch(() => {
                app.endBackgroundTask(readTaskId);
              });
          } else {
            event.target.value = '';
          }
        }}
      />

      <AssetBrowserToolbar
        showFolderTree={showFolderTree}
        totalCount={libraryAssets.length}
        unusedCount={unusedCount}
        filterMode={filterMode}
        modelSubFilter={modelSubFilter}
        modelSubFilterGroups={modelSubFilterGroups}
        materialSubFilter={materialSubFilter}
        materialSubFilterGroups={materialSubFilterGroups}
        searchQuery={searchQuery}
        prefs={prefs}
        onToggleFolderTree={() => setShowFolderTree((prev) => !prev)}
        onClickImportFiles={() => fileInputRef.current?.click()}
        onCreateMaterial={(name, initialPbr, previewBackdrop) => {
          app.createSharedMaterial(name, initialPbr, previewBackdrop);
        }}
        onRenderPresetPreview={(pbr, backdrop) =>
          app.renderMaterialPreview(pbr, null, null, backdrop)
        }
        onChangeFilterMode={(mode) => {
          setFilterMode(mode);
          if (mode !== ASSET_FILTER_MODE.MODELS) {
            setModelSubFilter(MODEL_SUB_FILTER_ALL);
          }
          if (mode !== ASSET_FILTER_MODE.MATERIALS) {
            setMaterialSubFilter(MATERIAL_SUB_FILTER_ALL);
          }
        }}
        onSelectModelSubFilter={(subFilter) => {
          setFilterMode(ASSET_FILTER_MODE.MODELS);
          setModelSubFilter(subFilter);
          setMaterialSubFilter(MATERIAL_SUB_FILTER_ALL);
        }}
        onSelectMaterialSubFilter={(subFilter) => {
          setFilterMode(ASSET_FILTER_MODE.MATERIALS);
          setMaterialSubFilter(subFilter);
          setModelSubFilter(MODEL_SUB_FILTER_ALL);
        }}
        onChangeSearchQuery={setSearchQuery}
        onUpdatePrefs={updatePrefs}
      />

      {activeAssetTask ? (
        <div
          className={styles.progressBanner}
          role="status"
          aria-live="polite"
          data-testid="asset-import-progress"
        >
          <Loader2 size={12} className={styles.progressSpinner} aria-hidden="true" />
          <span className={styles.progressLabel}>
            {activeAssetTask.total && activeAssetTask.total > 0
              ? `${activeAssetTask.label} (${activeAssetTask.completed}/${activeAssetTask.total})`
              : activeAssetTask.label}
          </span>
          {activeAssetTask.detail ? (
            <span className={styles.progressDetail} title={activeAssetTask.detail}>
              {activeAssetTask.detail}
            </span>
          ) : null}
          <div className={styles.progressTrack} aria-hidden="true">
            {activeAssetTask.total && activeAssetTask.total > 0 ? (
              <div
                className={styles.progressFill}
                style={{
                  width: `${Math.max(0, Math.min(100, Math.round((activeAssetTask.completed / activeAssetTask.total) * 100)))}%`,
                }}
              />
            ) : (
              <div className={styles.progressIndeterminate} />
            )}
          </div>
        </div>
      ) : null}

      <div className={styles.contentLayout}>
        {showFolderTree ? (
          <AssetFolderTree
            folders={folders}
            activeFolderKey={activeFolderKey}
            totalAssetCount={libraryAssets.length}
            rootAssetCount={rootAssetCount}
            folderAssetCounts={folderAssetCounts}
            onSelectFolder={setActiveFolderKey}
            onCreateFolder={(name, parentId) => app.createAssetFolder(name, parentId)}
            onRenameFolder={(folderId, nextName) => {
              app.renameAssetFolder(folderId, nextName);
            }}
            onMoveFolder={(folderId, nextParentId) => {
              app.moveAssetFolder(folderId, nextParentId);
            }}
            onDeleteFolder={(folderId) => {
              app.deleteAssetFolder(folderId);
            }}
            onDropAssetsToFolder={(assetIds, targetFolderId) => {
              for (let i = 0; i < assetIds.length; i += 1) {
                app.setAssetFolder(assetIds[i], targetFolderId);
              }
            }}
          />
        ) : null}

        <div className={styles.mainColumn}>
          {activeFolderKey !== VIRTUAL_FOLDER_ALL ? (
            <div className={styles.breadcrumbBar} data-testid="asset-folder-breadcrumb">
              <button
                type="button"
                className={styles.breadcrumbBtn}
                onClick={() => setActiveFolderKey(VIRTUAL_FOLDER_ALL)}
              >
                All Assets
              </button>
              {activeFolderKey === VIRTUAL_FOLDER_ROOT ? (
                <>
                  <ChevronRight size={12} className={styles.breadcrumbSep} />
                  <span className={styles.breadcrumbCurrent}>Unfiled</span>
                </>
              ) : (
                breadcrumbFolders.map((folder, index) => {
                  const isLast = index === breadcrumbFolders.length - 1;
                  return (
                    <span key={folder.id} className={styles.breadcrumbItem}>
                      <ChevronRight size={12} className={styles.breadcrumbSep} />
                      {isLast ? (
                        <span className={styles.breadcrumbCurrent}>{folder.name}</span>
                      ) : (
                        <button
                          type="button"
                          className={styles.breadcrumbBtn}
                          onClick={() => setActiveFolderKey(folder.id)}
                        >
                          {folder.name}
                        </button>
                      )}
                    </span>
                  );
                })
              )}
            </div>
          ) : null}

          <div
            ref={gridAreaRef}
            className={`${styles.gridArea} ${marqueeRect ? styles.gridAreaSelecting : ''}`}
            data-testid="asset-grid-area"
            onPointerDown={handleGridPointerDown}
            onClickCapture={(event) => {
              if (consumeSuppressClick()) {
                event.stopPropagation();
                event.preventDefault();
              }
            }}
            onClick={clearSelection}
          >
        {filteredAssets.length === 0 ? (
          <div className={styles.empty}>
            <span>
              {libraryAssets.length === 0
                ? 'Drop .glb / .gltf / .zip / .png / .jpg / .webp / .hdr files here or click Import.'
                : 'No matching assets.'}
            </span>
          </div>
        ) : prefs.viewMode === ASSET_VIEW_MODE.LIST ? (
          <AssetListView
            assets={filteredAssets}
            columns={listMetrics.columns}
            rowHeight={listMetrics.rowHeight}
            scrollRef={gridAreaRef}
            selectedAssetIdSet={selectedAssetIdSet}
            selectedAssetIds={selectedAssetIds}
            renamingAssetId={renamingAssetId}
            renameDraft={renameDraft}
            renameInputRef={renameInputRef}
            sortBy={prefs.sortBy}
            sortDir={prefs.sortDir}
            getFolderName={getFolderName}
            buildContextMenu={(entry) =>
              buildAssetContextMenu({
                app,
                entry,
                folders,
                selectedIds,
                selectedAssetIds,
                onStartRename: startRenameAsset,
                onRequestDeleteAssets: requestDeleteAssets,
              })
            }
            onToggleSort={handleToggleSort}
            onSelect={handleSelectAsset}
            onActivate={handleActivateAsset}
            onPreloadBuffer={(assetId) => {
              void app.preloadAssetBuffer(assetId);
            }}
            onRenameDraftChange={setRenameDraft}
            onCommitRename={commitRenameAsset}
            onCancelRename={cancelRenameAsset}
          />
        ) : (
          <div
            className={styles.virtualGridContainer}
            style={{ height: virtualGrid.totalHeight }}
          >
            <div
              className={styles.grid}
              style={
                {
                  '--asset-grid-cols': gridMetrics.columns,
                  transform: `translateY(${virtualGrid.offsetTop}px)`,
                } as CSSProperties
              }
            >
              {visibleGridAssets.map((entry) => (
                <AssetCard
                  key={entry.id}
                  entry={entry}
                  isSelected={selectedAssetIdSet.has(entry.id) || selectedAssetId === entry.id}
                  isRenaming={renamingAssetId === entry.id}
                  renameDraft={renameDraft}
                  renameInputRef={renameInputRef}
                  dragAssetIds={selectedAssetIds}
                  contextMenuEntries={buildAssetContextMenu({
                    app,
                    entry,
                    folders,
                    selectedIds,
                    selectedAssetIds,
                    onStartRename: startRenameAsset,
                    onRequestDeleteAssets: requestDeleteAssets,
                  })}
                  onSelect={handleSelectAsset}
                  onActivate={handleActivateAsset}
                  onPreloadBuffer={(assetId) => {
                    void app.preloadAssetBuffer(assetId);
                  }}
                  onRenameDraftChange={setRenameDraft}
                  onCommitRename={commitRenameAsset}
                  onCancelRename={cancelRenameAsset}
                />
              ))}
            </div>
          </div>
        )}
            {marqueeRect ? (
              <div
                className={styles.marqueeBox}
                data-testid="asset-marquee-box"
                style={{
                  left: marqueeRect.left,
                  top: marqueeRect.top,
                  width: marqueeRect.width,
                  height: marqueeRect.height,
                }}
              />
            ) : null}
          </div>
        </div>
      </div>

      {isDragOver ? (
        <div className={styles.dropOverlay}>
          <div className={styles.dropOverlayCard}>
            <FolderUp size={ICON_SIZE.LG} className={styles.dropOverlayIcon} />
            <div className={styles.dropOverlayTitle}>
              {breadcrumbFolders.length > 0
                ? `Drop files or folders into "${breadcrumbFolders[breadcrumbFolders.length - 1].name}"`
                : 'Drop files or folders to import into Asset Browser'}
            </div>
            <div className={styles.dropOverlayHint}>
              GLB · GLTF (+ .bin / textures) · ZIP · PNG · JPG · WEBP · HDR
            </div>
          </div>
        </div>
      ) : null}

      {confirmContent ? (
        <ConfirmDialog
          open
          danger
          title={confirmContent.title}
          description={confirmContent.description}
          items={confirmContent.items}
          overflowCount={confirmContent.overflowCount}
          confirmLabel={confirmContent.confirmLabel}
          secondaryLabel={confirmContent.secondaryLabel}
          onSecondary={confirmContent.secondaryLabel ? confirmDeleteUnusedOnly : undefined}
          onConfirm={confirmDeleteAll}
          onCancel={cancelDeleteConfirm}
        />
      ) : null}
    </div>
  );
}
