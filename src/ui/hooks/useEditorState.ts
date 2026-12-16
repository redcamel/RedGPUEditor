import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  EDITOR_EVENT,
  type EditorTaskSnapshot,
  type GizmoMode,
  type TransformSpace,
} from '../../editor/core/EditorEventBus';
import type { WgslDiagnostic } from '../../editor/core/ShaderTypes';
import {
  type PerformanceMetricsSnapshot,
  type ShadingMode,
  type ViewGizmoStyle,
  type ViewportLayout,
} from '../../editor/core/RenderDiagnosticsTypes';
import { useEditorApp } from '../EditorAppContext';

function createRafRevisionBumper(
  setRevision: Dispatch<SetStateAction<number>>
): { bump: () => void; cancel: () => void } {
  let rafId = 0;
  const bump = () => {
    if (typeof requestAnimationFrame !== 'function') {
      setRevision((prev) => prev + 1);
      return;
    }
    if (rafId !== 0) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      setRevision((prev) => prev + 1);
    });
  };
  const cancel = () => {
    if (rafId !== 0 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
  return { bump, cancel };
}

export function useSelectedIds(): string[] {
  const app = useEditorApp();
  const subscribe = useCallback(
    (onStoreChange: () => void) => app.eventBus.on(EDITOR_EVENT.SELECTION_CHANGED, onStoreChange),
    [app]
  );
  const getSnapshot = useCallback(() => app.state.selectedIds, [app]);
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useSelectedAssetId(): string | null {
  const app = useEditorApp();
  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      app.eventBus.on(EDITOR_EVENT.ASSET_SELECTION_CHANGED, onStoreChange),
    [app]
  );
  const getSnapshot = useCallback(() => app.state.selectedAssetId, [app]);
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useGizmoMode(): GizmoMode {
  const app = useEditorApp();
  const subscribe = useCallback(
    (onStoreChange: () => void) => app.eventBus.on(EDITOR_EVENT.GIZMO_MODE_CHANGED, onStoreChange),
    [app]
  );
  const getSnapshot = useCallback(() => app.state.gizmoMode, [app]);
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useTransformSpace(): TransformSpace {
  const app = useEditorApp();
  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      app.eventBus.on(EDITOR_EVENT.TRANSFORM_SPACE_CHANGED, onStoreChange),
    [app]
  );
  const getSnapshot = useCallback(() => app.state.transformSpace, [app]);
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useSnapEnabled(): boolean {
  const app = useEditorApp();
  const subscribe = useCallback(
    (onStoreChange: () => void) => app.eventBus.on(EDITOR_EVENT.SNAP_CHANGED, onStoreChange),
    [app]
  );
  const getSnapshot = useCallback(() => app.state.snapEnabled, [app]);
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useHierarchyRevision(): number {
  const app = useEditorApp();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const { bump, cancel } = createRafRevisionBumper(setRevision);
    const unsubHierarchy = app.eventBus.on(EDITOR_EVENT.HIERARCHY_CHANGED, bump);
    const unsubScene = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, bump);
    return () => {
      cancel();
      unsubHierarchy();
      unsubScene();
    };
  }, [app]);

  return revision;
}

export function usePropertyRevision(targetId: string | null): number {
  const app = useEditorApp();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!targetId) return;
    return app.eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      if (payload.targetId === targetId) {
        setRevision((prev) => prev + 1);
      }
    });
  }, [app, targetId]);

  return revision;
}

export function useSelectedPropertiesRevision(selectedIds: string[]): number {
  const app = useEditorApp();
  const [revision, setRevision] = useState(0);
  const key = selectedIds.join('\u0000');

  useEffect(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    const { bump, cancel } = createRafRevisionBumper(setRevision);
    const unsub = app.eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      if (idSet.has(payload.targetId)) {
        bump();
      }
    });
    return () => {
      cancel();
      unsub();
    };
  }, [app, key]);

  return revision;
}

export function useHistoryStatus(): {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
} {
  const app = useEditorApp();
  const [status, setStatus] = useState(() => ({
    canUndo: app.history.canUndo,
    canRedo: app.history.canRedo,
    undoCount: app.history.undoCount,
    redoCount: app.history.redoCount,
  }));

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.HISTORY_CHANGED, (next) => {
      setStatus(next);
    });
  }, [app]);

  return status;
}

export function useLastSavedAt(): number | null {
  const app = useEditorApp();
  const [savedAt, setSavedAt] = useState<number | null>(() => app.lastSavedAt);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.AUTOSAVE_CHANGED, (payload) => {
      setSavedAt(payload.savedAt);
    });
  }, [app]);

  return savedAt;
}

export function useIsDirty(): boolean {
  const app = useEditorApp();
  const [isDirty, setIsDirty] = useState<boolean>(() => app.isDirty);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.DIRTY_CHANGED, (payload) => {
      setIsDirty(payload.isDirty);
    });
  }, [app]);

  return isDirty;
}

export function useSceneName(): string {
  const app = useEditorApp();
  const subscribe = useCallback(
    (onStoreChange: () => void) => app.eventBus.on(EDITOR_EVENT.SCENE_NAME_CHANGED, onStoreChange),
    [app]
  );
  const getSnapshot = useCallback(() => app.sceneName, [app]);
  return useSyncExternalStore(subscribe, getSnapshot);
}

export interface LocalFileState {
  fileName: string | null;
  hasHandle: boolean;
}

