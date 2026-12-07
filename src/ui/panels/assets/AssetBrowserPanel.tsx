import {
  Check,
  Copy,
  Image,
  Import,
  Package,
  Paintbrush,
  Palette,
  Pencil,
  Plus,
  Sun,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../../editor/core/AssetRegistry';
import type { GltfCompressionBadge } from '../../../editor/assets/ThumbnailGenerator';
import { PREVIEW_BACKDROP } from '../../../editor/viewport/OffscreenPreviewRenderer';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/ContextMenu';
import {
  EditorTooltip,
  StructuredTooltipContent,
  type TooltipHintItem,
} from '../../components/EditorTooltip';
import { FilterChip } from '../../components/FilterChip';
import { PanelSearchInput } from '../../components/PanelSearchInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useAssetsRevision,
  useSelectedAssetId,
  useSelectedIds,
} from '../../hooks/useEditorState';
import {
  clearActiveDraggedAsset,
  isExternalFileDrag,
  writeDraggedAsset,
} from '../../utils/assetDragPayload';
import { AddMaterialPresetMenu } from './AddMaterialPresetMenu';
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

function getKindBadgeLabel(entry: AssetEntry): string {
  const ext = typeof entry.metadata?.extension === 'string' ? entry.metadata.extension : '';
  if (ext) return ext.toUpperCase();
  if (entry.kind === ASSET_KIND.GLTF) return 'GLTF';
  if (entry.kind === ASSET_KIND.TEXTURE) return 'TEX';
  if (entry.kind === ASSET_KIND.HDR) return 'HDR';
  if (entry.kind === ASSET_KIND.MATERIAL) {
    const matType = entry.metadata?.materialType;
    if (matType === 'phong') return 'PHONG';
    if (matType === 'color') return 'COLOR';
    if (matType === 'bitmap') return 'BMP';
    return 'PBR';
  }
  return entry.kind.toUpperCase();
}

function renderFallbackIcon(kind: AssetKind) {
  if (kind === ASSET_KIND.GLTF) return <Package size={24} />;
  if (kind === ASSET_KIND.HDR) return <Sun size={24} />;
  if (kind === ASSET_KIND.MATERIAL) return <Palette size={24} />;
  return <Image size={24} />;
}

function getTypeAccentClass(kind: AssetKind): string {
  if (kind === ASSET_KIND.MATERIAL) return styles.typeAccentMaterial;
  if (kind === ASSET_KIND.TEXTURE) return styles.typeAccentTexture;
  if (kind === ASSET_KIND.HDR) return styles.typeAccentHdr;
  return styles.typeAccentGltf;
}

function getCardTooltipHints(entry: AssetEntry): TooltipHintItem[] {
  if (entry.kind === ASSET_KIND.GLTF) {
    return [
      { action: 'Double-click', description: 'Add to Scene' },
      { action: 'Drag', description: 'Place in Viewport' },
    ];
  }
  if (entry.kind === ASSET_KIND.HDR) {
    return [
      { action: 'Double-click', description: 'Apply as Scene IBL' },
      { action: 'Drag', description: 'Environment > IBL Slot' },
    ];
  }
  if (entry.kind === ASSET_KIND.MATERIAL) {
    return [
      { action: 'Double-click', description: 'Inspect Material' },
      { action: 'Drag', description: 'Viewport · Hierarchy · Inspector' },
    ];
  }
  return [{ action: 'Drag', description: 'Inspector > Material Map' }];
}

