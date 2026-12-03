import { useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_KIND, type AssetKind } from '../../../editor/core/AssetRegistry';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { VIEWPORT_LAYOUT } from '../../../editor/core/RenderDiagnosticsTypes';
import { PLAYBACK_STATE } from '../../../editor/core/RuntimeSimulationTypes';
import { ASSET_DRAG_MIME, getAssetKindDragMime } from '../../components/AssetSlot';
import { ViewportToolbar } from '../../components/ViewportToolbar';
import { ViewportViewCube } from './ViewportViewCube';
import { useEditorApp } from '../../EditorAppContext';
import {
  useHierarchyRevision,
  usePlaybackState,
  useViewportConfig,
} from '../../hooks/useEditorState';
import styles from './ViewportPanel.module.css';

export function ViewportPanel() {
  const app = useEditorApp();
  const canvasStageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gizmoTooltipRef = useRef<HTMLDivElement | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [isAssetDragOver, setIsAssetDragOver] = useState(false);
  const viewportConfig = useViewportConfig();
  const hierarchyRevision = useHierarchyRevision();
  const playback = usePlaybackState();

  const pipCameraName = useMemo(() => {
    if (!viewportConfig.pipCameraNodeId) return null;
    const node = app.idMap.getObject<{ name?: string }>(viewportConfig.pipCameraNodeId);
    return node?.name || 'Camera';
  }, [app, viewportConfig.pipCameraNodeId, hierarchyRevision]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const canvasStage = canvasStageRef.current;
    if (!canvas || !canvasStage) return;

    let disposed = false;

    const unsubScene = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, () => {
      setInitError(app.viewport.initError);
    });

    const unsubReady = app.viewport.onReady(() => {
      void app.restoreAutoSnapshot().then((restored) => {
        if (disposed || !app.viewport.isReady) return;
        if (!restored && app.viewport.getUserSceneChildren().length === 0) {
          app.populateDefaultScene({ includeBox: true });
        }
      });
    });

    void app.viewport.mount(canvas);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      app.viewport.requestResize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(canvasStage);

    const unsubGizmoFeedback = app.viewport.onGizmoDragFeedback(
      (active, clientX, clientY, label) => {
        const tooltip = gizmoTooltipRef.current;
        if (!tooltip) return;
        if (!active) {
          tooltip.style.opacity = '0';
          return;
        }
        const stageRect = canvasStage.getBoundingClientRect();
        const x = Math.max(8, Math.min(stageRect.width - 140, clientX - stageRect.left + 14));
        const y = Math.max(8, Math.min(stageRect.height - 30, clientY - stageRect.top + 14));
        tooltip.textContent = label;
        tooltip.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        tooltip.style.opacity = '1';
      }
    );

    return () => {
      disposed = true;
      observer.disconnect();
      unsubGizmoFeedback();
      unsubReady();
      unsubScene();
      app.viewport.unmount();
    };
  }, [app]);

  return (
    <div className={styles.viewportContainer}>
      <ViewportToolbar />
      <div
        ref={canvasStageRef}
        className={styles.canvasStage}
        onDragOver={(event) => {
          const types = event.dataTransfer.types;
          if (types.includes(getAssetKindDragMime(ASSET_KIND.GLTF)) || types.includes('Files')) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
            if (!isAssetDragOver) {
              setIsAssetDragOver(true);
            }
          }
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          if (isAssetDragOver) {
            setIsAssetDragOver(false);
          }
        }}
        onDrop={(event) => {
          const rawAsset = event.dataTransfer.getData(ASSET_DRAG_MIME);
          const droppedFiles = event.dataTransfer.files;
          if (!rawAsset && (!droppedFiles || droppedFiles.length === 0)) return;

          event.preventDefault();
          event.stopPropagation();
          setIsAssetDragOver(false);

          const dropWorldPos = app.viewport.screenToGroundPoint(event.clientX, event.clientY);

          if (rawAsset) {
            try {
              const parsed = JSON.parse(rawAsset) as { id?: string; kind?: AssetKind };
              if (parsed.id && parsed.kind === ASSET_KIND.GLTF) {
                void app.instantiateGltfAsset(parsed.id, dropWorldPos);
              }
            } catch {
              // Ignore malformed drag payload.
            }
            return;
          }

          if (droppedFiles && droppedFiles.length > 0) {
            const snapshot = Array.from(droppedFiles);
            void app.importAssetFiles(snapshot).then((entries) => {
              let gltfIdx = 0;
              for (let i = 0; i < entries.length; i += 1) {
                if (entries[i].kind === ASSET_KIND.GLTF) {
                  const pos = dropWorldPos
                    ? {
                        x: dropWorldPos.x + gltfIdx * 1.5,
                        y: dropWorldPos.y,
                        z: dropWorldPos.z,
                      }
                    : null;
                  gltfIdx += 1;
                  void app.instantiateGltfAsset(entries[i].id, pos);
                }
              }
            });
          }
        }}
      >
        <canvas ref={canvasRef} className={styles.canvas} />
        <div
          ref={gizmoTooltipRef}
          className={styles.gizmoTooltip}
          data-testid="gizmo-drag-tooltip"
          aria-hidden="true"
        />
        {viewportConfig.showViewCube &&
        viewportConfig.layout !== VIEWPORT_LAYOUT.QUAD &&
        playback.state === PLAYBACK_STATE.EDIT ? (
          <ViewportViewCube />
        ) : null}
        {viewportConfig.layout === VIEWPORT_LAYOUT.QUAD ? (
          <div className={styles.quadOverlay} data-testid="quad-viewport-overlay">
            <div className={styles.quadDividerH} />
            <div className={styles.quadDividerV} />
            <span className={styles.quadLabelTL}>Perspective</span>
            <span className={styles.quadLabelTR}>Top (Ortho)</span>
            <span className={styles.quadLabelBL}>Front (Ortho)</span>
            <span className={styles.quadLabelBR}>Right (Ortho)</span>
          </div>
        ) : null}
        {viewportConfig.pipCameraNodeId ? (
          <div className={styles.pipFrame} data-testid="camera-pip-overlay">
            <div className={styles.pipBadge}>
              <span>PIP: {pipCameraName}</span>
              <button
                type="button"
                className={styles.pipCloseBtn}
                title="Close Camera Preview"
                aria-label="Close Camera Preview"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  app.setPipCameraNode(null);
                }}
              >
                ×
              </button>
            </div>
          </div>
        ) : null}
        {playback.state !== PLAYBACK_STATE.EDIT ? (
          <div className={styles.simulationFrame} data-testid="simulation-overlay">
            <span className={styles.simulationBadge}>
              {playback.state === PLAYBACK_STATE.PLAYING
                ? 'Simulation Playing'
                : 'Simulation Paused'}
            </span>
          </div>
        ) : null}
        {isAssetDragOver ? (
          <div className={styles.dropOverlay}>
            Drop 3D Model (.glb/.gltf) to place in Scene (other files import to Asset Browser)
          </div>
        ) : null}
        {initError ? <div className={styles.errorOverlay}>{initError}</div> : null}
      </div>
    </div>
  );
}
