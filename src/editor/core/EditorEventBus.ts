import type {
  PerformanceMetricsSnapshot,
  ShadingMode,
  ViewGizmoStyle,
  ViewportLayout,
} from './RenderDiagnosticsTypes';
import type { WgslDiagnostic } from './ShaderTypes';

export const EDITOR_EVENT = Object.freeze({
  SELECTION_CHANGED: 'selectionChanged',
  ASSET_SELECTION_CHANGED: 'assetSelectionChanged',
  HIERARCHY_CHANGED: 'hierarchyChanged',
  PROPERTY_CHANGED: 'propertyChanged',
  HISTORY_CHANGED: 'historyChanged',
  GIZMO_MODE_CHANGED: 'gizmoModeChanged',
  TRANSFORM_SPACE_CHANGED: 'transformSpaceChanged',
  SNAP_CHANGED: 'snapChanged',
  SHADER_COMPILED: 'shaderCompiled',
  SHADER_EDITOR_OPEN_REQUESTED: 'shaderEditorOpenRequested',
  SCENE_CHANGED: 'sceneChanged',
  SCENE_NAME_CHANGED: 'sceneNameChanged',
  RENAME_REQUESTED: 'renameRequested',
  PANEL_FOCUS_REQUESTED: 'panelFocusRequested',
  LAYOUT_PRESET_REQUESTED: 'layoutPresetRequested',
  AUTOSAVE_CHANGED: 'autosaveChanged',
  DIRTY_CHANGED: 'dirtyChanged',
  LOCAL_FILE_CHANGED: 'localFileChanged',
  LOCAL_FILE_ACTION_REQUESTED: 'localFileActionRequested',
  SCENE_FILE_DROP_REQUESTED: 'sceneFileDropRequested',
  SHORTCUTS_DIALOG_REQUESTED: 'shortcutsDialogRequested',
  ABOUT_DIALOG_REQUESTED: 'aboutDialogRequested',
  DETECTOR_DIALOG_REQUESTED: 'detectorDialogRequested',
  TIMELINE_CHANGED: 'timelineChanged',
  TIMELINE_PLAYBACK_CHANGED: 'timelinePlaybackChanged',
  ASSETS_CHANGED: 'assetsChanged',
  PERFORMANCE_UPDATED: 'performanceUpdated',
  VIEWPORT_CONFIG_CHANGED: 'viewportConfigChanged',
  NOTIFICATION: 'notification',
  TASKS_CHANGED: 'tasksChanged',
} as const);

export type EditorEventName = (typeof EDITOR_EVENT)[keyof typeof EDITOR_EVENT];

export type GizmoMode = 'select' | 'translate' | 'rotate' | 'scale';
export type TransformSpace = 'world' | 'local';
export type LocalFileAction = 'open' | 'save' | 'saveAs' | 'publish' | 'preview';
export type EditorNotificationLevel = 'info' | 'success' | 'warn' | 'error';

export interface EditorNotificationPayload {
  level: EditorNotificationLevel;
  message: string;
  source?: string;
  durationMs?: number;
}

export type EditorTaskCategory = 'asset' | 'scene' | 'environment' | 'general';

export interface EditorTaskSnapshot {
  id: string;
  category: EditorTaskCategory;
  label: string;
  detail?: string;
  completed: number;
  total: number | null;
  startedAt: number;
}

export interface EditorEventMap {
  selectionChanged: { selectedIds: string[] };
  assetSelectionChanged: { selectedAssetId: string | null };
  hierarchyChanged: {
    reason: 'add' | 'remove' | 'reparent' | 'reorder' | 'rename' | 'reset';
    targetId?: string;
  };
  propertyChanged: { targetId: string; property: string; source?: string };
  historyChanged: { canUndo: boolean; canRedo: boolean; undoCount: number; redoCount: number };
  gizmoModeChanged: { mode: GizmoMode };
  transformSpaceChanged: { space: TransformSpace };
  snapChanged: { enabled: boolean };
  shaderCompiled: {
    targetId: string;
    ok: boolean;
    error: string | null;
    diagnostics?: WgslDiagnostic[];
  };
  shaderEditorOpenRequested: { assetId: string | null; nodeId: string | null };
  sceneChanged: { sceneId: string };
  sceneNameChanged: { sceneName: string };
  renameRequested: { targetId: string };
  panelFocusRequested: { panelId: string };
  layoutPresetRequested: { presetId: string; openViewId?: string };
  autosaveChanged: { savedAt: number | null };
  dirtyChanged: { isDirty: boolean };
  localFileChanged: { fileName: string | null; hasHandle: boolean };
  localFileActionRequested: { action: LocalFileAction };
  sceneFileDropRequested: { file: File; handle?: unknown | null };
  shortcutsDialogRequested: Record<string, never>;
  aboutDialogRequested: Record<string, never>;
  detectorDialogRequested: Record<string, never>;
  timelineChanged: { activeClipId: string };
  timelinePlaybackChanged: { isPlaying: boolean; currentTime: number };
  assetsChanged: { reason: 'import' | 'purge' | 'update' | 'reset'; assetId?: string };
  performanceUpdated: PerformanceMetricsSnapshot;
  viewportConfigChanged: {
    layout: ViewportLayout;
    shadingMode: ShadingMode;
    pipCameraNodeId: string | null;
    showGrid: boolean;
    showAxis: boolean;
    showViewCube: boolean;
    viewGizmoStyle: ViewGizmoStyle;
  };
  notification: EditorNotificationPayload;
  tasksChanged: { tasks: EditorTaskSnapshot[] };
}

export type EditorEventListener<K extends EditorEventName> = (payload: EditorEventMap[K]) => void;
export type Unsubscribe = () => void;

export class EditorEventBus {
  #listeners: Map<EditorEventName, Set<EditorEventListener<EditorEventName>>> = new Map();

  on<K extends EditorEventName>(event: K, listener: EditorEventListener<K>): Unsubscribe {
    let bucket = this.#listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.#listeners.set(event, bucket);
    }

    const wrapped = listener as EditorEventListener<EditorEventName>;
    bucket.add(wrapped);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const currentBucket = this.#listeners.get(event);
      if (!currentBucket) return;
      currentBucket.delete(wrapped);
      if (currentBucket.size === 0) {
        this.#listeners.delete(event);
      }
    };
  }

  emit<K extends EditorEventName>(event: K, payload: EditorEventMap[K]): void {
    const bucket = this.#listeners.get(event);
    if (!bucket || bucket.size === 0) return;

    const snapshot = Array.from(bucket);
    for (let i = 0; i < snapshot.length; i += 1) {
      const listener = snapshot[i];
      if (bucket.has(listener)) {
        listener(payload);
      }
    }
  }

  getListenerCount(event?: EditorEventName): number {
    if (event) {
      return this.#listeners.get(event)?.size ?? 0;
    }
    let total = 0;
    for (const bucket of this.#listeners.values()) {
      total += bucket.size;
    }
    return total;
  }

  clear(): void {
    this.#listeners.clear();
  }
}
