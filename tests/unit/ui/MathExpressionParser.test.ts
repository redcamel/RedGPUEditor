import { describe, expect, it } from 'vitest';
import { parseMathExpression } from '../../../src/ui/utils/parseMathExpression';

describe('parseMathExpression', () => {
  it('evaluates plain numbers, unary signs, decimals, and scientific notation', () => {
    expect(parseMathExpression('42')).toBe(42);
    expect(parseMathExpression(' -3.25 ')).toBe(-3.25);
    expect(parseMathExpression('+1.5')).toBe(1.5);
    expect(parseMathExpression('.5')).toBe(0.5);
    expect(parseMathExpression('1e-3')).toBeCloseTo(0.001, 8);
    expect(parseMathExpression('-0')).toBe(0);
  });

  it('respects operator precedence, parentheses, and pi constant', () => {
    expect(parseMathExpression('360 / 6')).toBe(60);
    expect(parseMathExpression('2 + 3 * 4')).toBe(14);
    expect(parseMathExpression('(2 + 3) * 4')).toBe(20);
    expect(parseMathExpression('12.35 + 1.5')).toBeCloseTo(13.85, 6);
    expect(parseMathExpression('-(10 - 3) * 2')).toBe(-14);
    expect(parseMathExpression('2 * pi')).toBeCloseTo(Math.PI * 2, 6);
    expect(parseMathExpression('PI / 2')).toBeCloseTo(Math.PI / 2, 6);
  });

  it('rejects malformed expressions, trailing tokens, and division by zero', () => {
    expect(parseMathExpression('')).toBeNull();
    expect(parseMathExpression('   ')).toBeNull();
    expect(parseMathExpression('10 / 0')).toBeNull();
    expect(parseMathExpression('10 / (2 - 2)')).toBeNull();
    expect(parseMathExpression('(1 + 2')).toBeNull();
    expect(parseMathExpression('1 + 2)')).toBeNull();
    expect(parseMathExpression('1 + * 2')).toBeNull();
    expect(parseMathExpression('alert(1)')).toBeNull();
    expect(parseMathExpression('12px')).toBeNull();
  });
});
