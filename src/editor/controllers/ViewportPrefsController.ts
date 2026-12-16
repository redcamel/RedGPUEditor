import {
  EDITOR_EVENT,
  type EditorEventBus,
  type Unsubscribe,
} from '../core/EditorEventBus';
import type { EditorState } from '../core/EditorState';
import {
  loadViewportPrefs,
  saveViewportPrefs,
  type ViewportPrefsSnapshot,
} from '../serialization/ViewportPrefsStore';
import type { ViewportBridge } from '../viewport/ViewportBridge';

export interface ViewportPrefsControllerDeps {
  eventBus: EditorEventBus;
  state: EditorState;
  viewport: ViewportBridge;
  refreshMaterialThumbnails: () => void;
}

export class ViewportPrefsController {
  #deps: ViewportPrefsControllerDeps;
  #prefs: ViewportPrefsSnapshot;
  #applying: boolean = false;

  constructor(deps: ViewportPrefsControllerDeps) {
    this.#deps = deps;
    this.#prefs = loadViewportPrefs();
  }

  loadAndApplyInitialPrefs(): void {
    const { state } = this.#deps;
    state.setGizmoMode(this.#prefs.gizmoMode);
    state.setTransformSpace(this.#prefs.transformSpace);
    state.setSnapEnabled(this.#prefs.snapEnabled);
    this.applySavedPrefs(true);
  }

  applySavedPrefs(includeCameraPose: boolean = false): void {
    this.#applying = true;
    try {
      const prefs = this.#prefs;
      const { viewport } = this.#deps;
      viewport.setShowGrid(prefs.showGrid);
      viewport.setShowAxis(prefs.showAxis);
      viewport.setShowViewCube(prefs.showViewCube);
      viewport.setViewGizmoStyle(prefs.viewGizmoStyle);
      viewport.setShadingMode(prefs.shadingMode);
      viewport.setViewportLayout(prefs.viewportLayout);
      if (includeCameraPose && prefs.cameraPose) {
        viewport.setCameraPose(prefs.cameraPose);
      }
    } finally {
      this.#applying = false;
    }
  }

  bind(): Unsubscribe {
    const { eventBus, viewport, refreshMaterialThumbnails } = this.#deps;

    let envThumbTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleEnvThumbRefresh = () => {
      if (envThumbTimer !== null) {
        clearTimeout(envThumbTimer);
      }
      envThumbTimer = setTimeout(() => {
        envThumbTimer = null;
        refreshMaterialThumbnails();
      }, 150);
    };

    let cameraPoseTimer: ReturnType<typeof setTimeout> | null = null;
    let cameraPoseDirty = false;
    const flushCameraPose = () => {
      if (cameraPoseTimer !== null) {
        clearTimeout(cameraPoseTimer);
        cameraPoseTimer = null;
      }
      if (!cameraPoseDirty) return;
      cameraPoseDirty = false;
      this.#persist();
    };
    const scheduleCameraPosePersist = () => {
      cameraPoseDirty = true;
      if (cameraPoseTimer !== null) {
        clearTimeout(cameraPoseTimer);
      }
      cameraPoseTimer = setTimeout(() => {
        cameraPoseTimer = null;
        if (!cameraPoseDirty) return;
        cameraPoseDirty = false;
        this.#persist();
      }, 300);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', flushCameraPose);
    }

    const unsubscribers: Unsubscribe[] = [
      () => {
        if (envThumbTimer !== null) {
          clearTimeout(envThumbTimer);
          envThumbTimer = null;
        }
        if (typeof window !== 'undefined') {
          window.removeEventListener('pagehide', flushCameraPose);
        }
        flushCameraPose();
      },
      viewport.onCameraPoseChange((cx, cy, cz, pan, tilt, distance) => {
        const target = this.#prefs.cameraPose;
        if (target) {
          target.centerX = cx;
          target.centerY = cy;
          target.centerZ = cz;
          target.pan = pan;
          target.tilt = tilt;
          target.distance = distance;
        } else {
          this.#prefs.cameraPose = {
            centerX: cx,
            centerY: cy,
            centerZ: cz,
            pan,
            tilt,
            distance,
          };
        }
        scheduleCameraPosePersist();
      }),
      eventBus.on(EDITOR_EVENT.SCENE_CHANGED, ({ sceneId }) => {
        if (sceneId === 'editor-scene-1' && viewport.isReady) {
          this.applySavedPrefs();
        }
        if (viewport.isReady) {
          refreshMaterialThumbnails();
        }
      }),
      eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, ({ property }) => {
        if (property === 'environment' || property === 'environmentAsset') {
          scheduleEnvThumbRefresh();
        }
      }),
      eventBus.on(EDITOR_EVENT.GIZMO_MODE_CHANGED, ({ mode }) => {
        this.#prefs.gizmoMode = mode;
        this.#persist();
      }),
      eventBus.on(EDITOR_EVENT.TRANSFORM_SPACE_CHANGED, ({ space }) => {
        this.#prefs.transformSpace = space;
        this.#persist();
      }),
      eventBus.on(EDITOR_EVENT.SNAP_CHANGED, ({ enabled }) => {
        this.#prefs.snapEnabled = enabled;
        this.#persist();
      }),
      eventBus.on(EDITOR_EVENT.VIEWPORT_CONFIG_CHANGED, (cfg) => {
        this.#prefs.shadingMode = cfg.shadingMode;
        this.#prefs.showGrid = cfg.showGrid;
        this.#prefs.showAxis = cfg.showAxis;
        this.#prefs.showViewCube = cfg.showViewCube;
        this.#prefs.viewGizmoStyle = cfg.viewGizmoStyle;
        this.#prefs.viewportLayout = cfg.layout;
        this.#persist();
      }),
    ];

    return () => {
      for (let i = 0; i < unsubscribers.length; i += 1) {
        unsubscribers[i]();
      }
      unsubscribers.length = 0;
    };
  }

  #persist(): void {
    if (this.#applying) return;
    saveViewportPrefs(this.#prefs);
  }
}
