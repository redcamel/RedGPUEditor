import {
  Box,
  Code2,
  Folder,
  ListTree,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  RedDokia,
  type RedDokiaController,
  type RedDokiaLayoutSchema,
  type RedDokiaTopBarSchema,
  type RedDokiaViewSchema,
} from 'reddokia/react';
import { EDITOR_EVENT } from '../editor/core/EditorEventBus';
import { NODE_KIND } from '../editor/core/PrimitiveTypes';
import {
  VIEWPORT_LAYOUT,
  formatBytesToMB,
  type ViewportLayout,
} from '../editor/core/RenderDiagnosticsTypes';
import { TopBarSimulationControls } from './components/TopBarSimulationControls';
import { useEditorApp } from './EditorAppContext';
import {
  useHistoryStatus,
  useLastSavedAt,
  usePerformanceMetrics,
  useSelectedIds,
} from './hooks/useEditorState';
import {
  RIGHT_PANEL_MAX_WIDTH,
  RIGHT_PANEL_MIN_WIDTH,
  WORKSPACE_LAYOUT_PRESET,
  buildWorkspaceLayoutPreset,
  type WorkspaceLayoutPresetId,
} from './layoutPresets';
import { AssetBrowserPanel } from './panels/assets/AssetBrowserPanel';
import { ConsolePanel } from './panels/console/ConsolePanel';
import { EnvironmentPanel } from './panels/environment/EnvironmentPanel';
import { HierarchyPanel } from './panels/hierarchy/HierarchyPanel';
import { InspectorPanel } from './panels/inspector/InspectorPanel';
import { RenderingPanel } from './panels/rendering/RenderingPanel';
import { ShaderEditorPanel } from './panels/shader/ShaderEditorPanel';
import { ViewportPanel } from './panels/viewport/ViewportPanel';
import {
  EDITOR_THEME_ID,
  EDITOR_VIEWPORT_BG,
  REDDOKIA_EDITOR_THEMES,
  applyEditorTheme,
  loadSavedEditorTheme,
  type EditorThemeId,
} from './themes';
import { renderLucideIconsToSvgMap } from './utils/renderLucideIconSvg';
import styles from './WorkspaceShell.module.css';

const EDITOR_VERSION = '0.0.12';

const PANEL_ICON_SVG = renderLucideIconsToSvgMap({
  hierarchy: ListTree,
  viewport: Box,
  inspector: SlidersHorizontal,
  environment: Sun,
  rendering: Sparkles,
  assets: Folder,
  console: Terminal,
  shader: Code2,
});

function formatSavedTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function StatusBarLeft() {
  const selectedIds = useSelectedIds();
  const history = useHistoryStatus();
  const savedAt = useLastSavedAt();
  return (
    <div className={styles.statusSegment}>
      <span>Selected: {selectedIds.length}</span>
      <span>
        Undo: {history.undoCount} / Redo: {history.redoCount}
      </span>
      <span>{savedAt ? `Saved ${formatSavedTime(savedAt)}` : 'Unsaved'}</span>
    </div>
  );
}

function StatusBarRight() {
  const metrics = usePerformanceMetrics();
  return (
    <div className={styles.statusSegment} data-testid="status-telemetry">
      <span>{metrics.fps} FPS</span>
      <span>DC: {metrics.drawCalls}</span>
      <span>Tri: {metrics.triangles.toLocaleString()}</span>
      <span>VRAM: {formatBytesToMB(metrics.vramTotalBytes)}</span>
      <span className={styles.statusAccent}>WebGPU</span>
      <span>{`RedGPU Editor v${EDITOR_VERSION}`}</span>
    </div>
  );
}

function downloadJsonFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function WorkspaceShell() {
  const app = useEditorApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const dokiaControllerRef = useRef<RedDokiaController | null>(null);
  const [themeId, setThemeId] = useState<EditorThemeId>(() => loadSavedEditorTheme());

  useEffect(() => {
    applyEditorTheme(themeId);
    const [r, g, b] = EDITOR_VIEWPORT_BG[themeId];
    app.viewport.setBackgroundColor(r, g, b);
  }, [app, themeId]);

  useEffect(() => {
    app.keymap.attach(window);
    return () => {
      app.keymap.detach();
    };
  }, [app]);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.PANEL_FOCUS_REQUESTED, ({ panelId }) => {
      dokiaControllerRef.current?.openView(panelId);
    });
  }, [app]);

  const views = useMemo<RedDokiaViewSchema[]>(
    () => [
      {
        id: 'hierarchy',
        title: 'Hierarchy',
        icon: PANEL_ICON_SVG.hierarchy,
        component: HierarchyPanel,
        closable: false,
      },
      {
        id: 'viewport',
        title: '3D Viewport',
        icon: PANEL_ICON_SVG.viewport,
        component: ViewportPanel,
        closable: false,
      },
      {
        id: 'inspector',
        title: 'Inspector',
        icon: PANEL_ICON_SVG.inspector,
        component: InspectorPanel,
        closable: false,
        minWidth: RIGHT_PANEL_MIN_WIDTH,
        maxWidth: RIGHT_PANEL_MAX_WIDTH,
      },
      {
        id: 'environment',
        title: 'Environment',
        icon: PANEL_ICON_SVG.environment,
        component: EnvironmentPanel,
        closable: false,
        minWidth: RIGHT_PANEL_MIN_WIDTH,
        maxWidth: RIGHT_PANEL_MAX_WIDTH,
      },
      {
        id: 'rendering',
        title: 'Rendering',
        icon: PANEL_ICON_SVG.rendering,
        component: RenderingPanel,
        closable: false,
        minWidth: RIGHT_PANEL_MIN_WIDTH,
        maxWidth: RIGHT_PANEL_MAX_WIDTH,
      },
      {
        id: 'assets',
        title: 'Asset Browser',
        icon: PANEL_ICON_SVG.assets,
        component: AssetBrowserPanel,
        closable: false,
      },
      {
        id: 'console',
        title: 'Console',
        icon: PANEL_ICON_SVG.console,
        component: ConsolePanel,
        closable: false,
      },
      {
        id: 'shader',
        title: 'Shader Studio',
        icon: PANEL_ICON_SVG.shader,
        component: ShaderEditorPanel,
        closable: false,
      },
    ],
    []
  );

  const layout = useMemo<RedDokiaLayoutSchema>(() => {
    const statusBar = {
      left: StatusBarLeft,
      right: StatusBarRight,
    };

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
      right: TopBarSimulationControls,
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
                action: () => {
                  assetInputRef.current?.click();
                },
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
                  downloadJsonFile('scene.redgpu.json', json);
                },
              },
              {
                id: 'import-json',
                label: 'Open scene.redgpu.json...',
                action: () => {
                  fileInputRef.current?.click();
                },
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
                      setThemeId(EDITOR_THEME_ID.DARK);
                      controller.setTheme(EDITOR_THEME_ID.DARK);
                    },
                  },
                  {
                    id: 'theme-light',
                    label: 'Light Studio',
                    action: (controller) => {
                      setThemeId(EDITOR_THEME_ID.LIGHT);
                      controller.setTheme(EDITOR_THEME_ID.LIGHT);
                    },
                  },
                ],
              },
            ],
          },
        ],
    };

    return buildWorkspaceLayoutPreset(WORKSPACE_LAYOUT_PRESET.DEFAULT, topBar, statusBar);
  }, [app]);

  return (
    <div className={styles.shellRoot}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className={styles.hiddenFileInput}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          void file.text().then((text) => {
            app.importSceneJson(text);
          });
        }}
      />
      <input
        ref={assetInputRef}
        type="file"
        multiple
        accept=".glb,.gltf,.png,.jpg,.jpeg,.webp,.hdr"
        className={styles.hiddenFileInput}
        onChange={(event) => {
          const files = event.target.files;
          if (files && files.length > 0) {
            const snapshot = Array.from(files);
            event.target.value = '';
            void app.importAssetFiles(snapshot);
          } else {
            event.target.value = '';
          }
        }}
      />
      <RedDokia
        views={views}
        layout={layout}
        themes={REDDOKIA_EDITOR_THEMES}
        theme={themeId}
        storageKey="redgpu-editor-layout-v1"
        onReady={(controller) => {
          dokiaControllerRef.current = controller;
        }}
      />
    </div>
  );
}
