import {
  DEFAULT_TEXTURE_SAMPLER_CONFIG,
  SAMPLER_ADDRESS_MODE,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import { NODE_KIND, type NodeKind } from '../core/PrimitiveTypes';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { McpToolHost } from './McpHostTypes';

export const CREATABLE_NODE_KINDS: NodeKind[] = [
  NODE_KIND.BOX,
  NODE_KIND.SPHERE,
  NODE_KIND.PLANE,
  NODE_KIND.GROUND,
  NODE_KIND.GROUP,
  NODE_KIND.POINT_LIGHT,
  NODE_KIND.SPOT_LIGHT,
  NODE_KIND.DIRECTIONAL_LIGHT,
  NODE_KIND.CAMERA,
  NODE_KIND.SPRITE_3D,
  NODE_KIND.SPRITE_SHEET_3D,
  NODE_KIND.TEXT_FIELD_3D,
  NODE_KIND.PARTICLE_EMITTER,
  NODE_KIND.GROUP_2D,
  NODE_KIND.SPRITE_2D,
  NODE_KIND.SPRITE_SHEET_2D,
  NODE_KIND.TEXT_FIELD_2D,
];

export interface SerializedNodeLite {
  id?: string;
  name?: string;
  nodeKind?: string;
  type?: string;
  visible?: boolean;
  transform?: TransformSnapshot;
  children?: SerializedNodeLite[];
}

export interface SerializedSceneLite {
  sceneName?: string;
  nodes?: SerializedNodeLite[];
  ui2d?: SerializedNodeLite[];
}

const FORBIDDEN_KEYS: Set<string> = new Set(['__proto__', 'constructor', 'prototype']);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    if (typeof item === 'string' && item.trim().length > 0) {
      out.push(item.trim());
    }
  }
  return out;
}

export function asHexColor(value: unknown): string | null {
  const s = asString(value);
  if (!s) return null;
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : null;
}

export function asVec3(value: unknown): [number, number, number] | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  if (!isFiniteNumber(value[0]) || !isFiniteNumber(value[1]) || !isFiniteNumber(value[2])) {
    return null;
  }
  return [value[0], value[1], value[2]];
}

export function asVec2(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  if (!isFiniteNumber(value[0]) || !isFiniteNumber(value[1])) {
    return null;
  }
  return [value[0], value[1]];
}

export function clampNumber(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Copies only safe own properties whose keys match `allowedKeys` and whose values
 * match the expected type of the corresponding reference field in `template`.
 * Guards against prototype pollution (`__proto__`, `constructor`, `prototype`).
 */
export function pickTypedPatch<T extends object>(
  raw: unknown,
  template: T,
  allowedKeys?: Set<string>
): Partial<T> {
  if (!isRecord(raw)) return {};
  const result: Record<string, unknown> = {};
  const templateRec = template as Record<string, unknown>;
  const keys = Object.keys(raw);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (allowedKeys && !allowedKeys.has(key)) continue;
    if (!Object.prototype.hasOwnProperty.call(templateRec, key)) continue;

    const val = raw[key];
    const ref = templateRec[key];
    if (typeof ref === 'number') {
      if (isFiniteNumber(val)) result[key] = val;
    } else if (typeof ref === 'boolean') {
      if (typeof val === 'boolean') result[key] = val;
    } else if (typeof ref === 'string') {
      if (typeof val === 'string') result[key] = val;
    } else if (ref === null) {
      if (val === null || typeof val === 'string') result[key] = val;
    } else if (Array.isArray(ref)) {
      if (Array.isArray(val)) result[key] = val;
    } else if (isRecord(ref)) {
      if (isRecord(val)) result[key] = val;
    }
  }
  return result as Partial<T>;
}

export function parseSceneLite(host: McpToolHost): SerializedSceneLite {
  try {
    return JSON.parse(host.exportSceneJson()) as SerializedSceneLite;
  } catch {
    return {};
  }
}

const MAX_IMPORT_ASSET_BYTES = 50 * 1024 * 1024;

function isAllowedAssetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('data:') ||
    lower.startsWith('blob:')
  );
}

export function applyAutoRepeatBaseColorSampler(
  next: PBRMaterialSnapshot,
  hasExplicitBaseColorSampler: boolean
): void {
  if (hasExplicitBaseColorSampler) return;
  if (next.textureScaleU <= 1 && next.textureScaleV <= 1) return;
  const existing = next.samplerOverrides?.baseColor;
  if (
    existing &&
    existing.addressModeU !== SAMPLER_ADDRESS_MODE.CLAMP_TO_EDGE &&
    existing.addressModeV !== SAMPLER_ADDRESS_MODE.CLAMP_TO_EDGE
  ) {
    return;
  }
  next.samplerOverrides = {
    ...(next.samplerOverrides ?? {}),
    baseColor: {
      ...DEFAULT_TEXTURE_SAMPLER_CONFIG,
      ...(existing ?? {}),
      addressModeU: SAMPLER_ADDRESS_MODE.REPEAT,
      addressModeV: SAMPLER_ADDRESS_MODE.REPEAT,
    },
  };
}

export async function importAssetFromUrl(
  host: McpToolHost,
  url: string,
  explicitName?: string | null,
  forceReload: boolean = false
): Promise<
  { ok: true; assetId: string; name: string; reused?: boolean } | { ok: false; error: string }
> {
  if (!isAllowedAssetUrl(url)) {
    return {
      ok: false,
      error: 'Unsupported URL scheme. Only http:, https:, data:, blob:, or relative / paths are allowed.',
    };
  }
  const lowerUrl = url.trim().toLowerCase();
  const isEphemeralUrl = lowerUrl.startsWith('data:') || lowerUrl.startsWith('blob:');
  const rawName =
    explicitName ??
    url.split('/').pop()?.split('?')[0]?.split('#')[0] ??
    'asset.bin';
  const safeName = rawName.trim().length > 0 ? rawName.trim() : 'asset.bin';

  if (!forceReload && (Boolean(explicitName) || (!isEphemeralUrl && safeName !== 'asset.bin'))) {
    const existing = host
      .listAssets()
      .find(
        (a) =>
          a.name === safeName &&
          (a.kind === 'texture' || a.kind === 'gltf' || a.kind === 'hdr')
      );
    if (existing) {
      return { ok: true, assetId: existing.id, name: existing.name, reused: true };
    }
  }

  const response = await fetch(url);
  if (!response.ok) {
    return { ok: false, error: `Failed to fetch "${url}": HTTP ${response.status}` };
  }
  const blob = await response.blob();
  if (blob.size > MAX_IMPORT_ASSET_BYTES) {
    return { ok: false, error: 'Fetched asset exceeds the 50MB safety limit.' };
  }
  const file = new File([blob], safeName, { type: blob.type || 'application/octet-stream' });
  const imported = await host.importAssetFiles([file]);
  if (imported.length === 0) {
    return { ok: false, error: `Failed to import asset "${safeName}".` };
  }
  return { ok: true, assetId: imported[0].id, name: imported[0].name, reused: false };
}
