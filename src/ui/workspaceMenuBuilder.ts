import {
  Axis3d,
  Box,
  Clock,
  Code2,
  Compass,
  Copy,
  FileArchive,
  FileJson,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Grid2x2,
  Keyboard,
  LayoutGrid,
  Monitor,
  Moon,
  Package,
  Palette,
  Pencil,
  Redo2,
  RotateCcw,
  Save,
  SaveAll,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  RedDokiaController,
  RedDokiaStatusBarSchema,
  RedDokiaTopBarSchema,
} from 'reddokia/react';
import type { EditorApp } from '../editor/EditorApp';
import type { RecentFileRecord } from '../editor/serialization/AutoSaveStore';
import {
  isLocalFileHandleLike,
  isRedgpuPackageFilename,
  type LocalFileHandleLike,
} from '../editor/serialization/LocalSceneFileBridge';
import {
  OFFICIAL_DEMO_SCENES,
  type OfficialDemoScene,
} from '../editor/core/DemoSceneCatalog';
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
import { renderLucideIconsToSvgMap } from './utils/renderLucideIconSvg';

const MENU_ICON_SVG = renderLucideIconsToSvgMap({
  newScene: FilePlus,
  openScene: FolderOpen,
  recentFiles: Clock,
  recentPkg: FileArchive,
  recentJson: FileJson,
  demoScene: Sparkles,
  save: Save,
  saveAs: SaveAll,
  exportWeb: Package,
  importAssets: Upload,
  undo: Undo2,
  redo: Redo2,
  duplicate: Copy,
  group: FolderPlus,
  rename: Pencil,
  delete: Trash2,
  layoutPreset: LayoutGrid,
  presetDefault: Monitor,
  presetLookDev: Sun,
  presetShader: Code2,
  presetQuad: Grid2x2,
  resetLayout: RotateCcw,
  gizmo: Compass,
  gizmoAxis: Axis3d,
  gizmoCube: Box,
  theme: Palette,
  themeDark: Moon,
  themeLight: Sun,
  shortcuts: Keyboard,
});

