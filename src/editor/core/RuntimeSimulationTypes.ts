import {
  DEFAULT_TINT_SNAPSHOT,
  cloneTintSnapshot,
  type MeshRenderStateSnapshot,
  type PBRMaterialSnapshot,
  type TintSnapshot,
  type TransformSnapshot,
} from './LookDevTypes';

export {
  SHADER_PRESETS,
  SHADER_PRESET_ID,
  cloneCustomShaderSnapshot,
  createDefaultCustomShaderSnapshot,
  isShaderPipelineChanged,
  type CustomShaderSnapshot,
  type ShaderPresetDefinition,
  type ShaderPresetId,
  type ShaderUniformEntry,
  type ShaderUniformKind,
} from './ShaderTypes';

export interface WindSnapshot {
  enabled: boolean;
  directionAngle: number;
  speed: number;
  strength: number;
}

export interface GltfSubmeshInfo {
  name: string;
  triangleCount: number;
  materialName: string;
  primitiveIndex?: number | null;
  nodeId?: string;
  nodePath?: string;
}

export interface GltfSubnodeOverride {
  name?: string;
  visible?: boolean;
  deleted?: boolean;
  transform?: Partial<TransformSnapshot>;
  meshRenderState?: Partial<MeshRenderStateSnapshot>;
  pbr?: Partial<PBRMaterialSnapshot>;
  sharedMaterialId?: string;
}

export interface GltfSubnodeBreadcrumbItem {
  id: string;
  name: string;
}

export interface GltfJointInspectionInfo {
  jointIndex: number;
  totalJoints: number;
  isWeighted: boolean;
  worldPosition: [number, number, number];
  boneLength: number | null;
  parentJoint: GltfSubnodeBreadcrumbItem | null;
  childJoints: GltfSubnodeBreadcrumbItem[];
  skinnedMeshes: GltfSubnodeBreadcrumbItem[];
  activeAnimationName: string | null;
}

export interface GltfSubnodeInspectionInfo {
  rootId: string;
  rootName: string;
  nodePath: string;
  role: 'group' | 'mesh' | 'joint';
  breadcrumbs: GltfSubnodeBreadcrumbItem[];
  jointInfo?: GltfJointInspectionInfo;
}

export interface GltfMaterialInfo {
  index: number;
  name: string;
  baseColorHex: string;
  metallic: number;
  roughness: number;
  submeshNodeIds: string[];
}

export interface GltfAnimationInfo {
  index: number;
  name: string;
}

export interface GltfInspectionInfo {
  totalTriangles: number;
  boundsSize: [number, number, number] | null;
  submeshes: GltfSubmeshInfo[];
  materials: GltfMaterialInfo[];
  variants: string[];
  activeVariant: string | null;
  animations: GltfAnimationInfo[];
  activeAnimationIndex: number | null;
}

export function createDefaultWindSnapshot(): WindSnapshot {
  return {
    enabled: true,
    directionAngle: 45,
    speed: 1.0,
    strength: 1.0,
  };
}

export function cloneWindSnapshot(src: WindSnapshot): WindSnapshot {
  return { ...src };
}

export interface Sprite3DSnapshot extends TintSnapshot {
  textureAssetId: string | null;
  useBillboard: boolean;
  usePixelSize: boolean;
  worldSize: number;
  pixelSize: number;
}

export interface SpriteSheet3DSnapshot extends TintSnapshot {
  textureAssetId: string | null;
  segmentW: number;
  segmentH: number;
  startIndex: number;
  endIndex: number;
  loop: boolean;
  frameRate: number;
  useBillboard: boolean;
  usePixelSize: boolean;
  worldSize: number;
  pixelSize: number;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  const rounded = Math.round(value);
  return rounded < min ? min : rounded > max ? max : rounded;
}

export function sanitizeSpriteSheetGrid(
  segmentW: number,
  segmentH: number,
  startIndex: number,
  endIndex?: number
): {
  segmentW: number;
  segmentH: number;
  startIndex: number;
  endIndex: number;
} {
  const safeW = clampInt(segmentW, 1, 32);
  const safeH = clampInt(segmentH, 1, 32);
  const maxIdx = Math.max(0, safeW * safeH - 1);
  const safeStart = clampInt(startIndex, 0, maxIdx);
  const safeEnd =
    typeof endIndex === 'number' && Number.isFinite(endIndex)
      ? clampInt(endIndex, 0, maxIdx)
      : maxIdx;
  return {
    segmentW: safeW,
    segmentH: safeH,
    startIndex: safeStart,
    endIndex: safeEnd,
  };
}

