import { ICON_SIZE } from '../../iconSizes';
import { Check, Image, Package, Palette, Sun } from 'lucide-react';
import type { RefObject } from 'react';
import type { GltfCompressionBadge } from '../../../editor/assets/ThumbnailGenerator';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../../editor/core/AssetRegistry';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/overlays/ContextMenu';
import {
  EditorTooltip,
  StructuredTooltipContent,
  type TooltipHintItem,
} from '../../components/overlays/EditorTooltip';
import { clearActiveDraggedAsset, writeDraggedAsset } from '../../utils/assetDragPayload';
import { getAssetKindBadgeLabel } from './assetBrowserUtils';
import styles from './AssetBrowserPanel.module.css';

export interface AssetCardProps {
  entry: AssetEntry;
  isSelected: boolean;
  isRenaming: boolean;
  renameDraft: string;
  renameInputRef: RefObject<HTMLInputElement | null>;
  contextMenuEntries: ContextMenuEntry[];
  dragAssetIds?: string[];
  onSelect: (entry: AssetEntry, event: React.MouseEvent<HTMLDivElement>) => void;
  onActivate: (entry: AssetEntry) => void;
  onPreloadBuffer: (assetId: string) => void;
  onRenameDraftChange: (value: string) => void;
  onCommitRename: (assetId: string) => void;
  onCancelRename: () => void;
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

export function AssetCard({
  entry,
  isSelected,
  isRenaming,
  renameDraft,
  renameInputRef,
  contextMenuEntries,
  dragAssetIds,
  onSelect,
  onActivate,
  onPreloadBuffer,
  onRenameDraftChange,
  onCommitRename,
  onCancelRename,
}: AssetCardProps) {
  const thumbUrl =
    typeof entry.metadata?.thumbnailDataUrl === 'string' ? entry.metadata.thumbnailDataUrl : null;
  const badge = getAssetKindBadgeLabel(entry);
  const rawCompressionBadges = Array.isArray(entry.metadata?.compressionBadges)
    ? (entry.metadata.compressionBadges as GltfCompressionBadge[])
    : null;
  const compressionBadges = rawCompressionBadges
    ? rawCompressionBadges.filter((cb) => cb.label !== 'GLTF')
    : null;

  return (
    <EditorContextMenu entries={contextMenuEntries}>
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
          data-asset-item={entry.id}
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
            if (isRenaming || event.altKey) {
              event.preventDefault();
              return;
            }
            onPreloadBuffer(entry.id);
            writeDraggedAsset(event.dataTransfer, entry.id, entry.kind, entry.name, dragAssetIds);
          }}
          onDragEnd={() => {
            clearActiveDraggedAsset();
          }}
        >
          <div className={styles.thumbBox}>
            {compressionBadges && compressionBadges.length > 0 ? (
              <div className={styles.compressionBadgeRow} aria-hidden="true">
                {compressionBadges.slice(0, 3).map((cb) => (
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
                <Check size={ICON_SIZE.XS} strokeWidth={2.75} />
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
                onChange={(event) => onRenameDraftChange(event.target.value)}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
                onBlur={() => onCommitRename(entry.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    onCommitRename(entry.id);
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    onCancelRename();
                  }
                }}
              />
            ) : (
              <div className={styles.cardTitle}>{entry.name}</div>
            )}
            <div className={styles.cardMeta}>
              <span className={styles.typeBadge}>{badge}</span>
              <span
                className={entry.refCount > 0 ? styles.refBadgeUsed : styles.refBadgeUnused}
                title={entry.refCount > 0 ? `Used: ${entry.refCount}` : 'Unused'}
              >
                <span className={styles.refLabelFull}>
                  {entry.refCount > 0 ? `Used: ${entry.refCount}` : 'Unused'}
                </span>
                <span className={styles.refLabelCompact}>{entry.refCount}</span>
              </span>
            </div>
          </div>
        </div>
      </EditorTooltip>
    </EditorContextMenu>
  );
}
