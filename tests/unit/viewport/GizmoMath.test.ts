import { describe, expect, it } from 'vitest';
import {
  applySnap,
  clampScale,
  closestPointParamOnAxis,
  composeAxisAngleMat3Deg,
  composeLiveWorldMat4ColMajor,
  composeRotationMat3FromEulerDeg,
  computeConstantScreenScale,
  computeLocalAxisFromEulerDeg,
  computeOrbitWorldDelta,
  computeSignedRotationAngleDeg,
  extractBasisAxisFromMat4ColMajor,
  extractEulerDegFromMat3ColMajor,
  extractEulerDegFromMat4ColMajor,
  intersectRayPlane,
  invertMat4ColMajor,
  multiplyMat3ColMajor,
  screenToWorldRay,
  transformDirectionByMat4ColMajor,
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

  it('converts world translation delta into rotated and scaled parent local space', () => {
    // Parent rotated -90 deg around X (Yup2Zup style) with scale (2, 0.5, 4) and translation (10, -3, 7)
    const ax = new Float32Array(3);
    const ay = new Float32Array(3);
    const az = new Float32Array(3);
    computeLocalAxisFromEulerDeg(-90, 0, 0, 0, ax);
    computeLocalAxisFromEulerDeg(-90, 0, 0, 1, ay);
    computeLocalAxisFromEulerDeg(-90, 0, 0, 2, az);

    const parentWorld = new Float32Array([
      ax[0] * 2, ax[1] * 2, ax[2] * 2, 0,
      ay[0] * 0.5, ay[1] * 0.5, ay[2] * 0.5, 0,
      az[0] * 4, az[1] * 4, az[2] * 4, 0,
      10, -3, 7, 1,
    ]);

    const invParent = new Float32Array(16);
    expect(invertMat4ColMajor(parentWorld, invParent)).toBe(true);

    const localDelta = new Float32Array(3);
    transformDirectionByMat4ColMajor(invParent, 1.5, 2.0, -3.0, localDelta);

    // Re-applying parentWorld to localDelta must reproduce the exact world drag vector
    const worldRoundTrip = new Float32Array(3);
    transformDirectionByMat4ColMajor(
      parentWorld,
      localDelta[0],
      localDelta[1],
      localDelta[2],
      worldRoundTrip
    );
    expect(worldRoundTrip[0]).toBeCloseTo(1.5, 5);
    expect(worldRoundTrip[1]).toBeCloseTo(2.0, 5);
    expect(worldRoundTrip[2]).toBeCloseTo(-3.0, 5);
  });

  it('extracts orthonormal basis axes and RedGPU XYZ (Rx*Ry*Rz) Euler degrees from a scaled modelMatrix', () => {
    const ax = new Float32Array(3);
    const ay = new Float32Array(3);
    const az = new Float32Array(3);
    computeLocalAxisFromEulerDeg(25, -35, 40, 0, ax);
    computeLocalAxisFromEulerDeg(25, -35, 40, 1, ay);
    computeLocalAxisFromEulerDeg(25, -35, 40, 2, az);

    const modelMat = new Float32Array([
      ax[0] * 2, ax[1] * 2, ax[2] * 2, 0,
      ay[0] * 3, ay[1] * 3, ay[2] * 3, 0,
      az[0] * 0.5, az[1] * 0.5, az[2] * 0.5, 0,
      4, -2, 8, 1,
    ]);

    const outAxis = new Float32Array(3);
    expect(extractBasisAxisFromMat4ColMajor(modelMat, 0, outAxis)).toBe(true);
    expect(outAxis[0]).toBeCloseTo(ax[0], 5);
    expect(outAxis[1]).toBeCloseTo(ax[1], 5);
    expect(outAxis[2]).toBeCloseTo(ax[2], 5);

    const outEuler = new Float32Array(3);
    expect(extractEulerDegFromMat4ColMajor(modelMat, outEuler)).toBe(true);
    expect(outEuler[0]).toBeCloseTo(25, 4);
    expect(outEuler[1]).toBeCloseTo(-35, 4);
    expect(outEuler[2]).toBeCloseTo(40, 4);
  });

  it('composes world and local axis-angle rotations cleanly on an already-rotated object', () => {
    // Object already rotated by (35, 50, -25) in RedGPU Rx*Ry*Rz order
    const initRot = new Float32Array(9);
    composeRotationMat3FromEulerDeg(35, 50, -25, initRot);

    // 1. World-space +90 deg rotation around World Z (0, 0, 1):
    //    Every column (x, y, z) of initRot must map to (-y, x, z)
    const deltaWorldZ = new Float32Array(9);
    composeAxisAngleMat3Deg([0, 0, 1], 90, deltaWorldZ);
    const rotatedWorld = new Float32Array(9);
    multiplyMat3ColMajor(deltaWorldZ, initRot, rotatedWorld);

    const outEuler = new Float32Array(3);
    extractEulerDegFromMat3ColMajor(rotatedWorld, outEuler);
    const recomposed = new Float32Array(9);
    composeRotationMat3FromEulerDeg(outEuler[0], outEuler[1], outEuler[2], recomposed);

    for (let col = 0; col < 3; col += 1) {
      const base = col * 3;
      expect(recomposed[base]).toBeCloseTo(-initRot[base + 1], 4);
      expect(recomposed[base + 1]).toBeCloseTo(initRot[base], 4);
      expect(recomposed[base + 2]).toBeCloseTo(initRot[base + 2], 4);
    }

    // 2. Local-space +45 deg rotation around the object's own local X axis:
    //    Local X column must remain invariant after composition & Euler round-trip
    const localX = new Float32Array([initRot[0], initRot[1], initRot[2]]);
    const deltaLocalX = new Float32Array(9);
    composeAxisAngleMat3Deg(localX, 45, deltaLocalX);
    const rotatedLocal = new Float32Array(9);
    multiplyMat3ColMajor(deltaLocalX, initRot, rotatedLocal);

    extractEulerDegFromMat3ColMajor(rotatedLocal, outEuler);
    composeRotationMat3FromEulerDeg(outEuler[0], outEuler[1], outEuler[2], recomposed);
    expect(recomposed[0]).toBeCloseTo(localX[0], 4);
    expect(recomposed[1]).toBeCloseTo(localX[1], 4);
    expect(recomposed[2]).toBeCloseTo(localX[2], 4);
  });

  it('computes right-handed pivot orbit world deltas for multi-select rotation', () => {
    const rotY90 = new Float32Array(9);
    composeAxisAngleMat3Deg([0, 1, 0], 90, rotY90);

    const delta = new Float32Array(3);
    // Point at (3, 1, 0) orbiting around pivot (1, 1, 0) => rel=(2,0,0) -> (0,0,-2) => delta=(-2,0,-2)
    computeOrbitWorldDelta(rotY90, [3, 1, 0], [1, 1, 0], delta);
    expect(delta[0]).toBeCloseTo(-2, 5);
    expect(delta[1]).toBeCloseTo(0, 5);
    expect(delta[2]).toBeCloseTo(-2, 5);

    // Zero-degree rotation produces exact zero delta
    const rotZero = new Float32Array(9);
    composeAxisAngleMat3Deg([0, 1, 0], 0, rotZero);
    computeOrbitWorldDelta(rotZero, [3, 1, 0], [1, 1, 0], delta);
    expect(delta[0]).toBeCloseTo(0, 6);
    expect(delta[1]).toBeCloseTo(0, 6);
    expect(delta[2]).toBeCloseTo(0, 6);
  });

  it('composes live 3D world 4x4 column-major matrices for root and child nodes with zero frame lag', () => {
    const parentMat = new Float32Array(16);
    // Parent at (10, 0, 0), rotated +90 deg around Y, uniform scale 2
    composeLiveWorldMat4ColMajor(null, 10, 0, 0, 0, 90, 0, 2, 2, 2, parentMat);
    expect(parentMat[12]).toBeCloseTo(10, 5);
    expect(parentMat[13]).toBeCloseTo(0, 5);
    expect(parentMat[14]).toBeCloseTo(0, 5);

    // Child at local (3, 1, 0), rotated +45 deg around Z
    // Under parent (+90 deg Y, scale 2): local X maps to world -Z, so (3, 1, 0) -> (0, 2, -6) + (10, 0, 0) = (10, 2, -6)
    const childWorld = new Float32Array(16);
    composeLiveWorldMat4ColMajor(parentMat, 3, 1, 0, 0, 0, 45, 1, 1, 1, childWorld);
    expect(childWorld[12]).toBeCloseTo(10, 5);
    expect(childWorld[13]).toBeCloseTo(2, 5);
    expect(childWorld[14]).toBeCloseTo(-6, 5);

    // Verify Euler decomposition at non-gimbal-lock parent rotation (Ry=30, child Rz=45)
    const parent30 = new Float32Array(16);
    composeLiveWorldMat4ColMajor(null, 0, 0, 0, 0, 30, 0, 1, 1, 1, parent30);
    const child30 = new Float32Array(16);
    composeLiveWorldMat4ColMajor(parent30, 0, 0, 0, 0, 0, 45, 1, 1, 1, child30);
    const outEuler = new Float32Array(3);
    expect(extractEulerDegFromMat4ColMajor(child30, outEuler)).toBe(true);
    expect(outEuler[0]).toBeCloseTo(0, 3);
    expect(outEuler[1]).toBeCloseTo(30, 3);
    expect(outEuler[2]).toBeCloseTo(45, 3);
  });
});
