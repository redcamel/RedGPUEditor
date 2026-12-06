export const ELEVATION_MIN_DEG = -15;
export const ELEVATION_MAX_DEG = 90;

export function clampElevationDeg(
  deg: number,
  min: number = ELEVATION_MIN_DEG,
  max: number = ELEVATION_MAX_DEG
): number {
  if (!Number.isFinite(deg)) return 0;
  if (deg < min) return min;
  if (deg > max) return max;
  return deg;
}

export function pointerToElevationDeg(
  dx: number,
  dy: number,
  snapStepDeg: number = 0,
  min: number = ELEVATION_MIN_DEG,
  max: number = ELEVATION_MAX_DEG
): number {
  if (dx === 0 && dy === 0) return 0;
  // Positive dx is horizon (+right), negative dy is zenith (+up) in SVG space
  const rawDeg = (Math.atan2(-dy, Math.max(dx, 0.0001)) * 180) / Math.PI;
  const clamped = clampElevationDeg(rawDeg, min, max);
  const rounded =
    snapStepDeg > 0
      ? clampElevationDeg(Math.round(clamped / snapStepDeg) * snapStepDeg, min, max)
      : Math.round(clamped * 2) / 2;
  return rounded === 0 ? 0 : rounded;
}

export function elevationToUnitXY(deg: number): { x: number; y: number } {
  const rad = (clampElevationDeg(deg) * Math.PI) / 180;
  return {
    x: Math.cos(rad),
    y: -Math.sin(rad),
  };
}

export const ELEVATION_PHASE = Object.freeze({
  NIGHT: 'night',
  GOLDEN: 'golden',
  DAY: 'day',
  NOON: 'noon',
} as const);

export type ElevationPhase = (typeof ELEVATION_PHASE)[keyof typeof ELEVATION_PHASE];

export function getElevationPhase(deg: number): ElevationPhase {
  if (deg < 0) return ELEVATION_PHASE.NIGHT;
  if (deg < 12) return ELEVATION_PHASE.GOLDEN;
  if (deg < 65) return ELEVATION_PHASE.DAY;
  return ELEVATION_PHASE.NOON;
}

export function getElevationPhaseLabel(deg: number): string {
  const phase = getElevationPhase(deg);
  if (phase === ELEVATION_PHASE.NIGHT) return 'Night';
  if (phase === ELEVATION_PHASE.GOLDEN) return 'Golden';
  if (phase === ELEVATION_PHASE.NOON) return 'Noon';
  return 'Day';
}
