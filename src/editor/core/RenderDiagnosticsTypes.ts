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

export const AUTO_EXPOSURE_METERING_MODE = Object.freeze({
  AVERAGE: 0,
  CENTER_WEIGHTED: 1,
  SPOT: 2,
} as const);

export type AutoExposureMeteringMode =
  (typeof AUTO_EXPOSURE_METERING_MODE)[keyof typeof AUTO_EXPOSURE_METERING_MODE];

export const FOG_TYPE = Object.freeze({
  EXPONENTIAL: 0,
  EXPONENTIAL_SQUARED: 1,
} as const);

export type FogTypeValue = (typeof FOG_TYPE)[keyof typeof FOG_TYPE];

export const SHADING_MODE = Object.freeze({
  LIT: 'lit',
  UNLIT: 'unlit',
  WIREFRAME: 'wireframe',
  BOUNDS: 'bounds',
  GBUFFER_NORMAL: 'gbuffer-normal',
  GBUFFER_DEPTH: 'gbuffer-depth',
  GBUFFER_MOTION: 'gbuffer-motion',
} as const);

export type ShadingMode = (typeof SHADING_MODE)[keyof typeof SHADING_MODE];

export type GBufferShadingMode =
  | typeof SHADING_MODE.GBUFFER_NORMAL
  | typeof SHADING_MODE.GBUFFER_DEPTH
  | typeof SHADING_MODE.GBUFFER_MOTION;

export function isGBufferShadingMode(mode: ShadingMode): mode is GBufferShadingMode {
  return (
    mode === SHADING_MODE.GBUFFER_NORMAL ||
    mode === SHADING_MODE.GBUFFER_DEPTH ||
    mode === SHADING_MODE.GBUFFER_MOTION
  );
}

export const VIEWPORT_LAYOUT = Object.freeze({
  SINGLE: 'single',
  QUAD: 'quad',
} as const);

export type ViewportLayout = (typeof VIEWPORT_LAYOUT)[keyof typeof VIEWPORT_LAYOUT];

export const CONSOLE_LEVEL = Object.freeze({
  INFO: 'info',
  WARN: 'warn',
  ERROR: 'error',
} as const);

export type ConsoleLevel = (typeof CONSOLE_LEVEL)[keyof typeof CONSOLE_LEVEL];

export interface PostEffectSnapshot {
  aaMode: AAMode;
  useAutoExposure: boolean;
  autoExposureCompensation: number;
  autoExposureMeteringMode: AutoExposureMeteringMode;
  autoExposureMinEV100: number;
  autoExposureMaxEV100: number;
  autoExposureSpeedUp: number;
  autoExposureSpeedDown: number;
  autoExposureDebugOverlay: boolean;
  // Bloom (6)
  useBloom: boolean;
  bloomIntensity: number;
  bloomThreshold: number;
  bloomSoftKnee: number;
  bloomRadius: number;
  bloomMaxBrightness: number;
  bloomTintHex: string;
  // SSAO (9)
  useSSAO: boolean;
  ssaoIntensity: number;
  ssaoRadius: number;
  ssaoContrast: number;
  ssaoBias: number;
  ssaoBiasDistanceScale: number;
  ssaoFadeDistanceStart: number;
  ssaoFadeDistanceRange: number;
  ssaoUseBlur: boolean;
  ssaoUseMultiBounce: boolean;
  // SSR (6)
  useSSR: boolean;
  ssrIntensity: number;
  ssrMaxDistance: number;
  ssrMaxSteps: number;
  ssrStepSize: number;
  ssrFadeDistance: number;
  ssrEdgeFade: number;
  // DOF (6)
  useDOF: boolean;
  dofUseAutoFocus: boolean;
  dofFocusDistance: number;
  dofAperture: number;
  dofFocalLength: number;
  dofBladeCount: number;
  dofBokehBrightness: number;
  // Fog (6)
  useFog: boolean;
  fogType: FogTypeValue;
  fogDensity: number;
  fogNear: number;
  fogFar: number;
  fogMaxOpacity: number;
  fogColorHex: string;
  // Height Fog (8)
  useHeightFog: boolean;
  heightFogType: FogTypeValue;
  heightFogDensity: number;
  heightFogBaseHeight: number;
  heightFogHeight: number;
  heightFogNear: number;
  heightFogFar: number;
  heightFogMaxOpacity: number;
  heightFogColorHex: string;
  // Lens Flare (14)
  useLensFlare: boolean;
  lensFlareIntensity: number;
  lensFlareThreshold: number;
  lensFlareGhostCount: number;
  lensFlareGhostSpacing: number;
  lensFlareGhostIntensity: number;
  lensFlareHaloRadius: number;
  lensFlareHaloThickness: number;
  lensFlareHaloIntensity: number;
  lensFlareChromaticAberration: number;
  lensFlareBladeCount: number;
  lensFlareStarburstIntensity: number;
  lensFlareAnamorphicIntensity: number;
  lensFlareLensDirtIntensity: number;
  lensFlareBlurSize: number;
  // Lens Distortion (1)
  useLensDistortion: boolean;
  lensDistortionStrength: number;
  // Vignetting (1)
  useVignetting: boolean;
  vignettingIntensity: number;
  // Chromatic Aberration (2)
  useChromaticAberration: boolean;
  chromaticIntensity: number;
  chromaticStartOffset: number;
  // Film Grain (5)
  useFilmGrain: boolean;
  filmGrainIntensity: number;
  filmGrainResponse: number;
  filmGrainScale: number;
  filmGrainColored: number;
  filmGrainSaturation: number;
  generalEffects: GeneralPostEffectEntry[];
}

