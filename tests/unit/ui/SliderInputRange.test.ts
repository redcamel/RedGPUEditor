import { describe, expect, it } from 'vitest';
import { clampSliderInputValue, resolveHardBounds } from '../../../src/ui/components/inputs/SliderInput';

describe('SliderInput Soft/Hard bounds', () => {
  it('defaults hard bounds to slider soft bounds when omitted', () => {
    expect(resolveHardBounds(0, 10)).toEqual({ min: 0, max: 10 });
    expect(resolveHardBounds(0.01, 10, undefined, undefined)).toEqual({ min: 0.01, max: 10 });
  });

  it('expands hard bounds outward and never shrinks inside slider bounds', () => {
    expect(resolveHardBounds(0, 10, undefined, 1000)).toEqual({ min: 0, max: 1000 });
    expect(resolveHardBounds(0.01, 10, -5, 1000)).toEqual({ min: -5, max: 1000 });
    // hardMax smaller than slider max or hardMin larger than slider min is safely guarded
    expect(resolveHardBounds(0, 10, 5, 3)).toEqual({ min: 0, max: 10 });
  });

  it('clamps slider drags to soft bounds while allowing numeric entry up to hardMax', () => {
    const soft = clampSliderInputValue(45.678, 0, 10, 2);
    expect(soft).toBe(10);

    const bounds = resolveHardBounds(0, 10, undefined, 1000);
    const typed = clampSliderInputValue(45.678, bounds.min, bounds.max, 2);
    expect(typed).toBe(45.68);

    const capped = clampSliderInputValue(5000, bounds.min, bounds.max, 2);
    expect(capped).toBe(1000);

    const nanFallback = clampSliderInputValue(Number.NaN, 0.01, 1000, 2);
    expect(nanFallback).toBe(0.01);
  });
});
