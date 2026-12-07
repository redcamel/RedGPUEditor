import {
  ArrowDownWideNarrow,
  ArrowUpDown,
  ArrowUpNarrowWide,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns3,
} from 'lucide-react';
import { Popover } from 'radix-ui';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type * as RedGPU from 'redgpu';
import { ASSET_KIND } from '../../../editor/core/AssetRegistry';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import type { NodeKind } from '../../../editor/core/PrimitiveTypes';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import { EditorContextMenu } from '../../components/ContextMenu';
import { EditorTooltip } from '../../components/EditorTooltip';
import { useEditorApp } from '../../EditorAppContext';
import { useHierarchyRevision, useSelectedIds } from '../../hooks/useEditorState';
import { useVirtualRows } from '../../hooks/useVirtualRows';
import { hasDraggedAssetKind, readDraggedAsset } from '../../utils/assetDragPayload';
import {
  buildHierarchyEmptyContextMenu,
  buildHierarchyRowContextMenu,
  type HierarchyContextMenuActions,
} from './buildHierarchyContextMenu';
import { HierarchyHeader } from './HierarchyHeader';
import { HIERARCHY_FILTER, type HierarchyFilter } from './hierarchyFilterUtils';
import { HierarchyTreeRow } from './HierarchyTreeRow';
import {
  DEFAULT_HIERARCHY_COLUMNS,
  type HierarchyColumnsConfig,
  type HierarchyTreeEntry,
} from './HierarchyTypes';
import { useHierarchyTreeState } from './useHierarchyTreeState';
import styles from './HierarchyPanel.module.css';

const HIERARCHY_ROW_HEIGHT = 28;
const HIERARCHY_COLUMNS_STORAGE_KEY = 'redgpu-editor-hierarchy-columns';

function loadSavedHierarchyColumns(): HierarchyColumnsConfig {
  if (typeof localStorage === 'undefined') return DEFAULT_HIERARCHY_COLUMNS;
  try {
    const raw = localStorage.getItem(HIERARCHY_COLUMNS_STORAGE_KEY);
    if (!raw) return DEFAULT_HIERARCHY_COLUMNS;
    const parsed = JSON.parse(raw) as Partial<HierarchyColumnsConfig>;
    return {
      showType: typeof parsed.showType === 'boolean' ? parsed.showType : false,
      showTris: typeof parsed.showTris === 'boolean' ? parsed.showTris : false,
      showMaterial: typeof parsed.showMaterial === 'boolean' ? parsed.showMaterial : true,
      trisSort:
        parsed.trisSort === 'desc' || parsed.trisSort === 'asc' || parsed.trisSort === 'none'
          ? parsed.trisSort
          : 'none',
    };
  } catch {
    return DEFAULT_HIERARCHY_COLUMNS;
  }
}
const HIERARCHY_FILTER_CHIPS: Array<{ id: HierarchyFilter; label: string }> = [
  { id: HIERARCHY_FILTER.ALL, label: 'All' },
  { id: HIERARCHY_FILTER.MESH, label: 'Mesh' },
  { id: HIERARCHY_FILTER.LIGHT, label: 'Light' },
  { id: HIERARCHY_FILTER.CAMERA, label: 'Camera' },
];

