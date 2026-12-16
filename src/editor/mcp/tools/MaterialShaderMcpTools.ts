import {
  DEFAULT_TEXTURE_SAMPLER_CONFIG,
  MESH_CULL_MODE,
  PBR_SAMPLER_CHANNEL,
  createDefaultPBRMaterialSnapshot,
  normalizeMaterialType,
  type MeshCullMode,
  type MeshRenderStateSnapshot,
  type PBRMaterialSnapshot,
  type PbrSamplerChannel,
  type PbrSamplerOverrides,
} from '../../core/LookDevTypes';
import { PBR_PRESETS, buildPbrPresetPatch } from '../../core/PbrPresets';
import {
  SHADER_PRESETS,
  createDefaultCustomShaderSnapshot,
  type CustomShaderSnapshot,
  type ShaderPresetId,
  type ShaderUniformEntry,
  type ShaderUniformKind,
} from '../../core/ShaderTypes';
import type { McpToolHost, McpToolModule } from '../McpHostTypes';
import type { McpToolDeclaration, McpToolResult } from '../McpTypes';
import {
  applyAutoRepeatBaseColorSampler,
  asHexColor,
  asString,
  asStringArray,
  importAssetFromUrl,
  isFiniteNumber,
  isRecord,
  pickTypedPatch,
} from '../McpValidation';

const VALID_CULL_MODES: MeshCullMode[] = Object.values(MESH_CULL_MODE);
const VALID_SAMPLER_CHANNELS: PbrSamplerChannel[] = Object.values(PBR_SAMPLER_CHANNEL);
const VALID_UNIFORM_KINDS: Set<string> = new Set([
  'float',
  'vec2',
  'vec3',
  'vec4',
  'color',
  'texture',
]);
const DEFAULT_PBR_TEMPLATE = createDefaultPBRMaterialSnapshot();

function parseShaderUniforms(raw: unknown): ShaderUniformEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const out: ShaderUniformEntry[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!isRecord(item)) continue;
    const name = asString(item.name);
    const kind = asString(item.kind);
    if (!name || !kind || !VALID_UNIFORM_KINDS.has(kind)) continue;
    const val = item.value;
    if (
      typeof val === 'number' ||
      typeof val === 'string' ||
      val === null ||
      (Array.isArray(val) && val.every((v) => isFiniteNumber(v)))
    ) {
      out.push({
        name,
        kind: kind as ShaderUniformKind,
        value: val as number | number[] | string | null,
      });
    }
  }
  return out;
}

function buildCustomShaderFromArgs(
  args: Record<string, unknown>,
  base: CustomShaderSnapshot | null
): CustomShaderSnapshot {
  const fallback = base ?? createDefaultCustomShaderSnapshot('plasmaWave', true);
  const parsedUniforms = parseShaderUniforms(args.uniforms);
  return {
    enabled: typeof args.enabled === 'boolean' ? args.enabled : true,
    label: asString(args.label) ?? fallback.label,
    fragmentBody:
      typeof args.fragmentBody === 'string' ? args.fragmentBody : fallback.fragmentBody,
    helpers: typeof args.helpers === 'string' ? args.helpers : fallback.helpers,
    uniforms: parsedUniforms ?? fallback.uniforms,
    transparent:
      typeof args.transparent === 'boolean' ? args.transparent : fallback.transparent,
  };
}

function sanitizeSamplerOverrides(raw: Record<string, unknown>): PbrSamplerOverrides {
  const out: PbrSamplerOverrides = {};
  for (let i = 0; i < VALID_SAMPLER_CHANNELS.length; i += 1) {
    const ch = VALID_SAMPLER_CHANNELS[i];
    const entry = raw[ch];
    if (isRecord(entry)) {
      const safe = pickTypedPatch(entry, DEFAULT_TEXTURE_SAMPLER_CONFIG);
      out[ch] = { ...DEFAULT_TEXTURE_SAMPLER_CONFIG, ...safe };
    }
  }
  return out;
}