export function createDefaultSprite3DSnapshot(): Sprite3DSnapshot {
  return {
    textureAssetId: null,
    useBillboard: true,
    usePixelSize: false,
    worldSize: 1,
    pixelSize: 128,
    ...DEFAULT_TINT_SNAPSHOT,
  };
}

export function cloneSprite3DSnapshot(src: Sprite3DSnapshot): Sprite3DSnapshot {
  return {
    ...src,
    ...cloneTintSnapshot(src),
  };
}

export function createDefaultSpriteSheet3DSnapshot(): SpriteSheet3DSnapshot {
  return {
    textureAssetId: null,
    segmentW: 4,
    segmentH: 2,
    startIndex: 0,
    endIndex: 7,
    loop: true,
    frameRate: 12,
    useBillboard: true,
    usePixelSize: false,
    worldSize: 1,
    pixelSize: 128,
    ...DEFAULT_TINT_SNAPSHOT,
  };
}

export function cloneSpriteSheet3DSnapshot(
  src: SpriteSheet3DSnapshot
): SpriteSheet3DSnapshot {
  const grid = sanitizeSpriteSheetGrid(
    src.segmentW,
    src.segmentH,
    src.startIndex,
    src.endIndex
  );
  return {
    textureAssetId: src.textureAssetId,
    segmentW: grid.segmentW,
    segmentH: grid.segmentH,
    startIndex: grid.startIndex,
    endIndex: grid.endIndex,
    loop: Boolean(src.loop),
    frameRate: clampInt(src.frameRate, 0, 240),
    useBillboard: Boolean(src.useBillboard),
    usePixelSize: Boolean(src.usePixelSize),
    worldSize: src.worldSize,
    pixelSize: src.pixelSize,
    ...cloneTintSnapshot(src),
  };
}

export type TextFieldFontWeight = 'normal' | 'bold';
export type TextFieldFontStyle = 'normal' | 'italic';
export type TextFieldTextAlign = 'left' | 'center' | 'right';
export type TextFieldBorderRadius = number | [number, number, number, number];

export interface TextField3DSnapshot extends TintSnapshot {
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: TextFieldFontWeight;
  fontStyle: TextFieldFontStyle;
  color: string;
  background: string;
  backgroundOpacity: number;
  borderWidth: number;
  borderColor: string;
  padding: number;
  borderRadius: TextFieldBorderRadius;
  letterSpacing: number;
  lineHeight: number;
  textAlign: TextFieldTextAlign;
  useBillboard: boolean;
  usePixelSize: boolean;
  worldSize: number;
}

function clampNum(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return value < min ? min : value > max ? max : value;
}

export function createDefaultTextField3DSnapshot(): TextField3DSnapshot {
  return {
    text: 'Text 3D',
    fontFamily: 'Arial',
    fontSize: 72,
    fontWeight: 'normal',
    fontStyle: 'normal',
    color: '#ffffff',
    background: '#111827',
    backgroundOpacity: 0,
    borderWidth: 0,
    borderColor: '#ffffff',
    padding: 0,
    borderRadius: 0,
    letterSpacing: 0,
    lineHeight: 1.4,
    textAlign: 'center',
    useBillboard: true,
    usePixelSize: false,
    worldSize: 1,
    ...DEFAULT_TINT_SNAPSHOT,
  };
}

function normalizeTextFieldBorderRadius(
  value: unknown
): TextFieldBorderRadius {
  if (Array.isArray(value) && value.length >= 4) {
    const tl = clampInt(Number(value[0]), 0, 64);
    const tr = clampInt(Number(value[1]), 0, 64);
    const br = clampInt(Number(value[2]), 0, 64);
    const bl = clampInt(Number(value[3]), 0, 64);
    if (tl === tr && tr === br && br === bl) return tl;
    return [tl, tr, br, bl];
  }
  return clampInt(typeof value === 'number' ? value : 0, 0, 64);
}

export function getTextFieldBorderRadiusCorners(
  value: TextFieldBorderRadius
): [number, number, number, number] {
  if (Array.isArray(value)) {
    return [value[0], value[1], value[2], value[3]];
  }
  return [value, value, value, value];
}

