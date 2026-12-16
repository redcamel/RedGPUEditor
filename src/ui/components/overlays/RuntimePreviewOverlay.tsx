import { ExternalLink, Monitor, RotateCw, Smartphone, Tablet, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ICON_SIZE } from '../../iconSizes';
import styles from './RuntimePreviewOverlay.module.css';

const PREVIEW_VIEWPORT = {
  FULL: 'full',
  TABLET: 'tablet',
  MOBILE: 'mobile',
} as const;

type PreviewViewportMode = (typeof PREVIEW_VIEWPORT)[keyof typeof PREVIEW_VIEWPORT];

export interface RuntimePreviewOverlayProps {
  open: boolean;
  sceneName: string;
  building: boolean;
  blobUrl: string | null;
  onClose: () => void;
  onOpenInNewTab: () => void;
}

export function RuntimePreviewOverlay({
  open,
  sceneName,
  building,
  blobUrl,
  onClose,
  onOpenInNewTab,
}: RuntimePreviewOverlayProps) {
  const [viewportMode, setViewportMode] = useState<PreviewViewportMode>(PREVIEW_VIEWPORT.FULL);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isFramed = viewportMode !== PREVIEW_VIEWPORT.FULL;
  const frameStyle =
    viewportMode === PREVIEW_VIEWPORT.TABLET
      ? { width: 1024, height: 768 }
      : viewportMode === PREVIEW_VIEWPORT.MOBILE
        ? { width: 390, height: 844 }
        : undefined;

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="Runtime Preview"
      data-testid="runtime-preview-overlay"
    >
      <div className={styles.topBar}>
        <div className={styles.left}>
          <span className={styles.badge}>Preview</span>
          <span className={styles.sceneTitle} title={sceneName}>
            {sceneName}
          </span>
        </div>

        <div className={styles.deviceGroup} role="radiogroup" aria-label="Preview viewport size">
          <button
            type="button"
            role="radio"
            aria-checked={viewportMode === PREVIEW_VIEWPORT.FULL}
            className={`${styles.deviceBtn} ${viewportMode === PREVIEW_VIEWPORT.FULL ? styles.deviceBtnActive : ''}`}
            onClick={() => setViewportMode(PREVIEW_VIEWPORT.FULL)}
          >
            <Monitor size={ICON_SIZE.XS} />
            <span>Full</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={viewportMode === PREVIEW_VIEWPORT.TABLET}
            className={`${styles.deviceBtn} ${viewportMode === PREVIEW_VIEWPORT.TABLET ? styles.deviceBtnActive : ''}`}
            onClick={() => setViewportMode(PREVIEW_VIEWPORT.TABLET)}
          >
            <Tablet size={ICON_SIZE.XS} />
            <span>Tablet</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={viewportMode === PREVIEW_VIEWPORT.MOBILE}
            className={`${styles.deviceBtn} ${viewportMode === PREVIEW_VIEWPORT.MOBILE ? styles.deviceBtnActive : ''}`}
            onClick={() => setViewportMode(PREVIEW_VIEWPORT.MOBILE)}
          >
            <Smartphone size={ICON_SIZE.XS} />
            <span>Mobile</span>
          </button>
        </div>

        <div className={styles.right}>
          <button
            type="button"
            className={styles.actionBtn}
            disabled={building || !blobUrl}
            title="Reload preview from start"
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            <RotateCw size={ICON_SIZE.XS} />
            <span>Reload</span>
          </button>
          <button
            type="button"
            className={styles.actionBtn}
            data-testid="runtime-preview-new-tab-btn"
            disabled={building || !blobUrl}
            title="Open runtime preview in a new browser tab"
            onClick={onOpenInNewTab}
          >
            <ExternalLink size={ICON_SIZE.XS} />
            <span>New Tab</span>
          </button>
          <button
            type="button"
            className={styles.closeBtn}
            data-testid="runtime-preview-close-btn"
            title="Close preview (Esc)"
            onClick={onClose}
          >
            <X size={ICON_SIZE.XS} />
            <span>Close</span>
          </button>
        </div>
      </div>

      <div className={`${styles.stage} ${isFramed ? styles.stageFramed : ''}`}>
        {building || !blobUrl ? (
          <div className={styles.buildingState}>Building runtime preview...</div>
        ) : (
          <iframe
            key={`${blobUrl}:${reloadNonce}`}
            src={blobUrl}
            title={`${sceneName} — Runtime Preview`}
            className={isFramed ? styles.iframeFramed : styles.iframeFull}
            style={frameStyle}
          />
        )}
      </div>
    </div>
  );
}
