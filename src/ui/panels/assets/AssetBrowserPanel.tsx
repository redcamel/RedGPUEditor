import { ChevronRight, FolderUp } from 'lucide-react';
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSET_IMPORT_ACCEPT,
  type AssetImportSource,
} from '../../../editor/assets/AssetImporter';
import { ASSET_KIND, type AssetEntry } from '../../../editor/core/AssetRegistry';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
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
  collectMaterialSubFilterGroups,
  collectModelSubFilterGroups,
  computeVirtualGridMetrics,
  loadAssetBrowserPrefs,
  matchesMaterialSubFilter,
  matchesModelSubFilter,
  saveAssetBrowserPrefs,
  sortAssets,
  type AssetBrowserPrefs,
  type AssetSortBy,
  type MaterialSubFilterKey,
  type ModelSubFilterKey,
} from './assetBrowserUtils';
import { buildAssetContextMenu } from './buildAssetContextMenu';
import { useAssetDeleteConfirm } from './useAssetDeleteConfirm';
import styles from './AssetBrowserPanel.module.css';

function isLibraryAsset(entry: AssetEntry): boolean {
  if (entry.metadata?.source === 'imported') return true;
  if (entry.kind === ASSET_KIND.MATERIAL && entry.metadata?.shared === true) return true;
  return (
    entry.kind === ASSET_KIND.GLTF ||
    entry.kind === ASSET_KIND.TEXTURE ||
    entry.kind === ASSET_KIND.HDR
  );
}

