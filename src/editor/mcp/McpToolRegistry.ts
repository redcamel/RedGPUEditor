import type { AssetEntry } from '../core/AssetRegistry';
import { ENVIRONMENT_PRESETS } from '../core/EnvironmentPresets';
import type {
  EnvironmentSnapshot,
  LightSnapshot,
  PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import { PBR_PRESETS, buildPbrPresetPatch } from '../core/PbrPresets';
import { NODE_KIND, type NodeKind } from '../core/PrimitiveTypes';
import {
  SHADING_MODE,
  type CameraSnapshot,
  type PostEffectSnapshot,
  type ShadingMode,
} from '../core/RenderDiagnosticsTypes';
import { RENDERING_PRESETS } from '../core/RenderingPresets';
import type { DropPlacement } from '../core/commands/ReparentCommand';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type {
  EditorWindowMcpBridge,
  McpToolDeclaration,
  McpToolResult,
} from './McpTypes';

export interface McpToolHost {
  exportSceneJson(): string;
  getSelectedIds(): string[];
  setSelection(ids: string[]): void;
  getObjectTransform(id: string): TransformSnapshot | null;
  setObjectTransform(id: string, next: TransformSnapshot): boolean;
  getPBRMaterialState(id: string): PBRMaterialSnapshot | null;
  setPBRMaterialState(id: string, next: PBRMaterialSnapshot): boolean;
  getLightState(id: string): LightSnapshot | null;
  setLightState(id: string, patch: Partial<LightSnapshot>): boolean;
  getCameraState(id: string): CameraSnapshot | null;
  getEnvironmentState(): EnvironmentSnapshot;
  setEnvironmentState(patch: Partial<EnvironmentSnapshot>): boolean;
  applyEnvironmentPreset(presetId: string): boolean;
  getPostEffectState(): PostEffectSnapshot;
  setPostEffectState(patch: Partial<PostEffectSnapshot>): boolean;
  applyRenderingPreset(presetId: string): boolean;
  setShadingMode(mode: ShadingMode): void;
  listAssets(): AssetEntry[];
  addNode(kind: NodeKind, parentId?: string | null): string | null;
  renameObject(nodeId: string, nextName: string): boolean;
  removeSelectedObjects(): void;
  reparentRelative(
    sourceId: string,
    targetId: string | null,
    placement: DropPlacement,
    keepWorldTransform?: boolean
  ): boolean;
  setNodeVisibility(nodeId: string, visible: boolean): boolean;
  importAssetFiles(files: File[]): Promise<AssetEntry[]>;
  instantiateGltfAsset(assetId: string): Promise<string | null>;
  captureViewportScreenshot(maxWidth?: number): Promise<string | null>;
  undo(): boolean;
  redo(): boolean;
}

const CREATABLE_NODE_KINDS: NodeKind[] = [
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
  NODE_KIND.TEXT_FIELD_3D,
  NODE_KIND.PARTICLE_EMITTER,
];

const VALID_SHADING_MODES: ShadingMode[] = Object.values(SHADING_MODE);
const VALID_PLACEMENTS: DropPlacement[] = ['inside', 'before', 'after'];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function asVec3(value: unknown): [number, number, number] | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  if (!isFiniteNumber(value[0]) || !isFiniteNumber(value[1]) || !isFiniteNumber(value[2])) {
    return null;
  }
  return [value[0], value[1], value[2]];
}

interface SerializedSceneLite {
  sceneName?: string;
  nodes?: SerializedNodeLite[];
  ui2d?: SerializedNodeLite[];
}

interface SerializedNodeLite {
  id?: string;
  name?: string;
  nodeKind?: string;
  type?: string;
  visible?: boolean;
  transform?: TransformSnapshot;
  children?: SerializedNodeLite[];
}

export class McpToolRegistry {
  #host: McpToolHost;
  #declarations: McpToolDeclaration[];

  constructor(host: McpToolHost) {
    this.#host = host;
    this.#declarations = this.#buildDeclarations();
  }

  getDeclarations(): McpToolDeclaration[] {
    return this.#declarations;
  }

