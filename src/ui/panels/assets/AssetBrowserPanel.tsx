import { Image, Package, Palette, Plus, Search, Sun, Trash2, Upload, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../../editor/core/AssetRegistry';
import { ASSET_DRAG_MIME, getAssetKindDragMime } from '../../components/AssetSlot';
import { useEditorApp } from '../../EditorAppContext';
import { useAssetsRevision } from '../../hooks/useEditorState';
import styles from './AssetBrowserPanel.module.css';

const FILTER_MODE = Object.freeze({
  ALL: 'all',
  MODELS: 'models',
  TEXTURES: 'textures',
  HDR: 'hdr',
  MATERIALS: 'materials',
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
  if (entry.kind === ASSET_KIND.MATERIAL) return 'MAT';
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

function getCardTooltip(entry: AssetEntry, badge: string): string {
  if (entry.kind === ASSET_KIND.GLTF) {
    return `${entry.name} (${badge}) — Double-click or drag to Viewport`;
  }
  if (entry.kind === ASSET_KIND.HDR) {
    return `${entry.name} (${badge}) — Drag to Inspector > Scene Environment > IBL`;
  }
  if (entry.kind === ASSET_KIND.MATERIAL) {
    return `${entry.name} (${badge}) — Double-click to assign to selection or drag to Inspector > Shared Asset`;
  }
  return `${entry.name} (${badge}) — Drag to Inspector > Material > Texture Map`;
}

export function AssetBrowserPanel() {
  const app = useEditorApp();
  const assetsRevision = useAssetsRevision();

  const [filterMode, setFilterMode] = useState<FilterMode>(FILTER_MODE.ALL);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      const selected = app.state.selectedIds;
      if (selected.length > 0) {
        app.assignSharedMaterial(selected, entry.id);
      }
    }
  };

  return (
    <div
      className={styles.panel}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          if (!isDragOver) setIsDragOver(true);
        }
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        if (isDragOver) setIsDragOver(false);
      }}
      onDrop={(event) => {
        if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
          event.preventDefault();
          event.stopPropagation();
          setIsDragOver(false);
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
          title="Import .glb, .gltf, .png, .jpg, .webp, .hdr"
        >
          <Upload size={14} />
          <span>Import</span>
        </button>

        <button
          type="button"
          className={styles.actionButton}
          data-testid="new-shared-material-btn"
          onClick={() => {
            app.createSharedMaterial();
            setFilterMode(FILTER_MODE.MATERIALS);
          }}
          title="Create new shared PBR Material asset"
        >
          <Plus size={14} />
          <span>Material</span>
        </button>

        <div className={styles.filterGroup}>
          <button
            type="button"
            className={
              filterMode === FILTER_MODE.ALL
                ? `${styles.filterChip} ${styles.filterChipActive}`
                : styles.filterChip
            }
            onClick={() => setFilterMode(FILTER_MODE.ALL)}
          >
            All ({libraryAssets.length})
          </button>
          <button
            type="button"
            className={
              filterMode === FILTER_MODE.MODELS
                ? `${styles.filterChip} ${styles.filterChipActive}`
                : styles.filterChip
            }
            onClick={() => setFilterMode(FILTER_MODE.MODELS)}
          >
            Models
          </button>
          <button
            type="button"
            className={
              filterMode === FILTER_MODE.TEXTURES
                ? `${styles.filterChip} ${styles.filterChipActive}`
                : styles.filterChip
            }
            onClick={() => setFilterMode(FILTER_MODE.TEXTURES)}
          >
            Textures
          </button>
          <button
            type="button"
            className={
              filterMode === FILTER_MODE.HDR
                ? `${styles.filterChip} ${styles.filterChipActive}`
                : styles.filterChip
            }
            onClick={() => setFilterMode(FILTER_MODE.HDR)}
          >
            HDR
          </button>
          <button
            type="button"
            className={
              filterMode === FILTER_MODE.MATERIALS
                ? `${styles.filterChip} ${styles.filterChipActive}`
                : styles.filterChip
            }
            onClick={() => setFilterMode(FILTER_MODE.MATERIALS)}
          >
            Materials
          </button>
        </div>

        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search assets..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {searchQuery ? (
            <button
              type="button"
              className={styles.clearSearchButton}
              onClick={() => setSearchQuery('')}
              aria-label="Clear asset search"
            >
              <X size={13} />
            </button>
          ) : null}
        </div>

        <div className={styles.toolbarRight}>
          <button
            type="button"
            className={styles.actionButton}
            disabled={unusedCount === 0}
            onClick={() => {
              void app.purgeUnusedAssets();
            }}
            title="Release unused GPU/Blob assets (refCount === 0)"
          >
            <Trash2 size={14} />
            <span>Purge Unused ({unusedCount})</span>
          </button>
        </div>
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
              return (
                <div
                  key={entry.id}
                  className={styles.card}
                  draggable
                  title={getCardTooltip(entry, badge)}
                  onDoubleClick={() => handleActivateAsset(entry)}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'copy';
                    event.dataTransfer.setData(
                      ASSET_DRAG_MIME,
                      JSON.stringify({ id: entry.id, kind: entry.kind })
                    );
                    event.dataTransfer.setData(getAssetKindDragMime(entry.kind), entry.id);
                  }}
                >
                  <div className={styles.thumbBox}>
                    {thumbUrl ? (
                      <img src={thumbUrl} alt={entry.name} className={styles.thumbImg} />
                    ) : entry.kind === ASSET_KIND.MATERIAL &&
                      typeof entry.metadata?.baseColorHex === 'string' ? (
                      <span
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '50%',
                          background: `radial-gradient(circle at 32% 30%, #ffffff55 0%, ${entry.metadata.baseColorHex} 45%, #00000088 100%)`,
                          border: '1px solid var(--ed-border-strong)',
                          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)',
                        }}
                      />
                    ) : (
                      renderFallbackIcon(entry.kind)
                    )}
                  </div>
                  <div className={`${styles.typeAccentBar} ${getTypeAccentClass(entry.kind)}`} />
                  <div className={styles.cardBody}>
                    <div className={styles.cardTitle}>{entry.name}</div>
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
