import { describe, expect, it } from 'vitest';
import {
  UI_ANCHOR_2D,
  convertAnchorPreservingPosition2D,
  createDefaultTransform2DSnapshot,
  resolveAnchoredPosition2D,
} from '../../../src/editor/core/UI2DTypes';

describe('Anchor2DMath (RedGPU Camera2D CSS pixel space)', () => {
  it('resolves all 9 anchors into top-left origin (+X right, +Y down) pixel coordinates', () => {
    const out = new Float32Array(2);
    const base = createDefaultTransform2DSnapshot();
    const cases: Array<[typeof base.anchor, number, number]> = [
      [UI_ANCHOR_2D.TOP_LEFT, 0, 0],
      [UI_ANCHOR_2D.TOP_CENTER, 640, 0],
      [UI_ANCHOR_2D.TOP_RIGHT, 1280, 0],
      [UI_ANCHOR_2D.MIDDLE_LEFT, 0, 360],
      [UI_ANCHOR_2D.CENTER, 640, 360],
      [UI_ANCHOR_2D.MIDDLE_RIGHT, 1280, 360],
      [UI_ANCHOR_2D.BOTTOM_LEFT, 0, 720],
      [UI_ANCHOR_2D.BOTTOM_CENTER, 640, 720],
      [UI_ANCHOR_2D.BOTTOM_RIGHT, 1280, 720],
    ];

    for (const [anchor, expectedX, expectedY] of cases) {
      resolveAnchoredPosition2D({ ...base, anchor, offsetX: 12, offsetY: -8 }, 1280, 720, out);
      expect(out[0]).toBe(expectedX + 12);
      expect(out[1]).toBe(expectedY - 8);
    }
  });

  it('preserves visual screen position when switching anchors', () => {
    const before = {
      ...createDefaultTransform2DSnapshot(),
      anchor: UI_ANCHOR_2D.TOP_LEFT,
      offsetX: 1000,
      offsetY: 600,
    };
    const after = convertAnchorPreservingPosition2D(before, UI_ANCHOR_2D.BOTTOM_RIGHT, 1280, 720);
    expect(after.anchor).toBe(UI_ANCHOR_2D.BOTTOM_RIGHT);
    expect(after.offsetX).toBe(-280);
    expect(after.offsetY).toBe(-120);

    const outBefore = new Float32Array(2);
    const outAfter = new Float32Array(2);
    resolveAnchoredPosition2D(before, 1280, 720, outBefore);
    resolveAnchoredPosition2D(after, 1280, 720, outAfter);
    expect(outAfter[0]).toBeCloseTo(outBefore[0], 4);
    expect(outAfter[1]).toBeCloseTo(outBefore[1], 4);
  });
});
