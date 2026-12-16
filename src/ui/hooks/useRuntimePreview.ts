import { useCallback, useEffect, useRef, useState } from 'react';
import type { EditorApp } from '../../editor/EditorApp';

export interface RuntimePreviewState {
  previewOpen: boolean;
  previewBuilding: boolean;
  previewBlobUrl: string | null;
  handlePreviewScene: () => void;
  handleClosePreview: () => void;
  handleOpenPreviewInNewTab: () => void;
}

export function useRuntimePreview(app: EditorApp): RuntimePreviewState {
  const previewingRef = useRef(false);
  const previewBlobRef = useRef<Blob | null>(null);
  const overlayPreviewUrlRef = useRef<string | null>(null);
  const detachedPreviewUrlRef = useRef<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBuilding, setPreviewBuilding] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    app.setViewportRenderPaused(previewOpen);
    return () => {
      app.setViewportRenderPaused(false);
    };
  }, [app, previewOpen]);

  useEffect(() => {
    return () => {
      if (overlayPreviewUrlRef.current) {
        URL.revokeObjectURL(overlayPreviewUrlRef.current);
        overlayPreviewUrlRef.current = null;
      }
      if (detachedPreviewUrlRef.current) {
        URL.revokeObjectURL(detachedPreviewUrlRef.current);
        detachedPreviewUrlRef.current = null;
      }
      previewBlobRef.current = null;
    };
  }, []);

  const handleClosePreview = useCallback(() => {
    setPreviewOpen(false);
    setPreviewBuilding(false);
    setPreviewBlobUrl(null);
    if (overlayPreviewUrlRef.current) {
      URL.revokeObjectURL(overlayPreviewUrlRef.current);
      overlayPreviewUrlRef.current = null;
    }
  }, []);

  const handleOpenPreviewInNewTab = useCallback(() => {
    const blob = previewBlobRef.current;
    if (!blob) return;
    if (detachedPreviewUrlRef.current) {
      URL.revokeObjectURL(detachedPreviewUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(blob);
    detachedPreviewUrlRef.current = nextUrl;
    const opened = window.open(nextUrl, '_blank');
    if (!opened) {
      app.notify(
        'warn',
        'Popup blocked. Allow popups for this site to open in a new tab.',
        'Preview'
      );
    }
  }, [app]);

  const handlePreviewScene = useCallback(() => {
    if (previewingRef.current) return;
    previewingRef.current = true;
    setPreviewOpen(true);
    setPreviewBuilding(true);
    if (overlayPreviewUrlRef.current) {
      URL.revokeObjectURL(overlayPreviewUrlRef.current);
      overlayPreviewUrlRef.current = null;
    }
    setPreviewBlobUrl(null);

    void app
      .exportStandaloneHtmlBlob({
        autoPlayAnimation: true,
        useCurrentCameraView: true,
        preventUnderFloor: true,
      })
      .then(({ blob }) => {
        previewBlobRef.current = blob;
        const blobUrl = URL.createObjectURL(blob);
        overlayPreviewUrlRef.current = blobUrl;
        setPreviewBlobUrl(blobUrl);
        setPreviewBuilding(false);
      })
      .catch((err) => {
        setPreviewOpen(false);
        setPreviewBuilding(false);
        const msg = err instanceof Error ? err.message : String(err);
        app.notify('error', `Preview failed: ${msg}`, 'Preview');
      })
      .finally(() => {
        previewingRef.current = false;
      });
  }, [app]);

  return {
    previewOpen,
    previewBuilding,
    previewBlobUrl,
    handlePreviewScene,
    handleClosePreview,
    handleOpenPreviewInNewTab,
  };
}
