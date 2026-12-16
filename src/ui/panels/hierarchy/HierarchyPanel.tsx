import { ICON_SIZE } from '../../iconSizes';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import {
  GLTF_SUBNODE_ROLE,
  is2DNodeKind,
  type NodeKind,
} from '../../../editor/core/PrimitiveTypes';
import { EditorContextMenu } from '../../components/overlays/ContextMenu';
import { useEditorApp } from '../../EditorAppContext';
import { useHierarchyRevision, useSelectedIds } from '../../hooks/useEditorState';
import { useVirtualRows } from '../../hooks/useVirtualRows';
import {
  buildHierarchyEmptyContextMenu,
  buildHierarchyRowContextMenu,
  type HierarchyContextMenuActions,
} from './buildHierarchyContextMenu';
import { HierarchyFilterBar } from './HierarchyFilterBar';
import { HierarchyHeader } from './HierarchyHeader';
import { HIERARCHY_FILTER, type HierarchyFilter } from './hierarchyFilterUtils';
import { HierarchyTreeRow } from './HierarchyTreeRow';
import { HierarchyUI2DSection } from './HierarchyUI2DSection';
import type { HierarchyTreeEntry } from './HierarchyTypes';
import { useHierarchyColumnConfig } from './useHierarchyColumnConfig';
import { useHierarchyDragDrop } from './useHierarchyDragDrop';
import { useHierarchyTreeState } from './useHierarchyTreeState';
import styles from './HierarchyPanel.module.css';

const HIERARCHY_ROW_HEIGHT = 28;

export function HierarchyPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const revision = useHierarchyRevision();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<HierarchyFilter>(HIERARCHY_FILTER.ALL);
  const [viewportOpen, setViewportOpen] = useState(true);
  const { columns, columnsOpen, setColumnsOpen, toggleColumn, cycleTrisSort } =
    useHierarchyColumnConfig();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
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

  const {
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
  } = useHierarchyDragDrop(app);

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
      const target = app.idMap.getObject<RedGPU.Display.Mesh>(targetId);
      if (
        !target ||
        is2DNodeKind(app.viewport.getNodeMetadata(target)?.nodeKind) ||
        app.viewport.isGltfInternalSubmesh(target) ||
        app.nodeMeta.isLocked(target)
      ) {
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

  const hasMutableUserSelection = selectedIds.some((id) => {
    const obj = app.idMap.getObject(id);
    return obj ? !app.nodeMeta.isLocked(obj) && !app.viewport.isGltfInternalSubmesh(obj) : false;
  });

  const hasDeletableSelection = selectedIds.some((id) => {
    const obj = app.idMap.getObject(id);
    if (!obj || app.nodeMeta.isLocked(obj)) return false;
    if (!app.viewport.isGltfInternalSubmesh(obj)) return true;
    const meta = app.viewport.getNodeMetadata(obj);
    return meta?.gltfSubnodeRole !== GLTF_SUBNODE_ROLE.JOINT;
  });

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
        hasDeletableSelection={hasDeletableSelection}
        onSearchChange={setSearchQuery}
        onAddNode={(kind) => handleAddNode(kind, null)}
        onDuplicateSelected={() => app.duplicateSelectedObjects()}
        onRemoveSelected={() => app.removeSelectedObjects()}
      />

      <div className={styles.sectionHeader}>
        <button
          type="button"
          className={styles.sectionHeaderBtn}
          aria-expanded={viewportOpen}
          onClick={() => setViewportOpen((prev) => !prev)}
        >
          {viewportOpen ? <ChevronDown size={ICON_SIZE.SM} /> : <ChevronRight size={ICON_SIZE.SM} />}
          <span>Viewport</span>
          <span className={styles.sectionCountBadge}>{flattenedRows.length}</span>
        </button>
      </div>

      {viewportOpen ? (
        <>
          <HierarchyFilterBar
            typeFilter={typeFilter}
            columns={columns}
            columnsOpen={columnsOpen}
            onTypeFilterChange={setTypeFilter}
            onColumnsOpenChange={setColumnsOpen}
            onToggleColumn={toggleColumn}
            onCycleTrisSort={cycleTrisSort}
            onExpandAll={expandAll}
            onCollapseAll={collapseAll}
          />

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
                      onDragStart={(event) => handleRowDragStart(entry, event)}
                      onDragEnd={handleRowDragEnd}
                      onDragOver={(event) => handleRowDragOver(entry, event)}
                      onDragLeave={(event) => handleRowDragLeave(entry, event)}
                      onDrop={(event) => handleRowDrop(entry, event)}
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
                      onFocusNode={() => {
                        app.state.setSelection([entry.id]);
                        app.focusSelectedObjects();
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
            onDragOver={handleRootDragOver}
            onDragLeave={handleRootDragLeave}
            onDrop={handleRootDrop}
          >
            {showRootDropHint ? <span>Drop here to move to Scene Root</span> : null}
          </div>
        </div>
      </EditorContextMenu>
        </>
      ) : null}

      <HierarchyUI2DSection
        selectedIds={selectedIds}
        revision={revision}
        searchQuery={searchQuery}
        expandedFullHeight={!viewportOpen}
        onAdd2DNode={(kind) => {
          app.add2DNode(kind);
        }}
      />
    </div>
  );
}