export function isSameTextFieldBorderRadius(
  a: TextFieldBorderRadius,
  b: TextFieldBorderRadius
): boolean {
  const ca = getTextFieldBorderRadiusCorners(a);
  const cb = getTextFieldBorderRadiusCorners(b);
  return ca[0] === cb[0] && ca[1] === cb[1] && ca[2] === cb[2] && ca[3] === cb[3];
}

export function resolveTextFieldBorderRadiusCss(
  value: TextFieldBorderRadius
): number | string {
  if (!Array.isArray(value)) {
    return clampInt(value, 0, 64);
  }
  const tl = clampInt(value[0], 0, 64);
  const tr = clampInt(value[1], 0, 64);
  const br = clampInt(value[2], 0, 64);
  const bl = clampInt(value[3], 0, 64);
  if (tl === tr && tr === br && br === bl) return tl;
  return `${tl}px ${tr}px ${br}px ${bl}px`;
}

export function resolveTextFieldBorderCss(width: number, color: string): string {
  const w = clampInt(width, 0, 16);
  if (w <= 0) return '';
  const safeColor = typeof color === 'string' && color.trim().length > 0 ? color.trim() : '#ffffff';
  return `${w}px solid ${safeColor}`;
}

export function cloneTextField3DSnapshot(src: TextField3DSnapshot): TextField3DSnapshot {
  const weight: TextFieldFontWeight = src.fontWeight === 'bold' ? 'bold' : 'normal';
  const style: TextFieldFontStyle = src.fontStyle === 'italic' ? 'italic' : 'normal';
  const align: TextFieldTextAlign =
    src.textAlign === 'left' || src.textAlign === 'right' ? src.textAlign : 'center';
  return {
    text: typeof src.text === 'string' ? src.text : 'Text 3D',
    fontFamily:
      typeof src.fontFamily === 'string' && src.fontFamily.trim().length > 0
        ? src.fontFamily.trim()
        : 'Arial',
    fontSize: clampInt(src.fontSize, 8, 256),
    fontWeight: weight,
    fontStyle: style,
    color: typeof src.color === 'string' && src.color.trim().length > 0 ? src.color : '#ffffff',
    background:
      typeof src.background === 'string' && src.background.trim().length > 0
        ? src.background
        : '#111827',
    backgroundOpacity: clampNum(src.backgroundOpacity, 0, 1, 0),
    borderWidth: clampInt(typeof src.borderWidth === 'number' ? src.borderWidth : 0, 0, 16),
    borderColor:
      typeof src.borderColor === 'string' && src.borderColor.trim().length > 0
        ? src.borderColor
        : '#ffffff',
    padding: clampInt(src.padding, 0, 128),
    borderRadius: normalizeTextFieldBorderRadius(src.borderRadius),
    letterSpacing: clampNum(src.letterSpacing, -4, 24, 0),
    lineHeight: clampNum(src.lineHeight, 0.8, 3.0, 1.4),
    textAlign: align,
    useBillboard: Boolean(src.useBillboard),
    usePixelSize: Boolean(src.usePixelSize),
    worldSize: clampNum(src.worldSize, 0.01, 500, 1),
    ...cloneTintSnapshot(src),
  };
}

export function encodeTextFieldHtml(plainText: string): string {
  return plainText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\r?\n/g, '<br/>');
}

export function resolveTextFieldBackgroundCss(hex: string, opacity: number): string {
  const clamped = clampNum(opacity, 0, 1, 0);
  if (clamped <= 0.001) return 'transparent';
  const clean = hex.trim().replace(/^#/, '');
  let r = 17;
  let g = 24;
  let b = 39;
  if (clean.length === 6) {
    const parsed = Number.parseInt(clean, 16);
    if (Number.isFinite(parsed)) {
      r = (parsed >> 16) & 255;
      g = (parsed >> 8) & 255;
      b = parsed & 255;
    }
  } else if (clean.length === 3) {
    const rN = Number.parseInt(clean[0] + clean[0], 16);
    const gN = Number.parseInt(clean[1] + clean[1], 16);
    const bN = Number.parseInt(clean[2] + clean[2], 16);
    if (Number.isFinite(rN) && Number.isFinite(gN) && Number.isFinite(bN)) {
      r = rN;
      g = gN;
      b = bN;
    }
  }
  return `rgba(${r}, ${g}, ${b}, ${Number(clamped.toFixed(3))})`;
}
