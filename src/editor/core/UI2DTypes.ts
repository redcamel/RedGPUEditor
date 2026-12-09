import {
  TINT_BLEND_MODE_KEYS,
  normalizeHexColor,
  type TintBlendModeKey,
} from './LookDevTypes';
import {
  cloneTextField3DSnapshot,
  createDefaultTextField3DSnapshot,
  type TextField3DSnapshot,
} from './RuntimeSimulationTypes';

export const UI_ANCHOR_2D = Object.freeze({
  TOP_LEFT: 'topLeft',
  TOP_CENTER: 'topCenter',
  TOP_RIGHT: 'topRight',
  MIDDLE_LEFT: 'middleLeft',
  CENTER: 'center',
  MIDDLE_RIGHT: 'middleRight',
  BOTTOM_LEFT: 'bottomLeft',
  BOTTOM_CENTER: 'bottomCenter',
  BOTTOM_RIGHT: 'bottomRight',
} as const);

export type UIAnchor2D = (typeof UI_ANCHOR_2D)[keyof typeof UI_ANCHOR_2D];

export const BLEND_MODE_2D = Object.freeze({
  NORMAL: 'NORMAL',
  MULTIPLY: 'MULTIPLY',
  LIGHTEN: 'LIGHTEN',
  SCREEN: 'SCREEN',
  LINEAR_DODGE: 'LINEAR_DODGE',
  SUBTRACT: 'SUBTRACT',
  DIFFERENCE: 'DIFFERENCE',
  EXCLUSION: 'EXCLUSION',
} as const);

export type BlendMode2D = (typeof BLEND_MODE_2D)[keyof typeof BLEND_MODE_2D];

const VALID_ANCHORS = new Set<string>(Object.values(UI_ANCHOR_2D));
const VALID_BLEND_MODES_2D = new Set<string>(Object.values(BLEND_MODE_2D));
const VALID_TINT_BLEND_MODES = new Set<string>(TINT_BLEND_MODE_KEYS);

export interface UI2DTintSnapshot {
  useTint: boolean;
  tintHex: string;
  tintAlpha: number;
  tintBlendMode: TintBlendModeKey;
}

export const DEFAULT_UI2D_TINT: UI2DTintSnapshot = Object.freeze({
  useTint: false,
  tintHex: '#ff0000',
  tintAlpha: 1,
  tintBlendMode: 'MULTIPLY',
});

export function cloneUI2DTint(src?: Partial<UI2DTintSnapshot> | null): UI2DTintSnapshot {
  if (!src) {
    return { ...DEFAULT_UI2D_TINT };
  }
  return {
    useTint: src.useTint === undefined ? DEFAULT_UI2D_TINT.useTint : Boolean(src.useTint),
    tintHex: normalizeHexColor(src.tintHex ?? DEFAULT_UI2D_TINT.tintHex, DEFAULT_UI2D_TINT.tintHex),
    tintAlpha: clampFinite(src.tintAlpha, DEFAULT_UI2D_TINT.tintAlpha, 0, 1),
    tintBlendMode:
      typeof src.tintBlendMode === 'string' && VALID_TINT_BLEND_MODES.has(src.tintBlendMode)
        ? (src.tintBlendMode as TintBlendModeKey)
        : DEFAULT_UI2D_TINT.tintBlendMode,
  };
}

export function areUI2DTintEqual(a: UI2DTintSnapshot, b: UI2DTintSnapshot): boolean {
  return (
    a.useTint === b.useTint &&
    a.tintHex === b.tintHex &&
    a.tintAlpha === b.tintAlpha &&
    a.tintBlendMode === b.tintBlendMode
  );
}

export interface Transform2DSnapshot {
  anchor: UIAnchor2D;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  pivotX: number;
  pivotY: number;
}

export interface Sprite2DSnapshot extends UI2DTintSnapshot {
  width: number;
  height: number;
  colorHex: string;
  opacity: number;
  blendMode: BlendMode2D;
  textureAssetId: string | null;
}

export interface SpriteSheet2DSnapshot extends UI2DTintSnapshot {
  textureAssetId: string | null;
  segmentW: number;
  segmentH: number;
  startIndex: number;
  endIndex: number;
  loop: boolean;
  frameRate: number;
  opacity: number;
  blendMode: BlendMode2D;
}

