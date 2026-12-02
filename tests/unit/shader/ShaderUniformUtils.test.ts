import { describe, expect, it } from 'vitest';
import {
  buildRedGpuUniformMap,
  colorFloatArrayToHex,
  extractUniformReferences,
  formatWgslCompilationMessages,
  hexToColorFloatRgba,
} from '../../../src/editor/shader/ShaderUniformUtils';

describe('ShaderUniformUtils', () => {
  it('extracts unique WGSL uniform references while skipping built-in opacity', () => {
    const body = `
      let a = uniforms.uTime * uniforms.uSpeed;
      let b = uniforms.uColor.rgb * uniforms.opacity + uniforms.uSpeed;
      return vec4<f32>(b, uniforms.uAlpha);
    `;
    expect(extractUniformReferences(body)).toEqual(['uTime', 'uSpeed', 'uColor', 'uAlpha']);
  });

  it('builds a complete RedGPU uniform map including auto-filled referenced uniforms', () => {
    const map = buildRedGpuUniformMap(
      [
        { name: 'uTime', kind: 'float', value: 1.5 },
        { name: 'opacity', kind: 'float', value: 0.5 },
        { name: ' ', kind: 'float', value: 1 },
        { name: 'uTintColor', kind: 'color', value: [0.2, 0.4, 0.8, 1] },
      ],
      'return vec4<f32>(uniforms.uTintColor.rgb * uniforms.uTime + uniforms.uMissingColor.rgb * uniforms.uMissingScalar, 1.0);'
    );

    expect(map).toEqual({
      uTime: 1.5,
      uTintColor: [0.2, 0.4, 0.8, 1],
      uMissingColor: [1, 1, 1, 1],
      uMissingScalar: 0,
    });
  });

  it('formats WGSL error messages and ignores non-error diagnostics', () => {
    expect(
      formatWgslCompilationMessages([
        { type: 'info', lineNum: 1, linePos: 1, message: 'ok' },
        { type: 'warning', lineNum: 4, linePos: 3, message: 'unused var' },
      ])
    ).toBeNull();

    expect(
      formatWgslCompilationMessages([
        { type: 'warning', lineNum: 2, linePos: 1, message: 'warn' },
        { type: 'error', lineNum: 12, linePos: 9, message: 'unresolved identifier' },
        { type: 'error', message: 'pipeline validation failed' },
      ])
    ).toBe('Line 12:9 — unresolved identifier\npipeline validation failed');
  });

  it('converts between float RGBA arrays and hex strings', () => {
    expect(colorFloatArrayToHex([1, 0.5, 0, 1])).toBe('#ff8000');
    expect(colorFloatArrayToHex(0)).toBe('#38bdf8');
    expect(hexToColorFloatRgba('#f80')).toEqual([1, 0x88 / 255, 0, 1]);
    expect(hexToColorFloatRgba('#336699')).toEqual([0x33 / 255, 0x66 / 255, 0x99 / 255, 1]);
    expect(hexToColorFloatRgba('invalid')).toEqual([1, 1, 1, 1]);
  });
});
