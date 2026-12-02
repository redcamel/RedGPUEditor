import type { ShaderUniformEntry } from '../core/RuntimeSimulationTypes';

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
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const cleanName = entry.name.trim();
    if (!cleanName || cleanName === 'opacity') continue;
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
    if (!(refName in map)) {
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
  message: string;
}

export function formatWgslCompilationMessages(
  messages: ReadonlyArray<WgslCompilationMessageLike>
): string | null {
  const errors: string[] = [];
  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    if (msg.type === 'error') {
      const loc =
        typeof msg.lineNum === 'number' && msg.lineNum > 0
          ? `Line ${msg.lineNum}${typeof msg.linePos === 'number' ? `:${msg.linePos}` : ''} — `
          : '';
      errors.push(`${loc}${msg.message}`);
    }
  }
  return errors.length > 0 ? errors.join('\n') : null;
}

export function colorFloatArrayToHex(rgbOrRgba: number[] | number): string {
  if (!Array.isArray(rgbOrRgba) || rgbOrRgba.length < 3) {
    return '#38bdf8';
  }
  const toByte = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(rgbOrRgba[0])}${toByte(rgbOrRgba[1])}${toByte(rgbOrRgba[2])}`;
}

export function hexToColorFloatRgba(hex: string): [number, number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [r, g, b, 1];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [r, g, b, 1];
    }
  }
  return [1, 1, 1, 1];
}
