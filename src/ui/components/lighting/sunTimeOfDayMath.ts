import type { LightSnapshot } from '../../../editor/core/LookDevTypes';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/** Mid-latitude (37.5°N) spring/early-summer solar path constants. */
const LATITUDE_RAD = 37.5 * DEG_TO_RAD;
const DECLINATION_RAD = 10 * DEG_TO_RAD;
const SIN_LAT = Math.sin(LATITUDE_RAD);
const COS_LAT = Math.cos(LATITUDE_RAD);
const SIN_DECL = Math.sin(DECLINATION_RAD);
const COS_DECL = Math.cos(DECLINATION_RAD);
const TAN_DECL = Math.tan(DECLINATION_RAD);

export interface SunTimeOfDayPatch {
  azimuth: number;
  elevation: number;
  colorHex: string;
  intensity: number;
}

export interface TimeOfDayPreset {
  id: string;
  label: string;
  hours: number;
}

export const TIME_OF_DAY_PRESETS: TimeOfDayPreset[] = [
  { id: 'dawn', label: 'Dawn', hours: 5.8 },
  { id: 'noon', label: 'Noon', hours: 12.0 },
  { id: 'golden', label: 'Golden', hours: 17.8 },
  { id: 'night', label: 'Night', hours: 21.5 },
];

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) =>
    Math.round(clamp(v, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function lerpColorRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): string {
  const ct = clamp(t, 0, 1);
  return rgbToHex(lerp(a[0], b[0], ct), lerp(a[1], b[1], ct), lerp(a[2], b[2], ct));
}

const COLOR_NIGHT: [number, number, number] = [109, 143, 255]; // #6d8fff
const COLOR_HORIZON: [number, number, number] = [255, 126, 71]; // #ff7e47
const COLOR_GOLDEN: [number, number, number] = [255, 209, 163]; // #ffd1a3
const COLOR_NOON: [number, number, number] = [255, 250, 242]; // #fffaf2

/**
 * Computes physically plausible sun direction, blackbody color tint, and lux
 * intensity from a 24-hour clock value (`0.0` .. `24.0`).
 */
export function computeSunFromTimeOfDay(hours: number): SunTimeOfDayPatch {
  const clampedHours = clamp(Number.isFinite(hours) ? hours : 12, 0, 24);
  const hourAngleRad = (clampedHours - 12) * 15 * DEG_TO_RAD;

  const sinEl = clamp(
    SIN_LAT * SIN_DECL + COS_LAT * COS_DECL * Math.cos(hourAngleRad),
    -1,
    1
  );
  const rawElevationDeg = Math.asin(sinEl) * RAD_TO_DEG;
  const elevation = Math.round(clamp(rawElevationDeg, -20, 89) * 10) / 10;

  const azRad = Math.atan2(
    Math.sin(hourAngleRad),
    Math.cos(hourAngleRad) * SIN_LAT - TAN_DECL * COS_LAT
  );
  let azimuthDeg = (azRad * RAD_TO_DEG + 180) % 360;
  if (azimuthDeg < 0) azimuthDeg += 360;
  const azimuth = Math.round(azimuthDeg * 10) / 10;

  let colorHex: string;
  let intensity: number;

  if (rawElevationDeg <= -6) {
    colorHex = rgbToHex(COLOR_NIGHT[0], COLOR_NIGHT[1], COLOR_NIGHT[2]);
    intensity = 1500;
  } else if (rawElevationDeg <= 0) {
    const t = (rawElevationDeg + 6) / 6;
    colorHex = lerpColorRgb(COLOR_NIGHT, COLOR_HORIZON, t);
    intensity = Math.round(lerp(1500, 12000, t) / 500) * 500;
  } else if (rawElevationDeg <= 14) {
    const t = rawElevationDeg / 14;
    colorHex = lerpColorRgb(COLOR_HORIZON, COLOR_GOLDEN, t);
    intensity = Math.round(lerp(12000, 68000, t) / 500) * 500;
  } else {
    const t = clamp((rawElevationDeg - 14) / 48, 0, 1);
    colorHex = lerpColorRgb(COLOR_GOLDEN, COLOR_NOON, t);
    intensity = Math.round(lerp(68000, 115000, t) / 500) * 500;
  }

  return {
    azimuth,
    elevation,
    colorHex,
    intensity,
  };
}

/**
 * Estimates an approximate 24-hour clock value (`0.0` .. `24.0`) from the
 * current sun `azimuth` and `elevation` so manual dial changes stay in sync.
 */
export function estimateTimeOfDayFromSun(
  sun: Pick<LightSnapshot, 'azimuth' | 'elevation'>
): number {
  const normAz = ((sun.azimuth % 360) + 360) % 360;
  const rawHours = (normAz / 360) * 24;
  return Math.round(clamp(rawHours, 0, 24) * 10) / 10;
}

/**
 * Formats a fractional 24-hour value (`0.0` .. `24.0`) as `HH:MM`.
 */
export function formatTimeOfDay(hours: number): string {
  const clamped = clamp(Number.isFinite(hours) ? hours : 12, 0, 24);
  const totalMinutes = Math.round(clamped * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
