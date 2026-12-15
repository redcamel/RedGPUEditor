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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RedDokia,
  type RedDokiaController,
  type RedDokiaLayoutNode,
  type RedDokiaLayoutSchema,
  type RedDokiaViewSchema,
} from 'reddokia/react';
import { ASSET_IMPORT_ACCEPT } from '../editor/assets/AssetImporter';
import { isZipMagicBytes } from '../editor/assets/ZipArchivePacker';
import { EDITOR_EVENT } from '../editor/core/EditorEventBus';
import type { RecentFileRecord } from '../editor/serialization/AutoSaveStore';
import {
  isLocalFileHandleLike,
  stripSceneFileExtension,
  type LocalFileHandleLike,
  type LocalFileWritableData,
} from '../editor/serialization/LocalSceneFileBridge';
import { attachPwaLaunchQueue } from '../editor/serialization/PwaLaunchQueueBridge';
import { collectInputAssetSources } from './utils/droppedFilesCollector';
import { useEditorApp } from './EditorAppContext';
import {
  useIsDirty,
  useLocalFileState,
  useSceneName,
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
import { TimelinePanel } from './panels/timeline/TimelinePanel';
import { ViewportPanel } from './panels/viewport/ViewportPanel';
import {
  EDITOR_VIEWPORT_BG,
  REDDOKIA_EDITOR_THEMES,
  applyEditorTheme,
  loadSavedEditorTheme,
  type EditorThemeId,
} from './themes';
import { ExportProjectDialog } from './components/ExportProjectDialog';
import { KeyboardShortcutsDialog } from './components/KeyboardShortcutsDialog';
import { NewSceneDialog } from './components/NewSceneDialog';
import { RuntimePreviewOverlay } from './components/RuntimePreviewOverlay';
import { UnsavedChangesDialog } from './components/UnsavedChangesDialog';
import { ToastContainer } from './components/ToastContainer';
import { StatusBarLeft, StatusBarRight, TopBarRight, ViewportSceneTitle } from './WorkspaceShellBars';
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
  timeline: Film,
  shader: Code2,
});

