import { hexToRgb01, rgb01ToHex } from '../core/LookDevTypes';
import type {
  ShaderUniformEntry,
  ShaderUniformKind,
  WgslDiagnostic,
} from '../core/ShaderTypes';

export type { WgslDiagnostic } from '../core/ShaderTypes';

const WGSL_IDENTIFIER_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED_UNIFORM_NAMES = new Set<string>([
  'opacity',
  'fn',
  'let',
  'var',
  'const',
  'struct',
  'return',
  'if',
  'else',
  'for',
  'while',
  'loop',
  'break',
  'continue',
  'switch',
  'case',
  'default',
  'true',
  'false',
  'discard',
]);

export function isValidWgslIdentifier(name: string): boolean {
  const trimmed = name.trim();
  if (!WGSL_IDENTIFIER_REGEX.test(trimmed)) return false;
  return !RESERVED_UNIFORM_NAMES.has(trimmed);
}

export function createDefaultUniformEntry(
  kind: ShaderUniformKind,
  existingNames: string[]
): ShaderUniformEntry {
  const used = new Set(existingNames);
  const prefix =
    kind === 'color'
      ? 'uColor'
      : kind === 'texture'
        ? 'uTex'
        : kind === 'vec2'
          ? 'uVec2'
          : kind === 'vec3'
            ? 'uVec3'
            : kind === 'vec4'
              ? 'uVec4'
              : 'uParam';
  let idx = 1;
  while (used.has(`${prefix}${idx}`)) {
    idx += 1;
  }
  const name = `${prefix}${idx}`;
  switch (kind) {
    case 'color':
      return { name, kind, value: [1, 0.7, 0.25, 1] };
    case 'vec2':
      return { name, kind, value: [0, 0] };
    case 'vec3':
      return { name, kind, value: [0, 0, 0] };
    case 'vec4':
      return { name, kind, value: [0, 0, 0, 1] };
    case 'texture':
      return { name, kind, value: null };
    default:
      return { name, kind: 'float', value: 1.0 };
  }
}

const UNIFORM_ACCESS_REGEX = /\buniforms\.([A-Za-z_][A-Za-z0-9_]*)\b/g;

export function extractUniformReferences(fragmentBody: string): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  let match: RegExpExecArray | null = null;
  UNIFORM_ACCESS_REGEX.lastIndex = 0;

  while ((match = UNIFORM_ACCESS_REGEX.exec(fragmentBody)) !== null) {
    const name = match[1];
    if (name !== 'opacity' && !seen.has(name)) {
      seen.add(name);
      ordered.push(name);
    }
  }
  return ordered;
}

export function buildRedGpuUniformMap(
  entries: ShaderUniformEntry[],
  fragmentBody: string
): Record<string, number | number[]> {
  const map: Record<string, number | number[]> = {};
  const textureNames = new Set<string>();
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const cleanName = entry.name.trim();
    if (!cleanName || cleanName === 'opacity') continue;
    if (entry.kind === 'texture') {
      textureNames.add(cleanName);
      continue;
    }
    if (Array.isArray(entry.value)) {
      map[cleanName] = [...entry.value];
    } else if (typeof entry.value === 'number') {
      map[cleanName] = entry.value;
    }
  }

  // Ensure referenced uniforms exist on ShaderMaterial Uniforms struct so WGSL compilation stays valid.
  const referenced = extractUniformReferences(fragmentBody);
  for (let i = 0; i < referenced.length; i += 1) {
    const refName = referenced[i];
    if (!(refName in map) && !textureNames.has(refName)) {
      if (refName.toLowerCase().includes('color')) {
        map[refName] = [1, 1, 1, 1];
      } else {
        map[refName] = 0;
      }
    }
  }

  return map;
}

export interface WgslCompilationMessageLike {
  type: string;
  lineNum?: number;
  linePos?: number;
  length?: number;
  message: string;
}

function countLeadingBlankLines(text: string): number {
  const lines = text.split(/\r?\n/);
  let count = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim().length === 0) {
      count += 1;
    } else {
      break;
    }
  }
  return count;
}

/**
 * Measures the exact number of lines preceding the first line of `fragmentBody`
 * inside RedGPU's preprocessed WGSL source by locating the `fn redgpuUserFragment(...) {` header.
 * Returns `null` if the anchor is not present.
 */
