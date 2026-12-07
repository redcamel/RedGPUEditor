import type {
  RedDokiaController,
  RedDokiaStatusBarSchema,
  RedDokiaTopBarSchema,
} from 'reddokia/react';
import type { EditorApp } from '../editor/EditorApp';
import { EDITOR_EVENT } from '../editor/core/EditorEventBus';
import { NODE_KIND } from '../editor/core/PrimitiveTypes';
import { VIEWPORT_LAYOUT, type ViewportLayout } from '../editor/core/RenderDiagnosticsTypes';
import {
  WORKSPACE_LAYOUT_PRESET,
  buildWorkspaceLayoutPreset,
  type WorkspaceLayoutPresetId,
} from './layoutPresets';
import { EDITOR_THEME_ID, type EditorThemeId } from './themes';

export interface WorkspaceMenuBuilderDeps {
  app: EditorApp;
  statusBar: RedDokiaStatusBarSchema;
  onRequestImportAssets: () => void;
  onRequestOpenSceneJson: () => void;
  onDownloadSceneJson: (filename: string, content: string) => void;
  onChangeTheme: (themeId: EditorThemeId) => void;
}

export function buildWorkspaceTopBarSchema(
  deps: WorkspaceMenuBuilderDeps
): RedDokiaTopBarSchema {
  const {
    app,
    statusBar,
    onRequestImportAssets,
    onRequestOpenSceneJson,
    onDownloadSceneJson,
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
    menus: [
      {
        id: 'file',
        label: 'File',
        items: [
          {
            id: 'new-scene',
            label: 'New Scene',
            action: () => {
              void app.newScene();
            },
          },
          {
            id: 'import-assets',
            label: 'Import Assets...',
            dividerBefore: true,
            action: onRequestImportAssets,
          },
          {
            id: 'save-snapshot',
            label: 'Save Snapshot',
            shortcut: 'Ctrl+S',
            action: () => {
              void app.saveAutoSnapshot();
            },
          },
          {
            id: 'export-json',
            label: 'Export scene.redgpu.json',
            dividerBefore: true,
            action: () => {
              const json = app.exportSceneJson();
              onDownloadSceneJson('scene.redgpu.json', json);
            },
          },
          {
            id: 'import-json',
            label: 'Open scene.redgpu.json...',
            action: onRequestOpenSceneJson,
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
        id: 'create',
        label: 'Create',
        items: [
          {
            id: 'create-box',
            label: 'Box',
            action: () => {
              app.addNode(NODE_KIND.BOX);
            },
          },
          {
            id: 'create-sphere',
            label: 'Sphere',
            action: () => {
              app.addNode(NODE_KIND.SPHERE);
            },
          },
          {
            id: 'create-plane',
            label: 'Plane',
            action: () => {
              app.addNode(NODE_KIND.PLANE);
            },
          },
          {
            id: 'create-group',
            label: 'Empty Group',
            dividerBefore: true,
            action: () => {
              app.addNode(NODE_KIND.GROUP);
            },
          },
          {
            id: 'create-point-light',
            label: 'Point Light',
            dividerBefore: true,
            action: () => {
              app.addNode(NODE_KIND.POINT_LIGHT);
            },
          },
          {
            id: 'create-spot-light',
            label: 'Spot Light',
            action: () => {
              app.addNode(NODE_KIND.SPOT_LIGHT);
            },
          },
          {
            id: 'create-dir-light',
            label: 'Directional Light',
            action: () => {
              app.addNode(NODE_KIND.DIRECTIONAL_LIGHT);
            },
          },
          {
            id: 'create-camera',
            label: 'Camera',
            dividerBefore: true,
            action: () => {
              app.addNode(NODE_KIND.CAMERA);
            },
          },
          {
            id: 'create-water',
            label: 'Water (Lake)',
            dividerBefore: true,
            action: () => {
              app.addNode(NODE_KIND.WATER_LAKE);
            },
          },
          {
            id: 'create-sprite-3d',
            label: 'Sprite 3D',
            dividerBefore: true,
            action: () => {
              app.addNode(NODE_KIND.SPRITE_3D);
            },
          },
          {
            id: 'create-sprite-sheet-3d',
            label: 'Sprite Sheet 3D',
            action: () => {
              app.addNode(NODE_KIND.SPRITE_SHEET_3D);
            },
          },
          {
            id: 'create-text-field-3d',
            label: 'Text 3D',
            action: () => {
              app.addNode(NODE_KIND.TEXT_FIELD_3D);
            },
          },
          {
            id: 'create-particle-emitter',
            label: 'Particle Emitter',
            action: () => {
              app.addNode(NODE_KIND.PARTICLE_EMITTER);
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
    ],
  };

  return topBar;
}
