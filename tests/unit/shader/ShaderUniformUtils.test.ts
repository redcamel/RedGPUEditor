import { describe, expect, it } from 'vitest';
import {
  buildReadonlyShaderHeaderPreview,
  buildRedGpuUniformMap,
  colorFloatArrayToHex,
  computeFragmentBodyLineOffset,
  computeShaderWrapperHeaderLineCount,
  computeUserFragmentHeaderLineCount,
  createDefaultUniformEntry,
  extractUniformReferences,
  extractWgslDiagnostics,
  formatWgslCompilationMessages,
  hexToColorFloatRgba,
  isValidWgslIdentifier,
  parseWgslExceptionDiagnostics,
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
    expect(colorFloatArrayToHex(0)).toBe('#5b8af0');
    expect(hexToColorFloatRgba('#f80')).toEqual([1, 0x88 / 255, 0, 1]);
    expect(hexToColorFloatRgba('#336699')).toEqual([0x33 / 255, 0x66 / 255, 0x99 / 255, 1]);
    expect(hexToColorFloatRgba('invalid')).toEqual([1, 1, 1, 1]);
  });

  it('validates WGSL identifiers and generates unique default uniform entries for all 6 kinds', () => {
    expect(isValidWgslIdentifier('uWaveSpeed')).toBe(true);
    expect(isValidWgslIdentifier('_offset2')).toBe(true);
    expect(isValidWgslIdentifier('2bad')).toBe(false);
    expect(isValidWgslIdentifier('u-dash')).toBe(false);
    expect(isValidWgslIdentifier('opacity')).toBe(false);
    expect(isValidWgslIdentifier('return')).toBe(false);

    expect(createDefaultUniformEntry('vec2', ['uVec21'])).toEqual({
      name: 'uVec22',
      kind: 'vec2',
      value: [0, 0],
    });
    expect(createDefaultUniformEntry('vec3', [])).toEqual({
      name: 'uVec31',
      kind: 'vec3',
      value: [0, 0, 0],
    });
    expect(createDefaultUniformEntry('vec4', [])).toEqual({
      name: 'uVec41',
      kind: 'vec4',
      value: [0, 0, 0, 1],
    });
    expect(createDefaultUniformEntry('texture', [])).toEqual({
      name: 'uTex1',
      kind: 'texture',
      value: null,
    });
  });

  it('computes fragmentBody line offset and maps WebGPU diagnostics to user editor lines', () => {
    const body = `let uv = inputData.uv;\nlet bad = unknownSym;\nreturn vec4<f32>(uv, 0.0, 1.0);`;
    const full = [
      '// header 1',
      '// header 2',
      'struct Uniforms { uTime: f32 };',
      '@fragment fn main() -> @location(0) vec4<f32> {',
      body,
      '}',
    ].join('\n');

    const offset = computeFragmentBodyLineOffset(full, body);
    expect(offset).toBe(4);

    const diags = extractWgslDiagnostics(
      [
        { type: 'warning', lineNum: 5, linePos: 1, message: 'ignore warn' },
        { type: 'error', lineNum: 6, linePos: 11, length: 10, message: 'unresolved value' },
      ],
      offset,
      3
    );
    expect(diags).toEqual([
      { line: 2, col: 11, length: 10, message: 'unresolved value' },
    ]);
  });

  it('excludes texture uniforms from numeric RedGPU uniform map', () => {
    const map = buildRedGpuUniformMap(
      [
        { name: 'uTime', kind: 'float', value: 0 },
        { name: 'uAlbedoTex', kind: 'texture', value: 'tex-1' },
        { name: 'uScale', kind: 'vec2', value: [2, 3] },
      ],
      'return vec4<f32>(uniforms.uScale, uniforms.uTime, 1.0);'
    );
    expect(map).toEqual({ uTime: 0, uScale: [2, 3] });
  });

  it('parses synchronous WGSL parser exceptions and maps wrapper line numbers to fragmentBody lines', () => {
    // 3 uniforms (+1 auto opacity = 4 fields), 0 textures, no helpers => 21 header lines after #redgpu_include collapse
    expect(computeShaderWrapperHeaderLineCount(['uTime', 'uSpeed', 'uColor'], 0, '')).toBe(21);

    const body = [
      'let uv = inputData.uv;',
      'let wave = sin(uv.x);',
      'let glow = 0.5 + 0.5 * wave;',
      'return vec4<f32>(uniforms.uColor.rgb * glow, 1.0);',
      'systemUniforms.time.frameIndex',
    ].join('\n');

    // Error on line 5 (parser reports closing brace at line 27 => clamped to line 5)
    const parsedEnd = parseWgslExceptionDiagnostics(
      'Expected assignment operator.. Line: 27',
      ['uTime', 'uSpeed', 'uColor'],
      0,
      '',
      body
    );
    expect(parsedEnd.displayError).toBe('Line 5 — Expected assignment operator.');
    expect(parsedEnd.diagnostics[0].line).toBe(5);

    // Error directly on line 3 (21 + 3 = 24)
    const parsedMid = parseWgslExceptionDiagnostics(
      'Unexpected token.. Line: 24',
      ['uTime', 'uSpeed', 'uColor'],
      0,
      '',
      body
    );
    expect(parsedMid.displayError).toBe('Line 3 — Unexpected token.');
    expect(parsedMid.diagnostics[0].line).toBe(3);

    // Incomplete statement on line 4 causes parser to report line 5 (`return` token = 21 + 5 = 26)
    const bodyWithIncomplete = [
      'let uv = inputData.uv;',
      'let wave = sin(uv.x);',
      'let glow = 0.5 + 0.5 * wave;',
      'inputData.vertexPosition',
      'return vec4<f32>(uniforms.uColor.rgb * glow, 1.0);',
    ].join('\n');
    const parsedIncomplete = parseWgslExceptionDiagnostics(
      'Expected assignment operator.. Line: 26',
      ['uTime', 'uSpeed', 'uColor'],
      0,
      '',
      bodyWithIncomplete
    );
    expect(parsedIncomplete.displayError).toBe('Line 4 — Expected assignment operator.');
    expect(parsedIncomplete.diagnostics[0].line).toBe(4);
  });

  it('measures exact header lines from preprocessed WGSL via fn redgpuUserFragment anchor', () => {
    const preprocessed = [
      'struct SystemUniform { time: f32 };',
      'struct Uniforms {',
      '  uTime: f32,',
      '};',
      'struct InputData {',
      '  uv: vec2<f32>,',
      '};',
      'fn redgpuUserFragment(inputData: InputData) -> vec4<f32> {',
      'let uv = inputData.uv;',
      'return vec4<f32>(uv, 0.0, 1.0);',
      '}',
    ].join('\n');

    expect(computeUserFragmentHeaderLineCount(preprocessed)).toBe(8);
    // With 1 leading blank line in editor, body line 2 maps to preprocessed line 9 (offset = 8 - 1 = 7)
    const editorBody = '\nlet uv = inputData.uv;\nreturn vec4<f32>(uv, 0.0, 1.0);';
    expect(computeFragmentBodyLineOffset(preprocessed, editorBody)).toBe(7);

    expect(
      formatWgslCompilationMessages(
        [{ type: 'error', lineNum: 10, linePos: 5, message: 'type mismatch' }],
        7,
        3
      )
    ).toBe('Line 3:5 — type mismatch');
  });

  it('builds read-only WGSL header preview with Uniforms, texture bindings, InputData, and fn signature', () => {
    const preview = buildReadonlyShaderHeaderPreview(
      [
        { name: 'uTime', kind: 'float', value: 0 },
        { name: 'uTint', kind: 'color', value: [1, 0.5, 0.2, 1] },
        { name: 'uMask', kind: 'texture', value: 'tex-1' },
      ],
      'return vec4<f32>(uniforms.uTint.rgb, 1.0);'
    );
    expect(preview).toContain('struct OutputFragment {');
    expect(preview).toContain('fn getMotionVector(');
    expect(preview).toContain('struct Uniforms {');
    expect(preview).toContain('uTime: f32,');
    expect(preview).toContain('uTint: vec4<f32>,');
    expect(preview).toContain('opacity: f32,');
    expect(preview).toContain('@group(2) @binding(0) var<uniform> uniforms: Uniforms;');
    expect(preview).toContain('@group(2) @binding(1) var uMaskSampler: sampler;');
    expect(preview).toContain('@group(2) @binding(2) var uMask: texture_2d<f32>;');
    expect(preview).toContain('struct InputData {');
    expect(preview).toContain('fn entryPointPickingFragment(');
    expect(preview).toContain('fn redgpuUserFragment(inputData: InputData) -> vec4<f32> {');
  });
});