export interface CameraSnapshot {
  projection: 'perspective' | 'orthographic';
  fov: number;
  near: number;
  far: number;
  orthoZoom: number;
  enableDebugger: boolean;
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
    useAutoExposure: true,
    autoExposureCompensation: 0,
    autoExposureMeteringMode: AUTO_EXPOSURE_METERING_MODE.CENTER_WEIGHTED,
    autoExposureMinEV100: -2,
    autoExposureMaxEV100: 16,
    autoExposureSpeedUp: 3,
    autoExposureSpeedDown: 1,
    autoExposureDebugOverlay: false,
    // Bloom
    useBloom: false,
    bloomIntensity: 0.675,
    bloomThreshold: 1,
    bloomSoftKnee: 0.5,
    bloomRadius: 0.65,
    bloomMaxBrightness: 32,
    bloomTintHex: '#ffffff',
    // SSAO
    useSSAO: false,
    ssaoIntensity: 1,
    ssaoRadius: 0.5,
    ssaoContrast: 1,
    ssaoBias: 0.01,
    ssaoBiasDistanceScale: 0.01,
    ssaoFadeDistanceStart: 30,
    ssaoFadeDistanceRange: 50,
    ssaoUseBlur: true,
    ssaoUseMultiBounce: true,
    // SSR
    useSSR: false,
    ssrIntensity: 1,
    ssrMaxDistance: 15,
    ssrMaxSteps: 64,
    ssrStepSize: 0.02,
    ssrFadeDistance: 12,
    ssrEdgeFade: 0.15,
    // DOF
    useDOF: false,
    dofUseAutoFocus: false,
    dofFocusDistance: 10,
    dofAperture: 2,
    dofFocalLength: 65,
    dofBladeCount: 6,
    dofBokehBrightness: 1.5,
    // Fog
    useFog: false,
    fogType: FOG_TYPE.EXPONENTIAL,
    fogDensity: 0.03,
    fogNear: 5,
    fogFar: 40,
    fogMaxOpacity: 1,
    fogColorHex: '#c8d2ff',
    // Height Fog
    useHeightFog: false,
    heightFogType: FOG_TYPE.EXPONENTIAL,
    heightFogDensity: 0.02,
    heightFogBaseHeight: 0,
    heightFogHeight: 20,
    heightFogNear: 0,
    heightFogFar: 50,
    heightFogMaxOpacity: 1,
    heightFogColorHex: '#c8d2ff',
    // Lens Flare
    useLensFlare: false,
    lensFlareIntensity: 1.1,
    lensFlareThreshold: 1.8,
    lensFlareGhostCount: 5,
    lensFlareGhostSpacing: 0.35,
    lensFlareGhostIntensity: 0.6,
    lensFlareHaloRadius: 0.55,
    lensFlareHaloThickness: 0.12,
    lensFlareHaloIntensity: 0.45,
    lensFlareChromaticAberration: 0.015,
    lensFlareBladeCount: 6,
    lensFlareStarburstIntensity: 0.6,
    lensFlareAnamorphicIntensity: 0.35,
    lensFlareLensDirtIntensity: 0.2,
    lensFlareBlurSize: 12,
    // Lens Distortion
    useLensDistortion: false,
    lensDistortionStrength: 0,
    // Vignetting
    useVignetting: false,
    vignettingIntensity: 0.4,
    // Chromatic Aberration
    useChromaticAberration: false,
    chromaticIntensity: 0.3,
    chromaticStartOffset: 0,
    // Film Grain (RedGPU MEDIUM default)
    useFilmGrain: false,
    filmGrainIntensity: 0.06,
    filmGrainResponse: 1.0,
    filmGrainScale: 1.6,
    filmGrainColored: 0.15,
    filmGrainSaturation: 0.3,
    generalEffects: [],
  };
}

