import { ICON_SIZE } from '../../iconSizes';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Plus,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { NODE_KIND, is2DNodeKind, type NodeKind } from '../../../editor/core/PrimitiveTypes';
import { EditorContextMenu } from '../../components/overlays/ContextMenu';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { useEditorApp } from '../../EditorAppContext';
import { getNodeKindUiMeta } from '../../nodeKindMeta';
import {
  UI_2D_CREATE_KINDS,
  buildUI2DEmptyContextMenu,
  buildUI2DRowContextMenu,
  type UI2DContextMenuActions,
} from './buildUI2DContextMenu';
import { HierarchyUI2DRow, type Flat2DRow } from './HierarchyUI2DRow';
import { useHierarchyUI2DDragDrop } from './useHierarchyUI2DDragDrop';
import styles from './HierarchyUI2DSection.module.css';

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
  const [overlayVisible, setOverlayVisible] = useState<boolean>(() => app.getUI2DOverlayVisible());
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
  const dragToggleRef = useRef<{
    kind: 'visible' | 'locked';
    targetValue: boolean;
    appliedIds: Set<string>;
  } | null>(null);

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
    return app.eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      if (payload.property === 'ui2dOverlay') {
        setOverlayVisible(app.getUI2DOverlayVisible());
      }
    });
  }, [app]);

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

    // Display in exact render order (Unity Canvas / DOM / RedGPU children order):
    // top row = rendered first (children[0], back), bottom row = rendered last (children[last], front).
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

      for (let i = 0; i < userNodes.length; i += 1) {
        const { node, id } = userNodes[i];
        count += 1;
        const meta = app.viewport.getNodeMetadata(node);
        const kind = meta?.nodeKind ?? NODE_KIND.GROUP_2D;
        const name = node.name || id;
        const visible = app.nodeMeta.isVisible(node);
        const locked = app.nodeMeta.isLocked(node);
        const rawChildren = Array.isArray(node.children) ? node.children : [];
        let firstChildId: string | null = null;
        for (let c = 0; c < rawChildren.length; c += 1) {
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
        const isBackMost = i === 0;
        const isFrontMost = i === userNodes.length - 1;
        const isLastChild = i === userNodes.length - 1;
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

    walk(roots, 0, null, true, !overlayVisible, false, []);
    return { rows: out, totalCount: count, expandableIds: expandable, rowById: byId };
  }, [app, revision, normalizedQuery, collapsedIds, overlayVisible]);

  const {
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
  } = useHierarchyUI2DDragDrop({
    rows,
    selectedIds,
    editingId,
    onReparent: (sourceId, targetId, placement) => {
      app.reparentRelative(sourceId, targetId, placement, false);
    },
  });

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
        onDragLeave={handleRootDragLeave}
        onDrop={handleRootDrop}
      >
        <button
          type="button"
          className={
            overlayVisible
              ? styles.headerBtn
              : `${styles.headerBtn} ${styles.headerBtnDimmed}`
          }
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? <ChevronDown size={ICON_SIZE.SM} /> : <ChevronRight size={ICON_SIZE.SM} />}
          <span>UI 2D</span>
          <span className={styles.countBadge}>{totalCount}</span>
        </button>

        <div className={styles.headerActions}>
          <EditorTooltip content={overlayVisible ? 'Hide 2D UI Overlay' : 'Show 2D UI Overlay'}>
            <button
              type="button"
              className={[
                styles.quickAddBtn,
                overlayVisible ? styles.quickAddBtnVisible : styles.quickAddBtnHidden,
              ].join(' ')}
              aria-label={overlayVisible ? 'Hide 2D UI Overlay' : 'Show 2D UI Overlay'}
              aria-pressed={!overlayVisible}
              data-testid="hierarchy-ui2d-toggle-visibility"
              onClick={(event) => {
                event.stopPropagation();
                app.setUI2DOverlayVisible(!overlayVisible);
              }}
            >
              {overlayVisible ? <Eye size={ICON_SIZE.SM} /> : <EyeOff size={ICON_SIZE.SM} />}
            </button>
          </EditorTooltip>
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
              <ChevronsUpDown size={ICON_SIZE.SM} />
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
              <ChevronsDownUp size={ICON_SIZE.SM} />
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
                <Plus size={ICON_SIZE.SM} />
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
                      <Icon size={ICON_SIZE.SM} />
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
                const selected = selectedIds.includes(row.id);
                const effectiveLocked = row.locked || row.inheritedLocked;
                const activePlacement = dropTarget?.id === row.id ? dropTarget.placement : null;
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
                  <HierarchyUI2DRow
                    key={row.id}
                    row={row}
                    selected={selected}
                    isEditing={editingId === row.id}
                    editingText={editingText}
                    renameInputRef={renameInputRef}
                    activePlacement={activePlacement}
                    contextMenuEntries={rowMenuEntries}
                    onContextSelect={() => {
                      if (!selectedIds.includes(row.id)) {
                        app.state.setSelection([row.id]);
                        lastAnchorIdRef.current = row.id;
                      }
                    }}
                    onDragStart={(event) => handleRowDragStart(row, event)}
                    onDragEnd={clearDragState}
                    onDragOver={(event) => handleRowDragOver(row, event)}
                    onDragLeave={() => handleRowDragLeave(row.id)}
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
                    onToggleExpand={() => toggleNodeExpanded(row.id)}
                    onEditingTextChange={setEditingText}
                    onCommitRename={commitRename}
                    onCancelRename={cancelRename}
                    onToggleVisibility={() => app.setNodeVisibility(row.id, !row.visible)}
                    onToggleLocked={() => app.setNodeLocked(row.id, !row.locked)}
                    onFlagPointerDown={(kind) => handleFlagPointerDown(row, kind)}
                  />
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
                onDragLeave={handleRootDragLeave}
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
