import {
  Box,
  ChevronsDownUp,
  ChevronsUpDown,
  Circle,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Film,
  Flashlight,
  Folder,
  FolderPlus,
  Image,
  Lightbulb,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Square,
  Sun,
  Trash2,
  Type,
  Unlock,
  Video,
  Waves,
} from 'lucide-react';
import { NODE_KIND, type NodeKind } from '../../../editor/core/PrimitiveTypes';
import { ParticleIcon } from '../../components/ParticleIcon';
import type { ContextMenuEntry } from '../../components/ContextMenu';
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

export function buildCreateSubmenuEntries(
  parentId: string | null,
  onAddNode: (kind: NodeKind, parentId: string | null) => void
): ContextMenuEntry[] {
  return [
    { type: 'label', id: 'lbl-primitives', label: 'Primitives' },
    {
      id: 'create-box',
      label: 'Box',
      icon: <Box size={14} />,
      onSelect: () => onAddNode(NODE_KIND.BOX, parentId),
    },
    {
      id: 'create-sphere',
      label: 'Sphere',
      icon: <Circle size={14} />,
      onSelect: () => onAddNode(NODE_KIND.SPHERE, parentId),
    },
    {
      id: 'create-plane',
      label: 'Plane',
      icon: <Square size={14} />,
      onSelect: () => onAddNode(NODE_KIND.PLANE, parentId),
    },
    {
      id: 'create-group',
      label: 'Empty Group',
      icon: <Folder size={14} />,
      onSelect: () => onAddNode(NODE_KIND.GROUP, parentId),
    },
    { type: 'divider', id: 'div-lights' },
    { type: 'label', id: 'lbl-lights', label: 'Lights' },
    {
      id: 'create-point-light',
      label: 'Point Light',
      icon: <Lightbulb size={14} />,
      onSelect: () => onAddNode(NODE_KIND.POINT_LIGHT, parentId),
    },
    {
      id: 'create-spot-light',
      label: 'Spot Light',
      icon: <Flashlight size={14} />,
      onSelect: () => onAddNode(NODE_KIND.SPOT_LIGHT, parentId),
    },
    {
      id: 'create-dir-light',
      label: 'Directional Light',
      icon: <Sun size={14} />,
      onSelect: () => onAddNode(NODE_KIND.DIRECTIONAL_LIGHT, parentId),
    },
    { type: 'divider', id: 'div-objects' },
    { type: 'label', id: 'lbl-objects', label: 'Scene Objects' },
    {
      id: 'create-camera',
      label: 'Camera',
      icon: <Video size={14} />,
      onSelect: () => onAddNode(NODE_KIND.CAMERA, parentId),
    },
    {
      id: 'create-water',
      label: 'Water (Lake)',
      icon: <Waves size={14} />,
      onSelect: () => onAddNode(NODE_KIND.WATER_LAKE, parentId),
    },
    {
      id: 'create-sprite-3d',
      label: 'Sprite 3D',
      icon: <Image size={14} />,
      onSelect: () => onAddNode(NODE_KIND.SPRITE_3D, parentId),
    },
    {
      id: 'create-sprite-sheet-3d',
      label: 'Sprite Sheet 3D',
      icon: <Film size={14} />,
      onSelect: () => onAddNode(NODE_KIND.SPRITE_SHEET_3D, parentId),
    },
    {
      id: 'create-text-field-3d',
      label: 'Text 3D',
      icon: <Type size={14} />,
      onSelect: () => onAddNode(NODE_KIND.TEXT_FIELD_3D, parentId),
    },
    {
      id: 'create-particle-emitter',
      label: 'Particle Emitter',
      icon: <ParticleIcon size={14} />,
      onSelect: () => onAddNode(NODE_KIND.PARTICLE_EMITTER, parentId),
    },
  ];
}

export function buildHierarchyRowContextMenu(
  entry: HierarchyTreeEntry,
  effectiveLocked: boolean,
  actions: HierarchyContextMenuActions
): ContextMenuEntry[] {
  const canMutateRow = !entry.isGltfSubnode && !effectiveLocked;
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
      disabled: !canMutateRow,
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
      disabled: !canMutateRow,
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
