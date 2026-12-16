import { describe, expect, it } from 'vitest';
import {
  computeCameraFocusPose,
  extractTargetWorldAABB,
  mergeWorldAABBs,
  type FocusTargetLike,
} from '../../../src/editor/viewport/camera/cameraFramingMath';

function makeTarget(overrides: Partial<FocusTargetLike> = {}): FocusTargetLike {
  return {
    x: 0,
    y: 0,
    z: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    ...overrides,
  };
}

describe('cameraFramingMath', () => {
  it('frames tiny (0.05m), standard (1m), and large (20m) models proportionally by real AABB', () => {
    const tiny = computeCameraFocusPose(
      extractTargetWorldAABB(
        makeTarget({
          combinedBoundingAABB: {
            minX: -0.025,
            maxX: 0.025,
            minY: 0,
            maxY: 0.05,
            minZ: -0.025,
            maxZ: 0.025,
          },
        })
      ),
      { fovDeg: 60, aspect: 16 / 9 }
    );
    const medium = computeCameraFocusPose(
      extractTargetWorldAABB(
        makeTarget({
          combinedBoundingAABB: {
            minX: -0.5,
            maxX: 0.5,
            minY: 0,
            maxY: 1,
            minZ: -0.5,
            maxZ: 0.5,
          },
        })
      ),
      { fovDeg: 60, aspect: 16 / 9 }
    );
    const large = computeCameraFocusPose(
      extractTargetWorldAABB(
        makeTarget({
          combinedBoundingAABB: {
            minX: -10,
            maxX: 10,
            minY: 0,
            maxY: 20,
            minZ: -10,
            maxZ: 10,
          },
        })
      ),
      { fovDeg: 60, aspect: 16 / 9 }
    );

    // Distance scales linearly with model size (1x -> 20x)
    expect(tiny.distance).toBeGreaterThan(0.08);
    expect(tiny.distance).toBeLessThan(0.25);
    expect(large.distance / medium.distance).toBeCloseTo(20, 2);
    expect(medium.distance / tiny.distance).toBeCloseTo(20, 2);

    // Centers on real AABB midpoint, not pivot y=0
    expect(large.centerY).toBeCloseTo(10, 5);
  });

  it('merges multiple targets into a single union AABB and falls back safely for geometry-less nodes', () => {
    const meshA = makeTarget({
      boundingAABB: { minX: -2, maxX: 0, minY: 0, maxY: 2, minZ: -1, maxZ: 1 },
    });
    const emptyLight = makeTarget({
      x: 4,
      y: 2,
      z: 0,
      combinedBoundingAABB: { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 },
    });

    const merged = mergeWorldAABBs([meshA, emptyLight]);
    expect(merged).toEqual({
      minX: -2,
      minY: 0,
      minZ: -1,
      maxX: 4.75,
      maxY: 2.75,
      maxZ: 1,
    });
  });

  it('increases framing distance on narrow portrait viewports where horizontal FOV is limiting', () => {
    const box = { minX: -1, maxX: 1, minY: -1, maxY: 1, minZ: -1, maxZ: 1 };
    const wide = computeCameraFocusPose(box, { fovDeg: 60, aspect: 16 / 9 });
    const narrow = computeCameraFocusPose(box, { fovDeg: 60, aspect: 0.5 });
    expect(narrow.distance).toBeGreaterThan(wide.distance);
  });
});
