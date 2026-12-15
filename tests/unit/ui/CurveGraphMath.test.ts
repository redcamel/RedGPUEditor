import { describe, expect, it } from 'vitest';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  TANGENT_MODE,
  type AnimationTrack,
} from '../../../src/editor/core/AnimationTypes';
import {
  buildTrackCurveSvgPath,
  computeAlignedOppositeTangent,
  computeCurveValueRange,
  curveYToValue,
  timeToCurveX,
  valueToCurveY,
  type CurveViewportTransform,
} from '../../../src/ui/panels/timeline/curveGraphMath';

const BASE_VIEW: CurveViewportTransform = {
  pixelsPerSecond: 100,
  scrollTime: 0,
  minValue: 0,
  maxValue: 10,
  heightPx: 220,
  paddingTop: 10,
  paddingBottom: 10,
};

function makeTrack(
  keyframes: AnimationTrack['keyframes']
): AnimationTrack {
  return {
    id: 'trk-1',
    nodeId: 'node-1',
    property: ANIMATION_PROPERTY.POS_Y,
    enabled: true,
    keyframes,
  };
}

describe('curveGraphMath', () => {
  it('computes value range with padding and fallback for empty/flat tracks', () => {
    expect(computeCurveValueRange([])).toEqual({ minValue: -1, maxValue: 1 });

    const flat = makeTrack([
      {
        id: 'k1',
        time: 0,
        value: 5,
        interpolation: ANIMATION_INTERPOLATION.LINEAR,
        tangentMode: TANGENT_MODE.AUTO,
        inTangent: [0, 0],
        outTangent: [0, 0],
      },
    ]);
    expect(computeCurveValueRange([flat])).toEqual({ minValue: 4, maxValue: 6 });

    const spanned = makeTrack([
      {
        id: 'k1',
        time: 0,
        value: 0,
        interpolation: ANIMATION_INTERPOLATION.BEZIER,
        tangentMode: TANGENT_MODE.AUTO,
        inTangent: [0, 0],
        outTangent: [0.3, 2],
      },
      {
        id: 'k2',
        time: 1,
        value: 10,
        interpolation: ANIMATION_INTERPOLATION.BEZIER,
        tangentMode: TANGENT_MODE.AUTO,
        inTangent: [-0.3, 0],
        outTangent: [0, 0],
      },
    ]);
    const range = computeCurveValueRange([spanned]);
    expect(range.minValue).toBeLessThan(0);
    expect(range.maxValue).toBeGreaterThan(10);
  });

  it('round-trips value <-> SVG Y coordinate and maps time -> X', () => {
    expect(timeToCurveX(2.5, BASE_VIEW)).toBe(250);
    expect(valueToCurveY(10, BASE_VIEW)).toBeCloseTo(10, 5);
    expect(valueToCurveY(0, BASE_VIEW)).toBeCloseTo(210, 5);

    const py = valueToCurveY(3.75, BASE_VIEW);
    expect(curveYToValue(py, BASE_VIEW)).toBeCloseTo(3.75, 5);
  });

  it('builds SVG paths for Bezier (clamped tangents), Linear, and Step segments', () => {
    const track = makeTrack([
      {
        id: 'k1',
        time: 0,
        value: 0,
        interpolation: ANIMATION_INTERPOLATION.BEZIER,
        tangentMode: TANGENT_MODE.BROKEN,
        inTangent: [0, 0],
        outTangent: [5, 2], // exceeds dt=1 -> must clamp to dt=1
      },
      {
        id: 'k2',
        time: 1,
        value: 5,
        interpolation: ANIMATION_INTERPOLATION.LINEAR,
        tangentMode: TANGENT_MODE.AUTO,
        inTangent: [-5, 0], // exceeds -dt=-1 -> must clamp to -1
        outTangent: [0, 0],
      },
      {
        id: 'k3',
        time: 2,
        value: 10,
        interpolation: ANIMATION_INTERPOLATION.STEP,
        tangentMode: TANGENT_MODE.AUTO,
        inTangent: [0, 0],
        outTangent: [0, 0],
      },
      {
        id: 'k4',
        time: 3,
        value: 2,
        interpolation: ANIMATION_INTERPOLATION.LINEAR,
        tangentMode: TANGENT_MODE.AUTO,
        inTangent: [0, 0],
        outTangent: [0, 0],
      },
    ]);

    const d = buildTrackCurveSvgPath(track, BASE_VIEW);
    // Clamped C1x = 100.00 (not 500.00), C2x = 0.00 (not -400.00)
    expect(d).toContain('C 100.00 ');
    expect(d).toContain(', 0.00 ');
    // Linear segment to x=200
    expect(d).toContain(' L 200.00 10.00');
    // Step segment holds y=10.00 until x=300 then drops
    expect(d).toContain(' L 300.00 10.00 L 300.00 170.00');
  });

  it('computes collinear opposite tangent preserving opposite length and sign', () => {
    const opp = computeAlignedOppositeTangent(0.4, 0.3, [-1.0, 0], -1);
    expect(opp[0]).toBeCloseTo(-0.8, 5);
    expect(opp[1]).toBeCloseTo(-0.6, 5);

    const oppRight = computeAlignedOppositeTangent(-0.3, -0.4, [0.5, 0], 1);
    expect(oppRight[0]).toBeCloseTo(0.3, 5);
    expect(oppRight[1]).toBeCloseTo(0.4, 5);
  });
});
