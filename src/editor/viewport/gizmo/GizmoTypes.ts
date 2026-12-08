export const GIZMO_AXIS = Object.freeze({
  NONE: 'none',
  X: 'x',
  Y: 'y',
  Z: 'z',
  XY: 'xy',
  YZ: 'yz',
  XZ: 'xz',
  XYZ: 'xyz',
} as const);

export type GizmoAxis = (typeof GIZMO_AXIS)[keyof typeof GIZMO_AXIS];

export const GIZMO_AXIS_MASK = Object.freeze({
  NONE: 0,
  X: 1,
  Y: 2,
  Z: 4,
  ALL: 7,
} as const);

export interface GizmoSnapConfig {
  enabled: boolean;
  translateStep: number;
  rotateStepDeg: number;
  scaleStep: number;
}

export const GIZMO_SNAP_DEFAULTS = Object.freeze({
  enabled: false,
  translateStep: 0.5,
  rotateStepDeg: 15,
  scaleStep: 0.1,
} as const);

export const GIZMO_COLORS = Object.freeze({
  X: '#ef4444',
  Y: '#22c55e',
  Z: '#3b82f6',
  XYZ: '#e6eaf2',
  HOVER: '#facc15',
} as const);
