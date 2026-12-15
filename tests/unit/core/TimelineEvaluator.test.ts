import { describe, expect, it } from 'vitest';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  TANGENT_MODE,
  createDefaultKeyframe,
  recomputeAutoTangents,
  type AnimationTrack,
} from '../../../src/editor/core/AnimationTypes';
import {
  evaluateCubicBezierSegment,
  evaluateKeyframesAtTime,
  evaluateTrackAtTime,
} from '../../../src/editor/core/TimelineEvaluator';

describe('TimelineEvaluator', () => {
  it('evaluates linear and step interpolation accurately and guards boundary & dt=0 cases', () => {
    expect(Number.isNaN(evaluateKeyframesAtTime([], 0.5))).toBe(true);

    const k0 = createDefaultKeyframe(0, 10, { interpolation: ANIMATION_INTERPOLATION.LINEAR });
    const k1 = createDefaultKeyframe(2, 30, { interpolation: ANIMATION_INTERPOLATION.STEP });
    const k2 = createDefaultKeyframe(4, 100, { interpolation: ANIMATION_INTERPOLATION.LINEAR });

    expect(evaluateKeyframesAtTime([k0, k1, k2], -1)).toBe(10);
    expect(evaluateKeyframesAtTime([k0, k1, k2], 1)).toBeCloseTo(20, 5);
    expect(evaluateKeyframesAtTime([k0, k1, k2], 3)).toBe(30); // step holds k1 value
    expect(evaluateKeyframesAtTime([k0, k1, k2], 5)).toBe(100);

    // dt === 0 guard must never return NaN
    const dupA = createDefaultKeyframe(1, 5, { interpolation: ANIMATION_INTERPOLATION.BEZIER });
    const dupB = createDefaultKeyframe(1, 9, { interpolation: ANIMATION_INTERPOLATION.BEZIER });
    expect(evaluateKeyframesAtTime([dupA, dupB], 1)).toBe(5);
  });

  it('solves Cubic Bezier segments monotonically with flat auto-tangents and no overshoot', () => {
    const k0 = createDefaultKeyframe(0, 0, {
      interpolation: ANIMATION_INTERPOLATION.BEZIER,
      tangentMode: TANGENT_MODE.AUTO,
    });
    const k1 = createDefaultKeyframe(1, 10, {
      interpolation: ANIMATION_INTERPOLATION.BEZIER,
      tangentMode: TANGENT_MODE.AUTO,
    });
    const kfs = [k0, k1];
    recomputeAutoTangents(kfs);

    const vMid = evaluateKeyframesAtTime(kfs, 0.5);
    expect(vMid).toBeCloseTo(5, 3);
    const vQuarter = evaluateKeyframesAtTime(kfs, 0.25);
    expect(vQuarter).toBeGreaterThan(0);
    expect(vQuarter).toBeLessThan(2.5); // ease-in starts slower than linear 2.5

    // Clamping out-of-range control X must still return finite value in range
    const clamped = evaluateCubicBezierSegment(0, 0, 5, 0, -5, 10, 1, 10, 0.5);
    expect(Number.isFinite(clamped)).toBe(true);
    expect(clamped).toBeCloseTo(5, 2);
  });

  it('returns NaN for disabled tracks', () => {
    const track: AnimationTrack = {
      id: 't1',
      nodeId: 'n1',
      property: ANIMATION_PROPERTY.POS_X,
      enabled: false,
      keyframes: [createDefaultKeyframe(0, 1)],
    };
    expect(Number.isNaN(evaluateTrackAtTime(track, 0))).toBe(true);
    track.enabled = true;
    expect(evaluateTrackAtTime(track, 0)).toBe(1);
  });
});
