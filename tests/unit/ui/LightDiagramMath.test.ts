import { describe, expect, it } from 'vitest';
import {
  POINT_LIGHT_PRESETS,
  POINT_RADIUS_MIN,
  POINT_RADIUS_SOFT_MAX,
  SPOT_LIGHT_PRESETS,
  clampSpotAngles,
  computePointGlowStrength,
  computeSpotConeMetrics,
  detectMatchingLightPresetId,
  estimateKelvinFromHex,
  findMatchingKelvinPresetId,
  formatSpanMeters,
  kelvinToHex,
  pointerToSpotAngleDeg,
  radiusToDiagramRatio,
  ratioToPointRadius,
  spotAngleToSectorPoint,
} from '../../../src/ui/components/lighting/lightDiagramMath';

describe('lightDiagramMath', () => {
  it('clampSpotAngles enforces [1..85] inner, [1..89] outer, and inner <= outer coupling', () => {
    expect(clampSpotAngles(50, 30, 'inner')).toEqual({ innerCutoff: 50, outerCutoff: 50 });
    expect(clampSpotAngles(50, 30, 'outer')).toEqual({ innerCutoff: 30, outerCutoff: 30 });
    expect(clampSpotAngles(0, 95, 'inner')).toEqual({ innerCutoff: 1, outerCutoff: 89 });
    expect(clampSpotAngles(90, 90, 'inner')).toEqual({ innerCutoff: 85, outerCutoff: 89 });
  });

  it('pointerToSpotAngleDeg converts pointer offsets to half-angles with Shift 5° snap', () => {
    expect(pointerToSpotAngleDeg(50, 50, false)).toBe(45);
    expect(pointerToSpotAngleDeg(-50, 50, false)).toBe(45);
    expect(pointerToSpotAngleDeg(23, 50, true)).toBe(25);
    expect(pointerToSpotAngleDeg(0, 50, false)).toBe(1);
  });

  it('spotAngleToSectorPoint projects true half-angle fan points without overflow at 89°', () => {
    const p45 = spotAngleToSectorPoint(60, 10, 50, 45, 1);
    expect(p45.x).toBeCloseTo(60 + 50 * Math.SQRT1_2, 3);
    expect(p45.y).toBeCloseTo(10 + 50 * Math.SQRT1_2, 3);

    const p89 = spotAngleToSectorPoint(60, 10, 50, 89, -1);
    expect(p89.x).toBeGreaterThan(9);
    expect(p89.y).toBeGreaterThan(10);
  });

  it('computeSpotConeMetrics and formatSpanMeters handle normal and extreme 89° angles', () => {
    const m = computeSpotConeMetrics(10, 20, 45);
    expect(m.spanMeters).toBeCloseTo(20, 3);
    expect(m.spanLabel).toBe('20.0 m');
    expect(m.softnessPct).toBe(56);

    expect(formatSpanMeters(0)).toBe('0.0 m');
    expect(formatSpanMeters(145.6)).toBe('146 m');
    expect(formatSpanMeters(2450)).toBe('2.5 km');
  });

  it('radiusToDiagramRatio and ratioToPointRadius round-trip [0.5..30] with Shift 0.5m snap', () => {
    const r = radiusToDiagramRatio(12);
    expect(ratioToPointRadius(r, POINT_RADIUS_SOFT_MAX, false)).toBeCloseTo(12, 1);
    expect(ratioToPointRadius(0, POINT_RADIUS_SOFT_MAX, false)).toBe(POINT_RADIUS_MIN);
    expect(ratioToPointRadius(1, POINT_RADIUS_SOFT_MAX, false)).toBe(POINT_RADIUS_SOFT_MAX);
    // Shift snap to 0.5m increments
    const snapped = ratioToPointRadius(0.31, POINT_RADIUS_SOFT_MAX, true);
    expect((snapped * 2) % 1).toBe(0);
    // Visual ratio clamps cleanly above soft max
    expect(radiusToDiagramRatio(500)).toBe(1);
  });

  it('computePointGlowStrength and findMatchingKelvinPresetId normalize inputs', () => {
    expect(computePointGlowStrength(0)).toBe(0.25);
    expect(computePointGlowStrength(10000)).toBeCloseTo(1, 3);
    expect(findMatchingKelvinPresetId('#FFAA64')).toBe('2700k');
    expect(findMatchingKelvinPresetId(' #cfe4ff ')).toBe('7500k');
    expect(findMatchingKelvinPresetId('#123456')).toBeNull();
  });

  it('kelvinToHex and estimateKelvinFromHex convert blackbody temperatures smoothly', () => {
    const warm = kelvinToHex(2400);
    const cool = kelvinToHex(9000);
    expect(warm).toMatch(/^#[0-9a-f]{6}$/);
    expect(cool).toMatch(/^#[0-9a-f]{6}$/);
    expect(estimateKelvinFromHex(warm)).toBeLessThanOrEqual(2800);
    expect(estimateKelvinFromHex(cool)).toBeGreaterThanOrEqual(8400);
  });

  it('detectMatchingLightPresetId matches Point and Spot presets or falls back to custom', () => {
    const p = POINT_LIGHT_PRESETS[0];
    expect(
      detectMatchingLightPresetId({
        kind: 'pointLight',
        ...p.patch,
        innerCutoff: 15,
        outerCutoff: 30,
      })
    ).toBe(p.id);

    const s = SPOT_LIGHT_PRESETS[2];
    expect(
      detectMatchingLightPresetId({
        kind: 'spotLight',
        ...s.patch,
      })
    ).toBe(s.id);

    expect(
      detectMatchingLightPresetId({
        kind: 'spotLight',
        ...s.patch,
        outerCutoff: 77,
      })
    ).toBe('');
  });
});