export interface WorkspaceMenuBuilderDeps {
  app: EditorApp;
  version: string;
  statusBar: RedDokiaStatusBarSchema;
  onRequestNewScene: () => void;
  recentFiles: RecentFileRecord[];
  onRequestOpenScene: () => void;
  onRequestOpenRecentFile: (handle: LocalFileHandleLike) => void;
  onRequestClearRecentFiles: () => void;
  onRequestOpenDemoScene: (demo: OfficialDemoScene) => void;
  onRequestSaveScene: () => void;
  onRequestSaveSceneAs: () => void;
  onRequestExportWebProject: () => void;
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
    recentFiles,
    onRequestOpenScene,
    onRequestOpenRecentFile,
    onRequestClearRecentFiles,
    onRequestOpenDemoScene,
    onRequestSaveScene,
    onRequestSaveSceneAs,
    onRequestExportWebProject,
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
            icon: MENU_ICON_SVG.newScene,
            action: onRequestNewScene,
          },
          {
            id: 'open-scene',
            label: 'Open Scene...',
            icon: MENU_ICON_SVG.openScene,
            shortcut: 'Ctrl+O',
            action: onRequestOpenScene,
          },
          {
            id: 'open-recent',
            label: 'Open Recent',
            icon: MENU_ICON_SVG.recentFiles,
            items:
              recentFiles.length > 0
                ? [
                    ...recentFiles.map((entry) => ({
                      id: `recent:${entry.name}`,
                      label: entry.name,
                      icon: isRedgpuPackageFilename(entry.name)
                        ? MENU_ICON_SVG.recentPkg
                        : MENU_ICON_SVG.recentJson,
                      action: () => {
                        if (!isLocalFileHandleLike(entry.handle)) {
                          app.notify('error', `Invalid file handle for "${entry.name}".`, 'File');
                          return;
                        }
                        onRequestOpenRecentFile(entry.handle);
                      },
                    })),
                    {
                      id: 'recent:clear',
                      label: 'Clear Recent Files',
                      icon: MENU_ICON_SVG.delete,
                      dividerBefore: true,
                      action: onRequestClearRecentFiles,
                    },
                  ]
                : [
                    {
                      id: 'recent:empty',
                      label: 'No Recent Files',
                      disabled: true,
                      action: () => {},
                    },
                  ],
          },
          {
            id: 'open-demo-scene',
            label: 'Open Demo Scene',
            icon: MENU_ICON_SVG.demoScene,
            items: OFFICIAL_DEMO_SCENES.map((demo) => ({
              id: demo.id,
              label: demo.label,
              icon: MENU_ICON_SVG.demoScene,
              action: () => onRequestOpenDemoScene(demo),
            })),
          },
          {
            id: 'save-scene',
            label: 'Save',
            icon: MENU_ICON_SVG.save,
            shortcut: 'Ctrl+S',
            dividerBefore: true,
            action: onRequestSaveScene,
          },
          {
            id: 'save-scene-as',
            label: 'Save As...',
            icon: MENU_ICON_SVG.saveAs,
            shortcut: 'Ctrl+Shift+S',
            action: onRequestSaveSceneAs,
          },
          {
            id: 'export-web-project',
            label: 'Export Web Project...',
            icon: MENU_ICON_SVG.exportWeb,
            dividerBefore: true,
            action: onRequestExportWebProject,
          },
          {
            id: 'import-assets',
            label: 'Import Assets...',
            icon: MENU_ICON_SVG.importAssets,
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
            icon: MENU_ICON_SVG.undo,
            shortcut: 'Ctrl+Z',
            action: () => {
              app.history.undo();
            },
          },
          {
            id: 'redo',
            label: 'Redo',
            icon: MENU_ICON_SVG.redo,
            shortcut: 'Ctrl+Shift+Z',
            action: () => {
              app.history.redo();
            },
          },
          {
            id: 'duplicate',
            label: 'Duplicate Selected',
            icon: MENU_ICON_SVG.duplicate,
            shortcut: 'Ctrl+D',
            dividerBefore: true,
            action: () => {
              app.duplicateSelectedObjects();
            },
          },
          {
            id: 'group-selected',
            label: 'Group Selected',
            icon: MENU_ICON_SVG.group,
            shortcut: 'Ctrl+G',
            action: () => {
              app.groupSelectedObjects();
            },
          },
          {
            id: 'rename',
            label: 'Rename Selected',
            icon: MENU_ICON_SVG.rename,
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
            icon: MENU_ICON_SVG.delete,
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
            icon: MENU_ICON_SVG.layoutPreset,
            items: [
              {
                id: 'preset-default',
                label: 'Default Studio',
                icon: MENU_ICON_SVG.presetDefault,
                action: (controller) => {
                  applyPreset(controller, WORKSPACE_LAYOUT_PRESET.DEFAULT);
                },
              },
              {
                id: 'preset-lookdev',
                label: 'Look-Dev & Lighting',
                icon: MENU_ICON_SVG.presetLookDev,
                action: (controller) => {
                  applyPreset(controller, WORKSPACE_LAYOUT_PRESET.LOOK_DEV);
                },
              },
              {
                id: 'preset-shader',
                label: 'Shader Coding',
                icon: MENU_ICON_SVG.presetShader,
                action: (controller) => {
                  applyPreset(controller, WORKSPACE_LAYOUT_PRESET.SHADER);
                },
              },
              {
                id: 'preset-4view',
                label: '4-View CAD',
                icon: MENU_ICON_SVG.presetQuad,
                action: (controller) => {
                  applyPreset(
                    controller,
                    WORKSPACE_LAYOUT_PRESET.QUAD_VIEW,
                    VIEWPORT_LAYOUT.QUAD
                  );
                },
              },
            ],
          },
          {
            id: 'reset-layout',
            label: 'Reset Layout',
            icon: MENU_ICON_SVG.resetLayout,
            action: (controller) => {
              app.setViewportLayout(VIEWPORT_LAYOUT.SINGLE);
              controller.resetLayout();
            },
          },
          {
            id: 'view-gizmo-style',
            label: 'Orientation Gizmo',
            icon: MENU_ICON_SVG.gizmo,
            dividerBefore: true,
            items: [
              {
                id: 'gizmo-axis',
                label: 'Axis Gizmo (PlayCanvas)',
                icon: MENU_ICON_SVG.gizmoAxis,
                action: () => {
                  app.setShowViewCube(true);
                  app.setViewGizmoStyle(VIEW_GIZMO_STYLE.AXIS);
                },
              },
              {
                id: 'gizmo-cube',
                label: 'View Cube',
                icon: MENU_ICON_SVG.gizmoCube,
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
            icon: MENU_ICON_SVG.theme,
            dividerBefore: true,
            items: [
              {
                id: 'theme-dark',
                label: 'Dark Studio',
                icon: MENU_ICON_SVG.themeDark,
                action: (controller) => {
                  onChangeTheme(EDITOR_THEME_ID.DARK);
                  controller.setTheme(EDITOR_THEME_ID.DARK);
                },
              },
              {
                id: 'theme-light',
                label: 'Light Studio',
                icon: MENU_ICON_SVG.themeLight,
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
            icon: MENU_ICON_SVG.shortcuts,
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