export type TextField2DSnapshot = Omit<
  TextField3DSnapshot,
  'useBillboard' | 'usePixelSize' | 'worldSize'
> &
  UI2DTintSnapshot & {
    useSmoothing: boolean;
    blendMode: BlendMode2D;
  };

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  const n = finiteOr(value, fallback);
  return n < min ? min : n > max ? max : n;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  return Math.round(clampFinite(value, fallback, min, max));
}

function getAnchorOriginRatio(anchor: UIAnchor2D): [number, number] {
  if (anchor === UI_ANCHOR_2D.TOP_LEFT) return [0, 0];
  if (anchor === UI_ANCHOR_2D.TOP_CENTER) return [0.5, 0];
  if (anchor === UI_ANCHOR_2D.TOP_RIGHT) return [1, 0];
  if (anchor === UI_ANCHOR_2D.MIDDLE_LEFT) return [0, 0.5];
  if (anchor === UI_ANCHOR_2D.CENTER) return [0.5, 0.5];
  if (anchor === UI_ANCHOR_2D.MIDDLE_RIGHT) return [1, 0.5];
  if (anchor === UI_ANCHOR_2D.BOTTOM_LEFT) return [0, 1];
  if (anchor === UI_ANCHOR_2D.BOTTOM_CENTER) return [0.5, 1];
  return [1, 1];
}

/**
 * Resolves anchored 2D UI coordinates into RedGPU Camera2D CSS pixel space
 * (top-left origin (0, 0), +X right, +Y down). Zero-GC via caller-provided out buffer.
 */
export function resolveAnchoredPosition2D(
  transform: Transform2DSnapshot,
  viewportW: number,
  viewportH: number,
  out: Float32Array
): void {
  const safeW = Math.max(0, finiteOr(viewportW, 0));
  const safeH = Math.max(0, finiteOr(viewportH, 0));
  let rx = 0.5;
  let ry = 0.5;
  const a = transform.anchor;
  if (a === UI_ANCHOR_2D.TOP_LEFT) {
    rx = 0;
    ry = 0;
  } else if (a === UI_ANCHOR_2D.TOP_CENTER) {
    rx = 0.5;
    ry = 0;
  } else if (a === UI_ANCHOR_2D.TOP_RIGHT) {
    rx = 1;
    ry = 0;
  } else if (a === UI_ANCHOR_2D.MIDDLE_LEFT) {
    rx = 0;
    ry = 0.5;
  } else if (a === UI_ANCHOR_2D.CENTER) {
    rx = 0.5;
    ry = 0.5;
  } else if (a === UI_ANCHOR_2D.MIDDLE_RIGHT) {
    rx = 1;
    ry = 0.5;
  } else if (a === UI_ANCHOR_2D.BOTTOM_LEFT) {
    rx = 0;
    ry = 1;
  } else if (a === UI_ANCHOR_2D.BOTTOM_CENTER) {
    rx = 0.5;
    ry = 1;
  } else if (a === UI_ANCHOR_2D.BOTTOM_RIGHT) {
    rx = 1;
    ry = 1;
  }
  out[0] = safeW * rx + transform.offsetX;
  out[1] = safeH * ry + transform.offsetY;
}

/**
 * Changes anchor while preserving the element's current visual screen pixel position.
 */
export function convertAnchorPreservingPosition2D(
  transform: Transform2DSnapshot,
  nextAnchor: UIAnchor2D,
  viewportW: number,
  viewportH: number
): Transform2DSnapshot {
  const safeW = Math.max(0, finiteOr(viewportW, 0));
  const safeH = Math.max(0, finiteOr(viewportH, 0));
  const [prevRx, prevRy] = getAnchorOriginRatio(transform.anchor);
  const [nextRx, nextRy] = getAnchorOriginRatio(nextAnchor);
  const px = safeW * prevRx + transform.offsetX;
  const py = safeH * prevRy + transform.offsetY;
  return {
    ...transform,
    anchor: nextAnchor,
    offsetX: Math.round((px - safeW * nextRx) * 100) / 100,
    offsetY: Math.round((py - safeH * nextRy) * 100) / 100,
  };
}