export function AssetBrowserPanel() {
  const app = useEditorApp();
  const assetsRevision = useAssetsRevision();
  const selectedAssetId = useSelectedAssetId();
  const selectedIds = useSelectedIds();

  const [filterMode, setFilterMode] = useState<FilterMode>(FILTER_MODE.ALL);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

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

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAssets = useMemo(() => {
    return libraryAssets.filter((entry) => {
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
  }, [libraryAssets, filterMode, normalizedQuery]);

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
    if (entry.kind === ASSET_KIND.GLTF) {
      void app.instantiateGltfAsset(entry.id);
    } else if (entry.kind === ASSET_KIND.MATERIAL) {
      app.inspectMaterialAsset(entry.id);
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

  const buildAssetContextMenu = (entry: AssetEntry): ContextMenuEntry[] => {
    const entries: ContextMenuEntry[] = [];
    if (entry.kind === ASSET_KIND.MATERIAL) {
      entries.push(
        {
          id: 'inspect-material',
          label: 'Inspect Material',
          icon: <Palette size={13} />,
          onSelect: () => {
            app.inspectMaterialAsset(entry.id);
          },
        },
        {
          id: 'apply-material',
          label: 'Apply to Selection',
          icon: <Paintbrush size={13} />,
          disabled: selectedIds.length === 0,
          onSelect: () => {
            app.assignSharedMaterial(selectedIds, entry.id);
          },
        },
        {
          id: 'duplicate-material',
          label: 'Duplicate',
          icon: <Copy size={13} />,
          onSelect: () => {
            app.duplicateSharedMaterial(entry.id);
          },
        },
        {
          id: 'material-backdrop',
          label: 'Preview Backdrop',
          icon: <Image size={13} />,
          children: [
            {
              id: 'backdrop-checker',
              label: 'Checkerboard',
              checked: app.getSharedMaterialBackdrop(entry.id) === PREVIEW_BACKDROP.CHECKER,
              onSelect: () => {
                app.setSharedMaterialBackdrop(entry.id, PREVIEW_BACKDROP.CHECKER);
              },
            },
            {
              id: 'backdrop-black',
              label: 'Black',
              checked: app.getSharedMaterialBackdrop(entry.id) === PREVIEW_BACKDROP.BLACK,
              onSelect: () => {
                app.setSharedMaterialBackdrop(entry.id, PREVIEW_BACKDROP.BLACK);
              },
            },
            {
              id: 'backdrop-white',
              label: 'White',
              checked: app.getSharedMaterialBackdrop(entry.id) === PREVIEW_BACKDROP.WHITE,
              onSelect: () => {
                app.setSharedMaterialBackdrop(entry.id, PREVIEW_BACKDROP.WHITE);
              },
            },
          ],
        },
        { type: 'divider', id: 'div-mat' }
      );
    } else if (entry.kind === ASSET_KIND.GLTF) {
      entries.push(
        {
          id: 'instantiate-gltf',
          label: 'Add to Scene',
          icon: <Plus size={13} />,
          onSelect: () => {
            void app.instantiateGltfAsset(entry.id);
          },
        },
        { type: 'divider', id: 'div-gltf' }
      );
    } else if (entry.kind === ASSET_KIND.HDR) {
      entries.push(
        {
          id: 'apply-hdr',
          label: 'Apply as Scene IBL',
          icon: <Sun size={13} />,
          onSelect: () => {
            app.applyEnvironmentAsset(entry.id);
          },
        },
        { type: 'divider', id: 'div-hdr' }
      );
    }

    entries.push(
      {
        id: 'rename-asset',
        label: 'Rename',
        icon: <Pencil size={13} />,
        onSelect: () => {
          startRenameAsset(entry);
        },
      },
      {
        id: 'delete-asset',
        label: entry.refCount > 0 ? `Delete (In Use: ${entry.refCount})` : 'Delete',
        icon: <Trash2 size={13} />,
        danger: true,
        disabled: entry.refCount > 0,
        onSelect: () => {
          void app.deleteUnusedAsset(entry.id);
        },
      }
    );
    return entries;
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
        if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
          event.preventDefault();
          event.stopPropagation();
          void app.importAssetFiles(event.dataTransfer.files);
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".glb,.gltf,.png,.jpg,.jpeg,.webp,.hdr"
        className={styles.hiddenInput}
        onChange={(event) => {
          const files = event.target.files;
          if (files && files.length > 0) {
            const snapshot = Array.from(files);
            event.target.value = '';
            void app.importAssetFiles(snapshot);
          } else {
            event.target.value = '';
          }
        }}
      />

      <div className={styles.toolbar}>
        <button
          type="button"
          className={styles.actionButton}
          onClick={() => fileInputRef.current?.click()}
        >
          <Import size={14} />
          <span>Import</span>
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
            {filteredAssets.map((entry) => {
              const thumbUrl =
                typeof entry.metadata?.thumbnailDataUrl === 'string'
                  ? entry.metadata.thumbnailDataUrl
                  : null;
              const badge = getKindBadgeLabel(entry);
              const isRenaming = renamingAssetId === entry.id;
              const isSelected = selectedAssetId === entry.id;
              const compressionBadges = Array.isArray(entry.metadata?.compressionBadges)
                ? (entry.metadata.compressionBadges as GltfCompressionBadge[])
                : null;
              return (
                <EditorContextMenu key={entry.id} entries={buildAssetContextMenu(entry)}>
                  <EditorTooltip
                    disabled={isRenaming}
                    content={
                      <StructuredTooltipContent
                        title={entry.name}
                        badge={badge}
                        hints={getCardTooltipHints(entry)}
                      />
                    }
                  >
                    <div
                      className={`${styles.card} ${isSelected ? styles.cardSelected : ''}`}
                      data-testid={`asset-card-${entry.id}`}
                      draggable={!isRenaming}
                      onDoubleClick={() => {
                        if (!isRenaming) {
                          handleActivateAsset(entry);
                        }
                      }}
                      onDragStart={(event) => {
                        if (isRenaming) {
                          event.preventDefault();
                          return;
                        }
                        writeDraggedAsset(event.dataTransfer, entry.id, entry.kind, entry.name);
                      }}
                      onDragEnd={() => {
                        clearActiveDraggedAsset();
                      }}
                    >
                    <div className={styles.thumbBox}>
                      {compressionBadges && compressionBadges.length > 0 ? (
                        <div className={styles.compressionBadgeRow} aria-hidden="true">
                          {compressionBadges.slice(0, 2).map((cb) => (
                            <span
                              key={cb.label}
                              className={styles.compressionBadge}
                              style={{ backgroundColor: cb.color }}
                            >
                              {cb.label}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      {isSelected ? (
                        <span className={styles.selectedCheckBadge} aria-hidden="true">
                          <Check size={11} strokeWidth={2.75} />
                        </span>
                      ) : null}
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={entry.name}
                          className={styles.thumbImg}
                          draggable={false}
                        />
                      ) : (
                        renderFallbackIcon(entry.kind)
                      )}
                    </div>
                    <div className={`${styles.typeAccentBar} ${getTypeAccentClass(entry.kind)}`} />
                    <div className={styles.cardBody}>
                      {isRenaming ? (
                        <input
                          ref={renameInputRef}
                          type="text"
                          className={styles.cardTitleInput}
                          value={renameDraft}
                          aria-label={`Rename ${entry.name}`}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          onClick={(event) => event.stopPropagation()}
                          onDoubleClick={(event) => event.stopPropagation()}
                          onBlur={() => commitRenameAsset(entry.id)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              commitRenameAsset(entry.id);
                            } else if (event.key === 'Escape') {
                              event.preventDefault();
                              setRenamingAssetId(null);
                            }
                          }}
                        />
                      ) : (
                        <div className={styles.cardTitle}>{entry.name}</div>
                      )}
                      <div className={styles.cardMeta}>
                        <span className={styles.typeBadge}>{badge}</span>
                        <span
                          className={
                            entry.refCount > 0 ? styles.refBadgeUsed : styles.refBadgeUnused
                          }
                        >
                          {entry.refCount > 0 ? `Used: ${entry.refCount}` : 'Unused'}
                        </span>
                      </div>
                    </div>
                    </div>
                  </EditorTooltip>
                </EditorContextMenu>
              );
            })}
          </div>
        )}
      </div>

      {isDragOver ? (
        <div className={styles.dropOverlay}>Drop files to import into Asset Browser</div>
      ) : null}
    </div>
  );
}
