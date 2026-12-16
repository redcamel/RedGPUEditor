import { ICON_SIZE } from '../../iconSizes';
import { Box, Image, Package, Search, Sun, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GltfCompressionBadge } from '../../../editor/assets/ThumbnailGenerator';
import { ASSET_KIND, type AssetKind } from '../../../editor/core/AssetRegistry';
import type { EditorApp } from '../../../editor/EditorApp';
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog';
import {
  buildAssetDeleteConfirmContent,
  formatAssetByteSize,
  getAssetKindBadgeLabel,
} from '../assets/assetBrowserUtils';
import styles from './AssetDetailInspector.module.css';

export interface AssetDetailInspectorProps {
  app: EditorApp;
  assetId: string;
  revision: number;
}

function renderKindIcon(kind: AssetKind) {
  if (kind === ASSET_KIND.GLTF) return <Package size={14} />;
  if (kind === ASSET_KIND.HDR) return <Sun size={14} />;
  return <Image size={14} />;
}

function getKindTitle(kind: AssetKind): string {
  if (kind === ASSET_KIND.GLTF) return '3D Model Asset';
  if (kind === ASSET_KIND.HDR) return 'HDR Environment Asset';
  if (kind === ASSET_KIND.TEXTURE) return 'Texture Asset';
  return 'Asset';
}

