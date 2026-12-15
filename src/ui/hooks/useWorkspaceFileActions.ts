import { useCallback, useEffect, useState, type RefObject } from 'react';
import type { EditorApp } from '../../editor/EditorApp';
import { isZipMagicBytes } from '../../editor/assets/ZipArchivePacker';
import { EDITOR_EVENT } from '../../editor/core/EditorEventBus';
import type { RecentFileRecord } from '../../editor/serialization/AutoSaveStore';
import {
  isLocalFileHandleLike,
  stripSceneFileExtension,
  type LocalFileHandleLike,
  type LocalFileWritableData,
} from '../../editor/serialization/LocalSceneFileBridge';
import { attachPwaLaunchQueue } from '../../editor/serialization/PwaLaunchQueueBridge';

export type PendingOpenIntent =
  | { kind: 'picker' }
  | { kind: 'handle'; handle: LocalFileHandleLike }
  | { kind: 'file'; file: File };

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

export interface WorkspaceFileActionsState {
  recentFiles: RecentFileRecord[];
  pendingOpenIntent: PendingOpenIntent | null;
  clearRecentFiles: () => void;
  clearPendingOpenIntent: () => void;
  openRawSceneFile: (file: File) => void;
  executeOpenIntent: (intent: PendingOpenIntent) => void;
  requestOpenIntent: (intent: PendingOpenIntent) => void;
  handleOpenScene: () => void;
  handleSaveScene: () => void;
  handleSaveSceneAs: () => void;
}

export function useWorkspaceFileActions(
  app: EditorApp,
  fileInputRef: RefObject<HTMLInputElement | null>
): WorkspaceFileActionsState {
  const [recentFiles, setRecentFiles] = useState<RecentFileRecord[]>([]);
  const [pendingOpenIntent, setPendingOpenIntent] = useState<PendingOpenIntent | null>(null);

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
    [app, fileInputRef, openRawSceneFile]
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

  const clearRecentFiles = useCallback(() => {
    void app.clearRecentFiles().then(() => setRecentFiles([]));
  }, [app]);

  const clearPendingOpenIntent = useCallback(() => {
    setPendingOpenIntent(null);
  }, []);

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
    const refreshRecentFiles = () => {
      void app.listRecentFiles().then(setRecentFiles);
    };
    refreshRecentFiles();
    const unsubLocalFile = app.eventBus.on(EDITOR_EVENT.LOCAL_FILE_CHANGED, refreshRecentFiles);
    const unsubScene = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, refreshRecentFiles);
    return () => {
      unsubDrop();
      unsubLocalFile();
      unsubScene();
    };
  }, [app, requestOpenIntent]);

  return {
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
  };
}
