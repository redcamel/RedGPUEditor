import { EDITOR_EVENT, type EditorEventBus } from '../core/EditorEventBus';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { GIZMO_MODE, TRANSFORM_SPACE, type EditorState } from '../core/EditorState';
import type { HistoryManager } from '../core/HistoryManager';
import type { KeymapManager } from '../core/KeymapManager';
import {
  LAYER_ORDER_2D_ACTION,
  type LayerOrder2DAction,
} from '../core/commands/Reorder2DLayerCommand';
import type { ViewportBridge } from '../viewport/ViewportBridge';

export interface DefaultKeymapDeps {
  keymap: KeymapManager;
  history: HistoryManager;
  state: EditorState;
  idMap: EditorObjectIdMap;
  viewport: ViewportBridge;
  eventBus: EditorEventBus;
  isEffectivelyLocked: (node: object) => boolean;
  onDuplicateSelected: () => void;
  onGroupSelected: () => void;
  onOpenScene: () => void;
  onSaveScene: () => void;
  onSaveSceneAs: () => void;
  onRemoveSelected: () => void;
  onFocusSelected: () => void;
  onToggleVisibility?: () => void;
  onToggleTimelinePlay?: () => boolean;
  onJumpTimelineKey?: (direction: -1 | 1) => boolean;
  onNudge2D?: (dx: number, dy: number) => boolean;
  onReorder2D?: (action: LayerOrder2DAction) => boolean;
}