export function createDefaultTransform2DSnapshot(): Transform2DSnapshot {
  return {
    anchor: UI_ANCHOR_2D.CENTER,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    pivotX: 0,
    pivotY: 0,
  };
}

export function cloneTransform2DSnapshot(
  src?: Partial<Transform2DSnapshot> | null
): Transform2DSnapshot {
  const def = createDefaultTransform2DSnapshot();
  if (!src) return def;
  return {
    anchor:
      typeof src.anchor === 'string' && VALID_ANCHORS.has(src.anchor)
        ? (src.anchor as UIAnchor2D)
        : def.anchor,
    offsetX: finiteOr(src.offsetX, def.offsetX),
    offsetY: finiteOr(src.offsetY, def.offsetY),
    rotation: finiteOr(src.rotation, def.rotation),
    scaleX: finiteOr(src.scaleX, def.scaleX),
    scaleY: finiteOr(src.scaleY, def.scaleY),
    pivotX: finiteOr(src.pivotX, def.pivotX),
    pivotY: finiteOr(src.pivotY, def.pivotY),
  };
}

export function createDefaultSprite2DSnapshot(): Sprite2DSnapshot {
  return {
    width: 160,
    height: 160,
    colorHex: '#3b82f6',
    opacity: 1,
    blendMode: BLEND_MODE_2D.NORMAL,
    textureAssetId: null,
    ...DEFAULT_UI2D_TINT,
  };
}

export function cloneSprite2DSnapshot(src?: Partial<Sprite2DSnapshot> | null): Sprite2DSnapshot {
  const def = createDefaultSprite2DSnapshot();
  if (!src) return def;
  return {
    width: clampFinite(src.width, def.width, 1, 8192),
    height: clampFinite(src.height, def.height, 1, 8192),
    colorHex: normalizeHexColor(src.colorHex ?? def.colorHex, def.colorHex),
    opacity: clampFinite(src.opacity, def.opacity, 0, 1),
    blendMode:
      typeof src.blendMode === 'string' && VALID_BLEND_MODES_2D.has(src.blendMode)
        ? (src.blendMode as BlendMode2D)
        : def.blendMode,
    textureAssetId:
      typeof src.textureAssetId === 'string' && src.textureAssetId.length > 0
        ? src.textureAssetId
        : null,
    ...cloneUI2DTint(src),
  };
}

export function createDefaultSpriteSheet2DSnapshot(): SpriteSheet2DSnapshot {
  return {
    textureAssetId: null,
    segmentW: 4,
    segmentH: 2,
    startIndex: 0,
    endIndex: 7,
    loop: true,
    frameRate: 12,
    opacity: 1,
    blendMode: BLEND_MODE_2D.NORMAL,
    ...DEFAULT_UI2D_TINT,
  };
}

export function cloneSpriteSheet2DSnapshot(
  src?: Partial<SpriteSheet2DSnapshot> | null
): SpriteSheet2DSnapshot {
  const def = createDefaultSpriteSheet2DSnapshot();
  if (!src) return def;
  const segmentW = clampInt(src.segmentW, def.segmentW, 1, 32);
  const segmentH = clampInt(src.segmentH, def.segmentH, 1, 32);
  const maxIdx = Math.max(0, segmentW * segmentH - 1);
  const startIndex = clampInt(src.startIndex, def.startIndex, 0, maxIdx);
  const endIndex =
    typeof src.endIndex === 'number' && Number.isFinite(src.endIndex)
      ? clampInt(src.endIndex, maxIdx, 0, maxIdx)
      : maxIdx;
  return {
    textureAssetId:
      typeof src.textureAssetId === 'string' && src.textureAssetId.length > 0
        ? src.textureAssetId
        : null,
    segmentW,
    segmentH,
    startIndex,
    endIndex,
    loop: src.loop === undefined ? def.loop : Boolean(src.loop),
    frameRate: clampInt(src.frameRate, def.frameRate, 0, 240),
    opacity: clampFinite(src.opacity, def.opacity, 0, 1),
    blendMode:
      typeof src.blendMode === 'string' && VALID_BLEND_MODES_2D.has(src.blendMode)
        ? (src.blendMode as BlendMode2D)
        : def.blendMode,
    ...cloneUI2DTint(src),
  };
}

