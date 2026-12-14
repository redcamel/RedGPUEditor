import type {
  RedDokiaController,
  RedDokiaStatusBarSchema,
  RedDokiaTopBarSchema,
} from 'reddokia/react';
import type { EditorApp } from '../editor/EditorApp';
import { EDITOR_EVENT } from '../editor/core/EditorEventBus';
import {
  VIEW_GIZMO_STYLE,
  VIEWPORT_LAYOUT,
  type ViewportLayout,
} from '../editor/core/RenderDiagnosticsTypes';
import {
  WORKSPACE_LAYOUT_PRESET,
  buildWorkspaceLayoutPreset,
  type WorkspaceLayoutPresetId,
} from './layoutPresets';
import { EDITOR_THEME_ID, type EditorThemeId } from './themes';

export interface WorkspaceMenuBuilderDeps {
  app: EditorApp;
  version: string;
  statusBar: RedDokiaStatusBarSchema;
  onRequestNewScene: () => void;
  onRequestOpenScene: () => void;
  onRequestSaveScene: () => void;
  onRequestSaveSceneAs: () => void;
  onRequestImportAssets: () => void;
  onChangeTheme: (themeId: EditorThemeId) => void;
}

export function buildWorkspaceTopBarSchema(
  deps: WorkspaceMenuBuilderDeps
): RedDokiaTopBarSchema {
  const {
    app,
    version,
    statusBar,
    onRequestNewScene,
    onRequestOpenScene,
    onRequestSaveScene,
    onRequestSaveSceneAs,
    onRequestImportAssets,
    onChangeTheme,
  } = deps;

  const applyPreset = (
    controller: RedDokiaController,
    presetId: WorkspaceLayoutPresetId,
    viewportLayout: ViewportLayout = VIEWPORT_LAYOUT.SINGLE
  ) => {
    app.setViewportLayout(viewportLayout);
    controller.setLayout(buildWorkspaceLayoutPreset(presetId, topBar, statusBar));
  };

  const topBar: RedDokiaTopBarSchema = {
    logoText: 'RG',
    title: 'RedGPU Editor',
    badge: `v${version}`,
    menus: [
      {
        id: 'file',
        label: 'File',
        items: [
          {
            id: 'new-scene',
            label: 'New Scene...',
            action: onRequestNewScene,
          },
          {
            id: 'open-scene',
            label: 'Open Scene...',
            shortcut: 'Ctrl+O',
            action: onRequestOpenScene,
          },
          {
            id: 'recent-files',
            label: 'Recent Files...',
            action: () => {
              app.eventBus.emit(EDITOR_EVENT.RECENT_FILES_DIALOG_REQUESTED, {});
            },
          },
          {
            id: 'save-scene',
            label: 'Save',
            shortcut: 'Ctrl+S',
            dividerBefore: true,
            action: onRequestSaveScene,
          },
          {
            id: 'save-scene-as',
            label: 'Save As...',
            shortcut: 'Ctrl+Shift+S',
            action: onRequestSaveSceneAs,
          },
          {
            id: 'import-assets',
            label: 'Import Assets...',
            dividerBefore: true,
            action: onRequestImportAssets,
          },
        ],
      },
      {
        id: 'edit',
        label: 'Edit',
        items: [
          {
            id: 'undo',
            label: 'Undo',
            shortcut: 'Ctrl+Z',
            action: () => {
              app.history.undo();
            },
          },
          {
            id: 'redo',
            label: 'Redo',
            shortcut: 'Ctrl+Shift+Z',
            action: () => {
              app.history.redo();
            },
          },
          {
            id: 'duplicate',
            label: 'Duplicate Selected',
            shortcut: 'Ctrl+D',
            dividerBefore: true,
            action: () => {
              app.duplicateSelectedObjects();
            },
          },
          {
            id: 'group-selected',
            label: 'Group Selected',
            shortcut: 'Ctrl+G',
            action: () => {
              app.groupSelectedObjects();
            },
          },
          {
            id: 'rename',
            label: 'Rename Selected',
            shortcut: 'F2',
            action: () => {
              const primaryId = app.state.primarySelectedId;
              if (!primaryId) return;
              const target = app.idMap.getObject(primaryId);
              if (!target || app.nodeMeta.isLocked(target)) return;
              app.eventBus.emit(EDITOR_EVENT.RENAME_REQUESTED, { targetId: primaryId });
            },
          },
          {
            id: 'delete',
            label: 'Delete Selected',
            shortcut: 'Del',
            dividerBefore: true,
            danger: true,
            action: () => {
              app.removeSelectedObjects();
            },
          },
        ],
      },
      {
        id: 'view',
        label: 'View',
        items: [
          {
            id: 'view-layout-preset',
            label: 'Layout Preset',
            items: [
              {
                id: 'preset-default',
                label: 'Default Studio',
                action: (controller) => {
                  applyPreset(controller, WORKSPACE_LAYOUT_PRESET.DEFAULT);
                },
              },
              {
                id: 'preset-lookdev',
                label: 'Look-Dev & Lighting',
                action: (controller) => {
                  applyPreset(controller, WORKSPACE_LAYOUT_PRESET.LOOK_DEV);
                },
              },
              {
                id: 'preset-shader',
                label: 'Shader Coding',
                action: (controller) => {
                  applyPreset(controller, WORKSPACE_LAYOUT_PRESET.SHADER);
                },
              },
              {
                id: 'preset-4view',
                label: '4-View CAD',
                action: (controller) => {
                  applyPreset(
                    controller,
                    WORKSPACE_LAYOUT_PRESET.QUAD_VIEW,
                    VIEWPORT_LAYOUT.QUAD
                  );
                },
              },
              {
                id: 'preset-minimal',
                label: 'Minimal / Preview',
                action: (controller) => {
                  applyPreset(controller, WORKSPACE_LAYOUT_PRESET.MINIMAL);
                },
              },
            ],
          },
          {
            id: 'reset-layout',
            label: 'Reset Layout',
            action: (controller) => {
              app.setViewportLayout(VIEWPORT_LAYOUT.SINGLE);
              controller.resetLayout();
            },
          },
          {
            id: 'view-gizmo-style',
            label: 'Orientation Gizmo',
            dividerBefore: true,
            items: [
              {
                id: 'gizmo-axis',
                label: 'Axis Gizmo (PlayCanvas)',
                action: () => {
                  app.setShowViewCube(true);
                  app.setViewGizmoStyle(VIEW_GIZMO_STYLE.AXIS);
                },
              },
              {
                id: 'gizmo-cube',
                label: 'View Cube',
                action: () => {
                  app.setShowViewCube(true);
                  app.setViewGizmoStyle(VIEW_GIZMO_STYLE.CUBE);
                },
              },
            ],
          },
          {
            id: 'view-theme',
            label: 'Theme',
            dividerBefore: true,
            items: [
              {
                id: 'theme-dark',
                label: 'Dark Studio',
                action: (controller) => {
                  onChangeTheme(EDITOR_THEME_ID.DARK);
                  controller.setTheme(EDITOR_THEME_ID.DARK);
                },
              },
              {
                id: 'theme-light',
                label: 'Light Studio',
                action: (controller) => {
                  onChangeTheme(EDITOR_THEME_ID.LIGHT);
                  controller.setTheme(EDITOR_THEME_ID.LIGHT);
                },
              },
            ],
          },
        ],
      },
      {
        id: 'help',
        label: 'Help',
        items: [
          {
            id: 'keyboard-shortcuts',
            label: 'Keyboard Shortcuts',
            shortcut: '?',
            action: () => {
              app.eventBus.emit(EDITOR_EVENT.SHORTCUTS_DIALOG_REQUESTED, {});
            },
          },
        ],
      },
    ],
  };

  return topBar;
}
