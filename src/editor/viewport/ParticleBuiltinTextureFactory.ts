import * as RedGPU from 'redgpu';
import {
  PARTICLE_BUILTIN_TEXTURE,
  type ParticleBuiltinTexture,
} from '../core/ParticleTypes';

const TEXTURE_SIZE = 128;
const PREVIEW_SIZE = 32;

const builtinTextureCache = new WeakMap<
  RedGPU.Context.RedGPUContext,
  Map<ParticleBuiltinTexture, RedGPU.Resource.DataTexture>
>();
const builtinPreviewUrlCache = new Map<ParticleBuiltinTexture, string>();

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return (n >>> 0) * 2.3283064365386963e-10;
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  for (let i = 0; i < 4; i += 1) {
    sum += valueNoise2D(x * freq, y * freq) * amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function sampleSoftGlow(dx: number, dy: number): number {
  const r = Math.hypot(dx, dy);
  if (r >= 1) return 0;
  const core = smoothstep(0.68, 0.0, r);
  const halo = Math.pow(1 - r, 1.45);
  return clamp01(core * 0.65 + halo * 0.55);
}

function sampleSmokePuff(dx: number, dy: number): number {
  const r = Math.hypot(dx, dy);
  if (r >= 1) return 0;
  const radialMask = smoothstep(0.98, 0.22, r);
  const n = fbm2D(dx * 2.6 + 4.7, dy * 2.6 + 8.3);
  // Multi-lobe puffy silhouette for convincing smoke/mist/steam clouds
  const l1 = smoothstep(0.62, 0.05, Math.hypot(dx - 0.16, dy + 0.12));
  const l2 = smoothstep(0.58, 0.05, Math.hypot(dx + 0.2, dy - 0.08));
  const l3 = smoothstep(0.55, 0.05, Math.hypot(dx + 0.04, dy + 0.2));
  const lobes = Math.max(l1, Math.max(l2, l3));
  const density = radialMask * (0.42 + 0.58 * lobes) * (0.58 + 0.62 * n);
  return clamp01(density * 1.15);
}

function sampleSparkCore(dx: number, dy: number): number {
  const r = Math.hypot(dx, dy);
  if (r >= 1) return 0;
  const core = smoothstep(0.42, 0.14, r);
  const halo = Math.pow(1 - r, 2.4) * 0.55;
  return clamp01(core + halo);
}

function sampleDroplet(dx: number, dy: number): number {
  // Slightly tapered vertical teardrop / water streak profile
  const sx = dx * (1.35 + Math.max(0, -dy) * 0.65);
  const sy = dy * 1.05;
  const r = Math.hypot(sx, sy);
  if (r >= 1) return 0;
  const body = smoothstep(0.92, 0.25, r);
  const core = smoothstep(0.45, 0.0, r) * 0.35;
  return clamp01(body * 0.9 + core);
}

function sampleSnowflake(dx: number, dy: number): number {
  const r = Math.hypot(dx, dy);
  if (r >= 1) return 0;
  const angle = Math.atan2(dy, dx);
  // 6-fold symmetry
  const sector = Math.abs((((angle + Math.PI) % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6);
  const perpDist = Math.sin(sector) * r;
  const arm = smoothstep(0.095, 0.025, perpDist) * smoothstep(0.92, 0.18, r);
  // Small side branches along each arm
  const branchPos = Math.abs(r - 0.52);
  const branch =
    smoothstep(0.14, 0.03, Math.abs(perpDist - branchPos * 0.85)) *
    smoothstep(0.22, 0.04, branchPos) *
    smoothstep(0.85, 0.3, r);
  const center = smoothstep(0.32, 0.05, r);
  const softHalo = Math.pow(1 - r, 2.2) * 0.28;
  return clamp01(Math.max(arm, Math.max(branch * 0.85, center)) + softHalo);
}

function sampleRingGlow(dx: number, dy: number): number {
  const r = Math.hypot(dx, dy);
  if (r >= 1) return 0;
  const ring = smoothstep(0.24, 0.03, Math.abs(r - 0.6));
  const innerGlow = smoothstep(0.55, 0.0, r) * 0.28;
  const outerFade = smoothstep(1.0, 0.78, r);
  return clamp01((ring + innerGlow) * outerFade);
}

function generateTextureData(kind: ParticleBuiltinTexture, size: number = TEXTURE_SIZE): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;

  for (let y = 0; y < size; y += 1) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      let alpha01 = 0;
      if (kind === PARTICLE_BUILTIN_TEXTURE.SMOKE_PUFF) {
        alpha01 = sampleSmokePuff(dx, dy);
      } else if (kind === PARTICLE_BUILTIN_TEXTURE.SPARK_CORE) {
        alpha01 = sampleSparkCore(dx, dy);
      } else if (kind === PARTICLE_BUILTIN_TEXTURE.DROPLET) {
        alpha01 = sampleDroplet(dx, dy);
      } else if (kind === PARTICLE_BUILTIN_TEXTURE.SNOWFLAKE) {
        alpha01 = sampleSnowflake(dx, dy);
      } else if (kind === PARTICLE_BUILTIN_TEXTURE.RING_GLOW) {
        alpha01 = sampleRingGlow(dx, dy);
      } else {
        alpha01 = sampleSoftGlow(dx, dy);
      }
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha01 * 255);
    }
  }
  return data;
}

export function getBuiltinParticleTexture(
  ctx: RedGPU.Context.RedGPUContext,
  kind: ParticleBuiltinTexture
): RedGPU.Resource.DataTexture {
  let map = builtinTextureCache.get(ctx);
  if (!map) {
    map = new Map();
    builtinTextureCache.set(ctx, map);
  }
  const existing = map.get(kind);
  if (existing) return existing;

  const data = generateTextureData(kind, TEXTURE_SIZE);
  const texture = new RedGPU.Resource.DataTexture(ctx, data, TEXTURE_SIZE, TEXTURE_SIZE, {
    format: 'rgba8unorm',
    useMipmap: false,
    label: `EDITOR_BUILTIN_PARTICLE_${kind.toUpperCase()}`,
  });
  map.set(kind, texture);
  return texture;
}

export function getBuiltinParticleTexturePreviewUrl(kind: ParticleBuiltinTexture): string {
  const cached = builtinPreviewUrlCache.get(kind);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  canvas.width = PREVIEW_SIZE;
  canvas.height = PREVIEW_SIZE;
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) return '';

  const rgba = generateTextureData(kind, PREVIEW_SIZE);
  const imageData = ctx2d.createImageData(PREVIEW_SIZE, PREVIEW_SIZE);
  imageData.data.set(rgba);
  ctx2d.putImageData(imageData, 0, 0);

  const url = canvas.toDataURL('image/png');
  builtinPreviewUrlCache.set(kind, url);
  return url;
}
