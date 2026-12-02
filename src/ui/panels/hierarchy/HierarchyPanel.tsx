import {
  Box,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  Eye,
  EyeOff,
  Folder,
  Lightbulb,
  Lock,
  Package,
  Plus,
  Search,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Unlock,
  Video,
  Waves,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT } from '../../../editor/core/EditorEventBus';
import { NODE_KIND, type NodeKind } from '../../../editor/core/PrimitiveTypes';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import { useEditorApp } from '../../EditorAppContext';
import { useHierarchyRevision, useSelectedIds } from '../../hooks/useEditorState';
import styles from './HierarchyPanel.module.css';

interface TreeEntry {
  node: RedGPU.Display.Mesh;
  id: string;
  name: string;
  nodeKind: NodeKind;
  visible: boolean;
  locked: boolean;
  children: TreeEntry[];
}

function renderNodeIcon(kind: NodeKind) {
  if (kind === NODE_KIND.SPHERE) return <Circle size={12} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.PLANE) return <Square size={12} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.GROUP) return <Folder size={12} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.DIRECTIONAL_LIGHT) return <Sun size={12} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.POINT_LIGHT || kind === NODE_KIND.SPOT_LIGHT) {
    return <Lightbulb size={12} className={styles.nodeIcon} />;
  }
  if (kind === NODE_KIND.CAMERA) return <Video size={12} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.PARTICLE_EMITTER) return <Sparkles size={12} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.WATER_LAKE) return <Waves size={12} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.GLTF_MODEL) return <Package size={12} className={styles.nodeIcon} />;
  return <Box size={12} className={styles.nodeIcon} />;
}

