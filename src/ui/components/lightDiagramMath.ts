import {
  lightKelvinPresetsStore,
  pointLightPresetsStore,
  spotLightPresetsStore,
} from '../../editor/core/PresetStore';
import type {
  LightKelvinPresetDefinition,
  PointLightPresetDefinition,
  SpotLightPresetDefinition,
} from '../../editor/core/PresetTypes';

export type LightKelvinPreset = LightKelvinPresetDefinition;
export type PointLightPreset = PointLightPresetDefinition;
export type SpotLightPreset = SpotLightPresetDefinition;

export const SPOT_INNER_MIN_DEG = 1;
export const SPOT_INNER_MAX_DEG = 85;
export const SPOT_OUTER_MIN_DEG = 1;
export const SPOT_OUTER_MAX_DEG = 89;
export const SPOT_SNAP_DEG = 5;

export const POINT_RADIUS_MIN = 0.5;
export const POINT_RADIUS_SOFT_MAX = 30;
export const POINT_RADIUS_SNAP = 0.5;

export const KELVIN_MIN = 2000;
export const KELVIN_MAX = 10000;

export const LIGHT_KELVIN_PRESETS: LightKelvinPreset[] = lightKelvinPresetsStore;
export const POINT_LIGHT_PRESETS: PointLightPreset[] = pointLightPresetsStore;
export const SPOT_LIGHT_PRESETS: SpotLightPreset[] = spotLightPresetsStore;

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

export function clampSpotAngles(
  innerDeg: number,
  outerDeg: number,
  changedHandle: 'inner' | 'outer'
): { innerCutoff: number; outerCutoff: number } {
  let inner = Math.round(clampNum(innerDeg, SPOT_INNER_MIN_DEG, SPOT_INNER_MAX_DEG));
  let outer = Math.round(clampNum(outerDeg, SPOT_OUTER_MIN_DEG, SPOT_OUTER_MAX_DEG));

  if (changedHandle === 'inner') {
    if (inner > outer) {
      outer = clampNum(inner, SPOT_OUTER_MIN_DEG, SPOT_OUTER_MAX_DEG);
    }
  } else {
    if (outer < inner) {
      inner = clampNum(outer, SPOT_INNER_MIN_DEG, SPOT_INNER_MAX_DEG);
    }
  }

  return { innerCutoff: inner, outerCutoff: outer };
}

export function pointerToSpotAngleDeg(
  dx: number,
  dy: number,
  shiftKey: boolean
): number {
  const safeDy = Math.max(dy, 1);
  const rawDeg = (Math.atan2(Math.abs(dx), safeDy) * 180) / Math.PI;
  const snapped = shiftKey
    ? Math.round(rawDeg / SPOT_SNAP_DEG) * SPOT_SNAP_DEG
    : Math.round(rawDeg);
  return clampNum(snapped, SPOT_OUTER_MIN_DEG, SPOT_OUTER_MAX_DEG);
}

export function spotAngleToSectorPoint(
  cx: number,
  cy: number,
  radiusPx: number,
  angleDeg: number,
  side: -1 | 1
): { x: number; y: number } {
  const rad = (clampNum(angleDeg, 0, 89.5) * Math.PI) / 180;
  return {
    x: cx + side * radiusPx * Math.sin(rad),
    y: cy + radiusPx * Math.cos(rad),
  };
}

export function formatSpanMeters(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0.0 m';
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  if (meters >= 100) {
    return `${Math.round(meters)} m`;
  }
  return `${meters.toFixed(1)} m`;
}

export function computeSpotConeMetrics(
  radius: number,
  innerDeg: number,
  outerDeg: number
): { spanMeters: number; spanLabel: string; softnessPct: number } {
  const safeRadius = Number.isFinite(radius) && radius > 0 ? radius : 0;
  const safeOuter = clampNum(outerDeg, SPOT_OUTER_MIN_DEG, SPOT_OUTER_MAX_DEG);
  const safeInner = clampNum(innerDeg, SPOT_INNER_MIN_DEG, Math.min(safeOuter, SPOT_INNER_MAX_DEG));
  const spanMeters = 2 * safeRadius * Math.tan((safeOuter * Math.PI) / 180);
  const softnessPct = Math.round(((safeOuter - safeInner) / Math.max(safeOuter, 1)) * 100);
  return {
    spanMeters,
    spanLabel: formatSpanMeters(spanMeters),
    softnessPct: clampNum(softnessPct, 0, 100),
  };
}

