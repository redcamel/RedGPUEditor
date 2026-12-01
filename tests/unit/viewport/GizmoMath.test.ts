import { describe, expect, it } from 'vitest';
import {
  applySnap,
  clampScale,
  closestPointParamOnAxis,
  computeConstantScreenScale,
  computeLocalAxisFromEulerDeg,
  computeSignedRotationAngleDeg,
  intersectRayPlane,
  screenToWorldRay,
} from '../../../src/editor/viewport/gizmo/GizmoMath';

describe('GizmoMath', () => {
  it('computes closest point parameter along a world axis and rejects parallel rays', () => {
    // Camera ray at (3, 5, 10) shooting straight along -Z toward (3, 5, 0)
    // Axis is X-axis passing through origin (0, 0, 0) with direction (1, 0, 0)
    const t = closestPointParamOnAxis([3, 5, 10], [0, 0, -1], [0, 0, 0], [1, 0, 0]);
    expect(t).toBeCloseTo(3, 5);

    // Parallel ray along +X returns null
    const parallel = closestPointParamOnAxis([0, 2, 0], [1, 0, 0], [0, 0, 0], [1, 0, 0]);
    expect(parallel).toBeNull();
  });

  it('intersects ray with XZ plane and rejects parallel or behind-origin hits', () => {
    const outHit = new Float32Array(3);
    const hit = intersectRayPlane([2, 4, -6], [0, -1, 0], [0, 0, 0], [0, 1, 0], outHit);
    expect(hit).toBe(true);
    expect(outHit[0]).toBeCloseTo(2, 5);
    expect(outHit[1]).toBeCloseTo(0, 5);
    expect(outHit[2]).toBeCloseTo(-6, 5);

    // Parallel ray
    expect(intersectRayPlane([0, 4, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0], outHit)).toBe(false);
    // Plane behind ray origin
    expect(intersectRayPlane([0, 4, 0], [0, 1, 0], [0, 0, 0], [0, 1, 0], outHit)).toBe(false);
  });

  it('computes right-handed signed rotation angles (+90 deg, -45 deg)', () => {
    // Around +Y axis: +X rotated toward -Z is +90 deg in right-handed coordinates
    const anglePos90 = computeSignedRotationAngleDeg([0, 1, 0], [1, 0, 0], [0, 0, -1]);
    expect(anglePos90).toBeCloseTo(90, 5);

    // Around +Z axis: +X rotated toward -Y (45 deg clockwise) is -45 deg
    const s = Math.SQRT1_2;
    const angleNeg45 = computeSignedRotationAngleDeg([0, 0, 1], [1, 0, 0], [s, -s, 0]);
    expect(angleNeg45).toBeCloseTo(-45, 5);
  });

  it('quantizes snap values and clamps near-zero scale safely', () => {
    expect(applySnap(1.24, 0.5, true)).toBeCloseTo(1.0, 5);
    expect(applySnap(1.26, 0.5, true)).toBeCloseTo(1.5, 5);
    expect(applySnap(23, 15, true)).toBeCloseTo(30, 5);
    expect(applySnap(1.24, 0.5, false)).toBeCloseTo(1.24, 5);

    expect(clampScale(0)).toBe(0.001);
    expect(clampScale(-0.0001)).toBe(-0.001);
    expect(clampScale(2.5)).toBe(2.5);
  });

  it('scales gizmo proportionally to camera distance', () => {
    const nearScale = computeConstantScreenScale([0, 0, 5], [0, 0, 0], 60, 0.16);
    const farScale = computeConstantScreenScale([0, 0, 20], [0, 0, 0], 60, 0.16);
    expect(farScale).toBeCloseTo(nearScale * 4, 5);
  });

  it('computes local basis axes from Euler degrees and unprojects NDC ray', () => {
    const outAxis = new Float32Array(3);
    // Rotating +90 deg around Y maps local +X (1,0,0) -> (0,0,-1)
    computeLocalAxisFromEulerDeg(0, 90, 0, 0, outAxis);
    expect(outAxis[0]).toBeCloseTo(0, 5);
    expect(outAxis[1]).toBeCloseTo(0, 5);
    expect(outAxis[2]).toBeCloseTo(-1, 5);

    // Identity inverse ViewProjection: NDC (0, 0, 0->1) maps to ray origin (0,0,0) dir (0,0,1)
    const identity = new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ]);
    const origin = new Float32Array(3);
    const dir = new Float32Array(3);
    expect(screenToWorldRay(0, 0, identity, origin, dir)).toBe(true);
    expect(origin[0]).toBeCloseTo(0, 5);
    expect(origin[2]).toBeCloseTo(0, 5);
    expect(dir[2]).toBeCloseTo(1, 5);
  });
});
