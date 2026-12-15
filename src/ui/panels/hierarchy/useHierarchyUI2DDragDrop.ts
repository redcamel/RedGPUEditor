import { useRef, useState, type DragEvent } from 'react';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import type { Flat2DRow } from './HierarchyUI2DRow';

export const UI2D_DRAG_MIME = 'application/x-redgpu-ui2d-node';

export interface UseHierarchyUI2DDragDropParams {
  rows: Flat2DRow[];
  selectedIds: string[];
  editingId: string | null;
  onReparent: (sourceId: string, targetId: string | null, placement: DropPlacement) => void;
}

export function useHierarchyUI2DDragDrop({
  rows,
  selectedIds,
  editingId,
  onReparent,
}: UseHierarchyUI2DDragDropParams) {
  const draggingIdRef = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    placement: DropPlacement;
  } | null>(null);
  const [rootDropActive, setRootDropActive] = useState(false);

  const clearDragState = () => {
    draggingIdRef.current = null;
    setDropTarget(null);
    setRootDropActive(false);
  };

  const getDraggedIds = (event: DragEvent): string[] => {
    const rawId = draggingIdRef.current || event.dataTransfer.getData(UI2D_DRAG_MIME);
    if (!rawId) return [];
    if (selectedIds.includes(rawId)) {
      const rowIdSet = new Set(rows.map((r) => r.id));
      const multi = selectedIds.filter((id) => rowIdSet.has(id));
      if (multi.length > 0) return multi;
    }
    return [rawId];
  };

  const handleRowDragStart = (row: Flat2DRow, event: DragEvent<HTMLDivElement>) => {
    if (editingId === row.id || row.locked || row.inheritedLocked) {
      event.preventDefault();
      return;
    }
    draggingIdRef.current = row.id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(UI2D_DRAG_MIME, row.id);
    event.dataTransfer.setData('text/plain', row.name);
  };

  const handleRowDragOver = (row: Flat2DRow, event: DragEvent<HTMLDivElement>) => {
    const draggedIds = getDraggedIds(event);
    if (draggedIds.length === 0 || draggedIds.includes(row.id)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
    let placement: DropPlacement = DROP_PLACEMENT.INSIDE;
    if (ratio < 0.25) {
      placement = DROP_PLACEMENT.BEFORE;
    } else if (ratio > 0.75) {
      placement = DROP_PLACEMENT.AFTER;
    }
    setRootDropActive(false);
    setDropTarget((prev) =>
      prev && prev.id === row.id && prev.placement === placement
        ? prev
        : { id: row.id, placement }
    );
  };

  const handleRowDragLeave = (rowId: string) => {
    setDropTarget((prev) => (prev?.id === rowId ? null : prev));
  };

  const handleRowDrop = (row: Flat2DRow, event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const draggedIds = getDraggedIds(event);
    const placement =
      dropTarget?.id === row.id ? dropTarget.placement : DROP_PLACEMENT.INSIDE;
    clearDragState();
    if (draggedIds.length === 0 || draggedIds.includes(row.id)) return;

    const orderedIds =
      placement === DROP_PLACEMENT.AFTER ? draggedIds.slice().reverse() : draggedIds;
    for (let i = 0; i < orderedIds.length; i += 1) {
      onReparent(orderedIds[i], row.id, placement);
    }
  };

  const handleRootDragOver = (event: DragEvent<HTMLDivElement>) => {
    const draggedIds = getDraggedIds(event);
    if (draggedIds.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget(null);
    setRootDropActive(true);
  };

  const handleRootDragLeave = () => {
    setRootDropActive(false);
  };

  const handleRootDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const draggedIds = getDraggedIds(event);
    clearDragState();
    if (draggedIds.length === 0) return;
    for (let i = 0; i < draggedIds.length; i += 1) {
      onReparent(draggedIds[i], null, DROP_PLACEMENT.INSIDE);
    }
  };

  return {
    dropTarget,
    rootDropActive,
    clearDragState,
    handleRowDragStart,
    handleRowDragOver,
    handleRowDragLeave,
    handleRowDrop,
    handleRootDragOver,
    handleRootDragLeave,
    handleRootDrop,
  };
}
