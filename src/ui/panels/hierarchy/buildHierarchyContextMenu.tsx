import {
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  FolderPlus,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Unlock,
} from 'lucide-react';
import { GLTF_SUBNODE_ROLE, type NodeKind } from '../../../editor/core/PrimitiveTypes';
import type { ContextMenuEntry } from '../../components/overlays/ContextMenu';
import { CREATE_3D_NODE_GROUPS } from '../../createNodeCatalog';
import type { HierarchyTreeEntry } from './HierarchyTypes';

export interface HierarchyContextMenuActions {
  onAddNode: (kind: NodeKind, parentId: string | null) => void;
  onGroupSelected: () => void;
  onDuplicateSelected: () => void;
  onStartRename: (entry: HierarchyTreeEntry) => void;
  onFocusSelected: () => void;
  onResetSelectedTransforms: () => void;
  onToggleVisibility: (id: string, nextVisible: boolean) => void;
  onToggleLocked: (id: string, nextLocked: boolean) => void;
  onRemoveSelected: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

function buildCreateSubmenuEntries(
  parentId: string | null,
  onAddNode: (kind: NodeKind, parentId: string | null) => void
): ContextMenuEntry[] {
  const entries: ContextMenuEntry[] = [];
  for (let g = 0; g < CREATE_3D_NODE_GROUPS.length; g += 1) {
    const group = CREATE_3D_NODE_GROUPS[g];
    if (g > 0) {
      entries.push({ type: 'divider', id: `div-${group.id}` });
    }
    entries.push({ type: 'label', id: `lbl-${group.id}`, label: group.label });
    for (let i = 0; i < group.items.length; i += 1) {
      const item = group.items[i];
      const Icon = item.icon;
      entries.push({
        id: item.id,
        label: item.label,
        icon: <Icon size={14} />,
        onSelect: () => onAddNode(item.kind, parentId),
      });
    }
  }
  return entries;
}

export function buildHierarchyRowContextMenu(
  entry: HierarchyTreeEntry,
  effectiveLocked: boolean,
  actions: HierarchyContextMenuActions
): ContextMenuEntry[] {
  const canMutateRow = !entry.isGltfSubnode && !effectiveLocked;
  const canDeleteRow =
    !effectiveLocked &&
    (!entry.isGltfSubnode || entry.gltfSubnodeRole !== GLTF_SUBNODE_ROLE.JOINT);
  const entries: ContextMenuEntry[] = [
    {
      id: 'create-child',
      label: 'Create Child',
      icon: <Plus size={14} />,
      disabled: !canMutateRow,
      children: buildCreateSubmenuEntries(entry.id, actions.onAddNode),
    },
    {
      id: 'group-selected',
      label: 'Group Selected',
      icon: <FolderPlus size={14} />,
      shortcut: 'Ctrl+G',
      disabled: !canMutateRow,
      onSelect: actions.onGroupSelected,
    },
    { type: 'divider', id: 'div-edit' },
    {
      id: 'duplicate',
      label: 'Duplicate',
      icon: <Copy size={14} />,
      shortcut: 'Ctrl+D',
      disabled: !canMutateRow,
      onSelect: actions.onDuplicateSelected,
    },
    {
      id: 'rename',
      label: 'Rename',
      icon: <Pencil size={14} />,
      shortcut: 'F2',
      disabled: effectiveLocked,
      onSelect: () => actions.onStartRename(entry),
    },
    { type: 'divider', id: 'div-view' },
    {
      id: 'focus',
      label: 'Focus',
      icon: <Crosshair size={14} />,
      shortcut: 'F',
      onSelect: actions.onFocusSelected,
    },
    {
      id: 'reset-transform',
      label: 'Reset Transform',
      icon: <RotateCcw size={14} />,
      disabled: effectiveLocked,
      onSelect: actions.onResetSelectedTransforms,
    },
    { type: 'divider', id: 'div-flags' },
    {
      id: 'toggle-visible',
      label: entry.visible ? 'Hide' : 'Show',
      icon: entry.visible ? <EyeOff size={14} /> : <Eye size={14} />,
      onSelect: () => actions.onToggleVisibility(entry.id, !entry.visible),
    },
  ];

  if (!entry.isGltfSubnode) {
    entries.push({
      id: 'toggle-lock',
      label: entry.locked ? 'Unlock' : 'Lock',
      icon: entry.locked ? <Unlock size={14} /> : <Lock size={14} />,
      onSelect: () => actions.onToggleLocked(entry.id, !entry.locked),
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
      disabled: !canDeleteRow,
      onSelect: actions.onRemoveSelected,
    }
  );

  return entries;
}

export function buildHierarchyEmptyContextMenu(
  actions: Pick<HierarchyContextMenuActions, 'onAddNode' | 'onExpandAll' | 'onCollapseAll'>
): ContextMenuEntry[] {
  return [
    {
      id: 'create-root',
      label: 'Create',
      icon: <Plus size={14} />,
      children: buildCreateSubmenuEntries(null, actions.onAddNode),
    },
    { type: 'divider', id: 'div-tree' },
    {
      id: 'expand-all',
      label: 'Expand All',
      icon: <ChevronsUpDown size={14} />,
      onSelect: actions.onExpandAll,
    },
    {
      id: 'collapse-all',
      label: 'Collapse All',
      icon: <ChevronsDownUp size={14} />,
      onSelect: actions.onCollapseAll,
    },
  ];
}
