import type { GizmoMode, TransformSpace } from '../core/EditorEventBus';
import { GIZMO_MODE, TRANSFORM_SPACE } from '../core/EditorState';
import {
  SHADING_MODE,
  VIEW_GIZMO_STYLE,
  VIEWPORT_LAYOUT,
  type ShadingMode,
  type ViewGizmoStyle,
  type ViewportLayout,
} from '../core/RenderDiagnosticsTypes';

const VIEWPORT_PREFS_STORAGE_KEY = 'redgpu-editor-viewport-prefs';

export interface ViewportCameraPoseSnapshot {
  centerX: number;
  centerY: number;
  centerZ: number;
  pan: number;
  tilt: number;
  distance: number;
}

export interface ViewportPrefsSnapshot {
  shadingMode: ShadingMode;
  showGrid: boolean;
  showAxis: boolean;
  showViewCube: boolean;
  viewGizmoStyle: ViewGizmoStyle;
  gizmoMode: GizmoMode;
  transformSpace: TransformSpace;
  snapEnabled: boolean;
  viewportLayout: ViewportLayout;
  cameraPose?: ViewportCameraPoseSnapshot;
}

export const DEFAULT_VIEWPORT_PREFS: ViewportPrefsSnapshot = Object.freeze({
  shadingMode: SHADING_MODE.LIT,
  showGrid: true,
  showAxis: true,
  showViewCube: true,
  viewGizmoStyle: VIEW_GIZMO_STYLE.AXIS,
  gizmoMode: GIZMO_MODE.TRANSLATE,
  transformSpace: TRANSFORM_SPACE.WORLD,
  snapEnabled: false,
  viewportLayout: VIEWPORT_LAYOUT.SINGLE,
});

const VALID_SHADING_MODES = new Set<string>(Object.values(SHADING_MODE));
const VALID_GIZMO_MODES = new Set<string>(Object.values(GIZMO_MODE));
const VALID_TRANSFORM_SPACES = new Set<string>(Object.values(TRANSFORM_SPACE));
const VALID_VIEWPORT_LAYOUTS = new Set<string>(Object.values(VIEWPORT_LAYOUT));
const VALID_VIEW_GIZMO_STYLES = new Set<string>(Object.values(VIEW_GIZMO_STYLE));

const MIN_CAMERA_TILT_DEG = -89.9;
const MAX_CAMERA_TILT_DEG = 89.9;
const MIN_CAMERA_DISTANCE = 0.1;
const MAX_CAMERA_DISTANCE = 2000;

export function normalizeCameraPose(raw: unknown): ViewportCameraPoseSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const centerX = obj.centerX;
  const centerY = obj.centerY;
  const centerZ = obj.centerZ;
  const pan = obj.pan;
  const tilt = obj.tilt;
  const distance = obj.distance;
  if (
    typeof centerX !== 'number' ||
    !Number.isFinite(centerX) ||
    typeof centerY !== 'number' ||
    !Number.isFinite(centerY) ||
    typeof centerZ !== 'number' ||
    !Number.isFinite(centerZ) ||
    typeof pan !== 'number' ||
    !Number.isFinite(pan) ||
    typeof tilt !== 'number' ||
    !Number.isFinite(tilt) ||
    typeof distance !== 'number' ||
    !Number.isFinite(distance)
  ) {
    return undefined;
  }
  return {
    centerX,
    centerY,
    centerZ,
    pan,
    tilt: Math.max(MIN_CAMERA_TILT_DEG, Math.min(MAX_CAMERA_TILT_DEG, tilt)),
    distance: Math.max(MIN_CAMERA_DISTANCE, Math.min(MAX_CAMERA_DISTANCE, distance)),
  };
}

export function normalizeViewportPrefs(raw: unknown): ViewportPrefsSnapshot {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_VIEWPORT_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const cameraPose = normalizeCameraPose(obj.cameraPose);
  return {
    shadingMode:
      typeof obj.shadingMode === 'string' && VALID_SHADING_MODES.has(obj.shadingMode)
        ? (obj.shadingMode as ShadingMode)
        : DEFAULT_VIEWPORT_PREFS.shadingMode,
    showGrid: typeof obj.showGrid === 'boolean' ? obj.showGrid : DEFAULT_VIEWPORT_PREFS.showGrid,
    showAxis: typeof obj.showAxis === 'boolean' ? obj.showAxis : DEFAULT_VIEWPORT_PREFS.showAxis,
    showViewCube:
      typeof obj.showViewCube === 'boolean'
        ? obj.showViewCube
        : DEFAULT_VIEWPORT_PREFS.showViewCube,
    viewGizmoStyle:
      typeof obj.viewGizmoStyle === 'string' && VALID_VIEW_GIZMO_STYLES.has(obj.viewGizmoStyle)
        ? (obj.viewGizmoStyle as ViewGizmoStyle)
        : DEFAULT_VIEWPORT_PREFS.viewGizmoStyle,
    gizmoMode:
      typeof obj.gizmoMode === 'string' && VALID_GIZMO_MODES.has(obj.gizmoMode)
        ? (obj.gizmoMode as GizmoMode)
        : DEFAULT_VIEWPORT_PREFS.gizmoMode,
    transformSpace:
      typeof obj.transformSpace === 'string' && VALID_TRANSFORM_SPACES.has(obj.transformSpace)
        ? (obj.transformSpace as TransformSpace)
        : DEFAULT_VIEWPORT_PREFS.transformSpace,
    snapEnabled:
      typeof obj.snapEnabled === 'boolean' ? obj.snapEnabled : DEFAULT_VIEWPORT_PREFS.snapEnabled,
    viewportLayout:
      typeof obj.viewportLayout === 'string' && VALID_VIEWPORT_LAYOUTS.has(obj.viewportLayout)
        ? (obj.viewportLayout as ViewportLayout)
        : DEFAULT_VIEWPORT_PREFS.viewportLayout,
    ...(cameraPose ? { cameraPose } : {}),
  };
}

export function loadViewportPrefs(): ViewportPrefsSnapshot {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_VIEWPORT_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(VIEWPORT_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VIEWPORT_PREFS };
    return normalizeViewportPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_VIEWPORT_PREFS };
  }
}

export function saveViewportPrefs(prefs: ViewportPrefsSnapshot): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      VIEWPORT_PREFS_STORAGE_KEY,
      JSON.stringify(normalizeViewportPrefs(prefs))
    );
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}