export function AssetDetailInspector({ app, assetId, revision }: AssetDetailInspectorProps) {
  void revision;
  const entry = app.assetRegistry.get(assetId);
  const [resolvedTextureUrl, setResolvedTextureUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    setConfirmDeleteOpen(false);
  }, [assetId]);

  useEffect(() => {
    let cancelled = false;
    setDimensions(null);
    setResolvedTextureUrl(null);

    if (!entry || entry.kind !== ASSET_KIND.TEXTURE) {
      return;
    }

    const immediate = app.getAssetObjectUrl(assetId);
    if (immediate) {
      setResolvedTextureUrl(immediate);
      return;
    }

    void app.preloadAssetBuffer(assetId).then((loaded) => {
      if (cancelled || !loaded) return;
      const url = app.getAssetObjectUrl(assetId);
      if (url) {
        setResolvedTextureUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [app, assetId, entry]);

  if (!entry) {
    return (
      <div className={styles.panel} data-testid="asset-detail-inspector">
        <div className={styles.body}>Selected asset is no longer available.</div>
      </div>
    );
  }

  const thumbnail =
    typeof entry.metadata?.thumbnailDataUrl === 'string' ? entry.metadata.thumbnailDataUrl : null;
  const previewSrc =
    entry.kind === ASSET_KIND.TEXTURE ? (resolvedTextureUrl ?? thumbnail) : thumbnail;
  const mimeType = typeof entry.metadata?.mimeType === 'string' ? entry.metadata.mimeType : '—';
  const kindLabel = getAssetKindBadgeLabel(entry);
  const sizeLabel = formatAssetByteSize(entry.metadata?.byteLength);
  const folderId = app.getAssetFolderId(entry.id);
  const folderPath = folderId ? app.getAssetFolderPath(folderId) : [];
  const folderLabel =
    folderPath.length > 0 ? folderPath.map((f) => f.name).join(' / ') : 'Unfiled';

  const rawBadges = Array.isArray(entry.metadata?.compressionBadges)
    ? (entry.metadata.compressionBadges as GltfCompressionBadge[])
    : [];
  const compressionBadges = rawBadges.filter((b) => b.label !== 'GLTF');

  const refCount = entry.refCount;
  const isUnused = refCount === 0;

  return (
    <div className={styles.panel} data-testid="asset-detail-inspector">
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.iconBox}>{renderKindIcon(entry.kind)}</span>
          <div className={styles.titleGroup}>
            <span className={styles.name} title={entry.name}>
              {entry.name}
            </span>
            <span className={styles.subtitle}>{getKindTitle(entry.kind)}</span>
          </div>
        </div>
        <span className={styles.kindBadge}>{kindLabel}</span>
      </div>

      <div className={styles.body}>
        <div
          className={`${styles.previewFrame} ${entry.kind === ASSET_KIND.TEXTURE ? styles.previewChecker : ''}`}
        >
          {previewSrc ? (
            <img
              src={previewSrc}
              alt={entry.name}
              className={styles.previewImage}
              onLoad={(event) => {
                if (entry.kind !== ASSET_KIND.TEXTURE) return;
                const img = event.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setDimensions({ width: img.naturalWidth, height: img.naturalHeight });
                }
              }}
            />
          ) : (
            <div className={styles.previewPlaceholder}>
              {renderKindIcon(entry.kind)}
              <span>No preview available</span>
            </div>
          )}

          {compressionBadges.length > 0 ? (
            <div className={styles.badgeRow}>
              {compressionBadges.map((badge) => (
                <span
                  key={badge.label}
                  className={styles.compressionBadge}
                  style={{ backgroundColor: badge.color }}
                >
                  {badge.label}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className={styles.metaSection}>
          <div className={styles.metaRow}>
            <span className={styles.metaLabel}>Format</span>
            <span className={styles.metaValue}>{kindLabel}</span>
          </div>
          {entry.kind === ASSET_KIND.TEXTURE && dimensions ? (
            <div className={styles.metaRow}>
              <span className={styles.metaLabel}>Resolution</span>
              <span className={styles.metaValue}>
                {dimensions.width} × {dimensions.height}
              </span>
            </div>
          ) : null}
          <div className={styles.metaRow}>
            <span className={styles.metaLabel}>File Size</span>
            <span className={styles.metaValue}>{sizeLabel}</span>
          </div>
          <div className={styles.metaRow}>
            <span className={styles.metaLabel}>MIME Type</span>
            <span className={styles.metaValue}>{mimeType}</span>
          </div>
          <div className={styles.metaRow}>
            <span className={styles.metaLabel}>Folder</span>
            <span className={styles.metaValue}>{folderLabel}</span>
          </div>
          <div className={styles.metaRow}>
            <span className={styles.metaLabel}>Scene Usage</span>
            <span className={`${styles.metaValue} ${refCount > 0 ? styles.usageActive : ''}`}>
              {refCount > 0 ? `Used (${refCount})` : 'Unused'}
            </span>
          </div>
        </div>

        <div className={styles.actions}>
          {entry.kind === ASSET_KIND.GLTF ? (
            <button
              type="button"
              className={styles.primaryBtn}
              data-testid="asset-detail-add-to-scene-btn"
              onClick={() => {
                void app.instantiateGltfAsset(entry.id);
              }}
            >
              <Box size={ICON_SIZE.SM} />
              <span>Add to Scene</span>
            </button>
          ) : null}

          {entry.kind === ASSET_KIND.HDR ? (
            <button
              type="button"
              className={styles.primaryBtn}
              data-testid="asset-detail-apply-ibl-btn"
              onClick={() => {
                app.applyEnvironmentAsset(entry.id);
              }}
            >
              <Sun size={ICON_SIZE.SM} />
              <span>Apply as Scene IBL</span>
            </button>
          ) : null}

          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={isUnused}
            data-testid="asset-detail-find-refs-btn"
            onClick={() => {
              app.selectAssetReferences(entry.id);
            }}
          >
            <Search size={ICON_SIZE.SM} />
            <span>Find References in Scene ({refCount})</span>
          </button>

          <button
            type="button"
            className={styles.dangerBtn}
            data-testid="asset-detail-delete-btn"
            onClick={() => {
              setConfirmDeleteOpen(true);
            }}
          >
            <Trash2 size={ICON_SIZE.SM} />
            <span>{isUnused ? 'Delete Unused Asset' : 'Delete Asset (In Use)'}</span>
          </button>
        </div>
      </div>

      {confirmDeleteOpen ? (() => {
        const content = buildAssetDeleteConfirmContent([
          { name: entry.name, inUse: !isUnused },
        ]);
        return (
          <ConfirmDialog
            open
            danger
            title={content.title}
            description={content.description}
            confirmLabel={content.confirmLabel}
            onConfirm={() => {
              setConfirmDeleteOpen(false);
              void app.forceDeleteAsset(entry.id);
            }}
            onCancel={() => setConfirmDeleteOpen(false)}
          />
        );
      })() : null}
    </div>
  );
}
