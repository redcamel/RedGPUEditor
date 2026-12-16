import { describe, expect, it } from 'vitest';
import {
  TIME_OF_DAY_PRESETS,
  computeSunFromTimeOfDay,
  estimateTimeOfDayFromSun,
  formatTimeOfDay,
} from '../../../src/ui/components/lighting/sunTimeOfDayMath';

describe('sunTimeOfDayMath', () => {
  it('computes high south sun with crisp daylight at solar noon (12:00)', () => {
    const noon = computeSunFromTimeOfDay(12);
    expect(noon.azimuth).toBe(180);
    expect(noon.elevation).toBeGreaterThan(55);
    expect(noon.intensity).toBeGreaterThanOrEqual(100000);
    expect(noon.colorHex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('produces lower elevation and lower intensity at dawn/golden/night than noon', () => {
    const dawn = computeSunFromTimeOfDay(5.8);
    const noon = computeSunFromTimeOfDay(12.0);
    const golden = computeSunFromTimeOfDay(17.8);
    const night = computeSunFromTimeOfDay(22.0);

    expect(dawn.elevation).toBeLessThan(noon.elevation);
    expect(golden.elevation).toBeLessThan(noon.elevation);
    expect(night.elevation).toBeLessThan(0);

    expect(dawn.azimuth).toBeLessThan(180);
    expect(golden.azimuth).toBeGreaterThan(180);

    expect(night.intensity).toBeLessThan(dawn.intensity);
    expect(dawn.intensity).toBeLessThan(noon.intensity);
    expect(golden.intensity).toBeLessThan(noon.intensity);
  });

  it('round-trips solar azimuth to approximate 24-hour clock without wrap jumps', () => {
    const noonSun = computeSunFromTimeOfDay(12);
    expect(estimateTimeOfDayFromSun(noonSun)).toBeCloseTo(12, 0);

    const lateNight = computeSunFromTimeOfDay(23.9);
    expect(estimateTimeOfDayFromSun(lateNight)).toBeGreaterThan(23);
  });

  it('formats fractional hours into HH:MM and exposes valid presets', () => {
    expect(formatTimeOfDay(0)).toBe('00:00');
    expect(formatTimeOfDay(6.25)).toBe('06:15');
    expect(formatTimeOfDay(12)).toBe('12:00');
    expect(formatTimeOfDay(17.5)).toBe('17:30');
    expect(TIME_OF_DAY_PRESETS.length).toBe(4);
  });
});
