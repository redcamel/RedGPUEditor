import { useCallback, useEffect, useRef, type DragEvent, type RefObject } from 'react';
import type { EditorApp } from '../../../editor/EditorApp';
import { ASSET_KIND, type AssetKind } from '../../../editor/core/AssetRegistry';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { isSceneProjectFilename } from '../../../editor/serialization/LocalSceneFileBridge';
import {
  clearActiveDraggedAsset,
  getActiveDraggedAsset,
  hasDraggedAssetKind,
  hasExternalImageDragItem,
  isExternalFileDrag,
  readDraggedAsset,
  readDraggedAssetIds,
} from '../../utils/assetDragPayload';
import { collectDroppedAssetSources } from '../../utils/droppedFilesCollector';
import {
  VIEWPORT_DROP_MODE,
  resolveViewportDropPreview,
} from './viewportDropResolver';

interface PendingDragHover {
  clientX: number;
  clientY: number;
  ctrlKey: boolean;
  assetKind: AssetKind | null;
  assetName: string | null;
  assetCount: number;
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

export interface UseViewportAssetDropParams {
  app: EditorApp;
  canvasStageRef: RefObject<HTMLDivElement | null>;
}

export function useViewportAssetDrop({ app, canvasStageRef }: UseViewportAssetDropParams) {
  const dropHudRef = useRef<HTMLDivElement | null>(null);
  const dropHudTitleRef = useRef<HTMLSpanElement | null>(null);
  const dropHudDetailRef = useRef<HTMLSpanElement | null>(null);
  const dropFrameRef = useRef<HTMLDivElement | null>(null);
  const dragPreviewRafRef = useRef<number>(0);
  const pendingDragRef = useRef<PendingDragHover | null>(null);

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
    if (dropFrameRef.current) {
      dropFrameRef.current.style.opacity = '0';
      dropFrameRef.current.dataset.visible = 'false';
    }
    app.viewport.clearDropPreviews();
  }, [app]);

  useEffect(() => {
    window.addEventListener('dragend', clearDropPreviewUi);
    return () => {
      window.removeEventListener('dragend', clearDropPreviewUi);
      clearDropPreviewUi();
    };
  }, [clearDropPreviewUi]);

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
      const isParticleTarget = hitNodeId ? app.getParticleEmitterState(hitNodeId) !== null : false;
      const groundPoint =
        needsGround || (pending.isExternalFiles && !hitNodeId)
          ? app.viewport.screenToGroundPoint(pending.clientX, pending.clientY)
          : null;

      return resolveViewportDropPreview({
        assetKind: pending.assetKind,
        assetName: pending.assetName,
        assetCount: pending.assetCount,
        isExternalFiles: pending.isExternalFiles,
        isExternalImageHint: pending.isExternalImageHint,
        hitNodeId,
        hitNodeName: hitNode?.name ?? hitNodeId,
        isHitLocked,
        isPbrTarget,
        isSpriteTarget,
        isParticleTarget,
        selectedIds: app.state.selectedIds,
        isNodeValidForMaterial: (id) =>
          !app.isNodeEffectivelyLocked(id) && app.getPBRMaterialState(id) !== null,
        isNodeValidForTexture: (id) =>
          !app.isNodeEffectivelyLocked(id) &&
          (app.getSprite3DState(id) !== null ||
            app.getSpriteSheet3DState(id) !== null ||
            app.getParticleEmitterState(id) !== null ||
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

    if (dropFrameRef.current) {
      const showDropFrame = preview.mode !== VIEWPORT_DROP_MODE.NONE;
      dropFrameRef.current.dataset.tone = preview.hudTone;
      dropFrameRef.current.style.opacity = showDropFrame ? '1' : '0';
      dropFrameRef.current.dataset.visible = showDropFrame ? 'true' : 'false';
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
      if (pending.isExternalFiles) {
        // Pin external OS file/folder drag HUD to top-center of viewport so it never collides
        // with the OS native folder thumbnail and "+ Copy" badge around the cursor.
        const x = Math.max(8, Math.round((rect.width - hudWidth) * 0.5));
        const y = 14;
        hud.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      } else {
        const rawX = pending.clientX - rect.left + 16;
        const rawY = pending.clientY - rect.top + 18;
        const x = Math.max(8, Math.min(rect.width - hudWidth - 8, rawX));
        const y = Math.max(8, Math.min(rect.height - hudHeight - 8, rawY));
        hud.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }
      hud.style.opacity = '1';
      hud.dataset.visible = 'true';
    }
  }, [app, canvasStageRef, evaluateDropPreview]);

  const onDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const active = getActiveDraggedAsset();
      let assetKind = detectDraggedAssetKind(event.dataTransfer) ?? active?.kind ?? null;
      let assetCount = 1;
      if (active && active.ids.length > 1) {
        let gltfCount = 0;
        for (let i = 0; i < active.ids.length; i += 1) {
          if (app.assetRegistry.get(active.ids[i])?.kind === ASSET_KIND.GLTF) {
            gltfCount += 1;
          }
        }
        if (gltfCount > 0) {
          assetKind = ASSET_KIND.GLTF;
          assetCount = gltfCount;
        }
      }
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
        assetCount,
        isExternalFiles: externalFiles,
        isExternalImageHint: externalFiles && hasExternalImageDragItem(event.dataTransfer),
      };
      if (dragPreviewRafRef.current === 0) {
        dragPreviewRafRef.current = requestAnimationFrame(flushDropPreviewFrame);
      }
    },
    [app, flushDropPreviewFrame]
  );

  const onDragLeave = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      clearDropPreviewUi();
    },
    [clearDropPreviewUi]
  );

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const payload = readDraggedAsset(event.dataTransfer);
      const hasExternalFiles = !payload && isExternalFileDrag(event.dataTransfer);
      const active = getActiveDraggedAsset();
      clearDropPreviewUi();
      clearActiveDraggedAsset();
      if (!payload && !hasExternalFiles) return;

      event.preventDefault();
      event.stopPropagation();

      const ctrlKey = event.ctrlKey || event.metaKey;

      if (payload) {
        const draggedIds = readDraggedAssetIds(event.dataTransfer);
        const gltfIds: string[] = [];
        for (let i = 0; i < draggedIds.length; i += 1) {
          const entry = app.assetRegistry.get(draggedIds[i]);
          if (entry?.kind === ASSET_KIND.GLTF) {
            gltfIds.push(entry.id);
          }
        }
        if (gltfIds.length === 0 && payload.kind === ASSET_KIND.GLTF) {
          gltfIds.push(payload.id);
        }

        if (gltfIds.length > 0) {
          const preview = evaluateDropPreview({
            clientX: event.clientX,
            clientY: event.clientY,
            ctrlKey,
            assetKind: ASSET_KIND.GLTF,
            assetName: active?.name ?? null,
            assetCount: gltfIds.length,
            isExternalFiles: false,
            isExternalImageHint: false,
          });
          void app.instantiateGltfAssetBatch(gltfIds, preview.placementPoint);
          return;
        }
        if (payload.kind === ASSET_KIND.HDR) {
          app.applyEnvironmentAsset(payload.id);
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
              } else if (app.getParticleEmitterState(id) !== null) {
                app.setParticleEmitterState(id, { textureAssetId: payload.id });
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
        assetCount: 1,
        isExternalFiles: true,
        isExternalImageHint: false,
      });
      const dropWorldPos = dropPreview.placementPoint;
      const droppedHitNodeId = app.viewport.pickNodeAtScreenPoint(event.clientX, event.clientY);

      if (hasExternalFiles) {
        const items = event.dataTransfer.items;
        let projectFile: File | null = null;
        let projectHandlePromise: Promise<unknown> | null = null;

        if (items && items.length > 0) {
          for (let i = 0; i < items.length; i += 1) {
            const item = items[i];
            if (item.kind !== 'file') continue;
            const file = item.getAsFile();
            if (file && isSceneProjectFilename(file.name)) {
              projectFile = file;
              const handleGetter = (
                item as DataTransferItem & {
                  getAsFileSystemHandle?: () => Promise<unknown>;
                }
              ).getAsFileSystemHandle;
              if (typeof handleGetter === 'function') {
                projectHandlePromise = handleGetter.call(item).catch(() => null);
              }
              break;
            }
          }
        } else if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
          for (let i = 0; i < event.dataTransfer.files.length; i += 1) {
            const file = event.dataTransfer.files[i];
            if (isSceneProjectFilename(file.name)) {
              projectFile = file;
              break;
            }
          }
        }

        if (projectFile) {
          const targetFile = projectFile;
          if (projectHandlePromise) {
            void projectHandlePromise.then((handle) => {
              app.eventBus.emit(EDITOR_EVENT.SCENE_FILE_DROP_REQUESTED, {
                file: targetFile,
                handle: handle ?? null,
              });
            });
          } else {
            app.eventBus.emit(EDITOR_EVENT.SCENE_FILE_DROP_REQUESTED, {
              file: targetFile,
              handle: null,
            });
          }
          return;
        }

        const readTaskId = app.beginBackgroundTask({
          category: 'asset',
          label: 'Reading dropped files',
        });
        void collectDroppedAssetSources(event.dataTransfer)
          .then((sources) => {
            app.endBackgroundTask(readTaskId);
            return sources.length > 0 ? app.importAssetFiles(sources) : [];
          })
          .catch((err) => {
            app.endBackgroundTask(readTaskId);
            throw err;
          })
          .then((entries) => {
            const externalGltfIds: string[] = [];
            let appliedTexture = false;
            for (let i = 0; i < entries.length; i += 1) {
              const entry = entries[i];
              if (entry.kind === ASSET_KIND.GLTF) {
                externalGltfIds.push(entry.id);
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
                } else if (app.getParticleEmitterState(droppedHitNodeId) !== null) {
                  app.setParticleEmitterState(droppedHitNodeId, { textureAssetId: entry.id });
                  appliedTexture = true;
                } else if (app.getPBRMaterialState(droppedHitNodeId) !== null) {
                  app.setPBRMaterialState(droppedHitNodeId, { baseColorTextureId: entry.id });
                  appliedTexture = true;
                }
              } else if (entry.kind === ASSET_KIND.HDR) {
                app.applyEnvironmentAsset(entry.id);
              }
            }
            if (externalGltfIds.length > 0) {
              void app.instantiateGltfAssetBatch(externalGltfIds, dropWorldPos);
            }
          });
      }
    },
    [app, clearDropPreviewUi, evaluateDropPreview]
  );

  return {
    dropHudRef,
    dropHudTitleRef,
    dropHudDetailRef,
    dropFrameRef,
    onDragOver,
    onDragLeave,
    onDrop,
  };
}
