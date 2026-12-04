import type { PBRMaterialSnapshot } from '../../../editor/core/LookDevTypes';
import type { MeshRenderStateSnapshot } from '../../../editor/core/PrimitiveTypes';
import type { TransformSnapshot } from '../../../editor/core/commands/SetTransformCommand';

export type MixedFieldMap<T> = Partial<Record<keyof T, boolean>>;

const FLOAT_EPSILON = 1e-4;

function isSameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= FLOAT_EPSILON;
  }
  return a === b;
}

function computeMixedFields<T extends object>(items: T[]): MixedFieldMap<T> {
  const mixed: MixedFieldMap<T> = {};
  if (items.length <= 1) return mixed;

  const first = items[0];
  const keys = Object.keys(first) as Array<keyof T>;
  for (let k = 0; k < keys.length; k += 1) {
    const key = keys[k];
    const baseVal = first[key];
    for (let i = 1; i < items.length; i += 1) {
      if (!isSameValue(baseVal, items[i][key])) {
        mixed[key] = true;
        break;
      }
    }
  }
  return mixed;
}

export function computeMixedBoolean(values: boolean[]): { value: boolean; mixed: boolean } {
  if (values.length === 0) return { value: true, mixed: false };
  const first = values[0];
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] !== first) {
      return { value: first, mixed: true };
    }
  }
  return { value: first, mixed: false };
}

export function aggregateTransformMixed(
  transforms: TransformSnapshot[]
): MixedFieldMap<TransformSnapshot> {
  return computeMixedFields(transforms);
}

export function aggregateMeshRenderMixed(
  states: MeshRenderStateSnapshot[]
): MixedFieldMap<MeshRenderStateSnapshot> {
  return computeMixedFields(states);
}

export function aggregatePbrMixed(
  states: PBRMaterialSnapshot[]
): MixedFieldMap<PBRMaterialSnapshot> {
  return computeMixedFields(states);
}
