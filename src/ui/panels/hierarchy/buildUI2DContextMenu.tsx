import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  LAYER_ORDER_2D_ACTION,
  type LayerOrder2DAction,
} from '../../../editor/core/commands/Reorder2DLayerCommand';
import { NODE_KIND, type NodeKind } from '../../../editor/core/PrimitiveTypes';
import type { ContextMenuEntry } from '../../components/overlays/ContextMenu';
import { getNodeKindUiMeta } from '../../nodeKindMeta';

export const UI_2D_CREATE_KINDS: NodeKind[] = [
  NODE_KIND.TEXT_FIELD_2D,
  NODE_KIND.SPRITE_2D,
  NODE_KIND.SPRITE_SHEET_2D,
  NODE_KIND.GROUP_2D,
];

export interface UI2DContextRowInfo {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  effectiveLocked: boolean;
  isFrontMost: boolean;
  isBackMost: boolean;
}

export interface UI2DContextMenuActions {
  onAdd2DNode: (kind: NodeKind, parentId: string | null) => void;
  onStartRename: (row: UI2DContextRowInfo) => void;
  onReorder: (action: LayerOrder2DAction, targetIds: string[]) => void;
  onGroupSelected: (fallbackId: string) => void;
  onDuplicateSelected: (fallbackId: string) => void;
  onToggleVisibility: (id: string, nextVisible: boolean) => void;
  onToggleLocked: (id: string, nextLocked: boolean) => void;
  onRemoveSelected: (fallbackId: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

function buildCreateSubmenu(
  prefix: string,
  parentId: string | null,
  onAdd2DNode: (kind: NodeKind, parentId: string | null) => void
): ContextMenuEntry[] {
  return UI_2D_CREATE_KINDS.map((kind) => {
    const meta = getNodeKindUiMeta(kind);
    const Icon = meta.icon;
    return {
      id: `${prefix}-${kind}`,
      label: meta.createLabel ?? meta.label,
      icon: <Icon size={14} />,
      onSelect: () => onAdd2DNode(kind, parentId),
    };
  });
}

export function buildUI2DRowContextMenu(
  row: UI2DContextRowInfo,
  selectedIds: string[],
  actions: UI2DContextMenuActions
): ContextMenuEntry[] {
  const isMultiSelected = selectedIds.length > 1 && selectedIds.includes(row.id);
  const targetIds = isMultiSelected ? selectedIds : [row.id];
  const disableFront = row.effectiveLocked || (!isMultiSelected && row.isFrontMost);
  const disableBack = row.effectiveLocked || (!isMultiSelected && row.isBackMost);

  return [
    {
      id: 'add-child-2d',
      label: 'Create Child',
      icon: <Plus size={14} />,
      disabled: row.effectiveLocked,
      children: buildCreateSubmenu(`child-${row.id}`, row.id, actions.onAdd2DNode),
    },
    {
      id: 'group-2d',
      label: 'Group Selected',
      icon: <FolderPlus size={14} />,
      shortcut: 'Ctrl+G',
      disabled: row.effectiveLocked,
      onSelect: () => actions.onGroupSelected(row.id),
    },
    { type: 'divider', id: 'div-edit' },
    {
      id: 'duplicate-2d',
      label: 'Duplicate',
      icon: <Copy size={14} />,
      shortcut: 'Ctrl+D',
      disabled: row.effectiveLocked,
      onSelect: () => actions.onDuplicateSelected(row.id),
    },
    {
      id: 'rename-2d',
      label: 'Rename',
      icon: <Pencil size={14} />,
      shortcut: 'F2',
      disabled: row.effectiveLocked,
      onSelect: () => actions.onStartRename(row),
    },
    { type: 'divider', id: 'div-order' },
    {
      id: 'bring-to-front',
      label: 'Bring to Front',
      icon: <ArrowUpToLine size={14} />,
      shortcut: 'Ctrl+Shift+]',
      disabled: disableFront,
      onSelect: () => actions.onReorder(LAYER_ORDER_2D_ACTION.BRING_TO_FRONT, targetIds),
    },
    {
      id: 'bring-forward',
      label: 'Bring Forward',
      icon: <ArrowUp size={14} />,
      shortcut: 'Ctrl+]',
      disabled: disableFront,
      onSelect: () => actions.onReorder(LAYER_ORDER_2D_ACTION.BRING_FORWARD, targetIds),
    },
    {
      id: 'send-backward',
      label: 'Send Backward',
      icon: <ArrowDown size={14} />,
      shortcut: 'Ctrl+[',
      disabled: disableBack,
      onSelect: () => actions.onReorder(LAYER_ORDER_2D_ACTION.SEND_BACKWARD, targetIds),
    },
    {
      id: 'send-to-back',
      label: 'Send to Back',
      icon: <ArrowDownToLine size={14} />,
      shortcut: 'Ctrl+Shift+[',
      disabled: disableBack,
      onSelect: () => actions.onReorder(LAYER_ORDER_2D_ACTION.SEND_TO_BACK, targetIds),
    },
    { type: 'divider', id: 'div-state' },
    {
      id: 'toggle-visible-2d',
      label: row.visible ? 'Hide' : 'Show',
      icon: row.visible ? <EyeOff size={14} /> : <Eye size={14} />,
      onSelect: () => actions.onToggleVisibility(row.id, !row.visible),
    },
    {
      id: 'toggle-lock-2d',
      label: row.locked ? 'Unlock' : 'Lock',
      icon: row.locked ? <Unlock size={14} /> : <Lock size={14} />,
      onSelect: () => actions.onToggleLocked(row.id, !row.locked),
    },
    { type: 'divider', id: 'div-delete' },
    {
      id: 'delete-2d',
      label: 'Delete',
      icon: <Trash2 size={14} />,
      shortcut: 'Del',
      danger: true,
      disabled: row.effectiveLocked,
      onSelect: () => actions.onRemoveSelected(row.id),
    },
  ];
}

export function buildUI2DEmptyContextMenu(actions: UI2DContextMenuActions): ContextMenuEntry[] {
  return [
    {
      id: 'create-2d-root',
      label: 'Create 2D UI',
      icon: <Plus size={14} />,
      children: buildCreateSubmenu('root', null, actions.onAdd2DNode),
    },
    { type: 'divider', id: 'div-expand' },
    {
      id: 'expand-all-2d',
      label: 'Expand All',
      icon: <ChevronsUpDown size={14} />,
      onSelect: actions.onExpandAll,
    },
    {
      id: 'collapse-all-2d',
      label: 'Collapse All',
      icon: <ChevronsDownUp size={14} />,
      onSelect: actions.onCollapseAll,
    },
  ];
}
