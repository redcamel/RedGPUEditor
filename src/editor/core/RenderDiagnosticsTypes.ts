import {
  cloneGeneralPostEffectEntry,
  type GeneralPostEffectEntry,
} from './PostEffectCatalog';

export const AA_MODE = Object.freeze({
  NONE: 'none',
  MSAA: 'msaa',
  FXAA: 'fxaa',
  TAA: 'taa',
} as const);

export type AAMode = (typeof AA_MODE)[keyof typeof AA_MODE];

export const SHADING_MODE = Object.freeze({
  LIT: 'lit',
  UNLIT: 'unlit',
  WIREFRAME: 'wireframe',
  BOUNDS: 'bounds',
} as const);

export type ShadingMode = (typeof SHADING_MODE)[keyof typeof SHADING_MODE];

export const VIEWPORT_LAYOUT = Object.freeze({
  SINGLE: 'single',
  QUAD: 'quad',
} as const);

export type ViewportLayout = (typeof VIEWPORT_LAYOUT)[keyof typeof VIEWPORT_LAYOUT];

export const CAMERA_PRESET = Object.freeze({
  PERSPECTIVE: 'perspective',
  TOP: 'top',
  FRONT: 'front',
  RIGHT: 'right',
  ISOMETRIC: 'isometric',
} as const);

export type CameraPreset = (typeof CAMERA_PRESET)[keyof typeof CAMERA_PRESET];

export const CONSOLE_LEVEL = Object.freeze({
  INFO: 'info',
  WARN: 'warn',
  ERROR: 'error',
} as const);

export type ConsoleLevel = (typeof CONSOLE_LEVEL)[keyof typeof CONSOLE_LEVEL];

export interface PostEffectSnapshot {
  aaMode: AAMode;
  useBloom: boolean;
  bloomIntensity: number;
  bloomThreshold: number;
  bloomRadius: number;
  useSSAO: boolean;
  ssaoIntensity: number;
  ssaoRadius: number;
  useSSR: boolean;
  ssrIntensity: number;
  ssrMaxDistance: number;
  useDOF: boolean;
  dofFocusDistance: number;
  dofAperture: number;
  dofFocalLength: number;
  useFog: boolean;
  fogDensity: number;
  fogNear: number;
  fogFar: number;
  fogColorHex: string;
  useHeightFog: boolean;
  heightFogDensity: number;
  heightFogBaseHeight: number;
  heightFogHeight: number;
  heightFogFar: number;
  heightFogColorHex: string;
  useLensFlare: boolean;
  lensFlareIntensity: number;
  lensFlareThreshold: number;
  useLensDistortion: boolean;
  lensDistortionStrength: number;
  useVignetting: boolean;
  vignettingIntensity: number;
  useChromaticAberration: boolean;
  chromaticIntensity: number;
  useFilmGrain: boolean;
  filmGrainIntensity: number;
  generalEffects: GeneralPostEffectEntry[];
}

export interface CameraSnapshot {
  projection: 'perspective' | 'orthographic';
  fov: number;
  near: number;
  far: number;
  orthoZoom: number;
}

export interface VramBreakdown {
  texturesBytes: number;
  cubeHdrBytes: number;
  geometryBytes: number;
  buffersBytes: number;
  postEffectBytes: number;
}

export interface PerformanceMetricsSnapshot {
  fps: number;
  frameTimeMs: number;
  cpuRecordingMs: number;
  drawCalls: number;
  triangles: number;
  objects: number;
  vramTotalBytes: number;
  vramBreakdown: VramBreakdown;
  frameTimeHistory: number[];
}

export interface ConsoleLogEntry {
  id: number;
  level: ConsoleLevel;
  source: string;
  message: string;
  timestamp: number;
}

export function createDefaultPostEffectSnapshot(): PostEffectSnapshot {
  return {
    aaMode: AA_MODE.MSAA,
    useBloom: false,
    bloomIntensity: 0.675,
    bloomThreshold: 1,
    bloomRadius: 0.65,
    useSSAO: false,
    ssaoIntensity: 1,
    ssaoRadius: 0.5,
    useSSR: false,
    ssrIntensity: 1,
    ssrMaxDistance: 15,
    useDOF: false,
    dofFocusDistance: 10,
    dofAperture: 2,
    dofFocalLength: 65,
    useFog: false,
    fogDensity: 0.03,
    fogNear: 5,
    fogFar: 40,
    fogColorHex: '#c8d2ff',
    useHeightFog: false,
    heightFogDensity: 0.02,
    heightFogBaseHeight: 0,
    heightFogHeight: 20,
    heightFogFar: 50,
    heightFogColorHex: '#c8d2ff',
    useLensFlare: false,
    lensFlareIntensity: 1.1,
    lensFlareThreshold: 1.8,
    useLensDistortion: false,
    lensDistortionStrength: 0,
    useVignetting: false,
    vignettingIntensity: 0.4,
    useChromaticAberration: false,
    chromaticIntensity: 0.3,
    useFilmGrain: false,
    filmGrainIntensity: 0.06,
    generalEffects: [],
  };
}

export function clonePostEffectSnapshot(src: PostEffectSnapshot): PostEffectSnapshot {
  return {
    ...src,
    generalEffects: Array.isArray(src.generalEffects)
      ? src.generalEffects.map(cloneGeneralPostEffectEntry)
      : [],
  };
}

export function createDefaultCameraSnapshot(): CameraSnapshot {
  return {
    projection: 'perspective',
    fov: 60,
    near: 0.1,
    far: 1000,
    orthoZoom: 1,
  };
}

export function cloneCameraSnapshot(src: CameraSnapshot): CameraSnapshot {
  return { ...src };
}

export function createEmptyPerformanceMetrics(): PerformanceMetricsSnapshot {
  return {
    fps: 0,
    frameTimeMs: 0,
    cpuRecordingMs: 0,
    drawCalls: 0,
    triangles: 0,
    objects: 0,
    vramTotalBytes: 0,
    vramBreakdown: {
      texturesBytes: 0,
      cubeHdrBytes: 0,
      geometryBytes: 0,
      buffersBytes: 0,
      postEffectBytes: 0,
    },
    frameTimeHistory: [],
  };
}

export function formatBytesToMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}
