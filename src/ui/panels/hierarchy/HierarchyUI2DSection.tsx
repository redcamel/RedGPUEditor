import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Unlock,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import { NODE_KIND, is2DNodeKind, type NodeKind } from '../../../editor/core/PrimitiveTypes';
import { EditorContextMenu } from '../../components/ContextMenu';
import { EditorTooltip } from '../../components/EditorTooltip';
import { useEditorApp } from '../../EditorAppContext';
import { NODE_KIND_ICON_TONE, getNodeKindUiMeta } from '../../nodeKindMeta';
import {
  UI_2D_CREATE_KINDS,
  buildUI2DEmptyContextMenu,
  buildUI2DRowContextMenu,
  type UI2DContextMenuActions,
} from './buildUI2DContextMenu';
import styles from './HierarchyUI2DSection.module.css';

const UI2D_DRAG_MIME = 'application/x-redgpu-ui2d-node';

interface Flat2DRow {
  id: string;
  parentId: string | null;
  firstChildId: string | null;
  name: string;
  kind: NodeKind;
  depth: number;
  visible: boolean;
  locked: boolean;
  inheritedHidden: boolean;
  inheritedLocked: boolean;
  hasChildren: boolean;
  isExpanded: boolean;
  isLastChild: boolean;
  ancestorContinues: boolean[];
  isFrontMost: boolean;
  isBackMost: boolean;
}

export interface HierarchyUI2DSectionProps {
  selectedIds: string[];
  revision: number;
  searchQuery: string;
  expandedFullHeight?: boolean;
  onAdd2DNode: (kind: NodeKind) => void;
}

