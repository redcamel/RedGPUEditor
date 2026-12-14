import {
  Box,
  Code2,
  Folder,
  ListTree,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RedDokia,
  type RedDokiaController,
  type RedDokiaLayoutNode,
  type RedDokiaLayoutSchema,
  type RedDokiaViewSchema,
} from 'reddokia/react';
import { ASSET_IMPORT_ACCEPT } from '../editor/assets/AssetImporter';
import { EDITOR_EVENT } from '../editor/core/EditorEventBus';
import { formatBytesToMB } from '../editor/core/RenderDiagnosticsTypes';
import { DEFAULT_SCENE_NAME, normalizeSceneName } from '../editor/core/SceneTemplateCatalog';
import { stripSceneFileExtension } from '../editor/serialization/LocalSceneFileBridge';
import { collectInputAssetSources } from './utils/droppedFilesCollector';
import { useEditorApp } from './EditorAppContext';
import {
  useHistoryStatus,
  useIsDirty,
  useLastSavedAt,
  useLocalFileState,
  usePerformanceMetrics,
  useSceneName,
  useSelectedIds,
} from './hooks/useEditorState';
import {
  RIGHT_PANEL_MAX_WIDTH,
  RIGHT_PANEL_MIN_WIDTH,
  WORKSPACE_LAYOUT_PRESET,
  buildWorkspaceLayoutPreset,
  type WorkspaceLayoutPresetId,
} from './layoutPresets';
import { buildWorkspaceTopBarSchema } from './workspaceMenuBuilder';
import { AssetBrowserPanel } from './panels/assets/AssetBrowserPanel';
import { EnvironmentPanel } from './panels/environment/EnvironmentPanel';
import { HierarchyPanel } from './panels/hierarchy/HierarchyPanel';
import { InspectorPanel } from './panels/inspector/InspectorPanel';
import { RenderingPanel } from './panels/rendering/RenderingPanel';
import { ShaderEditorPanel } from './panels/shader/ShaderEditorPanel';
import { ViewportPanel } from './panels/viewport/ViewportPanel';
import {
  EDITOR_VIEWPORT_BG,
  REDDOKIA_EDITOR_THEMES,
  applyEditorTheme,
  loadSavedEditorTheme,
  type EditorThemeId,
} from './themes';
import { NewSceneDialog } from './components/NewSceneDialog';
import { StatusBarTaskProgress } from './components/StatusBarTaskProgress';
import { ToastContainer } from './components/ToastContainer';
import packageJson from '../../package.json';
import { renderLucideIconsToSvgMap } from './utils/renderLucideIconSvg';
import styles from './WorkspaceShell.module.css';

const EDITOR_VERSION = packageJson.version;

const PANEL_ICON_SVG = renderLucideIconsToSvgMap({
  hierarchy: ListTree,
  viewport: Box,
  inspector: SlidersHorizontal,
  environment: Sun,
  rendering: Sparkles,
  assets: Folder,
  shader: Code2,
});

function formatSavedTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function ViewportSceneTitle() {
  const app = useEditorApp();
  const sceneName = useSceneName();
  const localFile = useLocalFileState();
  const isDirty = useIsDirty();
  const [draft, setDraft] = useState(sceneName);
  const cancelledRef = useRef(false);

  useEffect(() => {
    setDraft(sceneName);
  }, [sceneName]);

  const commit = () => {
    const normalized = normalizeSceneName(draft);
    setDraft(normalized);
    if (normalized !== sceneName) {
      app.setSceneName(normalized);
    }
  };

  return (
    <div className={styles.viewportTitleWrap}>
      {isDirty ? (
        <span
          className={styles.viewportTitleDirtyDot}
          title="Unsaved changes"
          aria-hidden="true"
        />
      ) : null}
      <input
        type="text"
        className={styles.viewportTitleInput}
        data-testid="viewport-scene-title-input"
        aria-label="Scene title"
        title="Click to rename scene"
        value={draft}
        placeholder={DEFAULT_SCENE_NAME}
        maxLength={80}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (cancelledRef.current) {
            cancelledRef.current = false;
            return;
          }
          commit();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelledRef.current = true;
            setDraft(sceneName);
            event.currentTarget.blur();
          }
        }}
      />
      {localFile.fileName ? (
        <span
          className={styles.viewportTitleFileBadge}
          data-testid="viewport-local-file-badge"
          title={`Linked file: ${localFile.fileName}`}
        >
          {localFile.fileName}
        </span>
      ) : null}
    </div>
  );
}