export function AssetBrowserPanel() {
  const app = useEditorApp();
  const assetsRevision = useAssetsRevision();
  const selectedAssetId = useSelectedAssetId();
  const selectedIds = useSelectedIds();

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
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [anchorAssetId, setAnchorAssetId] = useState<string | null>(null);
  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [gridAreaWidth, setGridAreaWidth] = useState(640);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const gridAreaRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = gridAreaRef.current;
    if (!el) return;
    const syncWidth = () => {
      const next = el.clientWidth;
      if (next > 0) {
        setGridAreaWidth((prev) => (prev === next ? prev : next));
      }
    };
    syncWidth();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncWidth();
          })
        : null;
    observer?.observe(el);
    return () => {
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = gridAreaRef.current;
    if (el) {
      el.scrollTop = 0;
    }
  }, [activeFolderKey, filterMode, modelSubFilter, materialSubFilter, searchQuery, prefs.viewMode]);

  useEffect(() => {
    if (!selectedAssetId) return;
    setSelectedAssetIds((prev) => (prev.includes(selectedAssetId) ? prev : [selectedAssetId]));
    setAnchorAssetId((prev) => prev ?? selectedAssetId);
  }, [selectedAssetId]);

  useEffect(() => {
    if (!renamingAssetId) return;
    const timer = setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 40);
    return () => clearTimeout(timer);
  }, [renamingAssetId]);

  const libraryAssets = useMemo(() => {
    void assetsRevision;
    return app.assetRegistry.listByKind().filter(isLibraryAsset);
  }, [app, assetsRevision]);

  const folders = useMemo(() => {
    void assetsRevision;
    return app.listAssetFolders();
  }, [app, assetsRevision]);

  const activeFolderId =
    activeFolderKey !== VIRTUAL_FOLDER_ALL && activeFolderKey !== VIRTUAL_FOLDER_ROOT
      ? activeFolderKey
      : null;

  const breadcrumbFolders = useMemo(() => {
    void assetsRevision;
    return activeFolderId ? app.getAssetFolderPath(activeFolderId) : [];
  }, [app, activeFolderId, assetsRevision]);

  const { rootAssetCount, folderAssetCounts } = useMemo(() => {
    void assetsRevision;
    let unfiled = 0;
    const directCounts = new Map<string, number>();
    for (let i = 0; i < libraryAssets.length; i += 1) {
      const fId = app.getAssetFolderId(libraryAssets[i].id);
      if (!fId) {
        unfiled += 1;
      } else {
        directCounts.set(fId, (directCounts.get(fId) ?? 0) + 1);
      }
    }
    const recursiveCounts = new Map<string, number>();
    for (let i = 0; i < folders.length; i += 1) {
      const descendants = app.getAssetDescendantFolderIds(folders[i].id);
      let sum = 0;
      for (const descId of descendants) {
        sum += directCounts.get(descId) ?? 0;
      }
      recursiveCounts.set(folders[i].id, sum);
    }
    return { rootAssetCount: unfiled, folderAssetCounts: recursiveCounts };
  }, [app, libraryAssets, folders, assetsRevision]);

  const updatePrefs = useCallback((patch: Partial<AssetBrowserPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveAssetBrowserPrefs(next);
      return next;
    });
  }, []);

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

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (let i = 0; i < folders.length; i += 1) {
      map.set(folders[i].id, folders[i].name);
    }
    return map;
  }, [folders]);

  const getFolderName = useCallback(
    (assetId: string): string => {
      const folderId = app.getAssetFolderId(assetId);
      if (!folderId) return 'Unfiled';
      return folderNameById.get(folderId) ?? 'Unfiled';
    },
    [app, folderNameById]
  );

  const folderScopedAssets = useMemo(() => {
    void assetsRevision;
    const allowedFolderIds = activeFolderId ? app.getAssetDescendantFolderIds(activeFolderId) : null;
    if (activeFolderKey === VIRTUAL_FOLDER_ALL) {
      return libraryAssets;
    }
    return libraryAssets.filter((entry) => {
      if (activeFolderKey === VIRTUAL_FOLDER_ROOT) {
        return app.getAssetFolderId(entry.id) === null;
      }
      if (allowedFolderIds) {
        const entryFolderId = app.getAssetFolderId(entry.id);
        return Boolean(entryFolderId && allowedFolderIds.has(entryFolderId));
      }
      return true;
    });
  }, [app, libraryAssets, activeFolderKey, activeFolderId, assetsRevision]);

  const modelSubFilterGroups = useMemo(
    () => collectModelSubFilterGroups(folderScopedAssets),
    [folderScopedAssets]
  );

  useEffect(() => {
    if (modelSubFilter === MODEL_SUB_FILTER_ALL) return;
    const exists =
      modelSubFilterGroups.formatOptions.some((o) => o.key === modelSubFilter) ||
      modelSubFilterGroups.badgeOptions.some((o) => o.key === modelSubFilter);
    if (!exists) {
      setModelSubFilter(MODEL_SUB_FILTER_ALL);
    }
  }, [modelSubFilter, modelSubFilterGroups]);

  const materialSubFilterGroups = useMemo(
    () => collectMaterialSubFilterGroups(folderScopedAssets),
    [folderScopedAssets]
  );

  useEffect(() => {
    if (materialSubFilter === MATERIAL_SUB_FILTER_ALL) return;
    const exists = materialSubFilterGroups.typeOptions.some((o) => o.key === materialSubFilter);
    if (!exists) {
      setMaterialSubFilter(MATERIAL_SUB_FILTER_ALL);
    }
  }, [materialSubFilter, materialSubFilterGroups]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAssets = useMemo(() => {
    const filtered = folderScopedAssets.filter((entry) => {
      if (filterMode === ASSET_FILTER_MODE.MODELS && !matchesModelSubFilter(entry, modelSubFilter)) {
        return false;
      }
      if (filterMode === ASSET_FILTER_MODE.TEXTURES && entry.kind !== ASSET_KIND.TEXTURE)
        return false;
      if (filterMode === ASSET_FILTER_MODE.HDR && entry.kind !== ASSET_KIND.HDR) return false;
      if (
        filterMode === ASSET_FILTER_MODE.MATERIALS &&
        !matchesMaterialSubFilter(entry, materialSubFilter)
      ) {
        return false;
      }
      if (filterMode === ASSET_FILTER_MODE.UNUSED && entry.refCount > 0) return false;
      if (normalizedQuery && !entry.name.toLowerCase().includes(normalizedQuery)) {
        return false;
      }
      return true;
    });
    return sortAssets(filtered, prefs.sortBy, prefs.sortDir);
  }, [
    folderScopedAssets,
    filterMode,
    modelSubFilter,
    materialSubFilter,
    normalizedQuery,
    prefs.sortBy,
    prefs.sortDir,
  ]);

  const importSourcesIntoCurrentFolder = async (sources: AssetImportSource[]) => {
    if (sources.length === 0) return;
    const imported = await app.importAssetFiles(sources);
    if (activeFolderId && imported.length > 0) {
      for (let i = 0; i < imported.length; i += 1) {
        app.setAssetFolder(imported[i].id, activeFolderId);
      }
    }
  };

  const unusedCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < libraryAssets.length; i += 1) {
      if (libraryAssets[i].refCount === 0) {
        count += 1;
      }
    }
    return count;
  }, [libraryAssets]);

  const handleActivateAsset = (entry: AssetEntry) => {
    void app.preloadAssetBuffer(entry.id);
    if (entry.kind === ASSET_KIND.GLTF) {
      void app.instantiateGltfAsset(entry.id);
    } else if (entry.kind === ASSET_KIND.MATERIAL) {
      app.inspectMaterialAsset(entry.id);
    } else if (entry.kind === ASSET_KIND.HDR) {
      app.applyEnvironmentAsset(entry.id);
    }
  };

  const selectedAssetIdSet = useMemo(() => new Set(selectedAssetIds), [selectedAssetIds]);

  const gridMetrics = useMemo(
    () => computeVirtualGridMetrics(gridAreaWidth, filteredAssets.length, prefs.cardSize),
    [gridAreaWidth, filteredAssets.length, prefs.cardSize]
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

  const handleSelectAsset = useCallback(
    (entry: AssetEntry, event: React.MouseEvent<HTMLElement>) => {
      panelRef.current?.focus();
      const isToggle = event.ctrlKey || event.metaKey;
      const isRange = event.shiftKey;

      if (isRange && anchorAssetId) {
        const startIdx = filteredAssets.findIndex((item) => item.id === anchorAssetId);
        const endIdx = filteredAssets.findIndex((item) => item.id === entry.id);
        if (startIdx >= 0 && endIdx >= 0) {
          const from = Math.min(startIdx, endIdx);
          const to = Math.max(startIdx, endIdx);
          const rangeIds = filteredAssets.slice(from, to + 1).map((item) => item.id);
          setSelectedAssetIds(rangeIds);
          app.state.setSelectedAsset(entry.id);
          return;
        }
      }

      if (isToggle) {
        setSelectedAssetIds((prev) => {
          const exists = prev.includes(entry.id);
          const next = exists ? prev.filter((id) => id !== entry.id) : [...prev, entry.id];
          app.state.setSelectedAsset(next.length > 0 ? next[next.length - 1] : null);
          return next;
        });
        setAnchorAssetId(entry.id);
        return;
      }

      setSelectedAssetIds([entry.id]);
      setAnchorAssetId(entry.id);
      app.state.setSelectedAsset(entry.id);
    },
    [anchorAssetId, app, filteredAssets]
  );

  const handleAssetsRemoved = useCallback((removedIds: Set<string>) => {
    setSelectedAssetIds((prev) => prev.filter((id) => !removedIds.has(id)));
  }, []);

  const {
    confirmContent,
    requestDeleteAssets,
    confirmDeleteAll,
    confirmDeleteUnusedOnly,
    cancelDeleteConfirm,
  } = useAssetDeleteConfirm({
    app,
    onAssetsRemoved: handleAssetsRemoved,
  });

  useEffect(() => {
    const panelEl = panelRef.current;
    if (!panelEl) return;

    const handleNativeKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (selectedAssetIds.length === 0) return;

      if (event.key === 'F2') {
        if (selectedAssetIds.length === 1) {
          const entry = app.assetRegistry.get(selectedAssetIds[0]);
          if (entry) {
            event.preventDefault();
            event.stopPropagation();
            setRenamingAssetId(entry.id);
            setRenameDraft(entry.name);
          }
        }
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        event.stopPropagation();
        requestDeleteAssets(selectedAssetIds);
      }
    };

    panelEl.addEventListener('keydown', handleNativeKeyDown);
    return () => {
      panelEl.removeEventListener('keydown', handleNativeKeyDown);
    };
  }, [app, selectedAssetIds, requestDeleteAssets]);

  const startRenameAsset = (entry: AssetEntry) => {
    setRenamingAssetId(entry.id);
    setRenameDraft(entry.name);
  };

  const commitRenameAsset = (assetId: string) => {
    const nextName = renameDraft.trim();
    setRenamingAssetId(null);
    if (nextName) {
      app.renameAsset(assetId, nextName);
    }
  };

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
        void collectDroppedAssetSources(event.dataTransfer).then((sources) =>
          importSourcesIntoCurrentFolder(sources)
        );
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
            void collectInputAssetSources(snapshot).then((sources) =>
              importSourcesIntoCurrentFolder(sources)
            );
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
            className={styles.gridArea}
            onClick={() => {
              if (selectedAssetIds.length > 0) {
                setSelectedAssetIds([]);
                setAnchorAssetId(null);
                app.state.setSelectedAsset(null);
              }
            }}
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
            onCancelRename={() => setRenamingAssetId(null)}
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
                  onCancelRename={() => setRenamingAssetId(null)}
                />
              ))}
            </div>
          </div>
        )}
          </div>
        </div>
      </div>

      {isDragOver ? (
        <div className={styles.dropOverlay}>
          <div className={styles.dropOverlayCard}>
            <FolderUp size={20} className={styles.dropOverlayIcon} />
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
