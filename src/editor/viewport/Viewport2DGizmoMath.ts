import { isEditorInternal } from '../core/EditorInternalTag';

export const GIZMO_2D_HANDLE = Object.freeze({
  NONE: 'none',
  BODY: 'body',
  ROTATE: 'rotate',
  NW: 'nw',
  N: 'n',
  NE: 'ne',
  E: 'e',
  SE: 'se',
  S: 's',
  SW: 'sw',
  W: 'w',
} as const);

export type Gizmo2DHandle = (typeof GIZMO_2D_HANDLE)[keyof typeof GIZMO_2D_HANDLE];

export const HANDLE_KEYS: Gizmo2DHandle[] = [
  GIZMO_2D_HANDLE.NW,
  GIZMO_2D_HANDLE.N,
  GIZMO_2D_HANDLE.NE,
  GIZMO_2D_HANDLE.E,
  GIZMO_2D_HANDLE.SE,
  GIZMO_2D_HANDLE.S,
  GIZMO_2D_HANDLE.SW,
  GIZMO_2D_HANDLE.W,
];

export const HANDLE_SIGNS_X = new Float32Array([-1, 0, 1, 1, 1, 0, -1, -1]);
export const HANDLE_SIGNS_Y = new Float32Array([-1, -1, -1, 0, 1, 1, 1, 0]);

const RESIZE_CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];

