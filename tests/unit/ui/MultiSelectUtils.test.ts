import { describe, expect, it } from 'vitest';
import { createDefaultPBRMaterialSnapshot } from '../../../src/editor/core/LookDevTypes';
import {
  DEFAULT_MESH_RENDER_STATE,
  MESH_CULL_MODE,
} from '../../../src/editor/core/PrimitiveTypes';
import {
  aggregateMeshRenderMixed,
  aggregatePbrMixed,
  aggregateTransformMixed,
  computeMixedBoolean,
} from '../../../src/ui/panels/inspector/multiSelectUtils';

describe('multiSelectUtils', () => {
  it('computeMixedBoolean detects uniform and mixed boolean arrays', () => {
    expect(computeMixedBoolean([true, true])).toEqual({ value: true, mixed: false });
    expect(computeMixedBoolean([false, false])).toEqual({ value: false, mixed: false });
    expect(computeMixedBoolean([true, false])).toEqual({ value: true, mixed: true });
    expect(computeMixedBoolean([])).toEqual({ value: true, mixed: false });
  });

  it('aggregateTransformMixed marks differing axes and respects float epsilon', () => {
    const a = {
      x: 1,
      y: 2,
      z: 0,
      rotationX: 0,
      rotationY: 45,
      rotationZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
    };
    const b = {
      x: 1.00001, // within 1e-4 epsilon -> not mixed
      y: 3, // differs -> mixed
      z: 0,
      rotationX: 0,
      rotationY: 90, // differs -> mixed
      rotationZ: 0,
      scaleX: 2, // differs -> mixed
      scaleY: 1,
      scaleZ: 1,
    };

    const mixed = aggregateTransformMixed([a, b]);
    expect(mixed.x).toBeUndefined();
    expect(mixed.y).toBe(true);
    expect(mixed.z).toBeUndefined();
    expect(mixed.rotationY).toBe(true);
    expect(mixed.scaleX).toBe(true);
    expect(mixed.scaleY).toBeUndefined();
  });

  it('aggregateMeshRenderMixed detects differing render fields', () => {
    const a = { ...DEFAULT_MESH_RENDER_STATE, castShadow: true, cullMode: MESH_CULL_MODE.BACK };
    const b = { ...DEFAULT_MESH_RENDER_STATE, castShadow: false, cullMode: MESH_CULL_MODE.NONE };

    const mixed = aggregateMeshRenderMixed([a, b]);
    expect(mixed.castShadow).toBe(true);
    expect(mixed.cullMode).toBe(true);
    expect(mixed.receiveShadow).toBeUndefined();
    expect(mixed.transparent).toBeUndefined();
  });

  it('aggregatePbrMixed detects differing base and KHR extension fields', () => {
    const a = createDefaultPBRMaterialSnapshot('#ff0000');
    a.useClearcoat = true;
    a.clearcoatFactor = 0.25;
    a.sheenColorHex = '#112233';

    const b = createDefaultPBRMaterialSnapshot('#00ff00');
    b.useClearcoat = true;
    b.clearcoatFactor = 0.85;
    b.sheenColorHex = '#112233';

    const mixed = aggregatePbrMixed([a, b]);
    expect(mixed.baseColorHex).toBe(true);
    expect(mixed.useClearcoat).toBeUndefined();
    expect(mixed.clearcoatFactor).toBe(true);
    expect(mixed.sheenColorHex).toBeUndefined();
    expect(mixed.metallicFactor).toBeUndefined();
  });
});
