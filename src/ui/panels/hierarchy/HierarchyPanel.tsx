import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { resolveGltfSubnodeDisplayLabels } from '../../../editor/core/GltfHierarchyUtils';
import {
  NODE_KIND,
  isGltfSubnodeMetadata,
  type GltfSubnodeRole,
  type NodeKind,
} from '../../../editor/core/PrimitiveTypes';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import { EditorContextMenu } from '../../components/ContextMenu';
import { useEditorApp } from '../../EditorAppContext';
import { useHierarchyRevision, useSelectedIds } from '../../hooks/useEditorState';
import { useVirtualRows } from '../../hooks/useVirtualRows';
import {
  buildHierarchyEmptyContextMenu,
  buildHierarchyRowContextMenu,
  type HierarchyContextMenuActions,
} from './buildHierarchyContextMenu';
import { HierarchyHeader } from './HierarchyHeader';
import {
  HIERARCHY_FILTER,
  filterHierarchyTree,
  flattenHierarchyTree,
  type HierarchyFilter,
} from './hierarchyFilterUtils';
import { HierarchyTreeRow } from './HierarchyTreeRow';
import type { HierarchyTreeEntry } from './HierarchyTypes';
import styles from './HierarchyPanel.module.css';

const HIERARCHY_ROW_HEIGHT = 28;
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
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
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
  const seenGltfRootsRef = useRef<Set<string>>(new Set());
  const skipNextBlurRef = useRef(false);
  const lastSelectionKeyRef = useRef('');
  const pendingScrollIdRef = useRef<string | null>(null);

  const treeEntries = useMemo(() => {
    void revision;
    const buildEntries = (
      nodes: RedGPU.Display.Mesh[],
      parentId: string | null,
      ancestorHidden: boolean,
      ancestorLocked: boolean
    ): HierarchyTreeEntry[] => {
      const result: HierarchyTreeEntry[] = [];
      const gltfIndices: number[] = [];
      const gltfCandidates: Array<{
        rawName: string;
        role?: GltfSubnodeRole;
        materialName?: string | null;
        primitiveIndex?: number | null;
      }> = [];

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const id = app.idMap.register(node);
        const meta = app.viewport.getNodeMetadata(node);
        const flags = app.nodeMeta.getFlags(node);
        const isGltfSubnode = isGltfSubnodeMetadata(meta);
        const children = app.viewport.getHierarchyChildren(node);
        if (isGltfSubnode) {
          const mat = (node as unknown as { material?: { name?: string } }).material;
          gltfIndices.push(result.length);
          gltfCandidates.push({
            rawName: node.name || '',
            role: meta?.gltfSubnodeRole,
            materialName:
              meta?.gltfMaterialName ?? (typeof mat?.name === 'string' ? mat.name : null),
            primitiveIndex: meta?.gltfPrimitiveIndex ?? null,
          });
        }
        const nextAncestorHidden = ancestorHidden || !flags.visible;
        const nextAncestorLocked = ancestorLocked || flags.locked;
        result.push({
          node,
          id,
          parentId,
          name: node.name || id.slice(0, 8),
          subLabel: null,
          nodeKind: meta?.nodeKind ?? NODE_KIND.BOX,
          isGltfSubnode,
          gltfSubnodeRole: meta?.gltfSubnodeRole,
          visible: flags.visible,
          locked: flags.locked,
          inheritedHidden: ancestorHidden,
          inheritedLocked: ancestorLocked,
          children: buildEntries(children, id, nextAncestorHidden, nextAncestorLocked),
        });
      }

      if (gltfCandidates.length > 0) {
        const resolved = resolveGltfSubnodeDisplayLabels(gltfCandidates);
        for (let i = 0; i < gltfIndices.length; i += 1) {
          const entry = result[gltfIndices[i]];
          entry.name = resolved[i].name;
          entry.subLabel = resolved[i].subLabel;
        }
      }
      return result;
    };
    return buildEntries(app.viewport.getHierarchyChildren(), null, false, false);
  }, [app, revision]);

  const entryById = useMemo(() => {
    const map = new Map<string, HierarchyTreeEntry>();
    const walk = (entries: HierarchyTreeEntry[]) => {
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        map.set(entry.id, entry);
        if (entry.children.length > 0) {
          walk(entry.children);
        }
      }
    };
    walk(treeEntries);
    return map;
  }, [treeEntries]);

  useEffect(() => {
    const newGltfRoots: string[] = [];
    for (const entry of entryById.values()) {
      if (
        !entry.isGltfSubnode &&
        entry.nodeKind === NODE_KIND.GLTF_MODEL &&
        entry.children.length > 0 &&
        !seenGltfRootsRef.current.has(entry.id)
      ) {
        seenGltfRootsRef.current.add(entry.id);
        newGltfRoots.push(entry.id);
      }
    }
    if (newGltfRoots.length > 0) {
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        for (let i = 0; i < newGltfRoots.length; i += 1) {
          next.add(newGltfRoots[i]);
        }
        return next;
      });
    }
  }, [entryById]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  useEffect(() => {
    if (normalizedQuery.length > 0 || typeFilter !== HIERARCHY_FILTER.ALL) {
      setCollapsedIds((prev) => (prev.size === 0 ? prev : new Set()));
    }
  }, [normalizedQuery, typeFilter]);

  const filteredTree = useMemo(
    () => filterHierarchyTree(treeEntries, normalizedQuery, typeFilter),
    [treeEntries, normalizedQuery, typeFilter]
  );

  const flattenedRows = useMemo(
    () => flattenHierarchyTree(filteredTree, collapsedIds),
    [filteredTree, collapsedIds]
  );

  const visibleOrderedIds = useMemo(
    () => flattenedRows.map((row) => row.entry.id),
    [flattenedRows]
  );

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

    if (selectedIds.length === 0) {
      pendingScrollIdRef.current = null;
      return;
    }

    setCollapsedIds((prev) => {
      let next: Set<string> | null = null;
      for (let i = 0; i < selectedIds.length; i += 1) {
        let current = entryById.get(selectedIds[i]);
        let guard = 0;
        while (current?.parentId && guard < 128) {
          if (prev.has(current.parentId)) {
            if (!next) next = new Set(prev);
            next.delete(current.parentId);
          }
          current = entryById.get(current.parentId);
          guard += 1;
        }
      }
      return next ?? prev;
    });

    pendingScrollIdRef.current = selectedIds[0] ?? null;
  }, [selectedIds, entryById]);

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
      setCollapsedIds((prev) => {
        if (!prev.has(parentId)) return prev;
        const next = new Set(prev);
        next.delete(parentId);
        return next;
      });
    }
  };

  const expandAll = () => setCollapsedIds(new Set());
  const collapseAll = () => {
    const next = new Set<string>();
    for (const entry of entryById.values()) {
      if (entry.children.length > 0) {
        next.add(entry.id);
      }
    }
    setCollapsedIds(next);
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

  const toggleCollapse = (id: string) => {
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
          <button
            type="button"
            className={styles.filterActionButton}
            data-testid="hierarchy-expand-all"
            title="Expand All"
            aria-label="Expand All"
            onClick={expandAll}
          >
            <ChevronsUpDown size={13} />
          </button>
          <button
            type="button"
            className={styles.filterActionButton}
            data-testid="hierarchy-collapse-all"
            title="Collapse All"
            aria-label="Collapse All"
            onClick={collapseAll}
          >
            <ChevronsDownUp size={13} />
          </button>
        </div>
      </div>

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
