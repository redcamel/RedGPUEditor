import type { TransformSnapshot } from '../../../../editor/core/commands/SetTransformCommand';

export type TransformGroupKey = 'position' | 'rotation' | 'scale';

export const IDENTITY_TRANSFORM: TransformSnapshot = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  rotationX: 0,
  rotationY: 0,
  rotationZ: 0,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
});

export function roundTransformVal(val: number): number {
  const rounded = Math.round(val * 1000) / 1000;
  return Number.isFinite(rounded) ? rounded : 0;
}

export function matchesTransform(a: TransformSnapshot, b: TransformSnapshot): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.z === b.z &&
    a.rotationX === b.rotationX &&
    a.rotationY === b.rotationY &&
    a.rotationZ === b.rotationZ &&
    a.scaleX === b.scaleX &&
    a.scaleY === b.scaleY &&
    a.scaleZ === b.scaleZ
  );
}

export function computeUniformScaleSnapshot(
  current: TransformSnapshot,
  baseline: TransformSnapshot,
  hasRatio: boolean,
  ratio: number,
  delta: number
): TransformSnapshot {
  if (hasRatio) {
    return {
      ...current,
      scaleX: roundTransformVal(baseline.scaleX * ratio),
      scaleY: roundTransformVal(baseline.scaleY * ratio),
      scaleZ: roundTransformVal(baseline.scaleZ * ratio),
    };
  }
  return {
    ...current,
    scaleX: roundTransformVal(baseline.scaleX + delta),
    scaleY: roundTransformVal(baseline.scaleY + delta),
    scaleZ: roundTransformVal(baseline.scaleZ + delta),
  };
}

export function buildGroupResetTransform(
  current: TransformSnapshot,
  fallback: TransformSnapshot,
  group: TransformGroupKey
): TransformSnapshot {
  if (group === 'position') {
    return { ...current, x: fallback.x, y: fallback.y, z: fallback.z };
  }
  if (group === 'rotation') {
    return {
      ...current,
      rotationX: fallback.rotationX,
      rotationY: fallback.rotationY,
      rotationZ: fallback.rotationZ,
    };
  }
  return {
    ...current,
    scaleX: fallback.scaleX,
    scaleY: fallback.scaleY,
    scaleZ: fallback.scaleZ,
  };
}