export function HierarchyPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const revision = useHierarchyRevision();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<HierarchyFilter>(HIERARCHY_FILTER.ALL);
  const [columns, setColumns] = useState<HierarchyColumnsConfig>(() => loadSavedHierarchyColumns());
  const [columnsOpen, setColumnsOpen] = useState(false);

  const persistColumns = (next: HierarchyColumnsConfig) => {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(HIERARCHY_COLUMNS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    }
  };

  const toggleColumn = (key: 'showType' | 'showTris' | 'showMaterial') => {
    setColumns((prev) => {
      const next: HierarchyColumnsConfig = {
        ...prev,
        [key]: !prev[key],
      };
      persistColumns(next);
      return next;
    });
  };

  const cycleTrisSort = () => {
    setColumns((prev) => {
      const nextSort =
        prev.trisSort === 'none' ? 'desc' : prev.trisSort === 'desc' ? 'asc' : 'none';
      const next: HierarchyColumnsConfig = {
        ...prev,
        trisSort: nextSort,
        showTris: nextSort !== 'none' ? true : prev.showTris,
      };
      persistColumns(next);
      return next;
    });
  };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    targetId: string | 'root';
    placement: DropPlacement;
  } | null>(null);
  const draggedIdRef = useRef<string | null>(null);
  const dragToggleRef = useRef<{
    kind: 'visible' | 'locked';
    targetValue: boolean;
    appliedIds: Set<string>;
  } | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const treeListRef = useRef<HTMLDivElement | null>(null);
  const skipNextBlurRef = useRef(false);
  const lastSelectionKeyRef = useRef('');
  const pendingScrollIdRef = useRef<string | null>(null);

  const {
    entryById,
    collapsedIds,
    normalizedQuery,
    flattenedRows,
    visibleOrderedIds,
    expandAll,
    collapseAll,
    toggleCollapse,
    expandNode,
  } = useHierarchyTreeState({
    app,
    revision,
    selectedIds,
    searchQuery,
    typeFilter,
    trisSort: columns.trisSort,
  });

  const virtualRows = useVirtualRows({
    count: flattenedRows.length,
    rowHeight: HIERARCHY_ROW_HEIGHT,
    overscan: 8,
    scrollRef: treeListRef,
  });

  useEffect(() => {
    const selectionKey = selectedIds.join('\0');
    if (selectionKey === lastSelectionKeyRef.current) return;
    lastSelectionKeyRef.current = selectionKey;
    pendingScrollIdRef.current = selectedIds[0] ?? null;
  }, [selectedIds]);

  useEffect(() => {
    const targetId = pendingScrollIdRef.current;
    if (!targetId) return;
    const idx = visibleOrderedIds.indexOf(targetId);
    if (idx !== -1) {
      virtualRows.scrollToIndex(idx);
      pendingScrollIdRef.current = null;
    }
  }, [visibleOrderedIds, virtualRows.scrollToIndex]);

  useEffect(() => {
    const clearDragToggle = () => {
      dragToggleRef.current = null;
    };
    const clearRowDrag = () => {
      if (draggedIdRef.current !== null) {
        draggedIdRef.current = null;
        setDraggedId(null);
        setDropIndicator(null);
      }
    };

    window.addEventListener('pointerup', clearDragToggle);
    window.addEventListener('pointercancel', clearDragToggle);
    window.addEventListener('blur', clearDragToggle);
    window.addEventListener('dragend', clearRowDrag);
    return () => {
      window.removeEventListener('pointerup', clearDragToggle);
      window.removeEventListener('pointercancel', clearDragToggle);
      window.removeEventListener('blur', clearDragToggle);
      window.removeEventListener('dragend', clearRowDrag);
    };
  }, []);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.RENAME_REQUESTED, ({ targetId }) => {
      const target = app.idMap.getObject<RedGPU.Display.Mesh>(targetId);
      if (!target || app.viewport.isGltfInternalSubmesh(target) || app.nodeMeta.isLocked(target)) {
        return;
      }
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

  const handleAddNode = (kind: NodeKind, parentId: string | null = null) => {
    const createdId = app.addNode(kind, parentId);
    if (createdId && parentId) {
      expandNode(parentId);
    }
  };

  const menuActions: HierarchyContextMenuActions = {
    onAddNode: handleAddNode,
    onGroupSelected: () => {
      app.groupSelectedObjects();
    },
    onDuplicateSelected: () => {
      app.duplicateSelectedObjects();
    },
    onStartRename: (entry) => {
      setEditingId(entry.id);
      setEditingText(entry.name);
    },
    onFocusSelected: () => {
      app.focusSelectedObjects();
    },
    onResetSelectedTransforms: () => {
      app.resetSelectedTransforms();
    },
    onToggleVisibility: (id, nextVisible) => {
      app.setNodeVisibility(id, nextVisible);
    },
    onToggleLocked: (id, nextLocked) => {
      app.setNodeLocked(id, nextLocked);
    },
    onRemoveSelected: () => {
      app.removeSelectedObjects();
    },
    onExpandAll: expandAll,
    onCollapseAll: collapseAll,
  };

  const emptyAreaMenuEntries = buildHierarchyEmptyContextMenu(menuActions);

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

  const resolveRowPlacement = (element: HTMLElement, clientY: number): DropPlacement => {
    const rect = element.getBoundingClientRect();
    const ratio = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
    if (ratio < 0.25) return DROP_PLACEMENT.BEFORE;
    if (ratio > 0.75) return DROP_PLACEMENT.AFTER;
    return DROP_PLACEMENT.INSIDE;
  };

  const hasMutableUserSelection = selectedIds.some((id) => {
    const obj = app.idMap.getObject(id);
    return obj ? !app.nodeMeta.isLocked(obj) && !app.viewport.isGltfInternalSubmesh(obj) : false;
  });

  const showRootDropHint = Boolean(
    draggedId && app.canDropRelative(draggedId, null, DROP_PLACEMENT.INSIDE)
  );

  const handleTreeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (editingId !== null || event.target instanceof HTMLInputElement) return;
    if (visibleOrderedIds.length === 0) return;

    const primaryId = selectedIds[0] ?? null;
    const currentIndex = primaryId ? visibleOrderedIds.indexOf(primaryId) : -1;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      const nextIdx =
        currentIndex < 0 ? 0 : Math.min(visibleOrderedIds.length - 1, currentIndex + 1);
      app.state.setSelection([visibleOrderedIds[nextIdx]]);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const prevIdx =
        currentIndex < 0 ? visibleOrderedIds.length - 1 : Math.max(0, currentIndex - 1);
      app.state.setSelection([visibleOrderedIds[prevIdx]]);
      return;
    }

    if (!primaryId) return;
    const entry = entryById.get(primaryId);
    if (!entry) return;

    if (event.key === 'ArrowRight') {
      if (entry.children.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (!normalizedQuery && collapsedIds.has(entry.id)) {
        toggleCollapse(entry.id);
      } else {
        app.state.setSelection([entry.children[0].id]);
      }
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      if (entry.children.length > 0 && !normalizedQuery && !collapsedIds.has(entry.id)) {
        toggleCollapse(entry.id);
      } else if (entry.parentId) {
        app.state.setSelection([entry.parentId]);
      }
    }
  };

  const handleFlagPointerDown = (entry: HierarchyTreeEntry, kind: 'visible' | 'locked') => {
    const targetValue = kind === 'visible' ? !entry.visible : !entry.locked;
    const appliedIds = new Set<string>([entry.id]);
    dragToggleRef.current = { kind, targetValue, appliedIds };

    if (kind === 'visible') {
      app.setNodeVisibility(entry.id, targetValue);
    } else if (!entry.isGltfSubnode) {
      app.setNodeLocked(entry.id, targetValue);
    }
  };

  const handleRowPointerEnter = (entry: HierarchyTreeEntry) => {
    const active = dragToggleRef.current;
    if (!active || active.appliedIds.has(entry.id)) return;
    active.appliedIds.add(entry.id);

    if (active.kind === 'visible') {
      if (entry.visible !== active.targetValue) {
        app.setNodeVisibility(entry.id, active.targetValue);
      }
    } else if (!entry.isGltfSubnode && entry.locked !== active.targetValue) {
      app.setNodeLocked(entry.id, active.targetValue);
    }
  };

  const visibleSlice = flattenedRows.slice(virtualRows.startIndex, virtualRows.endIndex);

  return (
    <div className={styles.panel}>
      <HierarchyHeader
        searchQuery={searchQuery}
        hasMutableUserSelection={hasMutableUserSelection}
        onSearchChange={setSearchQuery}
        onAddNode={(kind) => handleAddNode(kind, null)}
        onDuplicateSelected={() => app.duplicateSelectedObjects()}
        onRemoveSelected={() => app.removeSelectedObjects()}
      />

      <div className={styles.filterBar} data-testid="hierarchy-filter-bar">
        <div className={styles.filterChips} role="tablist" aria-label="Filter hierarchy by type">
          {HIERARCHY_FILTER_CHIPS.map((chip) => {
            const active = typeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`hierarchy-filter-${chip.id}`}
                className={
                  active ? `${styles.filterChip} ${styles.filterChipActive}` : styles.filterChip
                }
                onClick={() => setTypeFilter(chip.id)}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        <div className={styles.filterActions}>
          <Popover.Root open={columnsOpen} onOpenChange={setColumnsOpen}>
            <EditorTooltip content="Outliner Columns" disabled={columnsOpen}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className={
                    columns.showType || columns.showTris || columns.trisSort !== 'none' || columnsOpen
                      ? `${styles.filterActionButton} ${styles.filterActionButtonActive}`
                      : styles.filterActionButton
                  }
                  data-testid="hierarchy-columns-btn"
                  aria-label="Outliner Columns"
                >
                  <Columns3 size={13} />
                </button>
              </Popover.Trigger>
            </EditorTooltip>
            <Popover.Portal>
              <Popover.Content
                className={styles.columnsPopover}
                side="bottom"
                align="end"
                sideOffset={6}
                collisionPadding={8}
              >
                <div className={styles.columnsPopoverTitle}>Outliner Columns</div>
                <button
                  type="button"
                  className={styles.columnsOption}
                  data-testid="hierarchy-col-toggle-type"
                  onClick={() => toggleColumn('showType')}
                >
                  <span className={styles.columnsCheck}>
                    {columns.showType ? <Check size={12} /> : null}
                  </span>
                  <span>Type</span>
                </button>
                <button
                  type="button"
                  className={styles.columnsOption}
                  data-testid="hierarchy-col-toggle-tris"
                  onClick={() => toggleColumn('showTris')}
                >
                  <span className={styles.columnsCheck}>
                    {columns.showTris ? <Check size={12} /> : null}
                  </span>
                  <span>Triangles</span>
                </button>
                <button
                  type="button"
                  className={styles.columnsOption}
                  data-testid="hierarchy-col-toggle-material"
                  onClick={() => toggleColumn('showMaterial')}
                >
                  <span className={styles.columnsCheck}>
                    {columns.showMaterial ? <Check size={12} /> : null}
                  </span>
                  <span>Material Badge</span>
                </button>
                <div className={styles.columnsDivider} />
                <button
                  type="button"
                  className={styles.columnsOption}
                  data-testid="hierarchy-col-sort-tris"
                  onClick={cycleTrisSort}
                >
                  <span className={styles.columnsCheck}>
                    {columns.trisSort !== 'none' ? <Check size={12} /> : null}
                  </span>
                  {columns.trisSort === 'desc' ? (
                    <ArrowDownWideNarrow size={12} />
                  ) : columns.trisSort === 'asc' ? (
                    <ArrowUpNarrowWide size={12} />
                  ) : (
                    <ArrowUpDown size={12} />
                  )}
                  <span>
                    {columns.trisSort === 'desc'
                      ? 'Sort by Tris (High → Low)'
                      : columns.trisSort === 'asc'
                        ? 'Sort by Tris (Low → High)'
                        : 'Sort by Tris'}
                  </span>
                </button>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <EditorTooltip content="Expand All">
            <button
              type="button"
              className={styles.filterActionButton}
              data-testid="hierarchy-expand-all"
              aria-label="Expand All"
              onClick={expandAll}
            >
              <ChevronsUpDown size={13} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Collapse All">
            <button
              type="button"
              className={styles.filterActionButton}
              data-testid="hierarchy-collapse-all"
              aria-label="Collapse All"
              onClick={collapseAll}
            >
              <ChevronsDownUp size={13} />
            </button>
          </EditorTooltip>
        </div>
      </div>

      {columns.showType || columns.showTris ? (
        <div className={styles.columnHeader} data-testid="hierarchy-column-header">
          <span className={styles.columnHeaderName}>Name</span>
          {columns.showType ? <span className={styles.columnHeaderType}>Type</span> : null}
          {columns.showTris ? (
            <button
              type="button"
              className={
                columns.trisSort !== 'none'
                  ? `${styles.columnHeaderTrisBtn} ${styles.columnHeaderTrisBtnActive}`
                  : styles.columnHeaderTrisBtn
              }
              onClick={cycleTrisSort}
            >
              <span>Tris</span>
              {columns.trisSort === 'desc' ? (
                <ArrowDownWideNarrow size={12} className={styles.columnHeaderSortIconActive} />
              ) : columns.trisSort === 'asc' ? (
                <ArrowUpNarrowWide size={12} className={styles.columnHeaderSortIconActive} />
              ) : (
                <ArrowUpDown size={11} className={styles.columnHeaderSortIcon} />
              )}
            </button>
          ) : null}
          <span className={styles.columnHeaderFlags} aria-hidden="true" />
        </div>
      ) : null}

      <EditorContextMenu entries={emptyAreaMenuEntries}>
        <div
          ref={treeListRef}
          className={styles.list}
          role="tree"
          aria-label="Scene Hierarchy"
          tabIndex={0}
          onKeyDown={handleTreeKeyDown}
          onClick={() => app.state.clearSelection()}
        >
          {flattenedRows.length === 0 ? (
            <div className={styles.empty}>
              {normalizedQuery || typeFilter !== HIERARCHY_FILTER.ALL
                ? 'No matching objects.'
                : 'Scene is empty. Add a primitive or group above.'}
            </div>
          ) : (
            <div
              className={styles.virtualTrack}
              style={{ height: `${virtualRows.totalHeight}px` }}
            >
              <div
                className={styles.virtualSlice}
                style={{ transform: `translate3d(0, ${virtualRows.offsetTop}px, 0)` }}
              >
                {visibleSlice.map((row) => {
                  const { entry, depth, isLastChild, ancestorContinues, isExpanded } = row;
                  const selected = selectedIds.includes(entry.id);
                  const activePlacement =
                    dropIndicator?.targetId === entry.id ? dropIndicator.placement : null;
                  const isEditing = editingId === entry.id;
                  const effectiveHidden = !entry.visible || entry.inheritedHidden;
                  const effectiveLocked =
                    entry.locked ||
                    entry.inheritedLocked ||
                    (entry.isGltfSubnode && app.isNodeEffectivelyLocked(entry.id));

                  return (
                    <HierarchyTreeRow
                      key={entry.id}
                      entry={entry}
                      depth={depth}
                      isLastChild={isLastChild}
                      ancestorContinues={ancestorContinues}
                      selected={selected}
                      isExpanded={isExpanded}
                      isEditing={isEditing}
                      editingText={editingText}
                      renameInputRef={renameInputRef}
                      effectiveHidden={effectiveHidden}
                      effectiveLocked={effectiveLocked}
                      activePlacement={activePlacement}
                      columns={columns}
                      contextMenuEntries={buildHierarchyRowContextMenu(
                        entry,
                        effectiveLocked,
                        menuActions
                      )}
                      onContextSelect={() => {
                        if (!selectedIds.includes(entry.id)) {
                          app.state.setSelection([entry.id]);
                        }
                      }}
                      onDragStart={(event) => {
                        if (entry.isGltfSubnode) {
                          event.preventDefault();
                          return;
                        }
                        draggedIdRef.current = entry.id;
                        setDraggedId(entry.id);
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', entry.id);
                      }}
                      onDragEnd={() => {
                        draggedIdRef.current = null;
                        setDraggedId(null);
                        setDropIndicator(null);
                      }}
                      onDragOver={(event) => {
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
                      }}
                      onDragLeave={(event) => {
                        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                        if (dropIndicator?.targetId === entry.id) {
                          setDropIndicator(null);
                        }
                      }}
                      onDrop={(event) => {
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
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        treeListRef.current?.focus();
                        if (event.shiftKey) {
                          app.state.selectRange(visibleOrderedIds, entry.id);
                        } else if (event.ctrlKey || event.metaKey) {
                          app.state.toggleSelection(entry.id);
                        } else {
                          app.state.setSelection([entry.id]);
                        }
                      }}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        if (effectiveLocked || entry.isGltfSubnode) return;
                        setEditingId(entry.id);
                        setEditingText(entry.name);
                      }}
                      onToggleCollapse={() => toggleCollapse(entry.id)}
                      onEditingTextChange={setEditingText}
                      onCommitRename={commitRename}
                      onCancelRename={cancelRename}
                      onToggleVisibility={() => app.setNodeVisibility(entry.id, !entry.visible)}
                      onToggleLocked={() => app.setNodeLocked(entry.id, !entry.locked)}
                      onFlagPointerDown={(kind) => handleFlagPointerDown(entry, kind)}
                      onRowPointerEnter={() => handleRowPointerEnter(entry)}
                    />
                  );
                })}
              </div>
            </div>
          )}

          <div
            className={[
              styles.rootDropZone,
              showRootDropHint ? styles.rootDropZoneHint : '',
              dropIndicator?.targetId === 'root' ? styles.rootDropZoneActive : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onDragOver={(event) => {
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
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              if (dropIndicator?.targetId === 'root') {
                setDropIndicator(null);
              }
            }}
            onDrop={(event) => {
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
            }}
          >
            {showRootDropHint ? <span>Drop here to move to Scene Root</span> : null}
          </div>
        </div>
      </EditorContextMenu>
    </div>
  );
}
