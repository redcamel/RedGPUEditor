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

const ASSETS_REASON_PRIORITY: Record<EditorEventMap['assetsChanged']['reason'], number> = {
  update: 1,
  purge: 2,
  import: 3,
  reset: 4,
};

const COALESCED_SINGLE_EVENTS = new Set<EditorEventName>([
  EDITOR_EVENT.HIERARCHY_CHANGED,
  EDITOR_EVENT.ASSETS_CHANGED,
  EDITOR_EVENT.SELECTION_CHANGED,
  EDITOR_EVENT.HISTORY_CHANGED,
  EDITOR_EVENT.DIRTY_CHANGED,
]);

const BATCH_FLUSH_ORDER: EditorEventName[] = [
  EDITOR_EVENT.HIERARCHY_CHANGED,
  EDITOR_EVENT.ASSETS_CHANGED,
  EDITOR_EVENT.SELECTION_CHANGED,
  EDITOR_EVENT.HISTORY_CHANGED,
  EDITOR_EVENT.DIRTY_CHANGED,
];

export class EditorEventBus {
  #listeners: Map<EditorEventName, Set<EditorEventListener<EditorEventName>>> = new Map();
  #batchDepth: number = 0;
  #batchedSingle: Map<EditorEventName, EditorEventMap[EditorEventName]> = new Map();
  #batchedProperties: Map<string, EditorEventMap['propertyChanged']> = new Map();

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

  beginBatch(): void {
    this.#batchDepth += 1;
  }

  endBatch(): void {
    if (this.#batchDepth <= 0) return;
    this.#batchDepth -= 1;
    if (this.#batchDepth > 0) return;
    this.#flushBatched();
  }

  emit<K extends EditorEventName>(event: K, payload: EditorEventMap[K]): void {
    if (this.#batchDepth > 0) {
      if (event === EDITOR_EVENT.PROPERTY_CHANGED) {
        const propPayload = payload as EditorEventMap['propertyChanged'];
        this.#batchedProperties.set(`${propPayload.targetId}\0${propPayload.property}`, propPayload);
        return;
      }
      if (COALESCED_SINGLE_EVENTS.has(event)) {
        if (event === EDITOR_EVENT.ASSETS_CHANGED) {
          const prev = this.#batchedSingle.get(event) as EditorEventMap['assetsChanged'] | undefined;
          const next = payload as EditorEventMap['assetsChanged'];
          if (
            prev &&
            ASSETS_REASON_PRIORITY[prev.reason] > ASSETS_REASON_PRIORITY[next.reason]
          ) {
            return;
          }
        }
        this.#batchedSingle.set(event, payload);
        return;
      }
    }

    this.#dispatch(event, payload);
  }

  #dispatch<K extends EditorEventName>(event: K, payload: EditorEventMap[K]): void {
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

  #flushBatched(): void {
    if (this.#batchedSingle.size === 0 && this.#batchedProperties.size === 0) return;

    const singleSnapshot = new Map(this.#batchedSingle);
    const propSnapshot = Array.from(this.#batchedProperties.values());
    this.#batchedSingle.clear();
    this.#batchedProperties.clear();

    // Flush HIERARCHY & ASSETS first
    for (let i = 0; i < 2; i += 1) {
      const ev = BATCH_FLUSH_ORDER[i];
      if (singleSnapshot.has(ev)) {
        this.#dispatch(ev, singleSnapshot.get(ev) as EditorEventMap[typeof ev]);
      }
    }

    // Flush deduplicated PROPERTY_CHANGED entries synchronously (single React commit + Auto-Key safe)
    for (let i = 0; i < propSnapshot.length; i += 1) {
      this.#dispatch(EDITOR_EVENT.PROPERTY_CHANGED, propSnapshot[i]);
    }

    // Flush SELECTION, HISTORY, DIRTY last
    for (let i = 2; i < BATCH_FLUSH_ORDER.length; i += 1) {
      const ev = BATCH_FLUSH_ORDER[i];
      if (singleSnapshot.has(ev)) {
        this.#dispatch(ev, singleSnapshot.get(ev) as EditorEventMap[typeof ev]);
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
    this.#batchDepth = 0;
    this.#batchedSingle.clear();
    this.#batchedProperties.clear();
  }
}
