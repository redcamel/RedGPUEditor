import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { EditorApp } from '../../../editor/EditorApp';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import { hasDraggedAssetKind, readDraggedAsset } from '../../utils/assetDragPayload';
import type { HierarchyTreeEntry } from './HierarchyTypes';

export const SCENE_NODE_DRAG_MIME = 'application/x-redgpu-scene-node';

export interface HierarchyDropIndicator {
  targetId: string | 'root';
  placement: DropPlacement;
}

function resolveRowPlacement(element: HTMLElement, clientY: number): DropPlacement {
  const rect = element.getBoundingClientRect();
  const ratio = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
  if (ratio < 0.25) return DROP_PLACEMENT.BEFORE;
  if (ratio > 0.75) return DROP_PLACEMENT.AFTER;
  return DROP_PLACEMENT.INSIDE;
}

export function useHierarchyDragDrop(app: EditorApp) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<HierarchyDropIndicator | null>(null);
  const draggedIdRef = useRef<string | null>(null);

  useEffect(() => {
    const clearRowDrag = () => {
      if (draggedIdRef.current !== null) {
        draggedIdRef.current = null;
        setDraggedId(null);
        setDropIndicator(null);
      }
    };
    window.addEventListener('dragend', clearRowDrag);
    return () => {
      window.removeEventListener('dragend', clearRowDrag);
    };
  }, []);

  const showRootDropHint = Boolean(
    draggedId && app.canDropRelative(draggedId, null, DROP_PLACEMENT.INSIDE)
  );

  const handleRowDragStart = (entry: HierarchyTreeEntry, event: DragEvent<HTMLDivElement>) => {
    if (entry.isGltfSubnode) {
      event.preventDefault();
      return;
    }
    draggedIdRef.current = entry.id;
    setDraggedId(entry.id);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(SCENE_NODE_DRAG_MIME, entry.id);
    event.dataTransfer.setData('text/plain', entry.id);
  };

  const handleRowDragEnd = () => {
    draggedIdRef.current = null;
    setDraggedId(null);
    setDropIndicator(null);
  };

  const handleRowDragOver = (entry: HierarchyTreeEntry, event: DragEvent<HTMLDivElement>) => {
    if (hasDraggedAssetKind(event.dataTransfer, ASSET_KIND.MATERIAL)) {
      if (
        !app.isNodeEffectivelyLocked(entry.id) &&
        app.getPBRMaterialState(entry.id) !== null
      ) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        if (
          dropIndicator?.targetId !== entry.id ||
          dropIndicator.placement !== DROP_PLACEMENT.INSIDE
        ) {
          setDropIndicator({
            targetId: entry.id,
            placement: DROP_PLACEMENT.INSIDE,
          });
        }
      }
      return;
    }
    if (hasDraggedAssetKind(event.dataTransfer, ASSET_KIND.TEXTURE)) {
      if (
        !app.isNodeEffectivelyLocked(entry.id) &&
        (app.getSprite3DState(entry.id) !== null || app.getSpriteSheet3DState(entry.id) !== null)
      ) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        if (
          dropIndicator?.targetId !== entry.id ||
          dropIndicator.placement !== DROP_PLACEMENT.INSIDE
        ) {
          setDropIndicator({
            targetId: entry.id,
            placement: DROP_PLACEMENT.INSIDE,
          });
        }
      }
      return;
    }
    const sourceId =
      draggedIdRef.current ??
      draggedId ??
      event.dataTransfer.getData('text/plain');
    if (!sourceId) return;
    const placement = resolveRowPlacement(event.currentTarget, event.clientY);
    if (app.canDropRelative(sourceId, entry.id, placement)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (
        dropIndicator?.targetId !== entry.id ||
        dropIndicator.placement !== placement
      ) {
        setDropIndicator({ targetId: entry.id, placement });
      }
    } else if (dropIndicator?.targetId === entry.id) {
      setDropIndicator(null);
    }
  };

  const handleRowDragLeave = (entry: HierarchyTreeEntry, event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    if (dropIndicator?.targetId === entry.id) {
      setDropIndicator(null);
    }
  };

  const handleRowDrop = (entry: HierarchyTreeEntry, event: DragEvent<HTMLDivElement>) => {
    const payload = readDraggedAsset(event.dataTransfer);
    if (payload) {
      event.preventDefault();
      event.stopPropagation();
      setDropIndicator(null);
      if (payload.kind === ASSET_KIND.MATERIAL) {
        const selected = app.state.selectedIds;
        const targetIds =
          selected.length > 1 && selected.includes(entry.id)
            ? selected
            : [entry.id];
        app.assignSharedMaterial(targetIds, payload.id);
      } else if (payload.kind === ASSET_KIND.TEXTURE) {
        const selected = app.state.selectedIds;
        const targetIds =
          selected.length > 1 && selected.includes(entry.id)
            ? selected
            : [entry.id];
        for (let i = 0; i < targetIds.length; i += 1) {
          const id = targetIds[i];
          if (app.getSprite3DState(id) !== null) {
            app.setSprite3DState(id, { textureAssetId: payload.id });
          } else if (app.getSpriteSheet3DState(id) !== null) {
            app.setSpriteSheet3DState(id, { textureAssetId: payload.id });
          }
        }
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const sourceId =
      draggedIdRef.current ||
      draggedId ||
      event.dataTransfer.getData('text/plain');
    const placement = resolveRowPlacement(event.currentTarget, event.clientY);
    draggedIdRef.current = null;
    setDraggedId(null);
    setDropIndicator(null);
    if (sourceId) {
      app.reparentRelative(sourceId, entry.id, placement, true);
    }
  };

  const handleRootDragOver = (event: DragEvent<HTMLDivElement>) => {
    const sourceId =
      draggedIdRef.current ??
      draggedId ??
      event.dataTransfer.getData('text/plain');
    if (sourceId && app.canDropRelative(sourceId, null, DROP_PLACEMENT.INSIDE)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (dropIndicator?.targetId !== 'root') {
        setDropIndicator({
          targetId: 'root',
          placement: DROP_PLACEMENT.INSIDE,
        });
      }
    }
  };

  const handleRootDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    if (dropIndicator?.targetId === 'root') {
      setDropIndicator(null);
    }
  };

  const handleRootDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const sourceId =
      draggedIdRef.current ||
      draggedId ||
      event.dataTransfer.getData('text/plain');
    draggedIdRef.current = null;
    setDraggedId(null);
    setDropIndicator(null);
    if (sourceId) {
      app.reparentRelative(sourceId, null, DROP_PLACEMENT.INSIDE, true);
    }
  };

  return {
    dropIndicator,
    showRootDropHint,
    handleRowDragStart,
    handleRowDragEnd,
    handleRowDragOver,
    handleRowDragLeave,
    handleRowDrop,
    handleRootDragOver,
    handleRootDragLeave,
    handleRootDrop,
  };
}
