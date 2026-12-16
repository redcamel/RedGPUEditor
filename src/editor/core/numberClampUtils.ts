export function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function clampFinite(
  value: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const n = finiteOr(value, fallback);
  return n < min ? min : n > max ? max : n;
}

export function clampFiniteMin(value: unknown, fallback: number, min: number): number {
  const n = finiteOr(value, fallback);
  return n < min ? min : n;
}

export function clampInt(
  value: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  return Math.round(clampFinite(value, fallback, min, max));
}
