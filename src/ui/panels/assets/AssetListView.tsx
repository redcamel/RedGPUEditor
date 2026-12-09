import { ArrowDown, ArrowUp, Image, Package, Palette, Sun } from 'lucide-react';
import type { RefObject } from 'react';
import type { GltfCompressionBadge } from '../../../editor/assets/ThumbnailGenerator';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../../editor/core/AssetRegistry';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/ContextMenu';
import { useVirtualRows } from '../../hooks/useVirtualRows';
import { clearActiveDraggedAsset, writeDraggedAsset } from '../../utils/assetDragPayload';
import {
  ASSET_LIST_ROW_HEIGHT,
  ASSET_SORT_BY,
  ASSET_SORT_DIR,
  formatAssetByteSize,
  getAssetKindBadgeLabel,
  type AssetSortBy,
  type AssetSortDir,
} from './assetBrowserUtils';
import styles from './AssetListView.module.css';

export interface AssetListViewProps {
  assets: AssetEntry[];
  scrollRef: RefObject<HTMLElement | null>;
  selectedAssetIdSet: Set<string>;
  selectedAssetIds: string[];
  renamingAssetId: string | null;
  renameDraft: string;
  renameInputRef: RefObject<HTMLInputElement | null>;
  sortBy: AssetSortBy;
  sortDir: AssetSortDir;
  getFolderName: (assetId: string) => string;
  buildContextMenu: (entry: AssetEntry) => ContextMenuEntry[];
  onToggleSort: (column: AssetSortBy) => void;
  onSelect: (entry: AssetEntry, event: React.MouseEvent<HTMLElement>) => void;
  onActivate: (entry: AssetEntry) => void;
  onPreloadBuffer: (assetId: string) => void;
  onRenameDraftChange: (value: string) => void;
  onCommitRename: (assetId: string) => void;
  onCancelRename: () => void;
}

function renderMiniIcon(kind: AssetKind) {
  if (kind === ASSET_KIND.GLTF) return <Package size={13} />;
  if (kind === ASSET_KIND.HDR) return <Sun size={13} />;
  if (kind === ASSET_KIND.MATERIAL) return <Palette size={13} />;
  return <Image size={13} />;
}

export function AssetListView({
  assets,
  scrollRef,
  selectedAssetIdSet,
  selectedAssetIds,
  renamingAssetId,
  renameDraft,
  renameInputRef,
  sortBy,
  sortDir,
  getFolderName,
  buildContextMenu,
  onToggleSort,
  onSelect,
  onActivate,
  onPreloadBuffer,
  onRenameDraftChange,
  onCommitRename,
  onCancelRename,
}: AssetListViewProps) {
  const virtual = useVirtualRows({
    count: assets.length,
    rowHeight: ASSET_LIST_ROW_HEIGHT,
    overscan: 8,
    scrollRef,
  });
  const visibleAssets = assets.slice(virtual.startIndex, virtual.endIndex);

  const renderSortIcon = (col: AssetSortBy) => {
    if (sortBy !== col) return null;
    return sortDir === ASSET_SORT_DIR.ASC ? <ArrowUp size={11} /> : <ArrowDown size={11} />;
  };

  return (
    <div className={styles.table} role="table" data-testid="asset-list-view">
      <div className={styles.headerRow} role="row">
        <button
          type="button"
          className={styles.headerBtn}
          onClick={() => onToggleSort(ASSET_SORT_BY.NAME)}
        >
          <span>Name</span>
          {renderSortIcon(ASSET_SORT_BY.NAME)}
        </button>
        <span>Type</span>
        <button
          type="button"
          className={`${styles.headerBtn} ${styles.headerBtnRight}`}
          onClick={() => onToggleSort(ASSET_SORT_BY.SIZE)}
        >
          <span>Size</span>
          {renderSortIcon(ASSET_SORT_BY.SIZE)}
        </button>
        <span>Folder</span>
        <button
          type="button"
          className={`${styles.headerBtn} ${styles.headerBtnRight}`}
          onClick={() => onToggleSort(ASSET_SORT_BY.USAGE)}
        >
          <span>Usage</span>
          {renderSortIcon(ASSET_SORT_BY.USAGE)}
        </button>
      </div>

      <div className={styles.virtualBody} style={{ height: virtual.totalHeight }}>
        <div
          className={styles.virtualInner}
          style={{ transform: `translateY(${virtual.offsetTop}px)` }}
        >
          {visibleAssets.map((entry) => {
        const isSelected = selectedAssetIdSet.has(entry.id);
        const isRenaming = renamingAssetId === entry.id;
        const thumbUrl =
          typeof entry.metadata?.thumbnailDataUrl === 'string'
            ? entry.metadata.thumbnailDataUrl
            : null;
        const rawBadges = Array.isArray(entry.metadata?.compressionBadges)
          ? (entry.metadata.compressionBadges as GltfCompressionBadge[])
          : null;
        const badges = rawBadges ? rawBadges.filter((b) => b.label !== 'GLTF').slice(0, 2) : [];

        return (
          <EditorContextMenu key={entry.id} entries={buildContextMenu(entry)}>
            <div
              role="row"
              className={`${styles.row} ${isSelected ? styles.rowSelected : ''}`}
              data-testid={`asset-card-${entry.id}`}
              draggable={!isRenaming}
              onClick={(event) => {
                if (!isRenaming) {
                  event.stopPropagation();
                  onSelect(entry, event);
                }
              }}
              onDoubleClick={() => {
                if (!isRenaming) {
                  onActivate(entry);
                }
              }}
              onDragStart={(event) => {
                if (isRenaming) {
                  event.preventDefault();
                  return;
                }
                onPreloadBuffer(entry.id);
                writeDraggedAsset(
                  event.dataTransfer,
                  entry.id,
                  entry.kind,
                  entry.name,
                  selectedAssetIds
                );
              }}
              onDragEnd={() => {
                clearActiveDraggedAsset();
              }}
            >
              <div className={styles.nameCell}>
                <span className={styles.thumb}>
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={entry.name}
                      className={styles.thumbImg}
                      draggable={false}
                    />
                  ) : (
                    renderMiniIcon(entry.kind)
                  )}
                </span>
                {isRenaming ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    className={styles.renameInput}
                    value={renameDraft}
                    aria-label={`Rename ${entry.name}`}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onChange={(e) => onRenameDraftChange(e.target.value)}
                    onBlur={() => onCommitRename(entry.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onCommitRename(entry.id);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        onCancelRename();
                      }
                    }}
                  />
                ) : (
                  <span className={styles.nameText}>{entry.name}</span>
                )}
                {badges.map((cb) => (
                  <span
                    key={cb.label}
                    className={styles.miniBadge}
                    style={{ backgroundColor: cb.color }}
                  >
                    {cb.label}
                  </span>
                ))}
              </div>
              <span className={styles.typeCell}>{getAssetKindBadgeLabel(entry)}</span>
              <span className={styles.sizeCell}>
                {formatAssetByteSize(entry.metadata?.byteLength)}
              </span>
              <span className={styles.folderCell}>{getFolderName(entry.id)}</span>
              <span
                className={`${styles.usageCell} ${entry.refCount > 0 ? styles.usageUsed : styles.usageUnused}`}
              >
                {entry.refCount > 0 ? `Used: ${entry.refCount}` : 'Unused'}
              </span>
            </div>
          </EditorContextMenu>
        );
      })}
        </div>
      </div>
    </div>
  );
}
