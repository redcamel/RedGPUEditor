import { Move } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { VIEWPORT_LAYOUT } from '../../../editor/core/RenderDiagnosticsTypes';
import { EditorTooltip } from '../../components/EditorTooltip';
import { ViewportToolbar } from '../../components/ViewportToolbar';
import { ViewportControlsPopover } from './ViewportControlsPopover';
import { ViewportViewCube } from './ViewportViewCube';
import { useEditorApp } from '../../EditorAppContext';
import { useHierarchyRevision, useViewportConfig } from '../../hooks/useEditorState';
import {
  hasDraggedAssetKind,
  isExternalFileDrag,
  readDraggedAsset,
} from '../../utils/assetDragPayload';
import styles from './ViewportPanel.module.css';

export function ViewportPanel() {
  const app = useEditorApp();
  const canvasStageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gizmoTooltipRef = useRef<HTMLDivElement | null>(null);
  const marqueeBoxRef = useRef<HTMLDivElement | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [isAssetDragOver, setIsAssetDragOver] = useState(false);
  const [quadSplit, setQuadSplit] = useState<{ x: number; y: number }>(() => app.viewport.quadSplit);
  const viewportConfig = useViewportConfig();
  const hierarchyRevision = useHierarchyRevision();

  const applyQuadSplit = useCallback(
    (nextX: number, nextY: number) => {
      const clampedX = Math.max(0.2, Math.min(0.8, nextX));
      const clampedY = Math.max(0.2, Math.min(0.8, nextY));
      app.viewport.setQuadSplit(clampedX, clampedY);
      setQuadSplit({ x: clampedX, y: clampedY });
    },
    [app]
  );

  const startQuadSplitDrag = useCallback(
    (mode: 'x' | 'y' | 'both', event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      const stage = canvasStageRef.current;
      if (!stage) return;
      event.preventDefault();
      event.stopPropagation();

      const updateFromClient = (clientX: number, clientY: number) => {
        const rect = stage.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const current = app.viewport.quadSplit;
        const nextX =
          mode === 'x' || mode === 'both' ? (clientX - rect.left) / rect.width : current.x;
        const nextY =
          mode === 'y' || mode === 'both' ? (clientY - rect.top) / rect.height : current.y;
        applyQuadSplit(nextX, nextY);
      };

      const handleMove = (moveEvent: PointerEvent) => {
        if (moveEvent.buttons === 0) {
          cleanup();
          return;
        }
        updateFromClient(moveEvent.clientX, moveEvent.clientY);
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', cleanup);
        window.removeEventListener('pointercancel', cleanup);
        window.removeEventListener('blur', cleanup);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', cleanup);
      window.addEventListener('pointercancel', cleanup);
      window.addEventListener('blur', cleanup);
    },
    [app, applyQuadSplit]
  );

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

    const unsubMarquee = app.viewport.onMarqueeChange((rect) => {
      const box = marqueeBoxRef.current;
      if (!box) return;
      if (!rect.active) {
        box.style.opacity = '0';
        return;
      }
      box.style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
      box.style.width = `${rect.width}px`;
      box.style.height = `${rect.height}px`;
      box.style.opacity = '1';
    });

    return () => {
      disposed = true;
      observer.disconnect();
      unsubMarquee();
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
          if (
            hasDraggedAssetKind(event.dataTransfer, ASSET_KIND.MATERIAL) ||
            hasDraggedAssetKind(event.dataTransfer, ASSET_KIND.TEXTURE)
          ) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
            if (isAssetDragOver) {
              setIsAssetDragOver(false);
            }
            return;
          }
          if (
            hasDraggedAssetKind(event.dataTransfer, ASSET_KIND.GLTF) ||
            isExternalFileDrag(event.dataTransfer)
          ) {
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
          const payload = readDraggedAsset(event.dataTransfer);
          const droppedFiles = event.dataTransfer.files;
          if (!payload && (!droppedFiles || droppedFiles.length === 0)) return;

          event.preventDefault();
          event.stopPropagation();
          setIsAssetDragOver(false);

          if (payload) {
            if (payload.kind === ASSET_KIND.GLTF) {
              const dropWorldPos = app.viewport.screenToGroundPoint(event.clientX, event.clientY);
              void app.instantiateGltfAsset(payload.id, dropWorldPos);
            } else if (payload.kind === ASSET_KIND.MATERIAL) {
              const hitNodeId = app.viewport.pickNodeAtScreenPoint(event.clientX, event.clientY);
              if (hitNodeId) {
                const selected = app.state.selectedIds;
                const targetIds =
                  selected.length > 1 && selected.includes(hitNodeId) ? selected : [hitNodeId];
                app.assignSharedMaterial(targetIds, payload.id);
              }
            } else if (payload.kind === ASSET_KIND.TEXTURE) {
              const hitNodeId = app.viewport.pickNodeAtScreenPoint(event.clientX, event.clientY);
              if (hitNodeId) {
                const selected = app.state.selectedIds;
                const targetIds =
                  selected.length > 1 && selected.includes(hitNodeId) ? selected : [hitNodeId];
                for (let i = 0; i < targetIds.length; i += 1) {
                  const id = targetIds[i];
                  if (app.getSprite3DState(id) !== null) {
                    app.setSprite3DState(id, { textureAssetId: payload.id });
                  } else if (app.getSpriteSheet3DState(id) !== null) {
                    app.setSpriteSheet3DState(id, { textureAssetId: payload.id });
                  }
                }
              }
            }
            return;
          }

          const dropWorldPos = app.viewport.screenToGroundPoint(event.clientX, event.clientY);
          const droppedHitNodeId = app.viewport.pickNodeAtScreenPoint(event.clientX, event.clientY);

          if (droppedFiles && droppedFiles.length > 0) {
            const snapshot = Array.from(droppedFiles);
            void app.importAssetFiles(snapshot).then((entries) => {
              let gltfIdx = 0;
              let appliedSpriteTex = false;
              for (let i = 0; i < entries.length; i += 1) {
                const entry = entries[i];
                if (entry.kind === ASSET_KIND.GLTF) {
                  const pos = dropWorldPos
                    ? {
                        x: dropWorldPos.x + gltfIdx * 1.5,
                        y: dropWorldPos.y,
                        z: dropWorldPos.z,
                      }
                    : null;
                  gltfIdx += 1;
                  void app.instantiateGltfAsset(entry.id, pos);
                } else if (
                  !appliedSpriteTex &&
                  droppedHitNodeId &&
                  entry.kind === ASSET_KIND.TEXTURE
                ) {
                  if (app.getSprite3DState(droppedHitNodeId) !== null) {
                    app.setSprite3DState(droppedHitNodeId, { textureAssetId: entry.id });
                    appliedSpriteTex = true;
                  } else if (app.getSpriteSheet3DState(droppedHitNodeId) !== null) {
                    app.setSpriteSheet3DState(droppedHitNodeId, { textureAssetId: entry.id });
                    appliedSpriteTex = true;
                  }
                }
              }
            });
          }
        }}
      >
        <canvas ref={canvasRef} className={styles.canvas} />
        <div
          ref={marqueeBoxRef}
          className={styles.marqueeBox}
          data-testid="viewport-marquee-box"
          aria-hidden="true"
        />
        <div
          ref={gizmoTooltipRef}
          className={styles.gizmoTooltip}
          data-testid="gizmo-drag-tooltip"
          aria-hidden="true"
        />
        {viewportConfig.layout !== VIEWPORT_LAYOUT.QUAD ? <ViewportControlsPopover /> : null}
        {viewportConfig.showViewCube ? (
          <ViewportViewCube
            isQuad={viewportConfig.layout === VIEWPORT_LAYOUT.QUAD}
            quadSplitX={quadSplit.x}
          />
        ) : null}
        {viewportConfig.layout === VIEWPORT_LAYOUT.QUAD ? (
          <div className={styles.quadOverlay} data-testid="quad-viewport-overlay">
            <div
              className={styles.quadDividerH}
              style={{ top: `${(quadSplit.y * 100).toFixed(3)}%` }}
              onPointerDown={(event) => startQuadSplitDrag('y', event)}
              onDoubleClick={(event) => {
                event.stopPropagation();
                applyQuadSplit(quadSplit.x, 0.5);
              }}
            />
            <div
              className={styles.quadDividerV}
              style={{ left: `${(quadSplit.x * 100).toFixed(3)}%` }}
              onPointerDown={(event) => startQuadSplitDrag('x', event)}
              onDoubleClick={(event) => {
                event.stopPropagation();
                applyQuadSplit(0.5, quadSplit.y);
              }}
            />
            <EditorTooltip content="Drag to resize 4-View split (Double-click to reset 50/50)">
              <button
                type="button"
                className={styles.quadCenterHandle}
                style={{
                  left: `${(quadSplit.x * 100).toFixed(3)}%`,
                  top: `${(quadSplit.y * 100).toFixed(3)}%`,
                }}
                data-testid="quad-split-center-handle"
                aria-label="Resize 4-View split"
                onPointerDown={(event) => startQuadSplitDrag('both', event)}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  applyQuadSplit(0.5, 0.5);
                }}
              >
                <Move size={10} />
              </button>
            </EditorTooltip>
            <span
              className={styles.quadLabelTL}
              style={{ bottom: `calc(${((1 - quadSplit.y) * 100).toFixed(3)}% + 8px)` }}
            >
              Perspective
            </span>
            <span
              className={styles.quadLabelTR}
              style={{
                left: `calc(${(quadSplit.x * 100).toFixed(3)}% + 8px)`,
                bottom: `calc(${((1 - quadSplit.y) * 100).toFixed(3)}% + 8px)`,
              }}
            >
              Top (Ortho)
            </span>
            <span className={styles.quadLabelBL}>Front (Ortho)</span>
            <span
              className={styles.quadLabelBR}
              style={{ left: `calc(${(quadSplit.x * 100).toFixed(3)}% + 8px)` }}
            >
              Right (Ortho)
            </span>
          </div>
        ) : null}
        {viewportConfig.pipCameraNodeId ? (
          <div className={styles.pipFrame} data-testid="camera-pip-overlay">
            <div className={styles.pipBadge}>
              <span>PIP: {pipCameraName}</span>
              <EditorTooltip content="Close Camera Preview">
                <button
                  type="button"
                  className={styles.pipCloseBtn}
                  aria-label="Close Camera Preview"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    app.setPipCameraNode(null);
                  }}
                >
                  ×
                </button>
              </EditorTooltip>
            </div>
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
