import {
  Box,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Circle,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  GitCommitHorizontal,
  Hexagon,
  Layers,
  Lightbulb,
  Lock,
  Package,
  Pencil,
  Plus,
  RotateCcw,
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
  GLTF_SUBNODE_ROLE,
  NODE_KIND,
  isGltfSubnodeMetadata,
  type GltfSubnodeRole,
  type NodeKind,
} from '../../../editor/core/PrimitiveTypes';
import { DROP_PLACEMENT, type DropPlacement } from '../../../editor/core/commands/ReparentCommand';
import { EditorContextMenu, type ContextMenuEntry } from '../../components/ContextMenu';
import { useEditorApp } from '../../EditorAppContext';
import { useHierarchyRevision, useSelectedIds } from '../../hooks/useEditorState';
import styles from './HierarchyPanel.module.css';

interface TreeEntry {
  node: RedGPU.Display.Mesh;
  id: string;
  parentId: string | null;
  name: string;
  subLabel: string | null;
  nodeKind: NodeKind;
  isGltfSubnode: boolean;
  gltfSubnodeRole?: GltfSubnodeRole;
  visible: boolean;
  locked: boolean;
  inheritedHidden: boolean;
  inheritedLocked: boolean;
  children: TreeEntry[];
}

function renderNodeIcon(entry: TreeEntry) {
  if (entry.isGltfSubnode) {
    if (entry.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT) {
      return <GitCommitHorizontal size={14} className={styles.subnodeIcon} />;
    }
    if (entry.gltfSubnodeRole === GLTF_SUBNODE_ROLE.MESH) {
      return <Hexagon size={14} className={styles.subnodeIcon} />;
    }
    return <Layers size={14} className={styles.subnodeIcon} />;
  }
  const kind = entry.nodeKind;
  if (kind === NODE_KIND.SPHERE) return <Circle size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.PLANE) return <Square size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.GROUP) return <Folder size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.DIRECTIONAL_LIGHT) return <Sun size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.POINT_LIGHT || kind === NODE_KIND.SPOT_LIGHT) {
    return <Lightbulb size={14} className={styles.nodeIcon} />;
  }
  if (kind === NODE_KIND.CAMERA) return <Video size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.PARTICLE_EMITTER) return <Sparkles size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.WATER_LAKE) return <Waves size={14} className={styles.nodeIcon} />;
  if (kind === NODE_KIND.GLTF_MODEL) return <Package size={14} className={styles.gltfRootIcon} />;
  return <Box size={14} className={styles.nodeIcon} />;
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
  const treeListRef = useRef<HTMLDivElement | null>(null);
  const seenGltfRootsRef = useRef<Set<string>>(new Set());
  const skipNextBlurRef = useRef(false);

  const treeEntries = useMemo(() => {
    void revision;
    const buildEntries = (
      nodes: RedGPU.Display.Mesh[],
      parentId: string | null,
      ancestorHidden: boolean,
      ancestorLocked: boolean
    ): TreeEntry[] => {
      const result: TreeEntry[] = [];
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
    const map = new Map<string, TreeEntry>();
    const walk = (entries: TreeEntry[]) => {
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

  useEffect(() => {
    if (selectedIds.length === 0) return;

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

    const primaryId = selectedIds[0];
    if (treeListRef.current && primaryId) {
      const safeTarget = Array.from(
        treeListRef.current.querySelectorAll<HTMLElement>('[data-node-id]')
      ).find((el) => el.dataset.nodeId === primaryId);
      safeTarget?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIds, entryById]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTree = useMemo(() => {
    if (!normalizedQuery) return treeEntries;
    const filterEntries = (entries: TreeEntry[]): TreeEntry[] => {
      const matched: TreeEntry[] = [];
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        const filteredChildren = filterEntries(entry.children);
        const selfMatches =
          entry.name.toLowerCase().includes(normalizedQuery) ||
          Boolean(entry.subLabel && entry.subLabel.toLowerCase().includes(normalizedQuery));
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

  const handleAddNodeFromMenu = (kind: NodeKind, parentId?: string | null) => {
    const createdId = app.addNode(kind, parentId);
    if (createdId && parentId) {
      setCollapsedIds((prev) => {
        if (!prev.has(parentId)) return prev;
        const next = new Set(prev);
        next.delete(parentId);
        return next;
      });
    }
    setIsCreateMenuOpen(false);
  };

  const expandAll = () => {
    setCollapsedIds(new Set());
  };

  const collapseAll = () => {
    const next = new Set<string>();
    for (const entry of entryById.values()) {
      if (entry.children.length > 0) {
        next.add(entry.id);
      }
    }
    setCollapsedIds(next);
  };

  const buildCreateSubmenuEntries = (parentId: string | null): ContextMenuEntry[] => [
    { type: 'label', id: 'lbl-primitives', label: 'Primitives' },
    {
      id: 'create-box',
      label: 'Box',
      icon: <Box size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.BOX, parentId),
    },
    {
      id: 'create-sphere',
      label: 'Sphere',
      icon: <Circle size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.SPHERE, parentId),
    },
    {
      id: 'create-plane',
      label: 'Plane',
      icon: <Square size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.PLANE, parentId),
    },
    {
      id: 'create-group',
      label: 'Empty Group',
      icon: <Folder size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.GROUP, parentId),
    },
    { type: 'divider', id: 'div-lights' },
    { type: 'label', id: 'lbl-lights', label: 'Lights' },
    {
      id: 'create-point-light',
      label: 'Point Light',
      icon: <Lightbulb size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.POINT_LIGHT, parentId),
    },
    {
      id: 'create-spot-light',
      label: 'Spot Light',
      icon: <Lightbulb size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.SPOT_LIGHT, parentId),
    },
    {
      id: 'create-dir-light',
      label: 'Directional Light',
      icon: <Sun size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.DIRECTIONAL_LIGHT, parentId),
    },
    { type: 'divider', id: 'div-objects' },
    { type: 'label', id: 'lbl-objects', label: 'Scene Objects' },
    {
      id: 'create-camera',
      label: 'Camera',
      icon: <Video size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.CAMERA, parentId),
    },
    {
      id: 'create-particle',
      label: 'Particle Emitter',
      icon: <Sparkles size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.PARTICLE_EMITTER, parentId),
    },
    {
      id: 'create-water',
      label: 'Water (Lake)',
      icon: <Waves size={14} />,
      onSelect: () => handleAddNodeFromMenu(NODE_KIND.WATER_LAKE, parentId),
    },
  ];

  const buildRowContextMenu = (
    entry: TreeEntry,
    effectiveLocked: boolean
  ): ContextMenuEntry[] => {
    const canMutateRow = !entry.isGltfSubnode && !effectiveLocked;
    const entries: ContextMenuEntry[] = [
      {
        id: 'create-child',
        label: 'Create Child',
        icon: <Plus size={14} />,
        disabled: !canMutateRow,
        children: buildCreateSubmenuEntries(entry.id),
      },
      {
        id: 'group-selected',
        label: 'Group Selected',
        icon: <FolderPlus size={14} />,
        shortcut: 'Ctrl+G',
        disabled: !canMutateRow,
        onSelect: () => {
          app.groupSelectedObjects();
        },
      },
      { type: 'divider', id: 'div-edit' },
      {
        id: 'duplicate',
        label: 'Duplicate',
        icon: <Copy size={14} />,
        shortcut: 'Ctrl+D',
        disabled: !canMutateRow,
        onSelect: () => {
          app.duplicateSelectedObjects();
        },
      },
      {
        id: 'rename',
        label: 'Rename',
        icon: <Pencil size={14} />,
        shortcut: 'F2',
        disabled: !canMutateRow,
        onSelect: () => {
          setEditingId(entry.id);
          setEditingText(entry.name);
        },
      },
      { type: 'divider', id: 'div-view' },
      {
        id: 'focus',
        label: 'Focus',
        icon: <Crosshair size={14} />,
        shortcut: 'F',
        onSelect: () => {
          app.focusSelectedObjects();
        },
      },
      {
        id: 'reset-transform',
        label: 'Reset Transform',
        icon: <RotateCcw size={14} />,
        disabled: effectiveLocked,
        onSelect: () => {
          app.resetSelectedTransforms();
        },
      },
      { type: 'divider', id: 'div-flags' },
      {
        id: 'toggle-visible',
        label: entry.visible ? 'Hide' : 'Show',
        icon: entry.visible ? <EyeOff size={14} /> : <Eye size={14} />,
        onSelect: () => {
          app.setNodeVisibility(entry.id, !entry.visible);
        },
      },
    ];

    if (!entry.isGltfSubnode) {
      entries.push({
        id: 'toggle-lock',
        label: entry.locked ? 'Unlock' : 'Lock',
        icon: entry.locked ? <Unlock size={14} /> : <Lock size={14} />,
        onSelect: () => {
          app.setNodeLocked(entry.id, !entry.locked);
        },
      });
    }

    entries.push(
      { type: 'divider', id: 'div-danger' },
      {
        id: 'delete',
        label: 'Delete',
        icon: <Trash2 size={14} />,
        shortcut: 'Del',
        danger: true,
        disabled: !canMutateRow,
        onSelect: () => {
          app.removeSelectedObjects();
        },
      }
    );

    return entries;
  };

  const emptyAreaMenuEntries: ContextMenuEntry[] = [
    {
      id: 'create-root',
      label: 'Create',
      icon: <Plus size={14} />,
      children: buildCreateSubmenuEntries(null),
    },
    { type: 'divider', id: 'div-tree' },
    {
      id: 'expand-all',
      label: 'Expand All',
      icon: <ChevronsUpDown size={14} />,
      onSelect: expandAll,
    },
    {
      id: 'collapse-all',
      label: 'Collapse All',
      icon: <ChevronsDownUp size={14} />,
      onSelect: collapseAll,
    },
  ];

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

  const renderRows = (
    entries: TreeEntry[],
    depth: number,
    ancestorContinues: boolean[] = []
  ): React.ReactNode => {
    return entries.map((entry, idx) => {
      const isLastChild = idx === entries.length - 1;
      const selected = selectedIds.includes(entry.id);
      const isExpanded = normalizedQuery.length > 0 || !collapsedIds.has(entry.id);
      const activePlacement =
        dropIndicator?.targetId === entry.id ? dropIndicator.placement : null;
      const isEditing = editingId === entry.id;
      const effectiveHidden = !entry.visible || entry.inheritedHidden;
      const effectiveLocked =
        entry.locked ||
        entry.inheritedLocked ||
        (entry.isGltfSubnode && app.isNodeEffectivelyLocked(entry.id));

      const rowClasses = [styles.item];
      if (entry.isGltfSubnode) rowClasses.push(styles.itemGltfSubnode);
      if (selected) rowClasses.push(styles.itemSelected);
      if (activePlacement === DROP_PLACEMENT.BEFORE) rowClasses.push(styles.itemDropBefore);
      if (activePlacement === DROP_PLACEMENT.INSIDE) rowClasses.push(styles.itemDropInside);
      if (activePlacement === DROP_PLACEMENT.AFTER) rowClasses.push(styles.itemDropAfter);
      if (effectiveHidden) rowClasses.push(styles.itemHidden);
      if (effectiveLocked) rowClasses.push(styles.itemLocked);

      const rowContextEntries = buildRowContextMenu(entry, effectiveLocked);

      return (
        <div key={entry.id}>
          <EditorContextMenu entries={rowContextEntries}>
            <div
              role="treeitem"
              aria-level={depth + 1}
              aria-selected={selected}
              aria-expanded={entry.children.length > 0 ? isExpanded : undefined}
              data-node-id={entry.id}
              data-gltf-subnode={entry.isGltfSubnode ? 'true' : undefined}
              data-inherited-hidden={entry.inheritedHidden ? 'true' : undefined}
              data-inherited-locked={entry.inheritedLocked ? 'true' : undefined}
              className={rowClasses.join(' ')}
              draggable={!isEditing && !effectiveLocked && !entry.isGltfSubnode}
              onContextMenu={(event) => {
                event.stopPropagation();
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
          >
            {depth > 0 ? (
              <span className={styles.treeGuides} aria-hidden="true">
                {ancestorContinues.map((continues, lvlIdx) => (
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
                  className={
                    isLastChild
                      ? `${styles.treeGuideCol} ${styles.treeGuideBranch} ${styles.treeGuideBranchLast}`
                      : `${styles.treeGuideCol} ${styles.treeGuideBranch}`
                  }
                />
              </span>
            ) : null}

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
                  {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>
              ) : null}
            </span>

            {renderNodeIcon(entry)}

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
              <span className={styles.nodeName}>
                <span className={styles.nodeNameText}>{entry.name}</span>
                {entry.subLabel ? (
                  <span className={styles.subLabelBadge} title={entry.subLabel}>
                    {entry.subLabel}
                  </span>
                ) : null}
              </span>
            )}

            <div className={styles.rowFlags}>
              <button
                type="button"
                className={[
                  styles.flagButton,
                  entry.visible ? styles.flagButtonVisible : styles.flagButtonHidden,
                  entry.inheritedHidden ? styles.flagButtonInherited : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                title={
                  entry.inheritedHidden
                    ? 'Hidden by parent'
                    : entry.visible
                      ? 'Hide Node'
                      : 'Show Node'
                }
                onClick={(event) => {
                  event.stopPropagation();
                  app.setNodeVisibility(entry.id, !entry.visible);
                }}
              >
                {entry.visible ? <Eye size={14} /> : <EyeOff size={14} />}
              </button>
              {!entry.isGltfSubnode ? (
                <button
                  type="button"
                  className={[
                    styles.flagButton,
                    entry.locked || entry.inheritedLocked ? styles.flagButtonLocked : '',
                    entry.inheritedLocked && !entry.locked ? styles.flagButtonInherited : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  title={
                    entry.inheritedLocked && !entry.locked
                      ? 'Locked by parent'
                      : entry.locked
                        ? 'Unlock Node'
                        : 'Lock Node'
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    app.setNodeLocked(entry.id, !entry.locked);
                  }}
                >
                  {entry.locked || entry.inheritedLocked ? <Lock size={14} /> : <Unlock size={14} />}
                </button>
              ) : null}
            </div>
          </div>
          </EditorContextMenu>

          {isExpanded && entry.children.length > 0
            ? renderRows(entry.children, depth + 1, depth > 0 ? [...ancestorContinues, !isLastChild] : [])
            : null}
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
            <Plus size={14} />
            <ChevronDown size={13} />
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
                <Box size={14} />
                <span>Box</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.SPHERE)}
              >
                <Circle size={14} />
                <span>Sphere</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.PLANE)}
              >
                <Square size={14} />
                <span>Plane</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.GROUP)}
              >
                <Folder size={14} />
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
                <Lightbulb size={14} />
                <span>Point Light</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.SPOT_LIGHT)}
              >
                <Lightbulb size={14} />
                <span>Spot Light</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.DIRECTIONAL_LIGHT)}
              >
                <Sun size={14} />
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
                <Video size={14} />
                <span>Camera</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.PARTICLE_EMITTER)}
              >
                <Sparkles size={14} />
                <span>Particle Emitter</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.createMenuItem}
                onClick={() => handleAddNodeFromMenu(NODE_KIND.WATER_LAKE)}
              >
                <Waves size={14} />
                <span>Water (Lake)</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className={styles.searchBox}>
          <Search size={14} className={styles.searchIcon} />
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
              <X size={13} />
            </button>
          ) : null}
        </div>

        <div className={styles.iconTools}>
          <button
            type="button"
            className={styles.iconButton}
            disabled={!hasMutableUserSelection}
            onClick={() => app.duplicateSelectedObjects()}
            aria-label="Duplicate Selected"
            title="Duplicate Selected (Ctrl+D)"
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.iconButtonDanger}`}
            disabled={!hasMutableUserSelection}
            onClick={() => app.removeSelectedObjects()}
            aria-label="Delete Selected"
            title="Delete Selected (Del)"
          >
            <Trash2 size={14} />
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
      </EditorContextMenu>
    </div>
  );
}