function mergePbrSnapshot(
  current: PBRMaterialSnapshot,
  args: Record<string, unknown>
): PBRMaterialSnapshot {
  const next: PBRMaterialSnapshot = { ...current };
  if (isRecord(args.patch)) {
    const safePatch = pickTypedPatch(args.patch, DEFAULT_PBR_TEMPLATE);
    Object.assign(next, safePatch);
    if (args.patch.materialType !== undefined) {
      next.materialType = normalizeMaterialType(args.patch.materialType);
    }
    if (isRecord(args.patch.samplerOverrides)) {
      next.samplerOverrides = sanitizeSamplerOverrides(args.patch.samplerOverrides);
    }
  }

  const baseHex = asHexColor(args.baseColorHex);
  if (baseHex) next.baseColorHex = baseHex;
  const emissiveHex = asHexColor(args.emissiveColorHex);
  if (emissiveHex) next.emissiveHex = emissiveHex;
  if (isFiniteNumber(args.metallic)) next.metallicFactor = Math.max(0, Math.min(1, args.metallic));
  if (isFiniteNumber(args.roughness)) {
    next.roughnessFactor = Math.max(0, Math.min(1, args.roughness));
  }
  if (isFiniteNumber(args.opacity)) next.opacity = Math.max(0, Math.min(1, args.opacity));
  if (isFiniteNumber(args.emissiveStrength)) {
    next.emissiveStrength = Math.max(0, args.emissiveStrength);
  }
  if (isFiniteNumber(args.textureScaleU) && args.textureScaleU > 0) {
    next.textureScaleU = args.textureScaleU;
  }
  if (isFiniteNumber(args.textureScaleV) && args.textureScaleV > 0) {
    next.textureScaleV = args.textureScaleV;
  }
  if (args.baseColorTextureId === null) {
    next.baseColorTextureId = null;
  } else {
    const texId = asString(args.baseColorTextureId);
    if (texId) next.baseColorTextureId = texId;
  }
  const hasExplicitBaseColorSampler =
    isRecord(args.patch) &&
    isRecord(args.patch.samplerOverrides) &&
    isRecord(args.patch.samplerOverrides.baseColor);
  applyAutoRepeatBaseColorSampler(next, hasExplicitBaseColorSampler);
  return next;
}

function summarizePbrMaterial(mat: PBRMaterialSnapshot): Record<string, unknown> {
  const summary: Record<string, unknown> = {
    materialType: mat.materialType,
    baseColorHex: mat.baseColorHex,
    metallicFactor: mat.metallicFactor,
    roughnessFactor: mat.roughnessFactor,
    opacity: mat.opacity,
    emissiveHex: mat.emissiveHex,
    emissiveStrength: mat.emissiveStrength,
    textureScaleU: mat.textureScaleU,
    textureScaleV: mat.textureScaleV,
    baseColorTextureId: mat.baseColorTextureId,
  };
  if (mat.samplerOverrides && Object.keys(mat.samplerOverrides).length > 0) {
    summary.samplerOverrides = mat.samplerOverrides;
  }
  return summary;
}