export function createDefaultTextField2DSnapshot(): TextField2DSnapshot {
  const base = createDefaultTextField3DSnapshot();
  const { useBillboard: _b, usePixelSize: _p, worldSize: _w, ...rest } = base;
  return {
    ...rest,
    text: 'UI Label',
    fontSize: 20,
    useSmoothing: true,
    blendMode: BLEND_MODE_2D.NORMAL,
    ...DEFAULT_UI2D_TINT,
  };
}

export function cloneTextField2DSnapshot(
  src?: Partial<TextField2DSnapshot> | null
): TextField2DSnapshot {
  const def = createDefaultTextField2DSnapshot();
  if (!src) return def;
  const cloned3D = cloneTextField3DSnapshot({
    ...createDefaultTextField3DSnapshot(),
    ...src,
  });
  const { useBillboard: _b, usePixelSize: _p, worldSize: _w, ...rest } = cloned3D;
  return {
    ...rest,
    useSmoothing: src.useSmoothing === undefined ? def.useSmoothing : Boolean(src.useSmoothing),
    blendMode:
      typeof src.blendMode === 'string' && VALID_BLEND_MODES_2D.has(src.blendMode)
        ? (src.blendMode as BlendMode2D)
        : def.blendMode,
    ...cloneUI2DTint(src),
  };
}

export function areTransform2DEqual(a: Transform2DSnapshot, b: Transform2DSnapshot): boolean {
  return (
    a.anchor === b.anchor &&
    a.offsetX === b.offsetX &&
    a.offsetY === b.offsetY &&
    a.rotation === b.rotation &&
    a.scaleX === b.scaleX &&
    a.scaleY === b.scaleY &&
    a.pivotX === b.pivotX &&
    a.pivotY === b.pivotY
  );
}

export function areSprite2DEqual(a: Sprite2DSnapshot, b: Sprite2DSnapshot): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.colorHex === b.colorHex &&
    a.opacity === b.opacity &&
    a.blendMode === b.blendMode &&
    a.textureAssetId === b.textureAssetId &&
    areUI2DTintEqual(a, b)
  );
}

export function areSpriteSheet2DEqual(a: SpriteSheet2DSnapshot, b: SpriteSheet2DSnapshot): boolean {
  return (
    a.textureAssetId === b.textureAssetId &&
    a.segmentW === b.segmentW &&
    a.segmentH === b.segmentH &&
    a.startIndex === b.startIndex &&
    a.endIndex === b.endIndex &&
    a.loop === b.loop &&
    a.frameRate === b.frameRate &&
    a.opacity === b.opacity &&
    a.blendMode === b.blendMode &&
    areUI2DTintEqual(a, b)
  );
}

export function areTextField2DEqual(a: TextField2DSnapshot, b: TextField2DSnapshot): boolean {
  if (
    a.text !== b.text ||
    a.fontFamily !== b.fontFamily ||
    a.fontSize !== b.fontSize ||
    a.fontWeight !== b.fontWeight ||
    a.fontStyle !== b.fontStyle ||
    a.color !== b.color ||
    a.background !== b.background ||
    a.backgroundOpacity !== b.backgroundOpacity ||
    a.borderWidth !== b.borderWidth ||
    a.borderColor !== b.borderColor ||
    a.padding !== b.padding ||
    a.letterSpacing !== b.letterSpacing ||
    a.lineHeight !== b.lineHeight ||
    a.textAlign !== b.textAlign ||
    a.useSmoothing !== b.useSmoothing ||
    a.blendMode !== b.blendMode ||
    !areUI2DTintEqual(a, b)
  ) {
    return false;
  }
  if (Array.isArray(a.borderRadius) && Array.isArray(b.borderRadius)) {
    return (
      a.borderRadius[0] === b.borderRadius[0] &&
      a.borderRadius[1] === b.borderRadius[1] &&
      a.borderRadius[2] === b.borderRadius[2] &&
      a.borderRadius[3] === b.borderRadius[3]
    );
  }
  return a.borderRadius === b.borderRadius;
}
