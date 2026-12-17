import {
  Box,
  Code2,
  Film,
  Folder,
  ListTree,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  RedDokia,
  type RedDokiaController,
  type RedDokiaLayoutNode,
  type RedDokiaLayoutSchema,
  type RedDokiaViewSchema,
} from 'reddokia/react';
import { ASSET_IMPORT_ACCEPT } from '../editor/assets/AssetImporter';
import { EDITOR_EVENT } from '../editor/core/EditorEventBus';
import { collectInputAssetSources } from './utils/droppedFilesCollector';
import { useEditorApp } from './EditorAppContext';
import {
  useIsDirty,
  useLocalFileState,
  useSceneName,
} from './hooks/useEditorState';
import { useRuntimePreview } from './hooks/useRuntimePreview';
import { useWorkspaceFileActions } from './hooks/useWorkspaceFileActions';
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
import { TimelinePanel } from './panels/timeline/TimelinePanel';
import { ViewportPanel } from './panels/viewport/ViewportPanel';
import {
  EDITOR_VIEWPORT_BG,
  REDDOKIA_EDITOR_THEMES,
  applyEditorTheme,
  loadSavedEditorTheme,
  type EditorThemeId,
} from './themes';
import { NewSceneDialog } from './components/dialogs/NewSceneDialog';
import { RuntimePreviewOverlay } from './components/overlays/RuntimePreviewOverlay';
import { UnsavedChangesDialog } from './components/dialogs/UnsavedChangesDialog';
import { ToastContainer } from './components/overlays/ToastContainer';
import { StatusBarLeft, StatusBarRight, TopBarRight, ViewportSceneTitle } from './WorkspaceShellBars';
import packageJson from '../../package.json';
import { renderLucideIconsToSvgMap } from './utils/renderLucideIconSvg';
import styles from './WorkspaceShell.module.css';

const LazyAboutDialog = lazy(() =>
  import('./components/dialogs/AboutDialog').then((m) => ({ default: m.AboutDialog })),
);
const LazyExportProjectDialog = lazy(() =>
  import('./components/dialogs/ExportProjectDialog').then((m) => ({ default: m.ExportProjectDialog })),
);
const LazyKeyboardShortcutsDialog = lazy(() =>
  import('./components/dialogs/KeyboardShortcutsDialog').then((m) => ({ default: m.KeyboardShortcutsDialog })),
);
const LazyWebGpuDetectorDialog = lazy(() =>
  import('./components/dialogs/WebGpuDetectorDialog').then((m) => ({ default: m.WebGpuDetectorDialog })),
);

const EDITOR_VERSION = packageJson.version;
const REDGPU_VERSION = `v${packageJson.dependencies.redgpu.replace(/^[^0-9]*/, '')}`;
const REDDOKIA_VERSION = `v${packageJson.dependencies.reddokia.replace(/^[^0-9]*/, '')}`;