export function computeUserFragmentHeaderLineCount(preprocessedSource: string): number | null {
  if (!preprocessedSource) return null;
  const anchorIdx = preprocessedSource.indexOf('fn redgpuUserFragment(');
  if (anchorIdx < 0) return null;
  const openBraceIdx = preprocessedSource.indexOf('{', anchorIdx);
  if (openBraceIdx < 0) return null;
  const bodyNewlineIdx = preprocessedSource.indexOf('\n', openBraceIdx);
  if (bodyNewlineIdx < 0) return null;
  let lineCount = 0;
  for (let i = 0; i <= bodyNewlineIdx; i += 1) {
    if (preprocessedSource.charCodeAt(i) === 10) {
      lineCount += 1;
    }
  }
  return lineCount;
}

/**
 * Computes the 0-based line offset where `fragmentBody` starts inside RedGPU's preprocessed
 * fragment WGSL source. Accounts for leading blank lines trimmed by `ShaderMaterial`.
 */
export function computeFragmentBodyLineOffset(
  fullShaderSource: string,
  fragmentBody: string
): number {
  const leadingBlanks = countLeadingBlankLines(fragmentBody);
  const measuredHeader = computeUserFragmentHeaderLineCount(fullShaderSource);
  if (measuredHeader !== null) {
    return Math.max(0, measuredHeader - leadingBlanks);
  }
  const trimmedBody = fragmentBody.trim();
  if (!fullShaderSource || !trimmedBody) return 0;
  const firstLine = trimmedBody.split(/\r?\n/)[0] ?? '';
  const idx = fullShaderSource.indexOf(trimmedBody);
  const matchIdx = idx >= 0 ? idx : firstLine ? fullShaderSource.indexOf(firstLine) : -1;
  if (matchIdx <= 0) return 0;
  let offset = 0;
  for (let i = 0; i < matchIdx; i += 1) {
    if (fullShaderSource.charCodeAt(i) === 10) {
      offset += 1;
    }
  }
  return Math.max(0, offset - leadingBlanks);
}

export function computeShaderWrapperHeaderLineCount(
  uniformNames: ReadonlyArray<string>,
  textureCount: number,
  helpers: string
): number {
  const hasOpacity = uniformNames.includes('opacity');
  const fieldCount = uniformNames.length + (hasOpacity ? 0 : 1);
  const trimmedHelpers = helpers.trim();
  const helpersLineCount = trimmedHelpers ? trimmedHelpers.split(/\r?\n/).length + 2 : 1;
  return (3 + fieldCount) + textureCount * 2 + 1 + 11 + helpersLineCount + 1;
}

export function parseWgslExceptionDiagnostics(
  rawErrorMessage: string,
  uniformNames: ReadonlyArray<string>,
  textureCount: number,
  helpers: string,
  fragmentBody: string,
  measuredHeaderLines?: number | null
): { diagnostics: WgslDiagnostic[]; displayError: string } {
  const bodyLines = fragmentBody.split(/\r?\n/);
  const maxLine = Math.max(1, bodyLines.length);
  const headerLines =
    typeof measuredHeaderLines === 'number' && measuredHeaderLines >= 0
      ? measuredHeaderLines
      : computeShaderWrapperHeaderLineCount(uniformNames, textureCount, helpers);
  const leadingBlanks = countLeadingBlankLines(fragmentBody);

  let rawLine: number | null = null;
  let col = 1;

  const lineColonMatch = /\bLine\s*:\s*(\d+)/i.exec(rawErrorMessage);
  const lineSpaceMatch = /\bLine\s+(\d+)(?:\s*:\s*(\d+))?/i.exec(rawErrorMessage);
  const posColonMatch = /:(\d+):(\d+)\b/.exec(rawErrorMessage);

  if (lineColonMatch) {
    rawLine = Number(lineColonMatch[1]);
  } else if (lineSpaceMatch) {
    rawLine = Number(lineSpaceMatch[1]);
    if (lineSpaceMatch[2]) col = Math.max(1, Number(lineSpaceMatch[2]));
  } else if (posColonMatch) {
    rawLine = Number(posColonMatch[1]);
    col = Math.max(1, Number(posColonMatch[2]));
  }

  let adjustedLine =
    rawLine !== null && Number.isFinite(rawLine)
      ? Math.max(1, Math.min(maxLine, rawLine - headerLines + leadingBlanks))
      : 1;

  const cleanedMessage = rawErrorMessage
    .replace(/\s*\.?\s*\bLine\s*:\s*\d+\s*$/i, '')
    .replace(/^Error:\s*/i, '')
    .trim() || rawErrorMessage;

  // In WGSL, newlines are whitespace: an incomplete statement on line N (missing `=` or `;`)
  // causes the parser to fail on the first token of the next non-empty line (N+1).
  if (
    adjustedLine > 1 &&
    /Expected\s+(assignment operator|';'|semicolon)/i.test(cleanedMessage)
  ) {
    for (let prevIdx = adjustedLine - 2; prevIdx >= 0; prevIdx -= 1) {
      const prevTrimmed = (bodyLines[prevIdx] ?? '').replace(/\/\/.*$/, '').trim();
      if (!prevTrimmed) continue;
      if (!/[;{},:]$/.test(prevTrimmed)) {
        adjustedLine = prevIdx + 1;
      }
      break;
    }
  }

  const lineText = bodyLines[adjustedLine - 1] ?? '';
  const length = Math.max(1, lineText.length - (col - 1));

  return {
    diagnostics: [
      {
        line: adjustedLine,
        col,
        length,
        message: cleanedMessage,
      },
    ],
    displayError: `Line ${adjustedLine} — ${cleanedMessage}`,
  };
}

