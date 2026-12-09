import { ChevronRight, FolderUp, Import, PanelLeft } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSET_IMPORT_ACCEPT,
  type AssetImportSource,
} from '../../../editor/assets/AssetImporter';
import { ASSET_KIND, type AssetEntry } from '../../../editor/core/AssetRegistry';
import { FilterChip } from '../../components/FilterChip';
import { PanelSearchInput } from '../../components/PanelSearchInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  useSelectedAssetId,
  useSelectedIds,
} from '../../hooks/useEditorState';
import { isExternalFileDrag } from '../../utils/assetDragPayload';
import {
  collectDroppedAssetSources,
  collectInputAssetSources,
} from '../../utils/droppedFilesCollector';
import { AddMaterialPresetMenu } from './AddMaterialPresetMenu';
import { AssetCard } from './AssetCard';
import {
  AssetFolderTree,
  VIRTUAL_FOLDER_ALL,
  VIRTUAL_FOLDER_ROOT,
} from './AssetFolderTree';
import { buildAssetContextMenu } from './buildAssetContextMenu';
import styles from './AssetBrowserPanel.module.css';

const FILTER_MODE = Object.freeze({
  ALL: 'all',
  MODELS: 'models',
  TEXTURES: 'textures',
  HDR: 'hdr',
  MATERIALS: 'materials',
  UNUSED: 'unused',
} as const);

type FilterMode = (typeof FILTER_MODE)[keyof typeof FILTER_MODE];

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

  const [filterMode, setFilterMode] = useState<FilterMode>(FILTER_MODE.ALL);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFolderTree, setShowFolderTree] = useState(true);
  const [activeFolderKey, setActiveFolderKey] = useState<string>(VIRTUAL_FOLDER_ALL);
  const [isDragOver, setIsDragOver] = useState(false);
  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const folderInput = folderInputRef.current;
    if (folderInput) {
      folderInput.setAttribute('webkitdirectory', '');
      folderInput.setAttribute('directory', '');
    }
  }, []);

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

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAssets = useMemo(() => {
    void assetsRevision;
    const allowedFolderIds = activeFolderId ? app.getAssetDescendantFolderIds(activeFolderId) : null;
    return libraryAssets.filter((entry) => {
      if (activeFolderKey === VIRTUAL_FOLDER_ROOT) {
        if (app.getAssetFolderId(entry.id) !== null) return false;
      } else if (allowedFolderIds) {
        const entryFolderId = app.getAssetFolderId(entry.id);
        if (!entryFolderId || !allowedFolderIds.has(entryFolderId)) return false;
      }
      if (filterMode === FILTER_MODE.MODELS && entry.kind !== ASSET_KIND.GLTF) return false;
      if (filterMode === FILTER_MODE.TEXTURES && entry.kind !== ASSET_KIND.TEXTURE) return false;
      if (filterMode === FILTER_MODE.HDR && entry.kind !== ASSET_KIND.HDR) return false;
      if (filterMode === FILTER_MODE.MATERIALS && entry.kind !== ASSET_KIND.MATERIAL) return false;
      if (filterMode === FILTER_MODE.UNUSED && entry.refCount > 0) return false;
      if (normalizedQuery && !entry.name.toLowerCase().includes(normalizedQuery)) {
        return false;
      }
      return true;
    });
  }, [app, libraryAssets, activeFolderKey, activeFolderId, filterMode, normalizedQuery, assetsRevision]);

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
      className={styles.panel}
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

      <input
        ref={folderInputRef}
        type="file"
        multiple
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

      <div className={styles.toolbar}>
        <button
          type="button"
          className={`${styles.iconToggleBtn} ${showFolderTree ? styles.iconToggleBtnActive : ''}`}
          title={showFolderTree ? 'Hide Folders' : 'Show Folders'}
          aria-label={showFolderTree ? 'Hide Folders' : 'Show Folders'}
          aria-pressed={showFolderTree}
          data-testid="asset-folder-toggle-btn"
          onClick={() => setShowFolderTree((prev) => !prev)}
        >
          <PanelLeft size={14} />
        </button>

        <button
          type="button"
          className={styles.actionButton}
          onClick={() => fileInputRef.current?.click()}
        >
          <Import size={14} />
          <span>Import</span>
        </button>

        <button
          type="button"
          className={styles.iconToggleBtn}
          title="Import Folder (.gltf + companion .bin / textures)"
          aria-label="Import Folder"
          data-testid="asset-import-folder-btn"
          onClick={() => folderInputRef.current?.click()}
        >
          <FolderUp size={14} />
        </button>

        <AddMaterialPresetMenu
          onCreateMaterial={(name, initialPbr, previewBackdrop) => {
            app.createSharedMaterial(name, initialPbr, previewBackdrop);
          }}
          onRenderPresetPreview={(pbr, backdrop) =>
            app.renderMaterialPreview(pbr, null, null, backdrop)
          }
        />

        <div className={styles.filterGroup}>
          <FilterChip
            active={filterMode === FILTER_MODE.ALL}
            tone="accent"
            onClick={() => setFilterMode(FILTER_MODE.ALL)}
          >
            All ({libraryAssets.length})
          </FilterChip>
          <FilterChip
            active={filterMode === FILTER_MODE.MODELS}
            tone="accent"
            onClick={() => setFilterMode(FILTER_MODE.MODELS)}
          >
            Models
          </FilterChip>
          <FilterChip
            active={filterMode === FILTER_MODE.TEXTURES}
            tone="accent"
            onClick={() => setFilterMode(FILTER_MODE.TEXTURES)}
          >
            Textures
          </FilterChip>
          <FilterChip
            active={filterMode === FILTER_MODE.HDR}
            tone="accent"
            onClick={() => setFilterMode(FILTER_MODE.HDR)}
          >
            HDR
          </FilterChip>
          <FilterChip
            active={filterMode === FILTER_MODE.MATERIALS}
            tone="accent"
            onClick={() => setFilterMode(FILTER_MODE.MATERIALS)}
          >
            Materials
          </FilterChip>
          <FilterChip
            active={filterMode === FILTER_MODE.UNUSED}
            tone="accent"
            onClick={() => setFilterMode(FILTER_MODE.UNUSED)}
          >
            Unused ({unusedCount})
          </FilterChip>
        </div>

        <PanelSearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search assets..."
          ariaLabel="Search assets"
          clearAriaLabel="Clear asset search"
          minWidth={140}
          maxWidth={240}
        />
      </div>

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
            onDeleteFolder={(folderId) => {
              app.deleteAssetFolder(folderId);
            }}
            onDropAssetToFolder={(assetId, targetFolderId) => {
              app.setAssetFolder(assetId, targetFolderId);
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

          <div className={styles.gridArea}>
        {filteredAssets.length === 0 ? (
          <div className={styles.empty}>
            <span>
              {libraryAssets.length === 0
                ? 'Drop .glb / .gltf / .png / .jpg / .webp / .hdr files here or click Import.'
                : 'No matching assets.'}
            </span>
          </div>
        ) : (
          <div className={styles.grid}>
            {filteredAssets.map((entry) => (
              <AssetCard
                key={entry.id}
                entry={entry}
                isSelected={selectedAssetId === entry.id}
                isRenaming={renamingAssetId === entry.id}
                renameDraft={renameDraft}
                renameInputRef={renameInputRef}
                contextMenuEntries={buildAssetContextMenu({
                  app,
                  entry,
                  folders,
                  selectedIds,
                  onStartRename: startRenameAsset,
                })}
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
              GLB · GLTF (+ .bin / textures) · PNG · JPG · WEBP · HDR
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
