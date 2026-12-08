import { ChevronDown, ChevronRight, Eye, EyeOff, Lock, Plus, Unlock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import { NODE_KIND, type NodeKind } from '../../../editor/core/PrimitiveTypes';
import { useEditorApp } from '../../EditorAppContext';
import { getNodeKindUiMeta } from '../../nodeKindMeta';
import styles from './HierarchyUI2DSection.module.css';

const UI2D_DRAG_MIME = 'application/x-redgpu-ui2d-node';

interface Flat2DRow {
  id: string;
  name: string;
  kind: NodeKind;
  depth: number;
  visible: boolean;
  locked: boolean;
}

const UI_2D_CREATE_KINDS: NodeKind[] = [
  NODE_KIND.TEXT_FIELD_2D,
  NODE_KIND.SPRITE_2D,
  NODE_KIND.SPRITE_SHEET_2D,
  NODE_KIND.GROUP_2D,
];

export interface HierarchyUI2DSectionProps {
  selectedIds: string[];
  revision: number;
  searchQuery: string;
  onAdd2DNode: (kind: NodeKind) => void;
}

export function HierarchyUI2DSection({
  selectedIds,
  revision,
  searchQuery,
  onAdd2DNode,
}: HierarchyUI2DSectionProps) {
  const app = useEditorApp();
  const [isOpen, setIsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);
  const lastAnchorIdRef = useRef<string | null>(null);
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
    if (row.locked) {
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

  const handleRowDrop = (row: Flat2DRow, event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const draggedIds = getDraggedIds(event);
    const placement = dropTarget?.id === row.id ? dropTarget.placement : DROP_PLACEMENT.INSIDE;
    clearDragState();
    if (draggedIds.length === 0 || draggedIds.includes(row.id)) return;
    for (let i = 0; i < draggedIds.length; i += 1) {
      app.reparentRelative(draggedIds[i], row.id, placement, false);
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

  const handleRootDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const draggedIds = getDraggedIds(event);
    clearDragState();
    if (draggedIds.length === 0) return;
    for (let i = 0; i < draggedIds.length; i += 1) {
      app.reparentRelative(draggedIds[i], null, DROP_PLACEMENT.INSIDE, false);
    }
  };

  const rows = useMemo<Flat2DRow[]>(() => {
    void revision;
    const roots = app.getRoot2DChildren();
    const out: Flat2DRow[] = [];
    const normalized = searchQuery.trim().toLowerCase();

    const walk = (list: object[], depth: number) => {
      for (let i = 0; i < list.length; i += 1) {
        const node = list[i] as { name?: string; children?: object[] };
        const id = app.idMap.getId(node);
        if (!id) continue;
        const meta = app.viewport.getNodeMetadata(node);
        const kind = meta?.nodeKind ?? NODE_KIND.GROUP_2D;
        const name = node.name || id;
        const visible = app.nodeMeta.isVisible(node);
        const locked = app.nodeMeta.isLocked(node);
        if (!normalized || name.toLowerCase().includes(normalized)) {
          out.push({ id, name, kind, depth, visible, locked });
        }
        if (Array.isArray(node.children) && node.children.length > 0) {
          walk(node.children, depth + 1);
        }
      }
    };

    walk(roots, 0);
    return out;
  }, [app, revision, searchQuery]);

  // Auto-expand when first 2D node is added
  useEffect(() => {
    if (prevCountRef.current === 0 && rows.length > 0) {
      setIsOpen(true);
    }
    prevCountRef.current = rows.length;
  }, [rows.length]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
        return;
      }
      setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  return (
    <div className={styles.section} data-testid="hierarchy-ui2d-section">
      <div
        className={rootDropActive ? `${styles.header} ${styles.headerDropRoot}` : styles.header}
        onDragOver={handleRootDragOver}
        onDragLeave={() => setRootDropActive(false)}
        onDrop={handleRootDrop}
      >
        <button
          type="button"
          className={styles.headerBtn}
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span>UI 2D (View2D)</span>
          <span className={styles.countBadge}>{rows.length}</span>
        </button>

        <div ref={menuRef} className={styles.quickAddWrap}>
          <button
            type="button"
            className={styles.quickAddBtn}
            aria-label="Add 2D UI Element"
            data-testid="hierarchy-add-2d-btn"
            onClick={(event) => {
              event.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
          >
            <Plus size={13} />
          </button>
          {menuOpen ? (
            <div className={styles.quickAddMenu} role="menu" aria-label="Create 2D UI Element">
              {UI_2D_CREATE_KINDS.map((kind) => {
                const meta = getNodeKindUiMeta(kind);
                const Icon = meta.icon;
                return (
                  <button
                    key={kind}
                    type="button"
                    role="menuitem"
                    className={styles.quickAddItem}
                    onClick={() => {
                      onAdd2DNode(kind);
                      setMenuOpen(false);
                      setIsOpen(true);
                    }}
                  >
                    <Icon size={13} />
                    <span>{meta.createLabel ?? meta.label}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      {isOpen ? (
        <div className={styles.list} role="tree" aria-label="2D UI Hierarchy">
          {rows.length === 0 ? (
            <div className={styles.empty}>No 2D UI elements. Click + to add HUD items.</div>
          ) : (
            rows.map((row) => {
              const meta = getNodeKindUiMeta(row.kind);
              const Icon = meta.icon;
              const selected = selectedIds.includes(row.id);
              const isDropHere = dropTarget?.id === row.id;
              const dropClass = isDropHere
                ? dropTarget.placement === DROP_PLACEMENT.BEFORE
                  ? styles.rowDropBefore
                  : dropTarget.placement === DROP_PLACEMENT.AFTER
                    ? styles.rowDropAfter
                    : styles.rowDropInside
                : '';
              return (
                <div
                  key={row.id}
                  role="treeitem"
                  aria-selected={selected}
                  draggable={!row.locked}
                  className={[
                    styles.row,
                    selected ? styles.rowSelected : '',
                    !row.visible ? styles.rowDimmed : '',
                    dropClass,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{ paddingLeft: `${10 + row.depth * 14}px` }}
                  onDragStart={(event) => handleRowDragStart(row, event)}
                  onDragEnd={clearDragState}
                  onDragOver={(event) => handleRowDragOver(row, event)}
                  onDragLeave={() => {
                    setDropTarget((prev) => (prev?.id === row.id ? null : prev));
                  }}
                  onDrop={(event) => handleRowDrop(row, event)}
                  onClick={(event) => {
                    event.stopPropagation();
                    const isCtrl = event.ctrlKey || event.metaKey;
                    if (event.shiftKey) {
                      const anchorId =
                        lastAnchorIdRef.current ??
                        (selectedIds.length > 0 ? selectedIds[selectedIds.length - 1] : null);
                      const anchorIdx = anchorId ? rows.findIndex((r) => r.id === anchorId) : -1;
                      const targetIdx = rows.findIndex((r) => r.id === row.id);
                      if (anchorIdx >= 0 && targetIdx >= 0) {
                        const start = Math.min(anchorIdx, targetIdx);
                        const end = Math.max(anchorIdx, targetIdx);
                        const rangeIds = rows.slice(start, end + 1).map((r) => r.id);
                        if (isCtrl) {
                          const merged = Array.from(new Set([...selectedIds, ...rangeIds]));
                          app.state.setSelection(merged);
                        } else {
                          app.state.setSelection(rangeIds);
                        }
                        return;
                      }
                    }
                    if (isCtrl) {
                      app.state.toggleSelection(row.id);
                      lastAnchorIdRef.current = row.id;
                      return;
                    }
                    app.state.setSelection([row.id]);
                    lastAnchorIdRef.current = row.id;
                  }}
                >
                  <span className={styles.rowIcon}>
                    <Icon size={13} />
                  </span>
                  <span className={styles.rowName}>{row.name}</span>
                  <span className={styles.rowActions}>
                    <button
                      type="button"
                      className={styles.flagBtn}
                      aria-label={row.visible ? 'Hide 2D Node' : 'Show 2D Node'}
                      onClick={(event) => {
                        event.stopPropagation();
                        app.setNodeVisibility(row.id, !row.visible);
                      }}
                    >
                      {row.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                    <button
                      type="button"
                      className={
                        row.locked ? `${styles.flagBtn} ${styles.flagBtnActive}` : styles.flagBtn
                      }
                      aria-label={row.locked ? 'Unlock 2D Node' : 'Lock 2D Node'}
                      onClick={(event) => {
                        event.stopPropagation();
                        app.setNodeLocked(row.id, !row.locked);
                      }}
                    >
                      {row.locked ? <Lock size={12} /> : <Unlock size={12} />}
                    </button>
                  </span>
                </div>
              );
            })
          )}
          {rows.length > 0 ? (
            <div
              className={
                rootDropActive
                  ? `${styles.rootDropZone} ${styles.rootDropZoneActive}`
                  : styles.rootDropZone
              }
              onDragOver={handleRootDragOver}
              onDragLeave={() => setRootDropActive(false)}
              onDrop={handleRootDrop}
            >
              {rootDropActive ? 'Drop here to move to UI 2D Root' : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