  getHelpPayload(): Record<string, unknown> {
    return {
      coordinateSystem: 'Right-handed Y-up (meters). Rotations in degrees.',
      creatableNodeKinds: [...CREATABLE_NODE_KINDS, 'gltfModel'],
      shadingModes: VALID_SHADING_MODES,
      environmentPresets: ENVIRONMENT_PRESETS.map((p) => ({
        id: p.id,
        label: p.label,
        group: p.group,
      })),
      renderingPresets: RENDERING_PRESETS.map((p) => ({
        id: p.id,
        label: p.label,
      })),
      pbrPresets: PBR_PRESETS.map((p) => ({
        id: p.id,
        label: p.label,
        group: p.group,
      })),
      tools: this.#declarations.map((t) => ({ name: t.name, description: t.description })),
    };
  }

  createWindowBridge(version: string): EditorWindowMcpBridge {
    return {
      version,
      help: () => this.getHelpPayload(),
      listTools: () => this.getDeclarations(),
      call: (name: string, args?: Record<string, unknown>) => this.execute(name, args ?? {}),
      getSceneSummary: () => this.execute('get_scene_summary', {}),
      captureScreenshot: (maxWidth?: number) =>
        this.execute('capture_viewport_screenshot', maxWidth ? { maxWidth } : {}),
      undo: () => this.execute('undo_or_redo', { action: 'undo' }),
      redo: () => this.execute('undo_or_redo', { action: 'redo' }),
    };
  }

  async execute(name: string, rawArgs: Record<string, unknown> = {}): Promise<McpToolResult> {
    try {
      switch (name) {
        case 'get_scene_summary':
          return this.#toolGetSceneSummary();
        case 'get_node_detail':
          return this.#toolGetNodeDetail(rawArgs);
        case 'list_assets':
          return this.#toolListAssets();
        case 'list_presets':
          return { ok: true, data: this.getHelpPayload() };
        case 'capture_viewport_screenshot':
          return this.#toolCaptureScreenshot(rawArgs);
        case 'create_node':
          return this.#toolCreateNode(rawArgs);
        case 'delete_nodes':
          return this.#toolDeleteNodes(rawArgs);
        case 'select_nodes':
          return this.#toolSelectNodes(rawArgs);
        case 'set_transform':
          return this.#toolSetTransform(rawArgs);
        case 'reparent_node':
          return this.#toolReparentNode(rawArgs);
        case 'set_node_visibility':
          return this.#toolSetVisibility(rawArgs);
        case 'set_pbr_material':
          return this.#toolSetPbrMaterial(rawArgs);
        case 'apply_pbr_preset':
          return this.#toolApplyPbrPreset(rawArgs);
        case 'set_light':
          return this.#toolSetLight(rawArgs);
        case 'apply_environment':
          return this.#toolApplyEnvironment(rawArgs);
        case 'apply_rendering':
          return this.#toolApplyRendering(rawArgs);
        case 'set_shading_mode':
          return this.#toolSetShadingMode(rawArgs);
        case 'undo_or_redo':
          return this.#toolUndoRedo(rawArgs);
        default:
          return {
            ok: false,
            error: `Unknown tool "${name}". Available: ${this.#declarations.map((d) => d.name).join(', ')}`,
          };
      }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  #parseSceneLite(): SerializedSceneLite {
    try {
      return JSON.parse(this.#host.exportSceneJson()) as SerializedSceneLite;
    } catch {
      return {};
    }
  }

  #toolGetSceneSummary(): McpToolResult {
    const parsed = this.#parseSceneLite();
    const flatNodes: Array<{
      id: string;
      parentId: string | null;
      name: string;
      kind: string;
      visible: boolean;
      position: [number, number, number];
    }> = [];

    const visit = (nodes: SerializedNodeLite[] | undefined, parentId: string | null) => {
      if (!Array.isArray(nodes)) return;
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        if (n && typeof n.id === 'string') {
          const t = n.transform;
          flatNodes.push({
            id: n.id,
            parentId,
            name: n.name ?? n.id,
            kind: n.nodeKind ?? n.type ?? 'unknown',
            visible: n.visible !== false,
            position: t ? [t.x, t.y, t.z] : [0, 0, 0],
          });
          if (n.children) visit(n.children, n.id);
        }
      }
    };
    visit(parsed.nodes, null);
    visit(parsed.ui2d, null);

    return {
      ok: true,
      data: {
        sceneName: parsed.sceneName ?? 'Untitled Scene',
        nodeCount: flatNodes.length,
        nodes: flatNodes,
        selectedIds: this.#host.getSelectedIds(),
        assetCount: this.#host.listAssets().length,
        environment: this.#host.getEnvironmentState(),
        postEffect: this.#host.getPostEffectState(),
      },
    };
  }

