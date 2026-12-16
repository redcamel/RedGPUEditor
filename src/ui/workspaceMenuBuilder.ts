import {
  Axis3d,
  Box,
  Bug,
  Clock,
  Code2,
  Compass,
  Copy,
  Cpu,
  ExternalLink,
  FileArchive,
  FileJson,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Grid2x2,
  Import,
  Info,
  Keyboard,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Redo2,
  Rocket,
  RotateCcw,
  Save,
  SaveAll,
  Sun,
  Trash2,
  Undo2,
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
  save: Save,
  saveAs: SaveAll,
  exportWeb: Rocket,
  importAssets: Import,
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
  externalLink: ExternalLink,
  detector: Cpu,
  reportIssue: Bug,
  about: Info,
});

const GITHUB_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>';

const GITHUB_REPO_URL = Object.freeze({
  REDGPU: 'https://github.com/redcamel/RedGPU',
  REDGPU_EDITOR: 'https://github.com/redcamel/RedGPUEditor',
  REDGPU_EDITOR_NEW_ISSUE: 'https://github.com/redcamel/RedGPUEditor/issues/new',
} as const);

function buildIssueReportUrl(version: string): string {
  const body = `## Environment\n- RedGPU Editor: v${version}\n\n## Description\n\n## Steps to Reproduce\n1. \n2. \n`;
  return `${GITHUB_REPO_URL.REDGPU_EDITOR_NEW_ISSUE}?body=${encodeURIComponent(body)}`;
}

function openExternalUrl(url: string): void {
  if (typeof window === 'undefined') return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export interface WorkspaceMenuBuilderDeps {
  app: EditorApp;
  version: string;
  statusBar: RedDokiaStatusBarSchema;
  onRequestNewScene: () => void;
  recentFiles: RecentFileRecord[];
  onRequestOpenScene: () => void;
  onRequestOpenRecentFile: (handle: LocalFileHandleLike) => void;
  onRequestClearRecentFiles: () => void;
  onRequestSaveScene: () => void;
  onRequestSaveSceneAs: () => void;
  onRequestExportWebProject: () => void;
  onRequestImportAssets: () => void;
  onChangeTheme: (themeId: EditorThemeId) => void;
  topBarRight?: unknown;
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
    onRequestSaveScene,
    onRequestSaveSceneAs,
    onRequestExportWebProject,
    onRequestImportAssets,
    onChangeTheme,
    topBarRight,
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
    ...(topBarRight ? { right: topBarRight } : {}),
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
            label: 'Publish...',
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
          {
            id: 'help-github',
            label: 'GitHub',
            icon: GITHUB_ICON_SVG,
            dividerBefore: true,
            items: [
              {
                id: 'github-redgpu',
                label: 'RedGPU',
                icon: MENU_ICON_SVG.externalLink,
                action: () => {
                  openExternalUrl(GITHUB_REPO_URL.REDGPU);
                },
              },
              {
                id: 'github-redgpu-editor',
                label: 'RedGPUEditor',
                icon: MENU_ICON_SVG.externalLink,
                action: () => {
                  openExternalUrl(GITHUB_REPO_URL.REDGPU_EDITOR);
                },
              },
            ],
          },
          {
            id: 'help-webgpu-detector',
            label: 'WebGPU Detector...',
            icon: MENU_ICON_SVG.detector,
            dividerBefore: true,
            action: () => {
              app.eventBus.emit(EDITOR_EVENT.DETECTOR_DIALOG_REQUESTED, {});
            },
          },
          {
            id: 'help-report-issue',
            label: 'Report Issue...',
            icon: MENU_ICON_SVG.reportIssue,
            action: () => {
              openExternalUrl(buildIssueReportUrl(version));
            },
          },
          {
            id: 'help-about',
            label: 'About RedGPU Editor',
            icon: MENU_ICON_SVG.about,
            dividerBefore: true,
            action: () => {
              app.eventBus.emit(EDITOR_EVENT.ABOUT_DIALOG_REQUESTED, {});
            },
          },
        ],
      },
    ],
  };

  return topBar;
}
