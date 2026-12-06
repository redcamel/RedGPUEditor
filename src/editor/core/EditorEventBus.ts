import type {
  PerformanceMetricsSnapshot,
  ShadingMode,
  ViewportLayout,
} from './RenderDiagnosticsTypes';
import type { PlaybackState } from './RuntimeSimulationTypes';

export const EDITOR_EVENT = Object.freeze({
  SELECTION_CHANGED: 'selectionChanged',
  ASSET_SELECTION_CHANGED: 'assetSelectionChanged',
  HIERARCHY_CHANGED: 'hierarchyChanged',
  PROPERTY_CHANGED: 'propertyChanged',
  HISTORY_CHANGED: 'historyChanged',
  GIZMO_MODE_CHANGED: 'gizmoModeChanged',
  TRANSFORM_SPACE_CHANGED: 'transformSpaceChanged',
  SNAP_CHANGED: 'snapChanged',
  PLAYBACK_CHANGED: 'playbackChanged',
  SHADER_COMPILED: 'shaderCompiled',
  SCENE_CHANGED: 'sceneChanged',
  RENAME_REQUESTED: 'renameRequested',
  PANEL_FOCUS_REQUESTED: 'panelFocusRequested',
  AUTOSAVE_CHANGED: 'autosaveChanged',
  ASSETS_CHANGED: 'assetsChanged',
  CONSOLE_CHANGED: 'consoleChanged',
  PERFORMANCE_UPDATED: 'performanceUpdated',
  VIEWPORT_CONFIG_CHANGED: 'viewportConfigChanged',
} as const);

export type EditorEventName = (typeof EDITOR_EVENT)[keyof typeof EDITOR_EVENT];

export type GizmoMode = 'select' | 'translate' | 'rotate' | 'scale';
export type TransformSpace = 'world' | 'local';

export interface EditorEventMap {
  selectionChanged: { selectedIds: string[] };
  assetSelectionChanged: { selectedAssetId: string | null };
  hierarchyChanged: { reason: 'add' | 'remove' | 'reparent' | 'rename' | 'reset'; targetId?: string };
  propertyChanged: { targetId: string; property: string; source?: string };
  historyChanged: { canUndo: boolean; canRedo: boolean; undoCount: number; redoCount: number };
  gizmoModeChanged: { mode: GizmoMode };
  transformSpaceChanged: { space: TransformSpace };
  snapChanged: { enabled: boolean };
  playbackChanged: { state: PlaybackState; elapsedSec: number };
  shaderCompiled: { targetId: string; ok: boolean; error: string | null };
  sceneChanged: { sceneId: string };
  renameRequested: { targetId: string };
  panelFocusRequested: { panelId: string };
  autosaveChanged: { savedAt: number | null };
  assetsChanged: { reason: 'import' | 'purge' | 'update' | 'reset'; assetId?: string };
  consoleChanged: { count: number; errorCount: number };
  performanceUpdated: PerformanceMetricsSnapshot;
  viewportConfigChanged: {
    layout: ViewportLayout;
    shadingMode: ShadingMode;
    pipCameraNodeId: string | null;
    showGrid: boolean;
    showAxis: boolean;
    showViewCube: boolean;
  };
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