const ROTATE_CURSOR_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">` +
    `<path d="M18.5 12a6.5 6.5 0 1 1-2.05-4.74" fill="none" stroke="#0b0f17" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M16.8 4.2v3.6h-3.6" fill="none" stroke="#0b0f17" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M18.5 12a6.5 6.5 0 1 1-2.05-4.74" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>` +
    `<path d="M16.8 4.2v3.6h-3.6" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `</svg>`
);

export const ROTATE_2D_CURSOR = `url("data:image/svg+xml,${ROTATE_CURSOR_SVG}") 12 12, grab`;

export interface ScreenBoundsNodeLike {
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  scaleX?: number;
  scaleY?: number;
  modelMatrix?: Float32Array | number[];
  children?: object[];
}

export interface Resize2DResult {
  width: number;
  height: number;
  shiftWorldX: number;
  shiftWorldY: number;
}

/**
 * Computes the combined screen-space AABB [minX, minY, maxX, maxY] across
 * all target 2D nodes and their non-internal visual descendants (Zero-GC).
 */
export function computeTargetsScreenBounds2D(
  targets: Array<{ node: object }>,
  stack: object[],
  out: Float32Array
): boolean {
  stack.length = 0;
  for (let i = 0; i < targets.length; i += 1) {
    stack.push(targets[i].node);
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || isEditorInternal(current)) continue;
    const candidate = current as ScreenBoundsNodeLike;

    if (typeof candidate.width === 'number' && typeof candidate.height === 'number') {
      const halfW = Math.max(1, candidate.width) * 0.5;
      const halfH = Math.max(1, candidate.height) * 0.5;
      const m = candidate.modelMatrix;
      let tx = typeof candidate.x === 'number' ? candidate.x : 0;
      let ty = typeof candidate.y === 'number' ? candidate.y : 0;
      let ex = halfW * Math.max(0.05, Math.abs(candidate.scaleX ?? 1));
      let ey = halfH * Math.max(0.05, Math.abs(candidate.scaleY ?? 1));
      if (m && m.length >= 16) {
        tx = m[12];
        ty = m[13];
        ex = Math.abs(m[0] * halfW) + Math.abs(m[4] * halfH);
        ey = Math.abs(m[1] * halfW) + Math.abs(m[5] * halfH);
      }
      if (tx - ex < minX) minX = tx - ex;
      if (ty - ey < minY) minY = ty - ey;
      if (tx + ex > maxX) maxX = tx + ex;
      if (ty + ey > maxY) maxY = ty + ey;
      found = true;
    }

    if (Array.isArray(candidate.children) && candidate.children.length > 0) {
      for (let i = 0; i < candidate.children.length; i += 1) {
        stack.push(candidate.children[i]);
      }
    }
  }

  stack.length = 0;
  if (!found) return false;
  out[0] = minX;
  out[1] = minY;
  out[2] = maxX;
  out[3] = maxY;
  return true;
}

/**
 * Hit-tests a CSS viewport point against a rotated 2D gizmo frame (Zero-GC).
 */
export function hitTestGizmo2D(
  cssX: number,
  cssY: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  rotRad: number,
  handleHitRadius: number,
  rotateOffsetY: number
): Gizmo2DHandle {
  const dx = cssX - cx;
  const dy = cssY - cy;
  const cos = Math.cos(-rotRad);
  const sin = Math.sin(-rotRad);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;

  // 1. Rotate knob
  if (Math.hypot(lx, ly - (-hh - rotateOffsetY)) <= handleHitRadius) {
    return GIZMO_2D_HANDLE.ROTATE;
  }

  // 2. 8 resize handles
  for (let i = 0; i < 8; i += 1) {
    const hx = HANDLE_SIGNS_X[i] * hw;
    const hy = HANDLE_SIGNS_Y[i] * hh;
    if (Math.hypot(lx - hx, ly - hy) <= handleHitRadius) {
      return HANDLE_KEYS[i];
    }
  }

  // 3. Body interior
  if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
    return GIZMO_2D_HANDLE.BODY;
  }
  return GIZMO_2D_HANDLE.NONE;
}

/**
 * Computes new width/height and world-space center shift for 8-handle 2D resize.
 * - Default (altKey = false): Opposite edge/corner stays pinned in place.
 * - Symmetric (altKey = true): Center stays pinned; both sides expand equally.
 * - Corner aspect lock (shiftKey = true on NW/NE/SE/SW): Preserves startW / startH ratio.
 * Writes [nextW, nextH, shiftWorldX, shiftWorldY] into `out` (Float32Array(4), Zero-GC).
 */
export function computeHandleResize2D(
  handleIndex: number,
  dx: number,
  dy: number,
  rotRad: number,
  startW: number,
  startH: number,
  minSize: number,
  shiftKey: boolean,
  altKey: boolean,
  out: Float32Array
): void {
  const sx = HANDLE_SIGNS_X[handleIndex];
  const sy = HANDLE_SIGNS_Y[handleIndex];
  const cos = Math.cos(-rotRad);
  const sin = Math.sin(-rotRad);
  const localDx = dx * cos - dy * sin;
  const localDy = dx * sin + dy * cos;

  const mult = altKey ? 2 : 1;
  let nextW = sx !== 0 ? Math.max(minSize, startW + sx * localDx * mult) : startW;
  let nextH = sy !== 0 ? Math.max(minSize, startH + sy * localDy * mult) : startH;

  // Aspect-ratio lock on corner handles when Shift is held
  if (shiftKey && sx !== 0 && sy !== 0 && startW > 0 && startH > 0) {
    const ratioW = nextW / startW;
    const ratioH = nextH / startH;
    const dominant = Math.abs(ratioW - 1) >= Math.abs(ratioH - 1) ? ratioW : ratioH;
    const safeMinScale = Math.max(minSize / startW, minSize / startH);
    const clampedRatio = Math.max(safeMinScale, dominant);
    nextW = startW * clampedRatio;
    nextH = startH * clampedRatio;
  }

  let shiftWorldX = 0;
  let shiftWorldY = 0;
  if (!altKey) {
    const dW = nextW - startW;
    const dH = nextH - startH;
    const localShiftX = sx * dW * 0.5;
    const localShiftY = sy * dH * 0.5;
    const cosFwd = Math.cos(rotRad);
    const sinFwd = Math.sin(rotRad);
    shiftWorldX = localShiftX * cosFwd - localShiftY * sinFwd;
    shiftWorldY = localShiftX * sinFwd + localShiftY * cosFwd;
  }

  out[0] = nextW;
  out[1] = nextH;
  out[2] = shiftWorldX;
  out[3] = shiftWorldY;
}

/**
 * Resolves the appropriate CSS cursor for a 2D gizmo handle, accounting for node rotation.
 */
export function resolveGizmo2DCursor(
  handle: Gizmo2DHandle,
  rotDeg: number,
  isDragging: boolean
): string {
  if (handle === GIZMO_2D_HANDLE.NONE) return '';
  if (handle === GIZMO_2D_HANDLE.BODY) return isDragging ? 'grabbing' : 'move';
  if (handle === GIZMO_2D_HANDLE.ROTATE) return ROTATE_2D_CURSOR;

  const idx = HANDLE_KEYS.indexOf(handle);
  if (idx < 0) return '';
  const baseDeg = Math.atan2(HANDLE_SIGNS_Y[idx], HANDLE_SIGNS_X[idx]) * (180 / Math.PI);
  const totalDeg = (((baseDeg + rotDeg) % 180) + 180) % 180;
  const sector = Math.round(totalDeg / 45) % 4;
  return RESIZE_CURSORS[sector];
}