export function HierarchyUI2DSection({
  selectedIds,
  revision,
  searchQuery,
  expandedFullHeight = false,
  onAdd2DNode,
}: HierarchyUI2DSectionProps) {
  const app = useEditorApp();
  const [isOpen, setIsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);
  const treeListRef = useRef<HTMLDivElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const skipNextBlurRef = useRef(false);
  const prevCountRef = useRef(0);
  const lastAnchorIdRef = useRef<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const dragToggleRef = useRef<{
    kind: 'visible' | 'locked';
    targetValue: boolean;
    appliedIds: Set<string>;
  } | null>(null);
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

  useEffect(() => {
    const clearDragToggle = () => {
      dragToggleRef.current = null;
    };
    window.addEventListener('pointerup', clearDragToggle);
    window.addEventListener('pointercancel', clearDragToggle);
    window.addEventListener('blur', clearDragToggle);
    return () => {
      window.removeEventListener('pointerup', clearDragToggle);
      window.removeEventListener('pointercancel', clearDragToggle);
      window.removeEventListener('blur', clearDragToggle);
    };
  }, []);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.RENAME_REQUESTED, ({ targetId }) => {
      const target = app.idMap.getObject<{ name?: string }>(targetId);
      if (
        !target ||
        !is2DNodeKind(app.viewport.getNodeMetadata(target)?.nodeKind) ||
        app.nodeMeta.isLocked(target)
      ) {
        return;
      }
      setIsOpen(true);
      setEditingId(targetId);
      setEditingText(target.name || '');
    });
  }, [app]);

  useEffect(() => {
    if (editingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingId]);

  const commitRename = () => {
    if (skipNextBlurRef.current) {
      skipNextBlurRef.current = false;
      setEditingId(null);
      return;
    }
    if (!editingId) return;
    app.renameObject(editingId, editingText);
    setEditingId(null);
  };

  const cancelRename = () => {
    skipNextBlurRef.current = true;
    setEditingId(null);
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

  const handleRowDrop = (row: Flat2DRow, event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const draggedIds = getDraggedIds(event);
    const visualPlacement =
      dropTarget?.id === row.id ? dropTarget.placement : DROP_PLACEMENT.INSIDE;
    clearDragState();
    if (draggedIds.length === 0 || draggedIds.includes(row.id)) return;

    // UI 2D hierarchy is displayed top = front (children[last]) and bottom = back (children[0]).
    // Dropping visually BEFORE (above) a row means rendering in front of it => AFTER in children array.
    // Dropping visually AFTER (below) a row means rendering behind it => BEFORE in children array.
    const arrayPlacement: DropPlacement =
      visualPlacement === DROP_PLACEMENT.BEFORE
        ? DROP_PLACEMENT.AFTER
        : visualPlacement === DROP_PLACEMENT.AFTER
          ? DROP_PLACEMENT.BEFORE
          : DROP_PLACEMENT.INSIDE;

    const orderedIds =
      arrayPlacement === DROP_PLACEMENT.BEFORE ? draggedIds.slice().reverse() : draggedIds;
    for (let i = 0; i < orderedIds.length; i += 1) {
      app.reparentRelative(orderedIds[i], row.id, arrayPlacement, false);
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

  const toggleNodeExpanded = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const { rows, totalCount, expandableIds, rowById } = useMemo<{
    rows: Flat2DRow[];
    totalCount: number;
    expandableIds: string[];
    rowById: Map<string, Flat2DRow>;
  }>(() => {
    void revision;
    const roots = app.getRoot2DChildren();
    const out: Flat2DRow[] = [];
    const expandable: string[] = [];
    const byId = new Map<string, Flat2DRow>();
    let count = 0;

    // Display in Figma / Photoshop layer order: top row = front-most (rendered last, children[last]).
    const walk = (
      list: object[],
      depth: number,
      parentId: string | null,
      visibleInTree: boolean,
      parentHidden: boolean,
      parentLocked: boolean,
      ancestorContinues: boolean[]
    ) => {
      const userNodes: Array<{ node: { name?: string; children?: object[] }; id: string }> = [];
      for (let i = 0; i < list.length; i += 1) {
        const node = list[i] as { name?: string; children?: object[] };
        const id = app.idMap.getId(node);
        if (id) {
          userNodes.push({ node, id });
        }
      }

      for (let i = userNodes.length - 1; i >= 0; i -= 1) {
        const { node, id } = userNodes[i];
        count += 1;
        const meta = app.viewport.getNodeMetadata(node);
        const kind = meta?.nodeKind ?? NODE_KIND.GROUP_2D;
        const name = node.name || id;
        const visible = app.nodeMeta.isVisible(node);
        const locked = app.nodeMeta.isLocked(node);
        const rawChildren = Array.isArray(node.children) ? node.children : [];
        let firstChildId: string | null = null;
        for (let c = rawChildren.length - 1; c >= 0; c -= 1) {
          const cid = app.idMap.getId(rawChildren[c]);
          if (cid) {
            firstChildId = cid;
            break;
          }
        }
        const hasChildren = firstChildId !== null;
        if (hasChildren) {
          expandable.push(id);
        }
        const isExpanded = Boolean(normalizedQuery) || !collapsedIds.has(id);
        const isFrontMost = i === userNodes.length - 1;
        const isBackMost = i === 0;
        const isLastChild = i === 0;
        const rowData: Flat2DRow = {
          id,
          parentId,
          firstChildId,
          name,
          kind,
          depth,
          visible,
          locked,
          inheritedHidden: parentHidden,
          inheritedLocked: parentLocked,
          hasChildren,
          isExpanded,
          isLastChild,
          ancestorContinues,
          isFrontMost,
          isBackMost,
        };
        if (visibleInTree && (!normalizedQuery || name.toLowerCase().includes(normalizedQuery))) {
          out.push(rowData);
          byId.set(id, rowData);
        }
        if (rawChildren.length > 0) {
          const nextAncestors = depth > 0 ? [...ancestorContinues, !isLastChild] : ancestorContinues;
          walk(
            rawChildren,
            depth + 1,
            id,
            visibleInTree && isExpanded,
            parentHidden || !visible,
            parentLocked || locked,
            nextAncestors
          );
        }
      }
    };

    walk(roots, 0, null, true, false, false, []);
    return { rows: out, totalCount: count, expandableIds: expandable, rowById: byId };
  }, [app, revision, normalizedQuery, collapsedIds]);

  const handleExpandAll = () => {
    setCollapsedIds(new Set());
    setIsOpen(true);
  };

  const handleCollapseAll = () => {
    setCollapsedIds(new Set(expandableIds));
  };

  const handleAdd2DNodeWithParent = (kind: NodeKind, parentId: string | null) => {
    if (parentId === null) {
      onAdd2DNode(kind);
    } else {
      const createdId = app.add2DNode(kind, parentId);
      if (createdId) {
        setCollapsedIds((prev) => {
          if (!prev.has(parentId)) return prev;
          const next = new Set(prev);
          next.delete(parentId);
          return next;
        });
      }
    }
    setIsOpen(true);
  };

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

  const menuActions: UI2DContextMenuActions = {
    onAdd2DNode: handleAdd2DNodeWithParent,
    onStartRename: (row) => {
      if (row.effectiveLocked) return;
      setEditingId(row.id);
      setEditingText(row.name);
    },
    onReorder: (action, targetIds) => {
      app.reorder2DNodes(action, targetIds);
    },
    onGroupSelected: (fallbackId) => {
      if (!selectedIds.includes(fallbackId)) {
        app.state.setSelection([fallbackId]);
      }
      app.groupSelectedObjects();
    },
    onDuplicateSelected: (fallbackId) => {
      if (!selectedIds.includes(fallbackId)) {
        app.state.setSelection([fallbackId]);
      }
      app.duplicateSelectedObjects();
    },
    onToggleVisibility: (id, nextVisible) => {
      app.setNodeVisibility(id, nextVisible);
    },
    onToggleLocked: (id, nextLocked) => {
      app.setNodeLocked(id, nextLocked);
    },
    onRemoveSelected: (fallbackId) => {
      if (!selectedIds.includes(fallbackId)) {
        app.state.setSelection([fallbackId]);
      }
      app.removeSelectedObjects();
    },
    onExpandAll: handleExpandAll,
    onCollapseAll: handleCollapseAll,
  };

  const emptyMenuEntries = buildUI2DEmptyContextMenu(menuActions);

  const handleTreeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (editingId !== null || event.target instanceof HTMLInputElement) return;
    if (rows.length === 0) return;

    const primaryId = selectedIds[0] ?? null;
    const currentIndex = primaryId ? rows.findIndex((r) => r.id === primaryId) : -1;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      const nextIdx = currentIndex < 0 ? 0 : Math.min(rows.length - 1, currentIndex + 1);
      app.state.setSelection([rows[nextIdx].id]);
      lastAnchorIdRef.current = rows[nextIdx].id;
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const prevIdx = currentIndex < 0 ? rows.length - 1 : Math.max(0, currentIndex - 1);
      app.state.setSelection([rows[prevIdx].id]);
      lastAnchorIdRef.current = rows[prevIdx].id;
      return;
    }

    if (!primaryId) return;
    const row = rowById.get(primaryId);
    if (!row) return;

    if (event.key === 'ArrowRight') {
      if (!row.hasChildren) return;
      event.preventDefault();
      event.stopPropagation();
      if (!normalizedQuery && collapsedIds.has(row.id)) {
        toggleNodeExpanded(row.id);
      } else if (row.firstChildId) {
        app.state.setSelection([row.firstChildId]);
        lastAnchorIdRef.current = row.firstChildId;
      }
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      if (row.hasChildren && !normalizedQuery && !collapsedIds.has(row.id)) {
        toggleNodeExpanded(row.id);
      } else if (row.parentId) {
        app.state.setSelection([row.parentId]);
        lastAnchorIdRef.current = row.parentId;
      }
    }
  };

  const handleFlagPointerDown = (row: Flat2DRow, kind: 'visible' | 'locked') => {
    const targetValue = kind === 'visible' ? !row.visible : !row.locked;
    dragToggleRef.current = { kind, targetValue, appliedIds: new Set<string>([row.id]) };
    if (kind === 'visible') {
      app.setNodeVisibility(row.id, targetValue);
    } else {
      app.setNodeLocked(row.id, targetValue);
    }
  };

  const handleRowPointerEnter = (row: Flat2DRow) => {
    const active = dragToggleRef.current;
    if (!active || active.appliedIds.has(row.id)) return;
    active.appliedIds.add(row.id);
    if (active.kind === 'visible') {
      if (row.visible !== active.targetValue) {
        app.setNodeVisibility(row.id, active.targetValue);
      }
    } else if (row.locked !== active.targetValue) {
      app.setNodeLocked(row.id, active.targetValue);
    }
  };

  return (
    <div
      className={
        expandedFullHeight
          ? `${styles.section} ${styles.sectionFullHeight}`
          : styles.section
      }
      data-testid="hierarchy-ui2d-section"
    >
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
          <span>UI 2D</span>
          <span className={styles.countBadge}>{totalCount}</span>
        </button>

        <div className={styles.headerActions}>
          <EditorTooltip content="Expand All">
            <button
              type="button"
              className={styles.quickAddBtn}
              aria-label="Expand All 2D Nodes"
              data-testid="hierarchy-ui2d-expand-all"
              onClick={(event) => {
                event.stopPropagation();
                handleExpandAll();
              }}
            >
              <ChevronsUpDown size={13} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Collapse All">
            <button
              type="button"
              className={styles.quickAddBtn}
              aria-label="Collapse All 2D Nodes"
              data-testid="hierarchy-ui2d-collapse-all"
              onClick={(event) => {
                event.stopPropagation();
                handleCollapseAll();
              }}
            >
              <ChevronsDownUp size={13} />
            </button>
          </EditorTooltip>
          <div ref={menuRef} className={styles.quickAddWrap}>
            <EditorTooltip content="Add 2D UI Element" disabled={menuOpen}>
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
            </EditorTooltip>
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
      </div>

      {isOpen ? (
        <EditorContextMenu entries={emptyMenuEntries}>
          <div
            ref={treeListRef}
            className={styles.list}
            role="tree"
            aria-label="2D UI Hierarchy"
            tabIndex={0}
            onKeyDown={handleTreeKeyDown}
            onClick={() => app.state.clearSelection()}
          >
            {rows.length === 0 ? (
              <div className={styles.empty}>
                {normalizedQuery
                  ? 'No matching 2D UI elements.'
                  : 'No 2D UI elements. Click + to add HUD items.'}
              </div>
            ) : (
              rows.map((row) => {
                const meta = getNodeKindUiMeta(row.kind);
                const Icon = meta.icon;
                const selected = selectedIds.includes(row.id);
                const isEditing = editingId === row.id;
                const effectiveHidden = !row.visible || row.inheritedHidden;
                const effectiveLocked = row.locked || row.inheritedLocked;
                const isDropHere = dropTarget?.id === row.id;
                const dropClass = isDropHere
                  ? dropTarget.placement === DROP_PLACEMENT.BEFORE
                    ? styles.rowDropBefore
                    : dropTarget.placement === DROP_PLACEMENT.AFTER
                      ? styles.rowDropAfter
                      : styles.rowDropInside
                  : '';
                const rowMenuEntries = buildUI2DRowContextMenu(
                  {
                    id: row.id,
                    name: row.name,
                    visible: row.visible,
                    locked: row.locked,
                    effectiveLocked,
                    isFrontMost: row.isFrontMost,
                    isBackMost: row.isBackMost,
                  },
                  selectedIds,
                  menuActions
                );

                return (
                  <EditorContextMenu key={row.id} entries={rowMenuEntries}>
                    <div
                      role="treeitem"
                      aria-level={row.depth + 1}
                      aria-selected={selected}
                      aria-expanded={row.hasChildren ? row.isExpanded : undefined}
                      draggable={!isEditing && !effectiveLocked}
                      className={[
                        styles.row,
                        selected ? styles.rowSelected : '',
                        effectiveHidden ? styles.rowDimmed : '',
                        effectiveLocked ? styles.rowLocked : '',
                        dropClass,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onContextMenu={(event) => {
                        event.stopPropagation();
                        if (!selectedIds.includes(row.id)) {
                          app.state.setSelection([row.id]);
                          lastAnchorIdRef.current = row.id;
                        }
                      }}
                      onDragStart={(event) => handleRowDragStart(row, event)}
                      onDragEnd={clearDragState}
                      onDragOver={(event) => handleRowDragOver(row, event)}
                      onDragLeave={() => {
                        setDropTarget((prev) => (prev?.id === row.id ? null : prev));
                      }}
                      onDrop={(event) => handleRowDrop(row, event)}
                      onPointerEnter={() => handleRowPointerEnter(row)}
                      onClick={(event) => {
                        event.stopPropagation();
                        treeListRef.current?.focus();
                        const isCtrl = event.ctrlKey || event.metaKey;
                        if (event.shiftKey) {
                          const anchorId =
                            lastAnchorIdRef.current ??
                            (selectedIds.length > 0 ? selectedIds[selectedIds.length - 1] : null);
                          const anchorIdx = anchorId
                            ? rows.findIndex((r) => r.id === anchorId)
                            : -1;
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
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        if (effectiveLocked) return;
                        setEditingId(row.id);
                        setEditingText(row.name);
                      }}
                    >
                      {row.depth > 0 ? (
                        <span className={styles.treeGuides} aria-hidden="true">
                          {row.ancestorContinues.map((continues, lvlIdx) => (
                            <span
                              key={lvlIdx}
                              className={
                                continues
                                  ? `${styles.treeGuideCol} ${styles.treeGuideLine}`
                                  : styles.treeGuideCol
                              }
                            />
                          ))}
                          <span
                            className={[
                              styles.treeGuideCol,
                              styles.treeGuideBranch,
                              row.isLastChild ? styles.treeGuideBranchLast : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          />
                        </span>
                      ) : null}

                      {row.hasChildren ? (
                        <button
                          type="button"
                          className={styles.expandBtn}
                          aria-label={row.isExpanded ? 'Collapse 2D Node' : 'Expand 2D Node'}
                          aria-expanded={row.isExpanded}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleNodeExpanded(row.id);
                          }}
                        >
                          {row.isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                        </button>
                      ) : (
                        <span className={styles.expandSpacer} aria-hidden="true" />
                      )}

                      <span
                        className={
                          meta.iconTone === NODE_KIND_ICON_TONE.TEXT
                            ? styles.rowIconText
                            : meta.iconTone === NODE_KIND_ICON_TONE.DISPLAY
                              ? styles.rowIconDisplay
                              : styles.rowIcon
                        }
                      >
                        <Icon size={14} />
                      </span>

                      {isEditing ? (
                        <input
                          ref={renameInputRef}
                          type="text"
                          className={styles.renameInput}
                          value={editingText}
                          onClick={(event) => event.stopPropagation()}
                          onDoubleClick={(event) => event.stopPropagation()}
                          onChange={(event) => setEditingText(event.target.value)}
                          onBlur={commitRename}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.currentTarget.blur();
                            } else if (event.key === 'Escape') {
                              cancelRename();
                            }
                          }}
                        />
                      ) : (
                        <span className={styles.rowName}>{row.name}</span>
                      )}

                      <span className={styles.rowActions}>
                        <EditorTooltip
                          content={
                            row.inheritedHidden
                              ? 'Hidden by parent'
                              : row.visible
                                ? 'Hide Node'
                                : 'Show Node'
                          }
                          side="right"
                          sideOffset={38}
                        >
                          <button
                            type="button"
                            className={[
                              styles.flagBtn,
                              row.visible ? styles.flagBtnVisible : styles.flagBtnHidden,
                              row.inheritedHidden ? styles.flagBtnInherited : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            aria-label={row.visible ? 'Hide 2D Node' : 'Show 2D Node'}
                            onPointerDown={(event) => {
                              if (event.button !== 0) return;
                              event.stopPropagation();
                              event.preventDefault();
                              handleFlagPointerDown(row, 'visible');
                            }}
                            onClick={(event) => {
                              event.stopPropagation();
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.stopPropagation();
                                app.setNodeVisibility(row.id, !row.visible);
                              }
                            }}
                          >
                            {row.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                          </button>
                        </EditorTooltip>
                        <EditorTooltip
                          content={
                            row.inheritedLocked && !row.locked
                              ? 'Locked by parent'
                              : row.locked
                                ? 'Unlock Node'
                                : 'Lock Node'
                          }
                          side="right"
                          sideOffset={14}
                        >
                          <button
                            type="button"
                            className={[
                              styles.flagBtn,
                              row.locked || row.inheritedLocked ? styles.flagBtnLocked : '',
                              row.inheritedLocked && !row.locked ? styles.flagBtnInherited : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            aria-label={row.locked ? 'Unlock 2D Node' : 'Lock 2D Node'}
                            onPointerDown={(event) => {
                              if (event.button !== 0) return;
                              event.stopPropagation();
                              event.preventDefault();
                              handleFlagPointerDown(row, 'locked');
                            }}
                            onClick={(event) => {
                              event.stopPropagation();
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.stopPropagation();
                                app.setNodeLocked(row.id, !row.locked);
                              }
                            }}
                          >
                            {row.locked || row.inheritedLocked ? (
                              <Lock size={14} />
                            ) : (
                              <Unlock size={14} />
                            )}
                          </button>
                        </EditorTooltip>
                      </span>
                    </div>
                  </EditorContextMenu>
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
        </EditorContextMenu>
      ) : null}
    </div>
  );
}