function StatusBarLeft() {
  const sceneName = useSceneName();
  const localFile = useLocalFileState();
  const selectedIds = useSelectedIds();
  const history = useHistoryStatus();
  const savedAt = useLastSavedAt();
  const isDirty = useIsDirty();
  const displayName = localFile.fileName ?? sceneName;
  const titleText = localFile.fileName ? `${sceneName} (${localFile.fileName})` : sceneName;
  return (
    <div className={styles.statusSegment}>
      <span
        className={styles.statusSceneName}
        data-testid="status-scene-name"
        title={titleText}
      >
        {displayName}
      </span>
      <span>Selected: {selectedIds.length}</span>
      <span>
        Undo: {history.undoCount} / Redo: {history.redoCount}
      </span>
      {isDirty ? (
        <span className={styles.statusDirty} data-testid="status-dirty">
          <span className={styles.statusDirtyDot} aria-hidden="true" />
          Unsaved changes
        </span>
      ) : (
        <span data-testid="status-saved">
          {savedAt ? `Saved ${formatSavedTime(savedAt)}` : 'Unsaved'}
        </span>
      )}
      <StatusBarTaskProgress />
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

function hasLayoutNodeId(node: RedDokiaLayoutNode, targetId: string): boolean {
  if (node.id === targetId) return true;
  if (node.type === 'split') {
    for (let i = 0; i < node.children.length; i += 1) {
      if (hasLayoutNodeId(node.children[i], targetId)) return true;
    }
  }
  return false;
}

function hasLayoutViewId(node: RedDokiaLayoutNode, targetViewId: string): boolean {
  if (node.type === 'group') {
    return node.views.includes(targetViewId);
  }
  for (let i = 0; i < node.children.length; i += 1) {
    if (hasLayoutViewId(node.children[i], targetViewId)) return true;
  }
  return false;
}

export function WorkspaceShell() {
  const app = useEditorApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const dokiaControllerRef = useRef<RedDokiaController | null>(null);
  const preSplitLayoutJsonRef = useRef<string | null>(null);
  const closingShaderGuardRef = useRef(false);
  const [themeId, setThemeId] = useState<EditorThemeId>(() => loadSavedEditorTheme());
  const [newSceneOpen, setNewSceneOpen] = useState(false);
  const isDirty = useIsDirty();
  const sceneName = useSceneName();
  const localFile = useLocalFileState();

  const handleOpenScene = useCallback(() => {
    void app.openLocalSceneFile().then((result) => {
      if (result.status === 'opened') {
        app.notify('success', `Opened "${result.fileName}"`, 'File');
      } else if (result.status === 'unsupported') {
        fileInputRef.current?.click();
      } else if (result.status === 'error') {
        app.notify('error', `Failed to open scene: ${result.message}`, 'File');
      }
    });
  }, [app]);

  const handleSaveScene = useCallback(() => {
    void app.saveScene().then((result) => {
      if (result.status === 'saved-file') {
        app.notify('success', `Saved "${result.fileName}"`, 'Save');
      } else if (result.status === 'saved-autosave') {
        app.notify('success', 'Scene saved to browser storage', 'Save');
      } else if (result.status === 'fallback-autosave') {
        app.notify(
          'warn',
          `Backed up in browser (${result.reason}). Use Save As to write "${result.fileName}".`,
          'Save'
        );
      } else if (result.status === 'error') {
        app.notify('error', `Save failed: ${result.message}`, 'Save');
      }
    });
  }, [app]);

  const handleSaveSceneAs = useCallback(() => {
    void app.saveSceneAs().then((result) => {
      if (result.status === 'saved-file') {
        app.notify('success', `Saved as "${result.fileName}"`, 'Save');
      } else if (result.status === 'unsupported') {
        downloadJsonFile(result.suggestedName, result.json);
        app.notify('success', `Downloaded "${result.suggestedName}"`, 'Save');
      } else if (result.status === 'error') {
        app.notify('error', `Save As failed: ${result.message}`, 'Save');
      }
    });
  }, [app]);

  useEffect(() => {
    const displayLabel = localFile.fileName ?? sceneName;
    document.title = isDirty
      ? `● ${displayLabel} — RedGPU Editor`
      : `${displayLabel} — RedGPU Editor`;
  }, [isDirty, localFile.fileName, sceneName]);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.LOCAL_FILE_ACTION_REQUESTED, ({ action }) => {
      if (action === 'open') {
        handleOpenScene();
      } else if (action === 'save') {
        handleSaveScene();
      } else if (action === 'saveAs') {
        handleSaveSceneAs();
      }
    });
  }, [app, handleOpenScene, handleSaveScene, handleSaveSceneAs]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!app.isDirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [app]);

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
    const unsubPanel = app.eventBus.on(EDITOR_EVENT.PANEL_FOCUS_REQUESTED, ({ panelId }) => {
      dokiaControllerRef.current?.openView(panelId);
    });
    const unsubShader = app.eventBus.on(EDITOR_EVENT.SHADER_EDITOR_OPEN_REQUESTED, () => {
      app.eventBus.emit(EDITOR_EVENT.LAYOUT_PRESET_REQUESTED, {
        presetId: WORKSPACE_LAYOUT_PRESET.SHADER,
      });
    });
    return () => {
      unsubPanel();
      unsubShader();
    };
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
        groupActions: ViewportSceneTitle,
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
        id: 'shader',
        title: 'Shader Studio',
        icon: PANEL_ICON_SVG.shader,
        component: ShaderEditorPanel,
        closable: true,
      },
    ],
    []
  );

  const { layout, topBar, statusBar } = useMemo(() => {
    const nextStatusBar = {
      left: StatusBarLeft,
      right: StatusBarRight,
    };

    const nextTopBar = buildWorkspaceTopBarSchema({
      app,
      version: EDITOR_VERSION,
      statusBar: nextStatusBar,
      onRequestNewScene: () => setNewSceneOpen(true),
      onRequestOpenScene: handleOpenScene,
      onRequestSaveScene: handleSaveScene,
      onRequestSaveSceneAs: handleSaveSceneAs,
      onRequestImportAssets: () => assetInputRef.current?.click(),
      onChangeTheme: setThemeId,
    });

    return {
      topBar: nextTopBar,
      statusBar: nextStatusBar,
      layout: buildWorkspaceLayoutPreset(
        WORKSPACE_LAYOUT_PRESET.DEFAULT,
        nextTopBar,
        nextStatusBar
      ) as RedDokiaLayoutSchema,
    };
  }, [app, handleOpenScene, handleSaveScene, handleSaveSceneAs]);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.LAYOUT_PRESET_REQUESTED, ({ presetId, openViewId }) => {
      const controller = dokiaControllerRef.current;
      if (!controller) return;

      if (presetId === WORKSPACE_LAYOUT_PRESET.SHADER) {
        if (!preSplitLayoutJsonRef.current) {
          preSplitLayoutJsonRef.current = controller.exportLayoutJson();
        }
        controller.setLayout(
          buildWorkspaceLayoutPreset(WORKSPACE_LAYOUT_PRESET.SHADER, topBar, statusBar)
        );
        return;
      }

      if (openViewId === 'shader' && preSplitLayoutJsonRef.current) {
        const saved = preSplitLayoutJsonRef.current;
        preSplitLayoutJsonRef.current = null;
        if (controller.importLayoutJson(saved)) {
          controller.openView('shader', 'contents');
          return;
        }
      }

      preSplitLayoutJsonRef.current = null;
      controller.setLayout(
        buildWorkspaceLayoutPreset(presetId as WorkspaceLayoutPresetId, topBar, statusBar)
      );
      if (openViewId) {
        controller.openView(openViewId, openViewId === 'shader' ? 'contents' : undefined);
      }
    });
  }, [app, topBar, statusBar]);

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
            void app.clearLocalFileHandle();
            void app
              .importSceneJsonAsync(text, {
                fallbackSceneName: stripSceneFileExtension(file.name),
                saveSnapshotAfterRestore: true,
              })
              .then(() => {
                app.notify('success', `Opened "${file.name}"`, 'File');
              })
              .catch((err) => {
                const msg = err instanceof Error ? err.message : String(err);
                app.notify('error', `Failed to load "${file.name}": ${msg}`, 'File');
              });
          });
        }}
      />
      <input
        ref={assetInputRef}
        type="file"
        multiple
        accept={ASSET_IMPORT_ACCEPT}
        className={styles.hiddenFileInput}
        onChange={(event) => {
          const files = event.target.files;
          if (files && files.length > 0) {
            const snapshot = Array.from(files);
            event.target.value = '';
            const readTaskId = app.beginBackgroundTask({
              category: 'asset',
              label: 'Reading files',
              total: snapshot.length,
            });
            void collectInputAssetSources(snapshot)
              .then((sources) => {
                app.endBackgroundTask(readTaskId);
                return app.importAssetFiles(sources);
              })
              .catch(() => {
                app.endBackgroundTask(readTaskId);
              });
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
        storageKey="redgpu-editor-layout-v3"
        onReady={(controller) => {
          dokiaControllerRef.current = controller;
        }}
        onBeforeCloseView={(viewId) => {
          if (viewId !== 'shader' || closingShaderGuardRef.current) return true;
          const controller = dokiaControllerRef.current;
          if (!controller) return true;

          const inShaderSplit =
            Boolean(preSplitLayoutJsonRef.current) ||
            hasLayoutNodeId(controller.getLayoutState().rootGrid, 'contents-shader-pane');
          if (!inShaderSplit) return true;

          const saved = preSplitLayoutJsonRef.current;
          preSplitLayoutJsonRef.current = null;

          let restored = false;
          if (saved) {
            restored = controller.importLayoutJson(saved);
          }
          if (!restored) {
            controller.setLayout(
              buildWorkspaceLayoutPreset(WORKSPACE_LAYOUT_PRESET.DEFAULT, topBar, statusBar)
            );
          }

          if (hasLayoutViewId(controller.getLayoutState().rootGrid, 'shader')) {
            closingShaderGuardRef.current = true;
            try {
              controller.closeView('shader');
            } finally {
              closingShaderGuardRef.current = false;
            }
          }
          return false;
        }}
      />
      <NewSceneDialog
        open={newSceneOpen}
        isDirty={isDirty}
        onCancel={() => setNewSceneOpen(false)}
        onCreate={(options) => {
          setNewSceneOpen(false);
          void app.newScene(options).then(() => {
            app.notify('success', `Created "${options.sceneName}"`, 'Scene');
          });
        }}
      />
      <ToastContainer />
    </div>
  );
}
