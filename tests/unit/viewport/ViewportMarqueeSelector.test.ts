import { describe, expect, it } from 'vitest';
import {
  MARQUEE_MODE,
  computeMarqueeSelection,
  doesScreenRectIntersect,
  projectWorldAabbToScreenRect,
  resolveNodeWorldBounds,
} from '../../../src/editor/viewport/interaction/ViewportMarqueeSelector';

// Column-major identity projection-view matrix (NDC === world coords, w === 1)
const IDENTITY_MAT4 = new Float32Array([
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
]);

describe('ViewportMarqueeSelector', () => {
  it('projects world AABB onto screen space and detects marquee intersection', () => {
    const outRect = new Float32Array(4);
    // Box in NDC [-0.5, 0] x [0, 0.5] on 200x100 pane -> screen X [50, 100], Y [25, 50]
    const ok = projectWorldAabbToScreenRect(
      -0.5,
      0,
      0.2,
      0,
      0.5,
      0.4,
      IDENTITY_MAT4,
      200,
      100,
      outRect
    );
    expect(ok).toBe(true);
    expect(outRect[0]).toBeCloseTo(50, 4);
    expect(outRect[1]).toBeCloseTo(25, 4);
    expect(outRect[2]).toBeCloseTo(100, 4);
    expect(outRect[3]).toBeCloseTo(50, 4);

    // Overlapping marquee
    expect(doesScreenRectIntersect(outRect, 90, 40, 150, 80)).toBe(true);
    // Non-overlapping marquee
    expect(doesScreenRectIntersect(outRect, 110, 60, 180, 90)).toBe(false);
  });

  it('rejects objects completely behind the camera (w <= 0)', () => {
    // Projection matrix where clip.w = -z (standard RH camera looking down -Z)
    const perspLike = new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, -1, -1,
      0, 0, 0, 0,
    ]);
    const outRect = new Float32Array(4);
    // Box at z = +2..+4 is behind camera (w = -z < 0)
    const ok = projectWorldAabbToScreenRect(-1, -1, 2, 1, 1, 4, perspLike, 400, 300, outRect);
    expect(ok).toBe(false);
  });

  it('computes REPLACE, ADD (Shift), and TOGGLE (Ctrl) selection sets accurately', () => {
    expect(computeMarqueeSelection(['a', 'b'], ['b', 'c', 'c'], MARQUEE_MODE.REPLACE)).toEqual([
      'b',
      'c',
    ]);
    expect(computeMarqueeSelection(['a', 'b'], ['b', 'c'], MARQUEE_MODE.ADD)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(computeMarqueeSelection(['a', 'b'], ['b', 'c'], MARQUEE_MODE.TOGGLE)).toEqual([
      'a',
      'c',
    ]);
    expect(computeMarqueeSelection(['a', 'b'], [], MARQUEE_MODE.REPLACE)).toEqual([]);
  });

  it('resolves world bounds from combinedBoundingAABB or transform fallback', () => {
    const out = new Float32Array(6);
    const withAabb = {
      combinedBoundingAABB: { minX: -2, minY: 0, minZ: -1, maxX: 2, maxY: 4, maxZ: 1 },
    };
    expect(resolveNodeWorldBounds(withAabb, out)).toBe(true);
    expect(Array.from(out)).toEqual([-2, 0, -1, 2, 4, 1]);

    const fallback = { x: 5, y: 2, z: -3, scaleX: 2, scaleY: 4, scaleZ: 2 };
    expect(resolveNodeWorldBounds(fallback, out)).toBe(true);
    expect(Array.from(out)).toEqual([4, 0, -4, 6, 4, -2]);
  });
});