export function radiusToDiagramRatio(
  radius: number,
  maxRadius: number = POINT_RADIUS_SOFT_MAX
): number {
  const clamped = clampNum(radius, POINT_RADIUS_MIN, maxRadius);
  const norm = (clamped - POINT_RADIUS_MIN) / Math.max(maxRadius - POINT_RADIUS_MIN, 1e-5);
  return Math.sqrt(clampNum(norm, 0, 1));
}

export function ratioToPointRadius(
  ratio: number,
  maxRadius: number = POINT_RADIUS_SOFT_MAX,
  shiftKey: boolean = false
): number {
  const clampedRatio = clampNum(ratio, 0, 1);
  const raw = POINT_RADIUS_MIN + clampedRatio * clampedRatio * (maxRadius - POINT_RADIUS_MIN);
  const step = shiftKey ? POINT_RADIUS_SNAP : 0.1;
  const rounded = Math.round(raw / step) * step;
  return Math.round(clampNum(rounded, POINT_RADIUS_MIN, maxRadius) * 10) / 10;
}

export function computePointGlowStrength(intensity: number): number {
  if (!Number.isFinite(intensity) || intensity <= 0) return 0.25;
  const norm = Math.log10(1 + intensity / 150) / Math.log10(1 + 10000 / 150);
  return clampNum(0.25 + norm * 0.75, 0.25, 1);
}

export function findMatchingKelvinPresetId(colorHex: string): string | null {
  const normalized = colorHex.trim().toLowerCase();
  for (let i = 0; i < LIGHT_KELVIN_PRESETS.length; i += 1) {
    if (LIGHT_KELVIN_PRESETS[i].hex === normalized) {
      return LIGHT_KELVIN_PRESETS[i].id;
    }
  }
  return null;
}

function toHexByte(v: number): string {
  const n = Math.round(clampNum(v, 0, 255));
  return n < 16 ? `0${n.toString(16)}` : n.toString(16);
}

/**
 * Tanner Helland blackbody approximation (2000K..10000K -> sRGB hex).
 */
export function kelvinToHex(kelvin: number): string {
  const temp = clampNum(kelvin, KELVIN_MIN, KELVIN_MAX) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

export function estimateKelvinFromHex(colorHex: string): number {
  const cleaned = colorHex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return 5600;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);

  let bestK = 5600;
  let bestDist = Infinity;
  for (let k = KELVIN_MIN; k <= KELVIN_MAX; k += 200) {
    const sample = kelvinToHex(k);
    const sr = parseInt(sample.slice(1, 3), 16);
    const sg = parseInt(sample.slice(3, 5), 16);
    const sb = parseInt(sample.slice(5, 7), 16);
    const dist = (r - sr) * (r - sr) + (g - sg) * (g - sg) + (b - sb) * (b - sb);
    if (dist < bestDist) {
      bestDist = dist;
      bestK = k;
    }
  }
  return bestK;
}

export function detectMatchingLightPresetId(state: {
  kind: 'directionalLight' | 'pointLight' | 'spotLight';
  colorHex: string;
  intensity: number;
  radius: number;
  innerCutoff: number;
  outerCutoff: number;
}): string {
  const hex = state.colorHex.trim().toLowerCase();
  if (state.kind === 'pointLight') {
    for (let i = 0; i < POINT_LIGHT_PRESETS.length; i += 1) {
      const p = POINT_LIGHT_PRESETS[i];
      if (
        p.patch.colorHex === hex &&
        Math.abs(p.patch.intensity - state.intensity) < 1 &&
        Math.abs(p.patch.radius - state.radius) < 0.05
      ) {
        return p.id;
      }
    }
    return '';
  }
  if (state.kind === 'spotLight') {
    for (let i = 0; i < SPOT_LIGHT_PRESETS.length; i += 1) {
      const p = SPOT_LIGHT_PRESETS[i];
      if (
        p.patch.colorHex === hex &&
        Math.abs(p.patch.intensity - state.intensity) < 1 &&
        Math.abs(p.patch.radius - state.radius) < 0.05 &&
        Math.abs(p.patch.innerCutoff - state.innerCutoff) < 0.5 &&
        Math.abs(p.patch.outerCutoff - state.outerCutoff) < 0.5
      ) {
        return p.id;
      }
    }
    return '';
  }
  return '';
}