const PANEL_ICON_SVG = renderLucideIconsToSvgMap({
  hierarchy: ListTree,
  viewport: Box,
  inspector: SlidersHorizontal,
  environment: Sun,
  rendering: Sparkles,
  assets: Folder,
  timeline: Film,
  shader: Code2,
});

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
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [detectorOpen, setDetectorOpen] = useState(false);
  const isDirty = useIsDirty();
  const sceneName = useSceneName();
  const localFile = useLocalFileState();

  const {
    previewOpen,
    previewBuilding,
    previewBlobUrl,
    handlePreviewScene,
    handleClosePreview,
    handleOpenPreviewInNewTab,
  } = useRuntimePreview(app);

  const {
    recentFiles,
    pendingOpenIntent,
    clearRecentFiles,
    clearPendingOpenIntent,
    openRawSceneFile,
    executeOpenIntent,
    requestOpenIntent,
    handleOpenScene,
    handleSaveScene,
    handleSaveSceneAs,
  } = useWorkspaceFileActions(app, fileInputRef);

  useEffect(() => {
    const displayLabel = localFile.fileName ?? sceneName;
    document.title = isDirty
      ? `*${displayLabel} — RedGPU Editor`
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
      } else if (action === 'publish') {
        setExportDialogOpen(true);
      } else if (action === 'preview') {
        handlePreviewScene();
      }
    });
  }, [app, handleOpenScene, handleSaveScene, handleSaveSceneAs, handlePreviewScene]);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.SHORTCUTS_DIALOG_REQUESTED, () => {
      setShortcutsOpen((prev) => !prev);
    });
  }, [app]);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.ABOUT_DIALOG_REQUESTED, () => {
      setAboutOpen(true);
    });
  }, [app]);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.DETECTOR_DIALOG_REQUESTED, () => {
      setDetectorOpen(true);
    });
  }, [app]);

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
        id: 'timeline',
        title: 'Timeline',
        icon: PANEL_ICON_SVG.timeline,
        component: TimelinePanel,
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
      recentFiles,
      onRequestNewScene: () => setNewSceneOpen(true),
      onRequestOpenScene: handleOpenScene,
      onRequestOpenRecentFile: (handle) => requestOpenIntent({ kind: 'handle', handle }),
      onRequestClearRecentFiles: clearRecentFiles,
      onRequestSaveScene: handleSaveScene,
      onRequestSaveSceneAs: handleSaveSceneAs,
      onRequestExportWebProject: () => setExportDialogOpen(true),
      onRequestImportAssets: () => assetInputRef.current?.click(),
      onChangeTheme: setThemeId,
      topBarRight: TopBarRight,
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
  }, [
    app,
    recentFiles,
    clearRecentFiles,
    handleOpenScene,
    handleSaveScene,
    handleSaveSceneAs,
    requestOpenIntent,
  ]);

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
        accept=".redgpu,.redgpu.zip,.json,application/json"
        className={styles.hiddenFileInput}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          openRawSceneFile(file);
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
        storageKey="redgpu-editor-layout-v4"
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
      <UnsavedChangesDialog
        open={pendingOpenIntent !== null}
        targetLabel={
          pendingOpenIntent?.kind === 'handle'
            ? pendingOpenIntent.handle.name
            : pendingOpenIntent?.kind === 'file'
              ? pendingOpenIntent.file.name
              : null
        }
        onCancel={clearPendingOpenIntent}
        onSaveCurrent={() => {
          clearPendingOpenIntent();
          handleSaveScene();
        }}
        onDiscardAndContinue={() => {
          const intent = pendingOpenIntent;
          clearPendingOpenIntent();
          if (intent) {
            executeOpenIntent(intent);
          }
        }}
      />
      {shortcutsOpen && (
        <Suspense fallback={null}>
          <LazyKeyboardShortcutsDialog
            open={shortcutsOpen}
            onClose={() => setShortcutsOpen(false)}
          />
        </Suspense>
      )}
      {aboutOpen && (
        <Suspense fallback={null}>
          <LazyAboutDialog
            open={aboutOpen}
            editorVersion={EDITOR_VERSION}
            redgpuVersion={REDGPU_VERSION}
            reddokiaVersion={REDDOKIA_VERSION}
            onClose={() => setAboutOpen(false)}
          />
        </Suspense>
      )}
      {detectorOpen && (
        <Suspense fallback={null}>
          <LazyWebGpuDetectorDialog
            open={detectorOpen}
            editorVersion={EDITOR_VERSION}
            reddokiaVersion={REDDOKIA_VERSION}
            onClose={() => setDetectorOpen(false)}
            onCopiedReport={() => {
              app.notify('success', 'RedGPU detector JSON report copied to clipboard.', 'Help');
            }}
          />
        </Suspense>
      )}
      {exportDialogOpen && (
        <Suspense fallback={null}>
          <LazyExportProjectDialog
            open={exportDialogOpen}
            onClose={() => setExportDialogOpen(false)}
          />
        </Suspense>
      )}
      <RuntimePreviewOverlay
        open={previewOpen}
        sceneName={sceneName}
        building={previewBuilding}
        blobUrl={previewBlobUrl}
        onClose={handleClosePreview}
        onOpenInNewTab={handleOpenPreviewInNewTab}
      />
      <ToastContainer />
    </div>
  );
}
