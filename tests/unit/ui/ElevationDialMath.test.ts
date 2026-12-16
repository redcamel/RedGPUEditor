import { describe, expect, it } from 'vitest';
import {
  clampElevationDeg,
  elevationToUnitXY,
  getElevationPhaseLabel,
  pointerToElevationDeg,
} from '../../../src/ui/components/lighting/ElevationDialMath';

describe('ElevationDialMath', () => {
  it('clamps elevation angles cleanly within [-15, 90]', () => {
    expect(clampElevationDeg(-40)).toBe(-15);
    expect(clampElevationDeg(120)).toBe(90);
    expect(clampElevationDeg(35.5)).toBe(35.5);
    expect(clampElevationDeg(Number.NaN)).toBe(0);
  });

  it('converts pointer deltas to elevation degrees with optional snap', () => {
    expect(pointerToElevationDeg(10, 0)).toBe(0);
    expect(pointerToElevationDeg(10, -10)).toBe(45);
    expect(pointerToElevationDeg(0, -10)).toBe(90);
    expect(pointerToElevationDeg(10, -11, 5)).toBe(50);
    expect(pointerToElevationDeg(10, 10)).toBe(-15);
  });

  it('maps elevation angles to SVG unit coordinates and phase labels', () => {
    const horizon = elevationToUnitXY(0);
    expect(horizon.x).toBeCloseTo(1, 5);
    expect(horizon.y).toBeCloseTo(0, 5);

    const zenith = elevationToUnitXY(90);
    expect(zenith.x).toBeCloseTo(0, 5);
    expect(zenith.y).toBeCloseTo(-1, 5);

    expect(getElevationPhaseLabel(-5)).toBe('Night');
    expect(getElevationPhaseLabel(6)).toBe('Golden');
    expect(getElevationPhaseLabel(35)).toBe('Day');
    expect(getElevationPhaseLabel(75)).toBe('Noon');
  });
});