/**
 * Deeply frozen read-only default post-effect snapshot for UI diff/reset comparisons.
 * Core/persistence code that mutates state MUST call `createDefaultPostEffectSnapshot()`.
 */
export const DEFAULT_POST_EFFECT_SNAPSHOT: PostEffectSnapshot = (() => {
  const snapshot = createDefaultPostEffectSnapshot();
  Object.freeze(snapshot.generalEffects);
  return Object.freeze(snapshot);
})();

export function clonePostEffectSnapshot(src: PostEffectSnapshot): PostEffectSnapshot {
  const defaults = createDefaultPostEffectSnapshot();
  const minEV100 = Number.isFinite(src.autoExposureMinEV100)
    ? src.autoExposureMinEV100
    : defaults.autoExposureMinEV100;
  const rawMaxEV100 = Number.isFinite(src.autoExposureMaxEV100)
    ? src.autoExposureMaxEV100
    : defaults.autoExposureMaxEV100;
  const maxEV100 = Math.max(minEV100, rawMaxEV100);
  const meteringMode =
    src.autoExposureMeteringMode === AUTO_EXPOSURE_METERING_MODE.AVERAGE ||
    src.autoExposureMeteringMode === AUTO_EXPOSURE_METERING_MODE.CENTER_WEIGHTED ||
    src.autoExposureMeteringMode === AUTO_EXPOSURE_METERING_MODE.SPOT
      ? src.autoExposureMeteringMode
      : defaults.autoExposureMeteringMode;

  return {
    ...defaults,
    ...src,
    useAutoExposure: true,
    autoExposureCompensation: Number.isFinite(src.autoExposureCompensation)
      ? src.autoExposureCompensation
      : defaults.autoExposureCompensation,
    autoExposureMeteringMode: meteringMode,
    autoExposureMinEV100: minEV100,
    autoExposureMaxEV100: maxEV100,
    autoExposureSpeedUp: Number.isFinite(src.autoExposureSpeedUp)
      ? Math.max(0, src.autoExposureSpeedUp)
      : defaults.autoExposureSpeedUp,
    autoExposureSpeedDown: Number.isFinite(src.autoExposureSpeedDown)
      ? Math.max(0, src.autoExposureSpeedDown)
      : defaults.autoExposureSpeedDown,
    autoExposureDebugOverlay:
      typeof src.autoExposureDebugOverlay === 'boolean'
        ? src.autoExposureDebugOverlay
        : defaults.autoExposureDebugOverlay,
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
    enableDebugger: false,
  };
}

export function cloneCameraSnapshot(src: CameraSnapshot): CameraSnapshot {
  return {
    ...src,
    enableDebugger: Boolean(src.enableDebugger),
  };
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