export function extractWgslDiagnostics(
  messages: ReadonlyArray<WgslCompilationMessageLike>,
  bodyLineOffset: number,
  bodyLineCount: number
): WgslDiagnostic[] {
  const out: WgslDiagnostic[] = [];
  const maxLine = Math.max(1, bodyLineCount);
  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    if (msg.type !== 'error') continue;
    const rawLine = typeof msg.lineNum === 'number' && msg.lineNum > 0 ? msg.lineNum : 1;
    const adjustedLine = Math.max(1, Math.min(maxLine, rawLine - bodyLineOffset));
    const col = typeof msg.linePos === 'number' && msg.linePos > 0 ? msg.linePos : 1;
    const length = typeof msg.length === 'number' && msg.length > 0 ? msg.length : 1;
    out.push({
      line: adjustedLine,
      col,
      length,
      message: msg.message,
    });
  }
  return out;
}

export function formatWgslCompilationMessages(
  messages: ReadonlyArray<WgslCompilationMessageLike>,
  bodyLineOffset: number = 0,
  bodyLineCount?: number
): string | null {
  const errors: string[] = [];
  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    if (msg.type === 'error') {
      let loc = '';
      if (typeof msg.lineNum === 'number' && msg.lineNum > 0) {
        const rawAdjusted = msg.lineNum - bodyLineOffset;
        const displayLine =
          typeof bodyLineCount === 'number' && bodyLineCount > 0
            ? Math.max(1, Math.min(bodyLineCount, rawAdjusted))
            : Math.max(1, rawAdjusted);
        loc = `Line ${displayLine}${typeof msg.linePos === 'number' ? `:${msg.linePos}` : ''} — `;
      }
      errors.push(`${loc}${msg.message}`);
    }
  }
  return errors.length > 0 ? errors.join('\n') : null;
}

function inferWgslFieldTypeFromValue(val: number | number[]): string {
  if (typeof val === 'number') return 'f32';
  if (val.length === 2) return 'vec2<f32>';
  if (val.length === 3) return 'vec3<f32>';
  if (val.length === 4) return 'vec4<f32>';
  if (val.length === 16) return 'mat4x4<f32>';
  return 'f32';
}

/**
 * Generates the read-only WGSL header preview matching RedGPU's `ShaderMaterial` wrapper
 * (`Uniforms`, `@group(2)` bindings, `InputData`, optional `helpers`, and `fn redgpuUserFragment`).
 */