export function registerDefaultKeymaps(deps: DefaultKeymapDeps): void {
  deps.keymap.register({
    id: 'undo',
    key: 'z',
    ctrlOrMeta: true,
    handler: () => {
      deps.history.undo();
    },
  });
  deps.keymap.register({
    id: 'redo-shift-z',
    key: 'z',
    ctrlOrMeta: true,
    shift: true,
    handler: () => {
      deps.history.redo();
    },
  });
  deps.keymap.register({
    id: 'redo-ctrl-y',
    key: 'y',
    ctrlOrMeta: true,
    shift: false,
    handler: () => {
      deps.history.redo();
    },
  });
  deps.keymap.register({
    id: 'duplicate-selected',
    key: 'd',
    ctrlOrMeta: true,
    handler: () => {
      deps.onDuplicateSelected();
    },
  });
  deps.keymap.register({
    id: 'group-selected',
    key: 'g',
    ctrlOrMeta: true,
    handler: () => {
      deps.onGroupSelected();
    },
  });
  deps.keymap.register({
    id: 'open-scene',
    key: 'o',
    ctrlOrMeta: true,
    shift: false,
    allowInInput: true,
    handler: () => {
      deps.onOpenScene();
    },
  });
  deps.keymap.register({
    id: 'save-scene',
    key: 's',
    ctrlOrMeta: true,
    shift: false,
    allowInInput: true,
    handler: () => {
      deps.onSaveScene();
    },
  });
  deps.keymap.register({
    id: 'save-scene-as',
    key: 's',
    ctrlOrMeta: true,
    shift: true,
    allowInInput: true,
    handler: () => {
      deps.onSaveSceneAs();
    },
  });
  deps.keymap.register({
    id: 'rename-selected',
    key: 'F2',
    handler: () => {
      const primaryId = deps.state.primarySelectedId;
      if (!primaryId) return;
      const target = deps.idMap.getObject(primaryId);
      if (
        !target ||
        deps.viewport.isGltfInternalSubmesh(target) ||
        deps.isEffectivelyLocked(target)
      ) {
        return;
      }
      deps.eventBus.emit(EDITOR_EVENT.RENAME_REQUESTED, { targetId: primaryId });
    },
  });
  deps.keymap.register({
    id: 'delete-selected',
    key: 'Delete',
    handler: () => {
      deps.onRemoveSelected();
    },
  });
  deps.keymap.register({
    id: 'delete-selected-backspace',
    key: 'Backspace',
    handler: () => {
      deps.onRemoveSelected();
    },
  });
  deps.keymap.register({
    id: 'clear-selection-escape',
    key: 'Escape',
    preventDefault: false,
    handler: () => {
      if (deps.state.selectedIds.length > 0) {
        deps.state.clearSelection();
      }
    },
  });
  deps.keymap.register({
    id: 'gizmo-select',
    key: 'q',
    handler: () => {
      if (deps.viewport.controller?.isFlying) return;
      deps.state.setGizmoMode(GIZMO_MODE.SELECT);
    },
  });
  deps.keymap.register({
    id: 'gizmo-translate',
    key: 'w',
    handler: () => {
      if (deps.viewport.controller?.isFlying) return;
      deps.state.setGizmoMode(GIZMO_MODE.TRANSLATE);
    },
  });
  deps.keymap.register({
    id: 'gizmo-rotate',
    key: 'e',
    handler: () => {
      if (deps.viewport.controller?.isFlying) return;
      deps.state.setGizmoMode(GIZMO_MODE.ROTATE);
    },
  });
  deps.keymap.register({
    id: 'gizmo-scale',
    key: 'r',
    handler: () => {
      if (deps.viewport.controller?.isFlying) return;
      deps.state.setGizmoMode(GIZMO_MODE.SCALE);
    },
  });
  deps.keymap.register({
    id: 'focus-selection',
    key: 'f',
    handler: () => {
      if (deps.viewport.controller?.isFlying) return;
      deps.onFocusSelected();
    },
  });
  deps.keymap.register({
    id: 'toggle-transform-space',
    key: 'x',
    handler: () => {
      if (deps.viewport.controller?.isFlying) return;
      deps.state.setTransformSpace(
        deps.state.transformSpace === TRANSFORM_SPACE.WORLD
          ? TRANSFORM_SPACE.LOCAL
          : TRANSFORM_SPACE.WORLD
      );
    },
  });
  deps.keymap.register({
    id: 'toggle-snap',
    key: 'g',
    handler: () => {
      if (deps.viewport.controller?.isFlying) return;
      deps.state.setSnapEnabled(!deps.state.snapEnabled);
    },
  });
  deps.keymap.register({
    id: 'toggle-visibility',
    key: 'h',
    handler: () => {
      if (deps.viewport.controller?.isFlying) return;
      deps.onToggleVisibility?.();
    },
  });
  deps.keymap.register({
    id: 'open-shortcuts-dialog',
    key: '?',
    shift: true,
    handler: () => {
      deps.eventBus.emit(EDITOR_EVENT.SHORTCUTS_DIALOG_REQUESTED, {});
    },
  });
  deps.keymap.register({
    id: 'timeline-play-pause',
    key: ' ',
    preventDefault: false,
    handler: (event) => {
      if (deps.viewport.controller?.isFlying) return;
      const target = event.target as { tagName?: string; getAttribute?: (k: string) => string | null } | null;
      const tag = target?.tagName?.toUpperCase() ?? '';
      const role = target?.getAttribute?.('role') ?? '';
      if (tag === 'BUTTON' || role === 'button' || role === 'tab' || role === 'switch') {
        return;
      }
      if (deps.onToggleTimelinePlay?.()) {
        event.preventDefault?.();
      }
    },
  });
  deps.keymap.register({
    id: 'timeline-prev-key',
    key: ',',
    handler: () => {
      deps.onJumpTimelineKey?.(-1);
    },
  });
  deps.keymap.register({
    id: 'timeline-next-key',
    key: '.',
    handler: () => {
      deps.onJumpTimelineKey?.(1);
    },
  });

  // PowerPoint-style 2D UI arrow nudge (1px / Shift 10px); only prevents default when 2D nodes actually move
  const nudgeDefs: Array<{ id: string; key: string; dx: number; dy: number }> = [
    { id: 'nudge-2d-up', key: 'ArrowUp', dx: 0, dy: -1 },
    { id: 'nudge-2d-down', key: 'ArrowDown', dx: 0, dy: 1 },
    { id: 'nudge-2d-left', key: 'ArrowLeft', dx: -1, dy: 0 },
    { id: 'nudge-2d-right', key: 'ArrowRight', dx: 1, dy: 0 },
  ];
  for (let i = 0; i < nudgeDefs.length; i += 1) {
    const def = nudgeDefs[i];
    deps.keymap.register({
      id: def.id,
      key: def.key,
      shift: false,
      preventDefault: false,
      handler: (event) => {
        if (deps.viewport.controller?.isFlying) return;
        if (deps.onNudge2D?.(def.dx, def.dy)) {
          event.preventDefault?.();
        }
      },
    });
    deps.keymap.register({
      id: `${def.id}-fast`,
      key: def.key,
      shift: true,
      preventDefault: false,
      handler: (event) => {
        if (deps.viewport.controller?.isFlying) return;
        if (deps.onNudge2D?.(def.dx * 10, def.dy * 10)) {
          event.preventDefault?.();
        }
      },
    });
  }

  // 2D Layer Z-Order shortcuts (Figma / Photoshop style)
  const reorderDefs: Array<{
    id: string;
    key: string;
    shift: boolean;
    action: LayerOrder2DAction;
  }> = [
    { id: 'ui2d-bring-forward', key: ']', shift: false, action: LAYER_ORDER_2D_ACTION.BRING_FORWARD },
    { id: 'ui2d-send-backward', key: '[', shift: false, action: LAYER_ORDER_2D_ACTION.SEND_BACKWARD },
    { id: 'ui2d-bring-to-front-brace', key: '}', shift: true, action: LAYER_ORDER_2D_ACTION.BRING_TO_FRONT },
    { id: 'ui2d-bring-to-front-bracket', key: ']', shift: true, action: LAYER_ORDER_2D_ACTION.BRING_TO_FRONT },
    { id: 'ui2d-send-to-back-brace', key: '{', shift: true, action: LAYER_ORDER_2D_ACTION.SEND_TO_BACK },
    { id: 'ui2d-send-to-back-bracket', key: '[', shift: true, action: LAYER_ORDER_2D_ACTION.SEND_TO_BACK },
  ];
  for (let i = 0; i < reorderDefs.length; i += 1) {
    const def = reorderDefs[i];
    deps.keymap.register({
      id: def.id,
      key: def.key,
      ctrlOrMeta: true,
      shift: def.shift,
      preventDefault: false,
      handler: (event) => {
        if (deps.onReorder2D?.(def.action)) {
          event.preventDefault?.();
        }
      },
    });
  }
}