export function createMaterialShaderMcpTools(host: McpToolHost): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'set_pbr_material',
      description:
        'Updates PBR/non-PBR material properties, 19 texture channels, extensions (clearcoat, transmission, sheen, iridescence, specular, anisotropy), samplerOverrides, and UV tiling for one node or a batch of nodes.',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target mesh node ID.' },
          nodeIds: {
            type: 'array',
            description: 'Optional array of mesh node IDs for single-step batch material update.',
            items: { type: 'string' },
          },
          baseColorHex: { type: 'string', description: 'Base color hex, e.g. "#ffd700".' },
          metallic: { type: 'number', description: 'Metallic factor 0..1.' },
          roughness: { type: 'number', description: 'Roughness factor 0..1.' },
          opacity: { type: 'number', description: 'Opacity 0..1.' },
          emissiveColorHex: { type: 'string', description: 'Emissive color hex, e.g. "#ff6600".' },
          emissiveStrength: { type: 'number', description: 'Emissive intensity >= 0.' },
          baseColorTextureId: {
            type: 'string',
            description: 'Existing AssetRegistry texture ID for base color (or null to clear).',
          },
          baseColorTextureUrl: {
            type: 'string',
            description: 'URL or data URL of an image to import and bind as base color texture.',
          },
          baseColorTextureName: {
            type: 'string',
            description: 'Optional filename when importing baseColorTextureUrl.',
          },
          textureScaleU: { type: 'number', description: 'UV repeat scale U (> 0).' },
          textureScaleV: { type: 'number', description: 'UV repeat scale V (> 0).' },
          includeFull: {
            type: 'boolean',
            description: 'If true, returns full 60-field PBRMaterialSnapshot instead of compact summary.',
          },
          patch: {
            type: 'object',
            description:
              'Optional full PBRMaterialSnapshot patch (materialType, doubleSided, unlit, ior, clearcoat, transmission, sheen, iridescence, specular, anisotropy, tint, any of 19 texture channel IDs).',
          },
        },
      },
    },
    {
      name: 'apply_pbr_preset',
      description: 'Applies a built-in PBR material preset (call list_presets first for valid IDs).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target mesh node ID.' },
          presetId: { type: 'string', description: 'PBR preset ID from list_presets.' },
        },
        required: ['nodeId', 'presetId'],
      },
    },
    {
      name: 'set_mesh_render_state',
      description:
        'Updates mesh renderer flags (transparent, castShadow, receiveShadow, cullMode, ignoreFrustumCulling) for one node or a batch of nodes.',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target mesh node ID.' },
          nodeIds: {
            type: 'array',
            description: 'Optional array of mesh node IDs for single-step batch update.',
            items: { type: 'string' },
          },
          transparent: { type: 'boolean', description: 'Enable alpha transparency pass.' },
          castShadow: { type: 'boolean', description: 'Cast dynamic shadows.' },
          receiveShadow: { type: 'boolean', description: 'Receive dynamic shadows.' },
          cullMode: {
            type: 'string',
            enum: VALID_CULL_MODES,
            description: 'Face culling mode (back, front, none).',
          },
          ignoreFrustumCulling: { type: 'boolean', description: 'Skip camera frustum culling.' },
        },
      },
    },
    {
      name: 'manage_shared_material',
      description:
        'Manages shared material assets: list, create, duplicate, assign to nodes, update_pbr, save_from_node, or compile_shader.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'list',
              'create',
              'duplicate',
              'assign',
              'update_pbr',
              'save_from_node',
              'compile_shader',
            ],
            description: 'Shared material action.',
          },
          sharedMaterialId: { type: 'string', description: 'Shared material asset ID.' },
          name: { type: 'string', description: 'Display name for create or save_from_node.' },
          nodeIds: {
            type: 'array',
            description: 'Target mesh node IDs for assign or save_from_node.',
            items: { type: 'string' },
          },
          patch: { type: 'object', description: 'Optional PBRMaterialSnapshot patch.' },
          fragmentBody: { type: 'string', description: 'WGSL fragment body for compile_shader.' },
          helpers: { type: 'string', description: 'Optional WGSL helper functions.' },
          uniforms: { type: 'array', description: 'Optional ShaderUniformEntry array.' },
          transparent: { type: 'boolean', description: 'Transparent shader flag.' },
        },
        required: ['action'],
      },
    },
    {
      name: 'set_custom_shader',
      description:
        'Reads, applies a preset, compiles custom WGSL fragment shaders, updates shader uniforms, or disables custom shaders on a mesh node.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['get', 'apply_preset', 'compile', 'set_uniform', 'disable'],
            description: 'Custom shader action.',
          },
          nodeId: { type: 'string', description: 'Target mesh node ID.' },
          presetId: {
            type: 'string',
            enum: Object.keys(SHADER_PRESETS),
            description: 'Built-in shader preset ID for apply_preset.',
          },
          label: { type: 'string', description: 'Shader display label.' },
          fragmentBody: {
            type: 'string',
            description: 'WGSL fragment body returning vec4<f32>.',
          },
          helpers: { type: 'string', description: 'Optional WGSL helper functions.' },
          uniforms: { type: 'array', description: 'Array of { name, kind, value } uniform entries.' },
          transparent: { type: 'boolean', description: 'Enable alpha blending.' },
          uniformName: { type: 'string', description: 'Uniform name for set_uniform.' },
          uniformValue: {
            type: 'object',
            description: 'Numeric value or number[] for set_uniform.',
          },
        },
        required: ['action', 'nodeId'],
      },
    },
  ];

  const handlers: Record<
    string,
    (args: Record<string, unknown>) => McpToolResult | Promise<McpToolResult>
  > = {
    set_pbr_material: async (args) => {
      const batchIds = asStringArray(args.nodeIds);
      const singleId = asString(args.nodeId);
      const targetIds = batchIds.length > 0 ? batchIds : singleId ? [singleId] : [];
      if (targetIds.length === 0) return { ok: false, error: 'nodeId or nodeIds is required.' };

      const primaryId = targetIds[0];
      const current = host.getPBRMaterialState(primaryId);
      if (!current) return { ok: false, error: `Node "${primaryId}" does not have a PBR material.` };

      const next = mergePbrSnapshot(current, args);
      const texUrl = asString(args.baseColorTextureUrl);
      if (texUrl) {
        const imported = await importAssetFromUrl(host, texUrl, asString(args.baseColorTextureName));
        if (!imported.ok) return { ok: false, error: imported.error };
        next.baseColorTextureId = imported.assetId;
      }

      const pbrPayload = args.includeFull === true ? next : summarizePbrMaterial(next);

      if (targetIds.length > 1 && host.setBatchPBRMaterialState) {
        const ok = host.setBatchPBRMaterialState(targetIds, next);
        return ok
          ? { ok: true, data: { nodeIds: targetIds, baseColorTextureId: next.baseColorTextureId, pbrMaterial: pbrPayload } }
          : { ok: false, error: 'Failed to batch-update PBR materials.' };
      }

      const ok = host.setPBRMaterialState(primaryId, next);
      return ok
        ? { ok: true, data: { nodeId: primaryId, baseColorTextureId: next.baseColorTextureId, pbrMaterial: pbrPayload } }
        : { ok: false, error: `Failed to update PBR material for "${primaryId}".` };
    },

    apply_pbr_preset: (args) => {
      const nodeId = asString(args.nodeId);
      const presetId = asString(args.presetId);
      if (!nodeId || !presetId) return { ok: false, error: 'nodeId and presetId are required.' };
      const preset = PBR_PRESETS.find((p) => p.id === presetId);
      if (!preset) {
        return {
          ok: false,
          error: `Unknown PBR preset "${presetId}". Available: ${PBR_PRESETS.map((p) => p.id).join(', ')}`,
        };
      }
      if (!host.getPBRMaterialState(nodeId)) {
        return { ok: false, error: `Node "${nodeId}" does not have a PBR material.` };
      }
      const presetSnapshot = buildPbrPresetPatch(presetId);
      if (!presetSnapshot) {
        return { ok: false, error: `Failed to build PBR preset "${presetId}".` };
      }
      const ok = host.setPBRMaterialState(nodeId, presetSnapshot);
      return ok
        ? { ok: true, data: { nodeId, presetId: preset.id, label: preset.label } }
        : { ok: false, error: `Failed to apply PBR preset "${presetId}".` };
    },

    set_mesh_render_state: (args) => {
      const batchIds = asStringArray(args.nodeIds);
      const singleId = asString(args.nodeId);
      const targetIds = batchIds.length > 0 ? batchIds : singleId ? [singleId] : [];
      if (targetIds.length === 0) return { ok: false, error: 'nodeId or nodeIds is required.' };

      const patch: Partial<MeshRenderStateSnapshot> = {};
      if (typeof args.transparent === 'boolean') patch.transparent = args.transparent;
      if (typeof args.castShadow === 'boolean') patch.castShadow = args.castShadow;
      if (typeof args.receiveShadow === 'boolean') patch.receiveShadow = args.receiveShadow;
      const cullMode = asString(args.cullMode) as MeshCullMode | null;
      if (cullMode && VALID_CULL_MODES.includes(cullMode)) patch.cullMode = cullMode;
      if (typeof args.ignoreFrustumCulling === 'boolean') {
        patch.ignoreFrustumCulling = args.ignoreFrustumCulling;
      }

      if (targetIds.length > 1 && host.setBatchMeshRenderState) {
        const ok = host.setBatchMeshRenderState(targetIds, patch);
        return ok
          ? { ok: true, data: { nodeIds: targetIds, patch } }
          : { ok: false, error: 'Failed to batch-update mesh render state.' };
      }
      if (!host.setMeshRenderState) {
        return { ok: false, error: 'setMeshRenderState is not available.' };
      }
      const ok = host.setMeshRenderState(targetIds[0], patch);
      return ok
        ? { ok: true, data: { nodeId: targetIds[0], meshRenderState: host.getMeshRenderState?.(targetIds[0]) ?? patch } }
        : { ok: false, error: `Failed to update mesh render state for "${targetIds[0]}".` };
    },

    manage_shared_material: async (args) => {
      const action = asString(args.action);
      if (action === 'list') {
        const items = (host.listSharedMaterials?.() ?? []).map((m) => ({
          id: m.id,
          name: m.name,
          refCount: m.refCount,
        }));
        return { ok: true, data: { count: items.length, materials: items } };
      }
      if (action === 'create') {
        if (!host.createSharedMaterial) {
          return { ok: false, error: 'createSharedMaterial is not available.' };
        }
        const initialPbr = isRecord(args.patch)
          ? mergePbrSnapshot(createDefaultPBRMaterialSnapshot(), args)
          : undefined;
        const entry = host.createSharedMaterial(asString(args.name) ?? undefined, initialPbr);
        return { ok: true, data: { id: entry.id, name: entry.name } };
      }
      if (action === 'duplicate') {
        const id = asString(args.sharedMaterialId);
        if (!id || !host.duplicateSharedMaterial) {
          return { ok: false, error: 'sharedMaterialId is required for duplicate.' };
        }
        const entry = host.duplicateSharedMaterial(id);
        return entry
          ? { ok: true, data: { id: entry.id, name: entry.name } }
          : { ok: false, error: `Shared material "${id}" not found.` };
      }
      if (action === 'assign') {
        const nodeIds = asStringArray(args.nodeIds);
        if (nodeIds.length === 0 || !host.assignSharedMaterial) {
          return { ok: false, error: 'nodeIds is required for assign.' };
        }
        const matId = args.sharedMaterialId === null ? null : asString(args.sharedMaterialId);
        const ok = host.assignSharedMaterial(nodeIds, matId);
        return ok
          ? { ok: true, data: { nodeIds, sharedMaterialId: matId } }
          : { ok: false, error: 'Failed to assign shared material.' };
      }
      if (action === 'update_pbr') {
        const id = asString(args.sharedMaterialId);
        if (!id || !host.getSharedMaterialPbrState || !host.setSharedMaterialPbrState) {
          return { ok: false, error: 'sharedMaterialId is required for update_pbr.' };
        }
        const current = host.getSharedMaterialPbrState(id);
        if (!current) return { ok: false, error: `Shared material "${id}" not found.` };
        const next = mergePbrSnapshot(current, args);
        const ok = host.setSharedMaterialPbrState(id, next);
        return ok
          ? { ok: true, data: { sharedMaterialId: id, pbrMaterial: next } }
          : { ok: false, error: `Failed to update shared material "${id}".` };
      }
      if (action === 'save_from_node') {
        const nodeIds = asStringArray(args.nodeIds);
        if (nodeIds.length === 0 || !host.saveNodesMaterialAsShared) {
          return { ok: false, error: 'nodeIds is required for save_from_node.' };
        }
        const createdId = host.saveNodesMaterialAsShared(nodeIds, asString(args.name) ?? undefined);
        return createdId
          ? { ok: true, data: { sharedMaterialId: createdId, nodeIds } }
          : { ok: false, error: 'Failed to save node material as shared.' };
      }
      if (action === 'compile_shader') {
        const id = asString(args.sharedMaterialId);
        if (!id || !host.compileSharedShaderMaterial) {
          return { ok: false, error: 'sharedMaterialId is required for compile_shader.' };
        }
        const existing = host.getSharedMaterialPbrState?.(id)?.customShader ?? null;
        const nextShader = buildCustomShaderFromArgs(args, existing);
        const res = await host.compileSharedShaderMaterial(id, nextShader);
        return res.ok
          ? { ok: true, data: { sharedMaterialId: id, compiled: true } }
          : { ok: false, error: res.error ?? 'Failed to compile shared shader material.' };
      }
      return {
        ok: false,
        error:
          'action must be one of: list, create, duplicate, assign, update_pbr, save_from_node, compile_shader.',
      };
    },

    set_custom_shader: async (args) => {
      const action = asString(args.action);
      const nodeId = asString(args.nodeId);
      if (!action || !nodeId) return { ok: false, error: 'action and nodeId are required.' };

      if (action === 'get') {
        const state = host.getCustomShaderState?.(nodeId) ?? null;
        return { ok: true, data: { nodeId, customShader: state } };
      }
      if (action === 'apply_preset') {
        if (!host.compileCustomShader) {
          return { ok: false, error: 'compileCustomShader is not available.' };
        }
        const presetId = asString(args.presetId) as ShaderPresetId | null;
        if (!presetId || !(presetId in SHADER_PRESETS)) {
          return {
            ok: false,
            error: `Invalid presetId. Allowed: ${Object.keys(SHADER_PRESETS).join(', ')}`,
          };
        }
        const next = createDefaultCustomShaderSnapshot(presetId, true);
        const res = await host.compileCustomShader(nodeId, next);
        return res.ok
          ? { ok: true, data: { nodeId, presetId, customShader: next } }
          : { ok: false, error: res.error ?? 'Shader preset compile failed.' };
      }
      if (action === 'compile') {
        if (!host.compileCustomShader) {
          return { ok: false, error: 'compileCustomShader is not available.' };
        }
        const existing = host.getCustomShaderState?.(nodeId) ?? null;
        const next = buildCustomShaderFromArgs(args, existing);
        const res = await host.compileCustomShader(nodeId, next);
        return res.ok
          ? { ok: true, data: { nodeId, compiled: true, customShader: next } }
          : { ok: false, error: res.error ?? 'WGSL compilation failed.' };
      }
      if (action === 'set_uniform') {
        if (!host.setCustomShaderUniform) {
          return { ok: false, error: 'setCustomShaderUniform is not available.' };
        }
        const name = asString(args.uniformName);
        const rawVal = args.uniformValue;
        const validVal =
          isFiniteNumber(rawVal) ||
          (Array.isArray(rawVal) && rawVal.every((v) => isFiniteNumber(v)));
        if (!name || !validVal) {
          return { ok: false, error: 'uniformName and numeric/number[] uniformValue are required.' };
        }
        const ok = host.setCustomShaderUniform(nodeId, name, rawVal as number | number[]);
        return ok
          ? { ok: true, data: { nodeId, uniformName: name, uniformValue: rawVal } }
          : { ok: false, error: `Failed to set uniform "${name}" on "${nodeId}".` };
      }
      if (action === 'disable') {
        if (!host.compileCustomShader) {
          return { ok: false, error: 'compileCustomShader is not available.' };
        }
        const existing = host.getCustomShaderState?.(nodeId) ?? createDefaultCustomShaderSnapshot();
        const res = await host.compileCustomShader(nodeId, { ...existing, enabled: false });
        return res.ok
          ? { ok: true, data: { nodeId, enabled: false } }
          : { ok: false, error: res.error ?? 'Failed to disable custom shader.' };
      }
      return {
        ok: false,
        error: 'action must be one of: get, apply_preset, compile, set_uniform, disable.',
      };
    },
  };

  return { declarations, handlers };
}
