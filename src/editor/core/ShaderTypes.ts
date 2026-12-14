export type ShaderUniformKind = 'float' | 'vec2' | 'vec3' | 'vec4' | 'color' | 'texture';

export interface WgslDiagnostic {
  line: number;
  col: number;
  length: number;
  message: string;
}

export interface ShaderUniformEntry {
  name: string;
  kind: ShaderUniformKind;
  value: number | number[] | string | null;
}

export interface CustomShaderSnapshot {
  enabled: boolean;
  label: string;
  fragmentBody: string;
  helpers: string;
  uniforms: ShaderUniformEntry[];
  transparent: boolean;
}

export const SHADER_PRESET_ID = Object.freeze({
  PLASMA_WAVE: 'plasmaWave',
  FRESNEL_RIM: 'fresnelRim',
  GRID_HOLOGRAM: 'gridHologram',
} as const);

export type ShaderPresetId = (typeof SHADER_PRESET_ID)[keyof typeof SHADER_PRESET_ID];

export interface ShaderPresetDefinition {
  id: ShaderPresetId;
  label: string;
  fragmentBody: string;
  helpers: string;
  uniforms: ShaderUniformEntry[];
  transparent: boolean;
}

export const SHADER_PRESETS: Record<ShaderPresetId, ShaderPresetDefinition> = Object.freeze({
  plasmaWave: {
    id: SHADER_PRESET_ID.PLASMA_WAVE,
    label: 'Plasma Wave',
    helpers: '',
    fragmentBody: `let uv = inputData.uv;
let wave = sin(uv.x * 14.0 + uniforms.uTime * uniforms.uSpeed) * cos(uv.y * 14.0 - uniforms.uTime * uniforms.uSpeed);
let glow = 0.5 + 0.5 * wave;
return vec4<f32>(uniforms.uColor.rgb * (0.35 + glow * 0.9), 1.0);`,
    uniforms: [
      { name: 'uTime', kind: 'float', value: 0 },
      { name: 'uSpeed', kind: 'float', value: 2.5 },
      { name: 'uColor', kind: 'color', value: [0.22, 0.74, 0.97, 1.0] },
    ],
    transparent: false,
  },
  fresnelRim: {
    id: SHADER_PRESET_ID.FRESNEL_RIM,
    label: 'Fresnel Rim',
    helpers: '',
    fragmentBody: `let n = normalize(inputData.vertexNormal);
let fresnel = pow(1.0 - abs(n.z), max(0.5, uniforms.uPower));
let pulse = 0.75 + 0.25 * sin(uniforms.uTime * 3.0);
return vec4<f32>(uniforms.uColor.rgb * fresnel * pulse + vec3<f32>(0.08, 0.1, 0.14), 1.0);`,
    uniforms: [
      { name: 'uTime', kind: 'float', value: 0 },
      { name: 'uPower', kind: 'float', value: 2.2 },
      { name: 'uColor', kind: 'color', value: [0.96, 0.35, 0.52, 1.0] },
    ],
    transparent: false,
  },
  gridHologram: {
    id: SHADER_PRESET_ID.GRID_HOLOGRAM,
    label: 'Grid Hologram',
    helpers: '',
    fragmentBody: `let scaled = inputData.uv * uniforms.uScale;
let gx = abs(fract(scaled.x - 0.5) - 0.5) / max(fwidth(scaled.x), 0.001);
let gy = abs(fract(scaled.y - 0.5) - 0.5) / max(fwidth(scaled.y), 0.001);
let lineMask = 1.0 - min(min(gx, gy), 1.0);
let scan = 0.65 + 0.35 * sin(inputData.uv.y * 24.0 - uniforms.uTime * 5.0);
let alpha = clamp(lineMask * 0.85 + 0.18, 0.18, 0.95);
return vec4<f32>(uniforms.uColor.rgb * scan * (0.4 + lineMask), alpha);`,
    uniforms: [
      { name: 'uTime', kind: 'float', value: 0 },
      { name: 'uScale', kind: 'float', value: 10.0 },
      { name: 'uColor', kind: 'color', value: [0.15, 0.95, 0.78, 1.0] },
    ],
    transparent: true,
  },
});

export function createDefaultCustomShaderSnapshot(
  presetId: ShaderPresetId = SHADER_PRESET_ID.PLASMA_WAVE,
  enabled: boolean = false
): CustomShaderSnapshot {
  const preset = SHADER_PRESETS[presetId];
  return {
    enabled,
    label: preset.label,
    fragmentBody: preset.fragmentBody,
    helpers: preset.helpers,
    uniforms: preset.uniforms.map((entry) => ({
      ...entry,
      value: Array.isArray(entry.value) ? [...entry.value] : entry.value,
    })),
    transparent: preset.transparent,
  };
}

export function cloneCustomShaderSnapshot(src: CustomShaderSnapshot): CustomShaderSnapshot {
  return {
    ...src,
    uniforms: src.uniforms.map((entry) => ({
      ...entry,
      value: Array.isArray(entry.value) ? [...entry.value] : entry.value,
    })),
  };
}

/**
 * Returns true when WGSL source, helpers, transparent flag, or uniform schema
 * (names/kinds) changed so the GPU ShaderMaterial pipeline must be rebuilt.
 */
export function isShaderPipelineChanged(
  prev: CustomShaderSnapshot | null | undefined,
  next: CustomShaderSnapshot | null | undefined
): boolean {
  if (!prev || !next) return true;
  if (
    prev.fragmentBody !== next.fragmentBody ||
    prev.helpers !== next.helpers ||
    prev.transparent !== next.transparent ||
    prev.uniforms.length !== next.uniforms.length
  ) {
    return true;
  }
  for (let i = 0; i < prev.uniforms.length; i += 1) {
    if (
      prev.uniforms[i].name !== next.uniforms[i].name ||
      prev.uniforms[i].kind !== next.uniforms[i].kind
    ) {
      return true;
    }
  }
  return false;
}