export function HierarchyPanel() {
  const app = useEditorApp();
  const selectedIds = useSelectedIds();
  const revision = useHierarchyRevision();

  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    targetId: string | 'root';
    placement: DropPlacement;
  } | null>(null);
  const draggedIdRef = useRef<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const createMenuRef = useRef<HTMLDivElement | null>(null);
  const skipNextBlurRef = useRef(false);

  const treeEntries = useMemo(() => {
    void revision;
    const buildEntries = (nodes: RedGPU.Display.Mesh[]): TreeEntry[] => {
      const result: TreeEntry[] = [];
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const id = app.idMap.register(node);
        const meta = app.viewport.getNodeMetadata(node);
        const flags = app.nodeMeta.getFlags(node);
        const children = app.viewport.getUserSceneChildren(node);
        result.push({
          node,
          id,
          name: node.name || id.slice(0, 8),
          nodeKind: meta?.nodeKind ?? NODE_KIND.BOX,
          visible: flags.visible,
          locked: flags.locked,
          children: buildEntries(children),
        });
      }
      return result;
    };
    return buildEntries(app.viewport.getUserSceneChildren());
  }, [app, revision]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTree = useMemo(() => {
    if (!normalizedQuery) return treeEntries;
    const filterEntries = (entries: TreeEntry[]): TreeEntry[] => {
      const matched: TreeEntry[] = [];
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        const filteredChildren = filterEntries(entry.children);
        const selfMatches = entry.name.toLowerCase().includes(normalizedQuery);
        if (selfMatches || filteredChildren.length > 0) {
          matched.push({
            ...entry,
            children: selfMatches && filteredChildren.length === 0 ? entry.children : filteredChildren,
          });
        }
      }
      return matched;
    };
    return filterEntries(treeEntries);
  }, [treeEntries, normalizedQuery]);

  const visibleOrderedIds = useMemo(() => {
    const ids: string[] = [];
    const walk = (entries: TreeEntry[]) => {
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        ids.push(entry.id);
        const expanded = normalizedQuery.length > 0 || !collapsedIds.has(entry.id);
        if (expanded && entry.children.length > 0) {
          walk(entry.children);
        }
      }
    };
    walk(filteredTree);
    return ids;
  }, [filteredTree, collapsedIds, normalizedQuery]);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.RENAME_REQUESTED, ({ targetId }) => {
      const target = app.idMap.getObject<RedGPU.Display.Mesh>(targetId);
      if (!target || app.nodeMeta.isLocked(target)) return;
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

  useEffect(() => {
    if (!isCreateMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (createMenuRef.current && target && createMenuRef.current.contains(target)) {
        return;
      }
      setIsCreateMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsCreateMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCreateMenuOpen]);

  const handleAddNodeFromMenu = (kind: NodeKind) => {
    app.addNode(kind);
    setIsCreateMenuOpen(false);
  };

  const commitRename = () => {
    if (!editingId) return;
    app.renameObject(editingId, editingText);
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

  const resolveRowPlacement = (
    element: HTMLElement,
    clientY: number
  ): DropPlacement => {
    const rect = element.getBoundingClientRect();
    const ratio = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
    if (ratio < 0.25) return DROP_PLACEMENT.BEFORE;
    if (ratio > 0.75) return DROP_PLACEMENT.AFTER;
    return DROP_PLACEMENT.INSIDE;
  };

  const hasUnlockedSelection = selectedIds.some((id) => {
    const obj = app.idMap.getObject(id);
    return obj ? !app.nodeMeta.isLocked(obj) : false;
  });

  const showRootDropHint = Boolean(
    draggedId && app.canDropRelative(draggedId, null, DROP_PLACEMENT.INSIDE)
  );

  const renderRows = (entries: TreeEntry[], depth: number): React.ReactNode => {
    return entries.map((entry) => {
      const selected = selectedIds.includes(entry.id);
      const isExpanded = normalizedQuery.length > 0 || !collapsedIds.has(entry.id);
      const activePlacement =
        dropIndicator?.targetId === entry.id ? dropIndicator.placement : null;
      const isEditing = editingId === entry.id;

      const rowClasses = [styles.item];
      if (selected) rowClasses.push(styles.itemSelected);
      if (activePlacement === DROP_PLACEMENT.BEFORE) rowClasses.push(styles.itemDropBefore);
      if (activePlacement === DROP_PLACEMENT.INSIDE) rowClasses.push(styles.itemDropInside);
      if (activePlacement === DROP_PLACEMENT.AFTER) rowClasses.push(styles.itemDropAfter);
      if (!entry.visible) rowClasses.push(styles.itemHidden);
      if (entry.locked) rowClasses.push(styles.itemLocked);

      return (
        <div key={entry.id}>
          <div
            className={rowClasses.join(' ')}
            style={{ paddingLeft: `${6 + depth * 14}px` }}
            draggable={!isEditing && !entry.locked}
            onDragStart={(event) => {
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
              if (entry.locked) return;
              setEditingId(entry.id);
              setEditingText(entry.name);
            }}
          >
            <span className={styles.chevronSpacer}>
              {entry.children.length > 0 ? (
                <button
                  type="button"
                  className={styles.chevronButton}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleCollapse(entry.id);
                  }}
                  aria-label={isExpanded ? 'Collapse' : 'Expand'}
                >
                  {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
              ) : null}
            </span>

            {renderNodeIcon(entry.nodeKind)}

            {isEditing ? (
              <input
                ref={renameInputRef}
                type="text"
                className={styles.renameInput}
                value={editingText}
                onClick={(event) => event.stopPropagation()}
                onChange={(event) => setEditingText(event.target.value)}
                onBlur={() => {
                  if (skipNextBlurRef.current) {
                    skipNextBlurRef.current = false;
                    setEditingId(null);
                    return;
                  }
                  commitRename();
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.currentTarget.blur();
                  } else if (event.key === 'Escape') {
                    skipNextBlurRef.current = true;
                    setEditingId(null);
                  }
                }}
              />
            ) : (
              <span className={styles.nodeName}>{entry.name}</span>
            )}

            <div className={styles.rowFlags}>
              <button
                type="button"
                className={
                  entry.visible
                    ? `${styles.flagButton} ${styles.flagButtonVisible}`
                    : `${styles.flagButton} ${styles.flagButtonHidden}`
                }
                title={entry.visible ? 'Hide Node' : 'Show Node'}
                onClick={(event) => {
                  event.stopPropagation();
                  app.setNodeVisibility(entry.id, !entry.visible);
                }}
              >
                {entry.visible ? <Eye size={11} /> : <EyeOff size={11} />}
              </button>
              <button
                type="button"
                className={
                  entry.locked
                    ? `${styles.flagButton} ${styles.flagButtonLocked}`
                    : styles.flagButton
                }
                title={entry.locked ? 'Unlock Node' : 'Lock Node'}
                onClick={(event) => {
                  event.stopPropagation();
                  app.setNodeLocked(entry.id, !entry.locked);
                }}
              >
                {entry.locked ? <Lock size={11} /> : <Unlock size={11} />}
              </button>
            </div>
          </div>

          {isExpanded && entry.children.length > 0 ? renderRows(entry.children, depth + 1) : null}
        </div>
      );
    });
  };

  return (
    <div className={styles.panel}>
      <div className={styles.header} data-testid="hierarchy-header">
        <div ref={createMenuRef} className={styles.createDropdown}>
          <button
            type="button"
            className={
              isCreateMenuOpen
                ? `${styles.addTrigger} ${styles.addTriggerOpen}`
                : styles.addTrigger
            }
            data-testid="hierarchy-add-menu"
            aria-label="Add Scene Object"
            aria-expanded={isCreateMenuOpen}
            aria-haspopup="menu"
            title="Add Scene Object"
            onClick={() => setIsCreateMenuOpen((prev) => !prev)}
          >
            <Plus size={12} />
            <ChevronDown size={11} />
          </button>

          {isCreateMenuOpen ? (
            <div className={styles.createMenu} role="menu" aria-label="Create Scene Object">
              <div className={styles.createMenuGroupLabel}>Primitives</div>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.BOX)}
              >
                <Box size={12} />
                <span>Box</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.SPHERE)}
              >
                <Circle size={12} />
                <span>Sphere</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.PLANE)}
              >
                <Square size={12} />
                <span>Plane</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.GROUP)}
              >
                <Folder size={12} />
                <span>Empty Group</span>
              </button>

              <div className={styles.createMenuDivider} />
              <div className={styles.createMenuGroupLabel}>Lights</div>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.POINT_LIGHT)}
              >
                <Lightbulb size={12} />
                <span>Point Light</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.SPOT_LIGHT)}
              >
                <Lightbulb size={12} />
                <span>Spot Light</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.DIRECTIONAL_LIGHT)}
              >
                <Sun size={12} />
                <span>Directional Light</span>
              </button>

              <div className={styles.createMenuDivider} />
              <div className={styles.createMenuGroupLabel}>Scene Objects</div>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.CAMERA)}
              >
                <Video size={12} />
                <span>Camera</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.PARTICLE_EMITTER)}
              >
                <Sparkles size={12} />
                <span>Particle Emitter</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.WATER_LAKE)}
              >
                <Waves size={12} />
                <span>Water (Lake)</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className={styles.searchBox}>
          <Search size={12} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search..."
            aria-label="Search hierarchy"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {searchQuery ? (
            <button
              type="button"
              className={styles.clearSearchButton}
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              <X size={11} />
            </button>
          ) : null}
        </div>

        <div className={styles.iconTools}>
          <button
            type="button"
            className={styles.iconButton}
            disabled={!hasUnlockedSelection}
            onClick={() => app.duplicateSelectedObjects()}
            aria-label="Duplicate Selected"
            title="Duplicate Selected (Ctrl+D)"
          >
            <Copy size={12} />
          </button>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.iconButtonDanger}`}
            disabled={!hasUnlockedSelection}
            onClick={() => app.removeSelectedObjects()}
            aria-label="Delete Selected"
            title="Delete Selected (Del)"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div className={styles.list} onClick={() => app.state.clearSelection()}>
        {filteredTree.length === 0 ? (
          <div className={styles.empty}>
            {normalizedQuery
              ? 'No matching objects.'
              : 'Scene is empty. Add a primitive or group above.'}
          </div>
        ) : (
          renderRows(filteredTree, 0)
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
            if (
              sourceId &&
              app.canDropRelative(sourceId, null, DROP_PLACEMENT.INSIDE)
            ) {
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
    </div>
  );
}
