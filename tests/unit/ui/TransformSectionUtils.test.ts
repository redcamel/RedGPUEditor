import { describe, expect, it } from 'vitest';
import {
  IDENTITY_TRANSFORM,
  buildGroupResetTransform,
  computeUniformScaleSnapshot,
  matchesTransform,
  roundTransformVal,
} from '../../../src/ui/panels/inspector/sections/transformSectionUtils';

describe('transformSectionUtils', () => {
  it('roundTransformVal rounds to 3 decimals and guards non-finite', () => {
    expect(roundTransformVal(1.23456)).toBe(1.235);
    expect(roundTransformVal(Number.NaN)).toBe(0);
    expect(roundTransformVal(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('computeUniformScaleSnapshot scales proportionally by ratio or additive delta', () => {
    const base = { ...IDENTITY_TRANSFORM, scaleX: 2, scaleY: 4, scaleZ: 1 };
    const byRatio = computeUniformScaleSnapshot(base, base, true, 1.5, 1);
    expect(byRatio.scaleX).toBe(3);
    expect(byRatio.scaleY).toBe(6);
    expect(byRatio.scaleZ).toBe(1.5);

    const zeroBase = { ...IDENTITY_TRANSFORM, scaleX: 0, scaleY: 0, scaleZ: 0 };
    const byDelta = computeUniformScaleSnapshot(zeroBase, zeroBase, false, 1, 0.5);
    expect(byDelta.scaleX).toBe(0.5);
    expect(byDelta.scaleY).toBe(0.5);
    expect(byDelta.scaleZ).toBe(0.5);
  });

  it('buildGroupResetTransform resets only the requested TRS group', () => {
    const cur = {
      x: 5,
      y: 6,
      z: 7,
      rotationX: 15,
      rotationY: 30,
      rotationZ: 45,
      scaleX: 2,
      scaleY: 3,
      scaleZ: 4,
    };
    const posReset = buildGroupResetTransform(cur, IDENTITY_TRANSFORM, 'position');
    expect(posReset.x).toBe(0);
    expect(posReset.rotationY).toBe(30);
    expect(posReset.scaleZ).toBe(4);

    const rotReset = buildGroupResetTransform(cur, IDENTITY_TRANSFORM, 'rotation');
    expect(rotReset.x).toBe(5);
    expect(rotReset.rotationY).toBe(0);
    expect(rotReset.scaleZ).toBe(4);

    const scaleReset = buildGroupResetTransform(cur, IDENTITY_TRANSFORM, 'scale');
    expect(scaleReset.x).toBe(5);
    expect(scaleReset.rotationY).toBe(30);
    expect(scaleReset.scaleZ).toBe(1);
    expect(matchesTransform(IDENTITY_TRANSFORM, IDENTITY_TRANSFORM)).toBe(true);
  });
});