  #toolGetNodeDetail(args: Record<string, unknown>): McpToolResult {
    const nodeId = asString(args.nodeId);
    if (!nodeId) return { ok: false, error: 'nodeId is required.' };
    const transform = this.#host.getObjectTransform(nodeId);
    if (!transform) return { ok: false, error: `Node "${nodeId}" not found.` };
    return {
      ok: true,
      data: {
        nodeId,
        transform,
        pbrMaterial: this.#host.getPBRMaterialState(nodeId),
        light: this.#host.getLightState(nodeId),
        camera: this.#host.getCameraState(nodeId),
      },
    };
  }

  #toolListAssets(): McpToolResult {
    const assets = this.#host.listAssets().map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      refCount: a.refCount,
    }));
    return { ok: true, data: { count: assets.length, assets } };
  }

  async #toolCaptureScreenshot(args: Record<string, unknown>): Promise<McpToolResult> {
    const maxWidth = isFiniteNumber(args.maxWidth)
      ? Math.max(160, Math.min(1280, Math.round(args.maxWidth)))
      : 640;
    const dataUrl = await this.#host.captureViewportScreenshot(maxWidth);
    if (!dataUrl) {
      return { ok: false, error: 'Viewport is not ready for screenshot capture.' };
    }
    return { ok: true, data: { dataUrl, maxWidth } };
  }

  async #toolCreateNode(args: Record<string, unknown>): Promise<McpToolResult> {
    const assetId = asString(args.assetId);
    const kind = asString(args.kind) as NodeKind | 'gltfModel' | null;
    let createdId: string | null = null;
    let resolvedKind: string = kind ?? 'gltfModel';

    if (kind === 'gltfModel' || assetId) {
      if (!assetId) {
        return { ok: false, error: 'assetId (from list_assets) is required for gltfModel.' };
      }
      createdId = await this.#host.instantiateGltfAsset(assetId);
      resolvedKind = 'gltfModel';
      if (!createdId) {
        return { ok: false, error: `Failed to instantiate GLTF asset "${assetId}".` };
      }
    } else {
      if (!kind || !CREATABLE_NODE_KINDS.includes(kind)) {
        return {
          ok: false,
          error: `Invalid node kind. Allowed: ${CREATABLE_NODE_KINDS.join(', ')}, gltfModel`,
        };
      }
      const parentId = asString(args.parentId);
      createdId = this.#host.addNode(kind, parentId);
      if (!createdId) {
        return { ok: false, error: `Failed to create node of kind "${kind}".` };
      }
    }

    const name = asString(args.name);
    if (name) {
      this.#host.renameObject(createdId, name);
    }
    const pos = asVec3(args.position);
    const rot = asVec3(args.rotation);
    const scale = asVec3(args.scale);
    if (pos || rot || scale) {
      const current = this.#host.getObjectTransform(createdId);
      if (current) {
        this.#host.setObjectTransform(createdId, {
          x: pos ? pos[0] : current.x,
          y: pos ? pos[1] : current.y,
          z: pos ? pos[2] : current.z,
          rotationX: rot ? rot[0] : current.rotationX,
          rotationY: rot ? rot[1] : current.rotationY,
          rotationZ: rot ? rot[2] : current.rotationZ,
          scaleX: scale ? scale[0] : current.scaleX,
          scaleY: scale ? scale[1] : current.scaleY,
          scaleZ: scale ? scale[2] : current.scaleZ,
        });
      }
    }
    return {
      ok: true,
      data: {
        id: createdId,
        kind: resolvedKind,
        name: name ?? createdId,
        transform: this.#host.getObjectTransform(createdId),
      },
    };
  }

  #toolDeleteNodes(args: Record<string, unknown>): McpToolResult {
    const rawIds = Array.isArray(args.nodeIds)
      ? args.nodeIds.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [];
    if (rawIds.length === 0) {
      return { ok: false, error: 'nodeIds (non-empty string array) is required.' };
    }

    // Filter out descendants whose ancestor is already included in the deletion batch
    // so parent deletion never causes "Child not found within parent." on subsequent child deletion.
    const uniqueIds = Array.from(new Set(rawIds));
    const requestedSet = new Set(uniqueIds);
    const parentById = new Map<string, string | null>();
    const parsed = this.#parseSceneLite();
    const indexParents = (nodes: SerializedNodeLite[] | undefined, parentId: string | null) => {
      if (!Array.isArray(nodes)) return;
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        if (n && typeof n.id === 'string') {
          parentById.set(n.id, parentId);
          if (n.children) indexParents(n.children, n.id);
        }
      }
    };
    indexParents(parsed.nodes, null);
    indexParents(parsed.ui2d, null);

    const topLevelIds: string[] = [];
    for (let i = 0; i < uniqueIds.length; i += 1) {
      const id = uniqueIds[i];
      let hasSelectedAncestor = false;
      let cursor = parentById.get(id) ?? null;
      while (cursor !== null) {
        if (requestedSet.has(cursor)) {
          hasSelectedAncestor = true;
          break;
        }
        cursor = parentById.get(cursor) ?? null;
      }
      if (!hasSelectedAncestor) {
        topLevelIds.push(id);
      }
    }

    this.#host.setSelection(topLevelIds);
    this.#host.removeSelectedObjects();
    return { ok: true, data: { deletedIds: topLevelIds } };
  }

  #toolSelectNodes(args: Record<string, unknown>): McpToolResult {
    const ids = Array.isArray(args.nodeIds)
      ? args.nodeIds.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [];
    this.#host.setSelection(ids);
    return { ok: true, data: { selectedIds: this.#host.getSelectedIds() } };
  }

  #toolSetTransform(args: Record<string, unknown>): McpToolResult {
    const nodeId = asString(args.nodeId);
    if (!nodeId) return { ok: false, error: 'nodeId is required.' };
    const current = this.#host.getObjectTransform(nodeId);
    if (!current) return { ok: false, error: `Node "${nodeId}" not found.` };

    const pos = asVec3(args.position);
    const rot = asVec3(args.rotation);
    const scale = asVec3(args.scale);
    const next: TransformSnapshot = {
      x: pos ? pos[0] : current.x,
      y: pos ? pos[1] : current.y,
      z: pos ? pos[2] : current.z,
      rotationX: rot ? rot[0] : current.rotationX,
      rotationY: rot ? rot[1] : current.rotationY,
      rotationZ: rot ? rot[2] : current.rotationZ,
      scaleX: scale ? scale[0] : current.scaleX,
      scaleY: scale ? scale[1] : current.scaleY,
      scaleZ: scale ? scale[2] : current.scaleZ,
    };
    const ok = this.#host.setObjectTransform(nodeId, next);
    return ok
      ? { ok: true, data: { nodeId, transform: next } }
      : { ok: false, error: `Failed to update transform for "${nodeId}".` };
  }

  #toolReparentNode(args: Record<string, unknown>): McpToolResult {
    const nodeId = asString(args.nodeId);
    if (!nodeId) return { ok: false, error: 'nodeId is required.' };
    const targetId = asString(args.targetId);
    const placementRaw = asString(args.placement) as DropPlacement | null;
    const placement: DropPlacement =
      placementRaw && VALID_PLACEMENTS.includes(placementRaw) ? placementRaw : 'inside';
    const keepWorld = typeof args.keepWorldTransform === 'boolean' ? args.keepWorldTransform : true;
    const ok = this.#host.reparentRelative(nodeId, targetId, placement, keepWorld);
    return ok
      ? { ok: true, data: { nodeId, targetId, placement } }
      : { ok: false, error: `Failed to reparent "${nodeId}".` };
  }

  #toolSetVisibility(args: Record<string, unknown>): McpToolResult {
    const nodeId = asString(args.nodeId);
    if (!nodeId) return { ok: false, error: 'nodeId is required.' };
    if (typeof args.visible !== 'boolean') {
      return { ok: false, error: 'visible (boolean) is required.' };
    }
    const ok = this.#host.setNodeVisibility(nodeId, args.visible);
    return ok
      ? { ok: true, data: { nodeId, visible: args.visible } }
      : { ok: false, error: `Failed to set visibility for "${nodeId}".` };
  }

  async #toolSetPbrMaterial(args: Record<string, unknown>): Promise<McpToolResult> {
    const nodeId = asString(args.nodeId);
    if (!nodeId) return { ok: false, error: 'nodeId is required.' };
    const current = this.#host.getPBRMaterialState(nodeId);
    if (!current) return { ok: false, error: `Node "${nodeId}" does not have a PBR material.` };

    const next: PBRMaterialSnapshot = { ...current };
    const baseHex = asString(args.baseColorHex);
    if (baseHex && /^#[0-9a-fA-F]{6}$/.test(baseHex)) next.baseColorHex = baseHex;
    const emissiveHex = asString(args.emissiveColorHex);
    if (emissiveHex && /^#[0-9a-fA-F]{6}$/.test(emissiveHex)) next.emissiveHex = emissiveHex;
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
      if (texId) {
        next.baseColorTextureId = texId;
      }
    }

    const texUrl = asString(args.baseColorTextureUrl);
    if (texUrl) {
      const response = await fetch(texUrl);
      if (!response.ok) {
        return { ok: false, error: `Failed to fetch texture "${texUrl}": HTTP ${response.status}` };
      }
      const blob = await response.blob();
      const rawName =
        asString(args.baseColorTextureName) ??
        texUrl.split('/').pop()?.split('?')[0] ??
        'texture.png';
      const file = new File([blob], rawName, { type: blob.type || 'image/png' });
      const imported = await this.#host.importAssetFiles([file]);
      if (imported.length === 0) {
        return { ok: false, error: `Failed to import texture "${rawName}".` };
      }
      next.baseColorTextureId = imported[0].id;
    }

    const ok = this.#host.setPBRMaterialState(nodeId, next);
    return ok
      ? { ok: true, data: { nodeId, baseColorTextureId: next.baseColorTextureId, pbrMaterial: next } }
      : { ok: false, error: `Failed to update PBR material for "${nodeId}".` };
  }

  #toolApplyPbrPreset(args: Record<string, unknown>): McpToolResult {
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
    if (!this.#host.getPBRMaterialState(nodeId)) {
      return { ok: false, error: `Node "${nodeId}" does not have a PBR material.` };
    }
    const presetSnapshot = buildPbrPresetPatch(presetId);
    if (!presetSnapshot) {
      return { ok: false, error: `Failed to build PBR preset "${presetId}".` };
    }
    const ok = this.#host.setPBRMaterialState(nodeId, presetSnapshot);
    return ok
      ? { ok: true, data: { nodeId, presetId: preset.id, label: preset.label } }
      : { ok: false, error: `Failed to apply PBR preset "${presetId}".` };
  }

  #toolSetLight(args: Record<string, unknown>): McpToolResult {
    const nodeId = asString(args.nodeId);
    if (!nodeId) return { ok: false, error: 'nodeId is required.' };
    if (!this.#host.getLightState(nodeId)) {
      return { ok: false, error: `Light node "${nodeId}" not found.` };
    }
    const patch: Partial<LightSnapshot> = {};
    const hex = asString(args.colorHex);
    if (hex && /^#[0-9a-fA-F]{6}$/.test(hex)) patch.colorHex = hex;
    if (isFiniteNumber(args.intensity)) patch.intensity = Math.max(0, args.intensity);
    if (isFiniteNumber(args.radius)) patch.radius = Math.max(0.1, args.radius);
    if (isFiniteNumber(args.elevation)) patch.elevation = args.elevation;
    if (isFiniteNumber(args.azimuth)) patch.azimuth = args.azimuth;
    if (isFiniteNumber(args.innerCutoff)) patch.innerCutoff = args.innerCutoff;
    if (isFiniteNumber(args.outerCutoff)) patch.outerCutoff = args.outerCutoff;

    const ok = this.#host.setLightState(nodeId, patch);
    return ok
      ? { ok: true, data: { nodeId, light: this.#host.getLightState(nodeId) } }
      : { ok: false, error: `Failed to update light "${nodeId}".` };
  }

  #toolApplyEnvironment(args: Record<string, unknown>): McpToolResult {
    const presetId = asString(args.presetId);
    if (presetId) {
      const ok = this.#host.applyEnvironmentPreset(presetId);
      if (!ok) {
        return {
          ok: false,
          error: `Unknown environment preset "${presetId}". Available: ${ENVIRONMENT_PRESETS.map((p) => p.id).join(', ')}`,
        };
      }
      return { ok: true, data: { presetId, environment: this.#host.getEnvironmentState() } };
    }
    const patch: Partial<EnvironmentSnapshot> = {};
    const bgHex = asString(args.backgroundColorHex);
    if (bgHex && /^#[0-9a-fA-F]{6}$/.test(bgHex)) patch.backgroundHex = bgHex;
    if (typeof args.useSkyAtmosphere === 'boolean') patch.useSkyAtmosphere = args.useSkyAtmosphere;
    if (isFiniteNumber(args.ambientLux)) patch.ambientLux = Math.max(0, args.ambientLux);
    const ok = this.#host.setEnvironmentState(patch);
    return ok
      ? { ok: true, data: { environment: this.#host.getEnvironmentState() } }
      : { ok: false, error: 'Failed to update environment state.' };
  }

  #toolApplyRendering(args: Record<string, unknown>): McpToolResult {
    const presetId = asString(args.presetId);
    if (presetId) {
      const ok = this.#host.applyRenderingPreset(presetId);
      if (!ok) {
        return {
          ok: false,
          error: `Unknown rendering preset "${presetId}". Available: ${RENDERING_PRESETS.map((p) => p.id).join(', ')}`,
        };
      }
      return { ok: true, data: { presetId, postEffect: this.#host.getPostEffectState() } };
    }
    const patch: Partial<PostEffectSnapshot> = {};
    if (typeof args.bloomEnabled === 'boolean') patch.useBloom = args.bloomEnabled;
    if (isFiniteNumber(args.bloomStrength)) patch.bloomIntensity = Math.max(0, args.bloomStrength);
    if (typeof args.ssaoEnabled === 'boolean') patch.useSSAO = args.ssaoEnabled;
    if (typeof args.ssrEnabled === 'boolean') patch.useSSR = args.ssrEnabled;
    if (typeof args.vignetteEnabled === 'boolean') patch.useVignetting = args.vignetteEnabled;
    if (isFiniteNumber(args.exposureCompensation)) {
      patch.autoExposureCompensation = args.exposureCompensation;
    }
    const ok = this.#host.setPostEffectState(patch);
    return ok
      ? { ok: true, data: { postEffect: this.#host.getPostEffectState() } }
      : { ok: false, error: 'Failed to update rendering state.' };
  }

  #toolSetShadingMode(args: Record<string, unknown>): McpToolResult {
    const mode = asString(args.mode) as ShadingMode | null;
    if (!mode || !VALID_SHADING_MODES.includes(mode)) {
      return {
        ok: false,
        error: `Invalid shading mode. Allowed: ${VALID_SHADING_MODES.join(', ')}`,
      };
    }
    this.#host.setShadingMode(mode);
    return { ok: true, data: { mode } };
  }

  #toolUndoRedo(args: Record<string, unknown>): McpToolResult {
    const action = asString(args.action);
    if (action === 'undo') {
      return { ok: this.#host.undo(), data: { action: 'undo' } };
    }
    if (action === 'redo') {
      return { ok: this.#host.redo(), data: { action: 'redo' } };
    }
    return { ok: false, error: 'action must be "undo" or "redo".' };
  }

  #buildDeclarations(): McpToolDeclaration[] {
    return [
      {
        name: 'get_scene_summary',
        description:
          'Returns the current 3D/2D scene summary: scene name, all nodes (id, parentId, name, kind, position), selectedIds, asset count, environment, and post-effect state.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'get_node_detail',
        description: 'Returns detailed transform, PBR material, light, and camera state of a node.',
        parameters: {
          type: 'object',
          properties: {
            nodeId: { type: 'string', description: 'Target node ID from get_scene_summary.' },
          },
          required: ['nodeId'],
        },
      },
      {
        name: 'list_assets',
        description: 'Lists all imported assets (GLTF, Texture, HDR, Shared Materials) in the AssetRegistry.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'list_presets',
        description: 'Lists all built-in Environment, Rendering, and PBR material preset IDs and node kinds.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'capture_viewport_screenshot',
        description: 'Captures a JPEG screenshot of the live 3D WebGPU viewport for visual verification.',
        parameters: {
          type: 'object',
          properties: {
            maxWidth: {
              type: 'number',
              description: 'Optional max width in pixels (160..1280, default 640).',
            },
          },
        },
      },
      {
        name: 'create_node',
        description: 'Creates a new 3D primitive, light, camera, group, sprite, text, particle emitter, or GLTF asset instance.',
        parameters: {
          type: 'object',
          properties: {
            kind: {
              type: 'string',
              description: 'Node kind to create (or "gltfModel" with assetId).',
              enum: [...CREATABLE_NODE_KINDS, 'gltfModel'],
            },
            assetId: {
              type: 'string',
              description: 'Optional GLTF asset ID from list_assets when kind is "gltfModel".',
            },
            name: { type: 'string', description: 'Optional display name for the new node.' },
            parentId: { type: 'string', description: 'Optional parent node ID.' },
            position: {
              type: 'array',
              description: 'Optional [x, y, z] position in meters.',
              items: { type: 'number' },
            },
            rotation: {
              type: 'array',
              description: 'Optional [rx, ry, rz] Euler rotation in degrees.',
              items: { type: 'number' },
            },
            scale: {
              type: 'array',
              description: 'Optional [sx, sy, sz] scale.',
              items: { type: 'number' },
            },
          },
          required: ['kind'],
        },
      },
      {
        name: 'delete_nodes',
        description: 'Deletes one or more scene nodes by ID safely (Undoable; automatically deduplicates descendants).',
        parameters: {
          type: 'object',
          properties: {
            nodeIds: {
              type: 'array',
              description: 'Array of node IDs to delete.',
              items: { type: 'string' },
            },
          },
          required: ['nodeIds'],
        },
      },
      {
        name: 'select_nodes',
        description: 'Updates the current viewport selection to the given node IDs.',
        parameters: {
          type: 'object',
          properties: {
            nodeIds: {
              type: 'array',
              description: 'Array of node IDs to select (empty array clears selection).',
              items: { type: 'string' },
            },
          },
          required: ['nodeIds'],
        },
      },
      {
        name: 'set_transform',
        description: 'Updates position, rotation (degrees), and/or scale of a 3D node (Undoable).',
        parameters: {
          type: 'object',
          properties: {
            nodeId: { type: 'string', description: 'Target node ID.' },
            position: {
              type: 'array',
              description: '[x, y, z] in meters.',
              items: { type: 'number' },
            },
            rotation: {
              type: 'array',
              description: '[rx, ry, rz] in degrees.',
              items: { type: 'number' },
            },
            scale: {
              type: 'array',
              description: '[sx, sy, sz] scale factors.',
              items: { type: 'number' },
            },
          },
          required: ['nodeId'],
        },
      },
      {
        name: 'reparent_node',
        description: 'Moves a node in the hierarchy relative to targetId (or root when targetId omitted).',
        parameters: {
          type: 'object',
          properties: {
            nodeId: { type: 'string', description: 'Source node ID to move.' },
            targetId: { type: 'string', description: 'Target node ID (omit for scene root).' },
            placement: {
              type: 'string',
              description: 'Placement relative to targetId.',
              enum: VALID_PLACEMENTS,
            },
            keepWorldTransform: {
              type: 'boolean',
              description: 'Preserve world transform during reparenting (default true).',
            },
          },
          required: ['nodeId'],
        },
      },
      {
        name: 'set_node_visibility',
        description: 'Shows or hides a scene node (Undoable).',
        parameters: {
          type: 'object',
          properties: {
            nodeId: { type: 'string', description: 'Target node ID.' },
            visible: { type: 'boolean', description: 'true to show, false to hide.' },
          },
          required: ['nodeId', 'visible'],
        },
      },
      {
        name: 'set_pbr_material',
        description: 'Updates PBR material properties, baseColor texture, and UV tiling of a mesh node.',
        parameters: {
          type: 'object',
          properties: {
            nodeId: { type: 'string', description: 'Target mesh node ID.' },
            baseColorHex: { type: 'string', description: 'Base color hex, e.g. "#ffd700".' },
            metallic: { type: 'number', description: 'Metallic factor 0..1.' },
            roughness: { type: 'number', description: 'Roughness factor 0..1.' },
            opacity: { type: 'number', description: 'Opacity 0..1.' },
            emissiveColorHex: { type: 'string', description: 'Emissive color hex, e.g. "#ff6600".' },
            emissiveStrength: { type: 'number', description: 'Emissive intensity >= 0.' },
            baseColorTextureId: {
              type: 'string',
              description: 'Existing AssetRegistry texture ID for base color.',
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
          },
          required: ['nodeId'],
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
        name: 'set_light',
        description: 'Updates properties of a Directional, Point, or Spot light node.',
        parameters: {
          type: 'object',
          properties: {
            nodeId: { type: 'string', description: 'Target light node ID.' },
            colorHex: { type: 'string', description: 'Light color hex, e.g. "#fff3e0".' },
            intensity: { type: 'number', description: 'Light intensity >= 0.' },
            radius: { type: 'number', description: 'Attenuation radius (Point/Spot).' },
            elevation: { type: 'number', description: 'Sun elevation angle in degrees (Directional).' },
            azimuth: { type: 'number', description: 'Sun azimuth angle in degrees (Directional).' },
            innerCutoff: { type: 'number', description: 'Spot inner cone angle in degrees.' },
            outerCutoff: { type: 'number', description: 'Spot outer cone angle in degrees.' },
          },
          required: ['nodeId'],
        },
      },
      {
        name: 'apply_environment',
        description: 'Applies a built-in Environment preset (presetId) or patches background/sky/ambient.',
        parameters: {
          type: 'object',
          properties: {
            presetId: { type: 'string', description: 'Environment preset ID from list_presets.' },
            backgroundColorHex: { type: 'string', description: 'Solid background hex, e.g. "#12151c".' },
            useSkyAtmosphere: { type: 'boolean', description: 'Enable procedural sky atmosphere.' },
            ambientLux: { type: 'number', description: 'Ambient light lux >= 0.' },
          },
        },
      },
      {
        name: 'apply_rendering',
        description: 'Applies a built-in Rendering look preset (presetId) or toggles Bloom/SSAO/SSR/Vignette.',
        parameters: {
          type: 'object',
          properties: {
            presetId: { type: 'string', description: 'Rendering preset ID from list_presets.' },
            bloomEnabled: { type: 'boolean', description: 'Enable Bloom post effect.' },
            bloomStrength: { type: 'number', description: 'Bloom intensity >= 0.' },
            ssaoEnabled: { type: 'boolean', description: 'Enable SSAO.' },
            ssrEnabled: { type: 'boolean', description: 'Enable SSR.' },
            vignetteEnabled: { type: 'boolean', description: 'Enable Vignette.' },
            exposureCompensation: { type: 'number', description: 'Auto-exposure EV compensation.' },
          },
        },
      },
      {
        name: 'set_shading_mode',
        description: 'Changes the 3D viewport shading/debug mode.',
        parameters: {
          type: 'object',
          properties: {
            mode: {
              type: 'string',
              description: 'Target shading mode.',
              enum: VALID_SHADING_MODES,
            },
          },
          required: ['mode'],
        },
      },
      {
        name: 'undo_or_redo',
        description: 'Executes Undo or Redo on the editor HistoryManager.',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              description: 'Either "undo" or "redo".',
              enum: ['undo', 'redo'],
            },
          },
          required: ['action'],
        },
      },
    ];
  }
}
