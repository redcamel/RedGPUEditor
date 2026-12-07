import { Move } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_KIND, type AssetKind } from '../../../editor/core/AssetRegistry';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { VIEWPORT_LAYOUT } from '../../../editor/core/RenderDiagnosticsTypes';
import { EditorTooltip } from '../../components/EditorTooltip';
import { ViewportToolbar } from '../../components/ViewportToolbar';
import { ViewportControlsPopover } from './ViewportControlsPopover';
import { ViewportViewCube } from './ViewportViewCube';
import { useEditorApp } from '../../EditorAppContext';
import { useHierarchyRevision, useViewportConfig } from '../../hooks/useEditorState';
import {
  clearActiveDraggedAsset,
  getActiveDraggedAsset,
  hasDraggedAssetKind,
  hasExternalImageDragItem,
  isExternalFileDrag,
  readDraggedAsset,
} from '../../utils/assetDragPayload';
import {
  VIEWPORT_DROP_MODE,
  resolveViewportDropPreview,
} from './viewportDropResolver';
import styles from './ViewportPanel.module.css';

interface PendingDragHover {
  clientX: number;
  clientY: number;
  ctrlKey: boolean;
  assetKind: AssetKind | null;
  assetName: string | null;
  isExternalFiles: boolean;
  isExternalImageHint: boolean;
}

function detectDraggedAssetKind(dt: Pick<DataTransfer, 'types'>): AssetKind | null {
  const active = getActiveDraggedAsset();
  if (active) return active.kind;
  if (hasDraggedAssetKind(dt, ASSET_KIND.GLTF)) return ASSET_KIND.GLTF;
  if (hasDraggedAssetKind(dt, ASSET_KIND.MATERIAL)) return ASSET_KIND.MATERIAL;
  if (hasDraggedAssetKind(dt, ASSET_KIND.TEXTURE)) return ASSET_KIND.TEXTURE;
  if (hasDraggedAssetKind(dt, ASSET_KIND.HDR)) return ASSET_KIND.HDR;
  return null;
}

