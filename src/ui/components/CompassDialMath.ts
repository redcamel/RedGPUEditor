const COMPASS_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export type CompassDirectionLabel = (typeof COMPASS_DIRECTIONS)[number];

export function normalizeAngle360(angleDeg: number): number {
  if (!Number.isFinite(angleDeg)) return 0;
  const mod = angleDeg % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function snapAngle(angleDeg: number, stepDeg: number): number {
  if (!Number.isFinite(stepDeg) || stepDeg <= 0) return normalizeAngle360(angleDeg);
  return normalizeAngle360(Math.round(angleDeg / stepDeg) * stepDeg);
}

/**
 * Converts a pointer position relative to the dial center into a clockwise compass angle
 * where 0° is North (12 o'clock), 90° is East (3 o'clock), 180° is South, 270° is West.
 */
export function pointerToCompassAngle(dx: number, dy: number, snapStepDeg: number = 0): number {
  if (dx === 0 && dy === 0) return 0;
  const rad = Math.atan2(dx, -dy);
  const deg = normalizeAngle360((rad * 180) / Math.PI);
  return snapStepDeg > 0 ? snapAngle(deg, snapStepDeg) : Math.round(deg);
}

export function getCompassDirectionLabel(angleDeg: number): CompassDirectionLabel {
  const norm = normalizeAngle360(angleDeg);
  const idx = Math.round(norm / 45) % 8;
  return COMPASS_DIRECTIONS[idx];
}

export function compassAngleToUnitXY(angleDeg: number): { x: number; y: number } {
  const rad = (normalizeAngle360(angleDeg) * Math.PI) / 180;
  return {
    x: Math.sin(rad),
    y: -Math.cos(rad),
  };
}
