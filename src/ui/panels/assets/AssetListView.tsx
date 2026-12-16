import { ICON_SIZE } from '../../iconSizes';
import { ArrowDown, ArrowUp, Image, Package, Palette, Sun } from 'lucide-react';
import type { CSSProperties, RefObject } from 'react';
import type { GltfCompressionBadge } from '../../../editor/assets/ThumbnailGenerator';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../../editor/core/AssetRegistry';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/overlays/ContextMenu';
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
  columns: number;
  rowHeight: number;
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
  if (kind === ASSET_KIND.GLTF) return <Package size={ICON_SIZE.SM} />;
  if (kind === ASSET_KIND.HDR) return <Sun size={ICON_SIZE.SM} />;
  if (kind === ASSET_KIND.MATERIAL) return <Palette size={ICON_SIZE.SM} />;
  return <Image size={ICON_SIZE.SM} />;
}

export function AssetListView({
  assets,
  columns,
  rowHeight,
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
  const safeColumns = Math.max(1, columns);
  const safeRowHeight = Math.max(24, rowHeight || ASSET_LIST_ROW_HEIGHT);
  const thumbSize = Math.max(18, safeRowHeight - (safeColumns > 1 ? 10 : 8));
  const isMultiColumn = safeColumns > 1;
  const rowCount = assets.length > 0 ? Math.ceil(assets.length / safeColumns) : 0;
  const virtual = useVirtualRows({
    count: rowCount,
    rowHeight: safeRowHeight,
    overscan: 8,
    scrollRef,
  });
  const visibleAssets = assets.slice(
    virtual.startIndex * safeColumns,
    Math.min(assets.length, virtual.endIndex * safeColumns)
  );

  const renderSortIcon = (col: AssetSortBy) => {
    if (sortBy !== col) return null;
    return sortDir === ASSET_SORT_DIR.ASC ? <ArrowUp size={ICON_SIZE.XS} /> : <ArrowDown size={ICON_SIZE.XS} />;
  };

  return (
    <div
      className={styles.table}
      role="table"
      data-testid="asset-list-view"
      data-columns={safeColumns}
    >
      {!isMultiColumn ? (
        <div className={styles.headerRow} role="row" data-list-header="true">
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
      ) : null}

      <div className={styles.virtualBody} style={{ height: virtual.totalHeight }}>
        <div
          className={`${styles.virtualInner} ${isMultiColumn ? styles.virtualInnerMulti : ''}`}
          style={
            {
              '--asset-list-cols': safeColumns,
              '--asset-list-row-h': `${safeRowHeight}px`,
              '--asset-list-thumb-size': `${thumbSize}px`,
              transform: `translateY(${virtual.offsetTop}px)`,
            } as CSSProperties
          }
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
              className={`${styles.row} ${isMultiColumn ? styles.rowCompact : ''} ${isSelected ? styles.rowSelected : ''}`}
              data-testid={`asset-card-${entry.id}`}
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
            >
              <div className={styles.nameCell}>
                {isRenaming ? (
                  <>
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
                  </>
                ) : (
                  <span
                    className={styles.nameHandle}
                    data-asset-item={entry.id}
                    draggable
                    onDragStart={(event) => {
                      if (event.altKey) {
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
                    <span className={styles.nameText}>{entry.name}</span>
                    {badges.map((cb) => (
                      <span
                        key={cb.label}
                        className={styles.miniBadge}
                        style={{ backgroundColor: cb.color }}
                      >
                        {cb.label}
                      </span>
                    ))}
                  </span>
                )}
              </div>
              <span className={styles.typeCell}>{getAssetKindBadgeLabel(entry)}</span>
              {!isMultiColumn ? (
                <>
                  <span className={styles.sizeCell}>
                    {formatAssetByteSize(entry.metadata?.byteLength)}
                  </span>
                  <span className={styles.folderCell}>{getFolderName(entry.id)}</span>
                </>
              ) : null}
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
