import { describe, expect, it } from 'vitest';
import {
  isHexColorModified,
  isNumberModified,
  isVec3Modified,
} from '../../../src/ui/components/inputs/propertyResetUtils';

describe('propertyResetUtils', () => {
  it('compares numbers with floating-point epsilon tolerance', () => {
    expect(isNumberModified(1, 1)).toBe(false);
    expect(isNumberModified(1.00001, 1)).toBe(false);
    expect(isNumberModified(1.001, 1)).toBe(true);
    expect(isNumberModified(Number.NaN, 1)).toBe(false);
  });

  it('compares hex colors case-insensitively and ignores outer whitespace', () => {
    expect(isHexColorModified('#ffffff', '#FFFFFF')).toBe(false);
    expect(isHexColorModified(' #5b8af0 ', '#5B8AF0')).toBe(false);
    expect(isHexColorModified('#6688cc', '#ffffff')).toBe(true);
  });

  it('detects any modified axis in vec3 comparisons', () => {
    expect(isVec3Modified(0, 0, 0, 0, 0, 0)).toBe(false);
    expect(isVec3Modified(1, 1, 1, 1, 1, 1.00002)).toBe(false);
    expect(isVec3Modified(0, 0.25, 0, 0, 0, 0)).toBe(true);
    expect(isVec3Modified(1, 1, 2, 1, 1, 1)).toBe(true);
  });
});