export function ViewportPanel() {
  const app = useEditorApp();
  const canvasStageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gizmoTooltipRef = useRef<HTMLDivElement | null>(null);
  const marqueeBoxRef = useRef<HTMLDivElement | null>(null);
  const dropHudRef = useRef<HTMLDivElement | null>(null);
  const dropHudTitleRef = useRef<HTMLSpanElement | null>(null);
  const dropHudDetailRef = useRef<HTMLSpanElement | null>(null);
  const hdrDropFrameRef = useRef<HTMLDivElement | null>(null);
  const dragPreviewRafRef = useRef<number>(0);
  const pendingDragRef = useRef<PendingDragHover | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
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

    const clearDropUi = () => {
      if (dragPreviewRafRef.current !== 0) {
        cancelAnimationFrame(dragPreviewRafRef.current);
        dragPreviewRafRef.current = 0;
      }
      pendingDragRef.current = null;
      if (dropHudRef.current) {
        dropHudRef.current.style.opacity = '0';
        dropHudRef.current.dataset.visible = 'false';
      }
      if (hdrDropFrameRef.current) {
        hdrDropFrameRef.current.style.opacity = '0';
        hdrDropFrameRef.current.dataset.visible = 'false';
      }
      app.viewport.clearDropPreviews();
    };
    window.addEventListener('dragend', clearDropUi);

    return () => {
      disposed = true;
      window.removeEventListener('dragend', clearDropUi);
      clearDropUi();
      observer.disconnect();
      unsubMarquee();
      unsubGizmoFeedback();
      unsubReady();
      unsubScene();
      app.viewport.unmount();
    };
  }, [app]);

  const clearDropPreviewUi = useCallback(() => {
    if (dragPreviewRafRef.current !== 0) {
      cancelAnimationFrame(dragPreviewRafRef.current);
      dragPreviewRafRef.current = 0;
    }
    pendingDragRef.current = null;
    if (dropHudRef.current) {
      dropHudRef.current.style.opacity = '0';
      dropHudRef.current.dataset.visible = 'false';
    }
    if (hdrDropFrameRef.current) {
      hdrDropFrameRef.current.style.opacity = '0';
      hdrDropFrameRef.current.dataset.visible = 'false';
    }
    app.viewport.clearDropPreviews();
  }, [app]);

  const evaluateDropPreview = useCallback(
    (pending: PendingDragHover) => {
      const needsNodePick =
        pending.assetKind === ASSET_KIND.MATERIAL ||
        pending.assetKind === ASSET_KIND.TEXTURE ||
        (pending.isExternalFiles && pending.isExternalImageHint);
      const needsGround =
        pending.assetKind === ASSET_KIND.GLTF ||
        (pending.isExternalFiles && !pending.isExternalImageHint);

      const hitNodeId = needsNodePick
        ? app.viewport.pickNodeAtScreenPoint(pending.clientX, pending.clientY)
        : null;
      const hitNode = hitNodeId ? app.idMap.getObject<{ name?: string }>(hitNodeId) : null;
      const isHitLocked = hitNodeId ? app.isNodeEffectivelyLocked(hitNodeId) : false;
      const isPbrTarget = hitNodeId ? app.getPBRMaterialState(hitNodeId) !== null : false;
      const isSpriteTarget = hitNodeId
        ? app.getSprite3DState(hitNodeId) !== null || app.getSpriteSheet3DState(hitNodeId) !== null
        : false;
      const groundPoint =
        needsGround || (pending.isExternalFiles && !hitNodeId)
          ? app.viewport.screenToGroundPoint(pending.clientX, pending.clientY)
          : null;

      return resolveViewportDropPreview({
        assetKind: pending.assetKind,
        assetName: pending.assetName,
        isExternalFiles: pending.isExternalFiles,
        isExternalImageHint: pending.isExternalImageHint,
        hitNodeId,
        hitNodeName: hitNode?.name ?? hitNodeId,
        isHitLocked,
        isPbrTarget,
        isSpriteTarget,
        selectedIds: app.state.selectedIds,
        isNodeValidForMaterial: (id) =>
          !app.isNodeEffectivelyLocked(id) && app.getPBRMaterialState(id) !== null,
        isNodeValidForTexture: (id) =>
          !app.isNodeEffectivelyLocked(id) &&
          (app.getSprite3DState(id) !== null ||
            app.getSpriteSheet3DState(id) !== null ||
            app.getPBRMaterialState(id) !== null),
        groundPoint,
        snapEnabled: app.state.snapEnabled || pending.ctrlKey,
      });
    },
    [app]
  );

  const flushDropPreviewFrame = useCallback(() => {
    dragPreviewRafRef.current = 0;
    const pending = pendingDragRef.current;
    const stage = canvasStageRef.current;
    if (!pending || !stage) return;

    const preview = evaluateDropPreview(pending);

    if (preview.mode === VIEWPORT_DROP_MODE.PLACEMENT) {
      app.viewport.setDropPlacementPreview(preview.placementPoint, preview.snapped);
    } else if (preview.mode === VIEWPORT_DROP_MODE.TARGET_VALID) {
      app.viewport.setDropHoverTargets(preview.highlightNodeIds);
    } else {
      app.viewport.clearDropPreviews();
    }

    if (hdrDropFrameRef.current) {
      const showHdrFrame = preview.mode === VIEWPORT_DROP_MODE.ENVIRONMENT;
      hdrDropFrameRef.current.style.opacity = showHdrFrame ? '1' : '0';
      hdrDropFrameRef.current.dataset.visible = showHdrFrame ? 'true' : 'false';
    }

    const hud = dropHudRef.current;
    const titleEl = dropHudTitleRef.current;
    const detailEl = dropHudDetailRef.current;
    if (hud && titleEl && detailEl) {
      if (preview.mode === VIEWPORT_DROP_MODE.NONE) {
        hud.style.opacity = '0';
        hud.dataset.visible = 'false';
        return;
      }
      titleEl.textContent = preview.hudTitle;
      detailEl.textContent = preview.hudDetail;
      hud.dataset.tone = preview.hudTone;

      const rect = stage.getBoundingClientRect();
      const hudWidth = Math.max(160, hud.offsetWidth || 180);
      const hudHeight = Math.max(38, hud.offsetHeight || 42);
      const rawX = pending.clientX - rect.left + 16;
      const rawY = pending.clientY - rect.top + 18;
      const x = Math.max(8, Math.min(rect.width - hudWidth - 8, rawX));
      const y = Math.max(8, Math.min(rect.height - hudHeight - 8, rawY));
      hud.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      hud.style.opacity = '1';
      hud.dataset.visible = 'true';
    }
  }, [app, evaluateDropPreview]);

  return (
    <div className={styles.viewportContainer}>
      <ViewportToolbar />
      <div
        ref={canvasStageRef}
        className={styles.canvasStage}
        onDragOver={(event) => {
          const active = getActiveDraggedAsset();
          const assetKind = detectDraggedAssetKind(event.dataTransfer) ?? active?.kind ?? null;
          const externalFiles = assetKind === null && isExternalFileDrag(event.dataTransfer);
          if (!assetKind && !externalFiles) return;

          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';

          pendingDragRef.current = {
            clientX: event.clientX,
            clientY: event.clientY,
            ctrlKey: event.ctrlKey || event.metaKey,
            assetKind,
            assetName: active?.name ?? null,
            isExternalFiles: externalFiles,
            isExternalImageHint: externalFiles && hasExternalImageDragItem(event.dataTransfer),
          };
          if (dragPreviewRafRef.current === 0) {
            dragPreviewRafRef.current = requestAnimationFrame(flushDropPreviewFrame);
          }
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          clearDropPreviewUi();
        }}
        onDrop={(event) => {
          const payload = readDraggedAsset(event.dataTransfer);
          const droppedFiles = event.dataTransfer.files;
          const active = getActiveDraggedAsset();
          clearDropPreviewUi();
          clearActiveDraggedAsset();
          if (!payload && (!droppedFiles || droppedFiles.length === 0)) return;

          event.preventDefault();
          event.stopPropagation();

          const ctrlKey = event.ctrlKey || event.metaKey;

          if (payload) {
            if (payload.kind === ASSET_KIND.HDR) {
              app.applyEnvironmentAsset(payload.id);
              return;
            }
            if (payload.kind === ASSET_KIND.GLTF) {
              const preview = evaluateDropPreview({
                clientX: event.clientX,
                clientY: event.clientY,
                ctrlKey,
                assetKind: ASSET_KIND.GLTF,
                assetName: active?.name ?? null,
                isExternalFiles: false,
                isExternalImageHint: false,
              });
              void app.instantiateGltfAsset(payload.id, preview.placementPoint);
              return;
            }
            if (payload.kind === ASSET_KIND.MATERIAL) {
              const hitNodeId = app.viewport.pickNodeAtScreenPoint(event.clientX, event.clientY);
              if (hitNodeId) {
                const selected = app.state.selectedIds;
                const targetIds =
                  selected.length > 1 && selected.includes(hitNodeId) ? selected : [hitNodeId];
                app.assignSharedMaterial(targetIds, payload.id);
              }
              return;
            }
            if (payload.kind === ASSET_KIND.TEXTURE) {
              const hitNodeId = app.viewport.pickNodeAtScreenPoint(event.clientX, event.clientY);
              if (hitNodeId) {
                const selected = app.state.selectedIds;
                const targetIds =
                  selected.length > 1 && selected.includes(hitNodeId) ? selected : [hitNodeId];
                for (let i = 0; i < targetIds.length; i += 1) {
                  const id = targetIds[i];
                  if (app.isNodeEffectivelyLocked(id)) continue;
                  if (app.getSprite3DState(id) !== null) {
                    app.setSprite3DState(id, { textureAssetId: payload.id });
                  } else if (app.getSpriteSheet3DState(id) !== null) {
                    app.setSpriteSheet3DState(id, { textureAssetId: payload.id });
                  } else if (app.getPBRMaterialState(id) !== null) {
                    app.setPBRMaterialState(id, { baseColorTextureId: payload.id });
                  }
                }
              }
            }
            return;
          }

          const dropPreview = evaluateDropPreview({
            clientX: event.clientX,
            clientY: event.clientY,
            ctrlKey,
            assetKind: null,
            assetName: null,
            isExternalFiles: true,
            isExternalImageHint: false,
          });
          const dropWorldPos = dropPreview.placementPoint;
          const droppedHitNodeId = app.viewport.pickNodeAtScreenPoint(event.clientX, event.clientY);

          if (droppedFiles && droppedFiles.length > 0) {
            const snapshot = Array.from(droppedFiles);
            void app.importAssetFiles(snapshot).then((entries) => {
              let gltfIdx = 0;
              let appliedTexture = false;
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
                  !appliedTexture &&
                  droppedHitNodeId &&
                  !app.isNodeEffectivelyLocked(droppedHitNodeId) &&
                  entry.kind === ASSET_KIND.TEXTURE
                ) {
                  if (app.getSprite3DState(droppedHitNodeId) !== null) {
                    app.setSprite3DState(droppedHitNodeId, { textureAssetId: entry.id });
                    appliedTexture = true;
                  } else if (app.getSpriteSheet3DState(droppedHitNodeId) !== null) {
                    app.setSpriteSheet3DState(droppedHitNodeId, { textureAssetId: entry.id });
                    appliedTexture = true;
                  } else if (app.getPBRMaterialState(droppedHitNodeId) !== null) {
                    app.setPBRMaterialState(droppedHitNodeId, { baseColorTextureId: entry.id });
                    appliedTexture = true;
                  }
                } else if (entry.kind === ASSET_KIND.HDR) {
                  app.applyEnvironmentAsset(entry.id);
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
        <div
          ref={hdrDropFrameRef}
          className={styles.hdrDropFrame}
          data-testid="viewport-hdr-drop-frame"
          aria-hidden="true"
        />
        <div
          ref={dropHudRef}
          className={styles.dropHud}
          data-testid="viewport-drop-hud"
          aria-hidden="true"
        >
          <span ref={dropHudTitleRef} className={styles.dropHudTitle} />
          <span ref={dropHudDetailRef} className={styles.dropHudDetail} />
        </div>
        {initError ? <div className={styles.errorOverlay}>{initError}</div> : null}
      </div>
    </div>
  );
}