export function useLocalFileState(): LocalFileState {
  const app = useEditorApp();
  const [state, setState] = useState<LocalFileState>(() => ({
    fileName: app.currentFileName,
    hasHandle: app.hasLocalFileHandle,
  }));

  useEffect(() => {
    setState({
      fileName: app.currentFileName,
      hasHandle: app.hasLocalFileHandle,
    });
    return app.eventBus.on(EDITOR_EVENT.LOCAL_FILE_CHANGED, (payload) => {
      setState(payload);
    });
  }, [app]);

  return state;
}

export function useBackgroundTasks(): EditorTaskSnapshot[] {
  const app = useEditorApp();
  const [tasks, setTasks] = useState<EditorTaskSnapshot[]>(() => app.listBackgroundTasks());

  useEffect(() => {
    setTasks(app.listBackgroundTasks());
    return app.eventBus.on(EDITOR_EVENT.TASKS_CHANGED, (payload) => {
      setTasks(payload.tasks);
    });
  }, [app]);

  return tasks;
}

export function useAssetsRevision(): number {
  const app = useEditorApp();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const { bump, cancel } = createRafRevisionBumper(setRevision);
    const unsub = app.eventBus.on(EDITOR_EVENT.ASSETS_CHANGED, bump);
    return () => {
      cancel();
      unsub();
    };
  }, [app]);

  return revision;
}

export function useSceneRevision(): number {
  const app = useEditorApp();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const { bump, cancel } = createRafRevisionBumper(setRevision);
    const unsub = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, bump);
    return () => {
      cancel();
      unsub();
    };
  }, [app]);

  return revision;
}

export function useEnvironmentRevision(): number {
  const app = useEditorApp();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const { bump, cancel } = createRafRevisionBumper(setRevision);
    const offScene = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, bump);
    const offProp = app.eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      if (payload.property === 'environment' || payload.property === 'environmentAsset') {
        bump();
      }
    });
    return () => {
      cancel();
      offScene();
      offProp();
    };
  }, [app]);

  return revision;
}

export function useWindRevision(): number {
  const app = useEditorApp();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const { bump, cancel } = createRafRevisionBumper(setRevision);
    const offScene = app.eventBus.on(EDITOR_EVENT.SCENE_CHANGED, bump);
    const offProp = app.eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      if (payload.property === 'wind') {
        bump();
      }
    });
    return () => {
      cancel();
      offScene();
      offProp();
    };
  }, [app]);

  return revision;
}

export function usePerformanceMetrics(): PerformanceMetricsSnapshot {
  const app = useEditorApp();
  const [metrics, setMetrics] = useState<PerformanceMetricsSnapshot>(() =>
    app.getPerformanceMetrics()
  );

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.PERFORMANCE_UPDATED, (payload) => {
      setMetrics(payload);
    });
  }, [app]);

  return metrics;
}

export interface ViewportConfigState {
  shadingMode: ShadingMode;
  layout: ViewportLayout;
  pipCameraNodeId: string | null;
  showGrid: boolean;
  showAxis: boolean;
  showViewCube: boolean;
  viewGizmoStyle: ViewGizmoStyle;
}

export function useViewportConfig(): ViewportConfigState {
  const app = useEditorApp();
  const [config, setConfig] = useState<ViewportConfigState>(() => ({
    shadingMode: app.getShadingMode(),
    layout: app.getViewportLayout(),
    pipCameraNodeId: app.getPipCameraNodeId(),
    showGrid: app.getShowGrid(),
    showAxis: app.getShowAxis(),
    showViewCube: app.getShowViewCube(),
    viewGizmoStyle: app.getViewGizmoStyle(),
  }));

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.VIEWPORT_CONFIG_CHANGED, (payload) => {
      setConfig(payload);
    });
  }, [app]);

  return config;
}

export interface ShaderCompileStatus {
  ok: boolean;
  error: string | null;
  diagnostics: WgslDiagnostic[];
}

export function useShaderCompileStatus(
  targetId: string | null
): ShaderCompileStatus | null {
  const app = useEditorApp();
  const [status, setStatus] = useState<ShaderCompileStatus | null>(null);

  useEffect(() => {
    setStatus(null);
    if (!targetId) return;
    return app.eventBus.on(EDITOR_EVENT.SHADER_COMPILED, (payload) => {
      if (payload.targetId === targetId) {
        setStatus({
          ok: payload.ok,
          error: payload.error,
          diagnostics: payload.diagnostics ?? [],
        });
      }
    });
  }, [app, targetId]);

  return status;
}

export function useTimelineRevision(): number {
  const app = useEditorApp();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    return app.eventBus.on(EDITOR_EVENT.TIMELINE_CHANGED, () => {
      setRevision((prev) => prev + 1);
    });
  }, [app]);

  return revision;
}

export function useTimelinePlayback(): { isPlaying: boolean; currentTime: number } {
  const app = useEditorApp();
  const [state, setState] = useState(() => ({
    isPlaying: app.timeline.isPlaying,
    currentTime: app.timeline.currentTime,
  }));

  useEffect(() => {
    setState({
      isPlaying: app.timeline.isPlaying,
      currentTime: app.timeline.currentTime,
    });
    return app.eventBus.on(EDITOR_EVENT.TIMELINE_PLAYBACK_CHANGED, (payload) => {
      setState(payload);
    });
  }, [app]);

  return state;
}
