const DEFAULT_EPSILON = 1e-4;

export function isNumberModified(
  value: number,
  defaultValue: number,
  epsilon: number = DEFAULT_EPSILON
): boolean {
  if (!Number.isFinite(value) || !Number.isFinite(defaultValue)) return false;
  return Math.abs(value - defaultValue) > epsilon;
}

export function isHexColorModified(value: string, defaultHex: string): boolean {
  return value.trim().toLowerCase() !== defaultHex.trim().toLowerCase();
}

export function isVec3Modified(
  x: number,
  y: number,
  z: number,
  defaultX: number,
  defaultY: number,
  defaultZ: number,
  epsilon: number = DEFAULT_EPSILON
): boolean {
  return (
    isNumberModified(x, defaultX, epsilon) ||
    isNumberModified(y, defaultY, epsilon) ||
    isNumberModified(z, defaultZ, epsilon)
  );
}