export function buildReadonlyShaderHeaderPreview(
  uniforms: ShaderUniformEntry[],
  fragmentBody: string,
  helpers: string = ''
): string {
  const numericMap = buildRedGpuUniformMap(uniforms, fragmentBody);
  const numericEntries = Object.entries(numericMap);
  const hasOpacity = numericEntries.some(([k]) => k === 'opacity');
  const fields = numericEntries.map(([k, v]) => `    ${k}: ${inferWgslFieldTypeFromValue(v)},`);
  if (!hasOpacity) {
    fields.push('    opacity: f32,');
  }

  let bindingIndex = 0;
  const declarations: string[] = [
    `struct Uniforms {\n${fields.join('\n')}\n};\n@group(2) @binding(${bindingIndex++}) var<uniform> uniforms: Uniforms;`,
  ];

  for (let i = 0; i < uniforms.length; i += 1) {
    const entry = uniforms[i];
    if (entry.kind !== 'texture') continue;
    const name = entry.name.trim();
    if (!name) continue;
    declarations.push(`@group(2) @binding(${bindingIndex++}) var ${name}Sampler: sampler;`);
    declarations.push(`@group(2) @binding(${bindingIndex++}) var ${name}: texture_2d<f32>;`);
  }

  const trimmedHelpers = helpers.trim();
  const helpersBlock = trimmedHelpers ? `\n${trimmedHelpers}\n` : '';

  return [
    '// #redgpu_include SYSTEM_UNIFORM (see Inputs & System Uniforms panel →)',
    '',
    'struct OutputFragment {',
    '    @location(0) color: vec4<f32>,',
    '    @location(1) gBufferNormal: vec4<f32>,',
    '    @location(2) gBufferMotionVector: vec2<f32>,',
    '};',
    '',
    'const EPSILON: f32 = 1e-6;',
    'fn getMotionVector(currentClipPos: vec4<f32>, prevClipPos: vec4<f32>) -> vec2<f32> {',
    '    let currentNDC = currentClipPos.xy / max(currentClipPos.w, EPSILON);',
    '    let prevNDC = prevClipPos.xy / max(prevClipPos.w, EPSILON);',
    '    var motionVector = currentNDC - prevNDC;',
    '    motionVector.y = -motionVector.y;',
    '    return motionVector * 0.5;',
    '}',
    '',
    declarations.join('\n'),
    '',
    'struct InputData {',
    '    @builtin(position) position: vec4<f32>,',
    '    @location(0) vertexPosition: vec3<f32>,',
    '    @location(1) vertexNormal: vec3<f32>,',
    '    @location(2) uv: vec2<f32>,',
    '    @location(7) currentClipPos: vec4<f32>,',
    '    @location(8) prevClipPos: vec4<f32>,',
    '    @location(9) @interpolate(flat) globalFragmentSlotIndex: u32,',
    '    @location(11) combinedOpacity: f32,',
    '    @location(15) @interpolate(flat) pickingId: vec4<f32>,',
    '};',
    '',
    '@fragment',
    'fn entryPointPickingFragment(inputData: InputData) -> @location(0) vec4<f32> {',
    '    var finalColor: vec4<f32> = inputData.pickingId;',
    '    return finalColor;',
    '}',
    ...(helpersBlock ? [helpersBlock.trimEnd()] : []),
    '',
    'fn redgpuUserFragment(inputData: InputData) -> vec4<f32> {',
  ].join('\n');
}

export const READONLY_SHADER_FOOTER_PREVIEW = [
  '}',
  '',
  '@fragment',
  'fn main(inputData: InputData) -> OutputFragment {',
  '    var output: OutputFragment;',
  '    let userColor = redgpuUserFragment(inputData);',
  '    let finalAlpha = userColor.a * uniforms.opacity * inputData.combinedOpacity;',
  '    output.color = vec4<f32>(userColor.rgb, finalAlpha);',
  '    output.gBufferNormal = vec4<f32>(normalize(inputData.vertexNormal) * 0.5 + 0.5, 1.0);',
  '    output.gBufferMotionVector = getMotionVector(inputData.currentClipPos, inputData.prevClipPos);',
  '    return output;',
  '};',
].join('\n');

export function colorFloatArrayToHex(rgbOrRgba: number[] | number | string | null): string {
  if (!Array.isArray(rgbOrRgba) || rgbOrRgba.length < 3) {
    return '#5b8af0';
  }
  return rgb01ToHex(rgbOrRgba);
}

export function hexToColorFloatRgba(hex: string): [number, number, number, number] {
  const [r, g, b] = hexToRgb01(hex);
  return [r, g, b, 1];
}
