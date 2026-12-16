import { describe, expect, it } from 'vitest';
import {
  compassAngleToUnitXY,
  getCompassDirectionLabel,
  normalizeAngle360,
  pointerToCompassAngle,
  snapAngle,
} from '../../../src/ui/components/lighting/CompassDialMath';

describe('CompassDialMath', () => {
  it('normalizes negative, overflow, and non-finite angles into [0, 360)', () => {
    expect(normalizeAngle360(0)).toBe(0);
    expect(normalizeAngle360(360)).toBe(0);
    expect(normalizeAngle360(-90)).toBe(270);
    expect(normalizeAngle360(450)).toBe(90);
    expect(normalizeAngle360(Number.NaN)).toBe(0);
  });

  it('converts pointer deltas to clockwise compass angles and supports 15-degree snapping', () => {
    // 0° = North (up: dy < 0), 90° = East (right: dx > 0), 180° = South, 270° = West
    expect(pointerToCompassAngle(0, -10)).toBe(0);
    expect(pointerToCompassAngle(10, 0)).toBe(90);
    expect(pointerToCompassAngle(0, 10)).toBe(180);
    expect(pointerToCompassAngle(-10, 0)).toBe(270);
    expect(pointerToCompassAngle(10, -10)).toBe(45);

    expect(snapAngle(23, 15)).toBe(30);
    expect(snapAngle(355, 15)).toBe(0);
    expect(pointerToCompassAngle(10, -3, 15)).toBe(75);
  });

  it('maps angles to accurate 8-way cardinal/intercardinal labels', () => {
    expect(getCompassDirectionLabel(0)).toBe('N');
    expect(getCompassDirectionLabel(350)).toBe('N');
    expect(getCompassDirectionLabel(45)).toBe('NE');
    expect(getCompassDirectionLabel(90)).toBe('E');
    expect(getCompassDirectionLabel(135)).toBe('SE');
    expect(getCompassDirectionLabel(180)).toBe('S');
    expect(getCompassDirectionLabel(225)).toBe('SW');
    expect(getCompassDirectionLabel(270)).toBe('W');
    expect(getCompassDirectionLabel(315)).toBe('NW');
  });

  it('produces unit SVG screen vectors for cardinal angles', () => {
    const north = compassAngleToUnitXY(0);
    expect(north.x).toBeCloseTo(0, 5);
    expect(north.y).toBeCloseTo(-1, 5);

    const east = compassAngleToUnitXY(90);
    expect(east.x).toBeCloseTo(1, 5);
    expect(east.y).toBeCloseTo(0, 5);

    const south = compassAngleToUnitXY(180);
    expect(south.x).toBeCloseTo(0, 5);
    expect(south.y).toBeCloseTo(1, 5);
  });
});