function downloadSceneFile(filename: string, payload: LocalFileWritableData): void {
  const blob =
    payload instanceof Blob ? payload : new Blob([payload], { type: 'application/json' });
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

type PendingOpenIntent =
  | { kind: 'picker' }
  | { kind: 'handle'; handle: LocalFileHandleLike }
  | { kind: 'file'; file: File };

export function WorkspaceShell() {
  const app = useEditorApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const previewingRef = useRef(false);
  const previewBlobRef = useRef<Blob | null>(null);
  const overlayPreviewUrlRef = useRef<string | null>(null);
  const detachedPreviewUrlRef = useRef<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBuilding, setPreviewBuilding] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const dokiaControllerRef = useRef<RedDokiaController | null>(null);
  const preSplitLayoutJsonRef = useRef<string | null>(null);
  const closingShaderGuardRef = useRef(false);
  const [themeId, setThemeId] = useState<EditorThemeId>(() => loadSavedEditorTheme());
  const [newSceneOpen, setNewSceneOpen] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [recentFiles, setRecentFiles] = useState<RecentFileRecord[]>([]);
  const [pendingOpenIntent, setPendingOpenIntent] = useState<PendingOpenIntent | null>(null);
  const isDirty = useIsDirty();
  const sceneName = useSceneName();
  const localFile = useLocalFileState();

  const openRawSceneFile = useCallback(
    (file: File) => {
      void file.arrayBuffer().then((buffer) => {
        void app.clearLocalFileHandle();
        const loadPromise = isZipMagicBytes(buffer)
          ? app.importProjectPackageAsync(buffer, file.name)
          : app.importSceneJsonAsync(new TextDecoder('utf-8').decode(buffer), {
              fallbackSceneName: stripSceneFileExtension(file.name),
              saveSnapshotAfterRestore: true,
            });
        void loadPromise
          .then(() => {
            app.notify('success', `Opened "${file.name}"`, 'File');
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : String(err);
            app.notify('error', `Failed to load "${file.name}": ${msg}`, 'File');
          });
      });
    },
    [app]
  );

  const executeOpenIntent = useCallback(
    (intent: PendingOpenIntent) => {
      if (intent.kind === 'picker') {
        void app.openLocalSceneFile().then((result) => {
          if (result.status === 'opened') {
            app.notify('success', `Opened "${result.fileName}"`, 'File');
          } else if (result.status === 'unsupported') {
            fileInputRef.current?.click();
          } else if (result.status === 'error') {
            app.notify('error', `Failed to open scene: ${result.message}`, 'File');
          }
        });
        return;
      }
      if (intent.kind === 'handle') {
        void app.enqueueLaunchFileHandle(intent.handle).then((result) => {
          if (!result) return;
          if (result.status === 'opened') {
            app.notify('success', `Opened "${result.fileName}"`, 'File');
          } else if (result.status === 'error') {
            app.notify(
              'error',
              `Failed to open "${intent.handle.name}": ${result.message}`,
              'File'
            );
          }
        });
        return;
      }
      openRawSceneFile(intent.file);
    },
    [app, openRawSceneFile]
  );

  const requestOpenIntent = useCallback(
    (intent: PendingOpenIntent) => {
      if (!app.isDirty) {
        executeOpenIntent(intent);
        return;
      }
      setPendingOpenIntent(intent);
    },
    [app, executeOpenIntent]
  );

  const handleOpenScene = useCallback(() => {
    requestOpenIntent({ kind: 'picker' });
  }, [requestOpenIntent]);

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
        downloadSceneFile(result.suggestedName, result.payload);
        app.notify('success', `Downloaded "${result.suggestedName}"`, 'Save');
      } else if (result.status === 'error') {
        app.notify('error', `Save As failed: ${result.message}`, 'Save');
      }
    });
  }, [app]);

  useEffect(() => {
    const displayLabel = localFile.fileName ?? sceneName;
    document.title = isDirty
      ? `*${displayLabel} — RedGPU Editor`
      : `${displayLabel} — RedGPU Editor`;
  }, [isDirty, localFile.fileName, sceneName]);

  useEffect(() => {
    return () => {
      if (overlayPreviewUrlRef.current) {
        URL.revokeObjectURL(overlayPreviewUrlRef.current);
        overlayPreviewUrlRef.current = null;
      }
      if (detachedPreviewUrlRef.current) {
        URL.revokeObjectURL(detachedPreviewUrlRef.current);
        detachedPreviewUrlRef.current = null;
      }
      previewBlobRef.current = null;
    };
  }, []);

  const handleClosePreview = useCallback(() => {
    setPreviewOpen(false);
    setPreviewBuilding(false);
    setPreviewBlobUrl(null);
    if (overlayPreviewUrlRef.current) {
      URL.revokeObjectURL(overlayPreviewUrlRef.current);
      overlayPreviewUrlRef.current = null;
    }
  }, []);

  const handleOpenPreviewInNewTab = useCallback(() => {
    const blob = previewBlobRef.current;
    if (!blob) return;
    if (detachedPreviewUrlRef.current) {
      URL.revokeObjectURL(detachedPreviewUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(blob);
    detachedPreviewUrlRef.current = nextUrl;
    const opened = window.open(nextUrl, '_blank');
    if (!opened) {
      app.notify(
        'warn',
        'Popup blocked. Allow popups for this site to open in a new tab.',
        'Preview'
      );
    }
  }, [app]);

  const handlePreviewScene = useCallback(() => {
    if (previewingRef.current) return;
    previewingRef.current = true;
    setPreviewOpen(true);
    setPreviewBuilding(true);
    if (overlayPreviewUrlRef.current) {
      URL.revokeObjectURL(overlayPreviewUrlRef.current);
      overlayPreviewUrlRef.current = null;
    }
    setPreviewBlobUrl(null);

    void app
      .exportStandaloneHtmlBlob({
        autoPlayAnimation: true,
        useCurrentCameraView: true,
        preventUnderFloor: true,
      })
      .then(({ blob }) => {
        previewBlobRef.current = blob;
        const blobUrl = URL.createObjectURL(blob);
        overlayPreviewUrlRef.current = blobUrl;
        setPreviewBlobUrl(blobUrl);
        setPreviewBuilding(false);
      })
      .catch((err) => {
        setPreviewOpen(false);
        setPreviewBuilding(false);
        const msg = err instanceof Error ? err.message : String(err);
        app.notify('error', `Preview failed: ${msg}`, 'Preview');
      })
      .finally(() => {
        previewingRef.current = false;
      });
  }, [app]);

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
    attachPwaLaunchQueue((handle) => {
      if (app.viewport.isReady && app.isDirty) {
        setPendingOpenIntent({ kind: 'handle', handle });
        return;
      }
      executeOpenIntent({ kind: 'handle', handle });
    });
  }, [app, executeOpenIntent]);

  useEffect(() => {
    const unsubDrop = app.eventBus.on(
      EDITOR_EVENT.SCENE_FILE_DROP_REQUESTED,
      ({ file, handle }) => {
        if (isLocalFileHandleLike(handle)) {
          requestOpenIntent({ kind: 'handle', handle });
        } else {
          requestOpenIntent({ kind: 'file', file });
        }
      }
    );
    const unsubShortcuts = app.eventBus.on(EDITOR_EVENT.SHORTCUTS_DIALOG_REQUESTED, () => {
      setShortcutsOpen((prev) => !prev);
    });
    const refreshRecentFiles = () => {
      void app.listRecentFiles().then(setRecentFiles);
    };
    refreshRecentFiles();
    const unsubLocalFile = app.eventBus.on(EDITOR_EVENT.LOCAL_FILE_CHANGED, refreshRecentFiles);
    const unsubScene = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, refreshRecentFiles);
    return () => {
      unsubDrop();
      unsubShortcuts();
      unsubLocalFile();
      unsubScene();
    };
  }, [app, requestOpenIntent]);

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
      onRequestClearRecentFiles: () => {
        void app.clearRecentFiles().then(() => setRecentFiles([]));
      },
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
  }, [app, recentFiles, handleOpenScene, handleSaveScene, handleSaveSceneAs, requestOpenIntent]);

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
        onCancel={() => setPendingOpenIntent(null)}
        onSaveCurrent={() => {
          setPendingOpenIntent(null);
          handleSaveScene();
        }}
        onDiscardAndContinue={() => {
          const intent = pendingOpenIntent;
          setPendingOpenIntent(null);
          if (intent) {
            executeOpenIntent(intent);
          }
        }}
      />
      <KeyboardShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
      <ExportProjectDialog
        open={exportDialogOpen}
        onClose={() => setExportDialogOpen(false)}
      />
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
