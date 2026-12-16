import {
  ANIMATION_PROPERTY,
  EASING_PRESET,
} from '../../core/AnimationTypes';
import { ENVIRONMENT_PRESETS } from '../../core/EnvironmentPresets';
import { PARTICLE_PRESETS } from '../../core/ParticlePresets';
import { PBR_PRESETS } from '../../core/PbrPresets';
import { GENERAL_POST_EFFECT_DEFINITIONS } from '../../core/PostEffectCatalog';
import { NODE_KIND, type NodeKind } from '../../core/PrimitiveTypes';
import { SHADING_MODE, type ShadingMode } from '../../core/RenderDiagnosticsTypes';
import { RENDERING_PRESETS } from '../../core/RenderingPresets';
import { SCENE_TEMPLATES, type SceneTemplateId } from '../../core/SceneTemplateCatalog';
import { SHADER_PRESETS } from '../../core/ShaderTypes';
import type { DropPlacement } from '../../core/commands/ReparentCommand';
import type { TransformSnapshot } from '../../core/commands/SetTransformCommand';
import type { McpToolHost, McpToolModule } from '../McpHostTypes';
import type { McpToolDeclaration, McpToolResult } from '../McpTypes';
import {
  asString,
  asStringArray,
  asVec3,
  parseSceneLite,
  type SerializedNodeLite,
} from '../McpValidation';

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

const VALID_PLACEMENTS: DropPlacement[] = ['inside', 'before', 'after'];
const VALID_SHADING_MODES: ShadingMode[] = Object.values(SHADING_MODE);
const MAX_IMPORT_JSON_BYTES = 5 * 1024 * 1024;

export function buildPresetsHelpPayload(declarations: McpToolDeclaration[]): Record<string, unknown> {
  return {
    coordinateSystem: 'Right-handed Y-up (meters). Rotations in degrees.',
    creatableNodeKinds: [...CREATABLE_NODE_KINDS, 'gltfModel'],
    shadingModes: VALID_SHADING_MODES,
    sceneTemplates: SCENE_TEMPLATES.map((t) => ({
      id: t.id,
      label: t.label,
      description: t.description,
    })),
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
    particlePresets: PARTICLE_PRESETS.map((p) => ({
      id: p.id,
      label: p.label,
      group: p.group,
    })),
    shaderPresets: Object.values(SHADER_PRESETS).map((p) => ({
      id: p.id,
      label: p.label,
    })),
    generalPostEffectKinds: GENERAL_POST_EFFECT_DEFINITIONS.map((d) => ({
      kind: d.kind,
      label: d.label,
      category: d.category,
      params: d.params.map((param) => ({
        key: param.key,
        control: param.control,
        defaultValue: param.defaultValue,
        min: param.min,
        max: param.max,
      })),
    })),
    animationProperties: Object.values(ANIMATION_PROPERTY),
    easingPresets: Object.values(EASING_PRESET),
    tools: declarations.map((t) => ({ name: t.name, description: t.description })),
  };
}

export function createSceneNodeMcpTools(
  host: McpToolHost,
  getAllDeclarations: () => McpToolDeclaration[]
): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'get_scene_summary',
      description:
        'Returns the current 3D/2D scene summary: scene name, all nodes (id, parentId, name, kind, position), selectedIds, asset count, environment, and post-effect state.',
      parameters: { type: 'object', properties: {} },
    },
    {
      name: 'get_node_detail',
      description:
        'Returns full component state for any 3D or 2D node (transform/transform2D, PBR material, mesh render state, custom shader, light, camera, 3D/2D sprite, text, particle, glTF info).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Target node ID from get_scene_summary.' },
        },
        required: ['nodeId'],
      },
    },
    {
      name: 'list_presets',
      description:
        'Lists all built-in Scene Templates, Environment, Rendering, PBR, Particle, Shader, General Post-Effect kinds, Animation properties, Easing presets, and available tools.',
      parameters: { type: 'object', properties: {} },
    },
    {
      name: 'manage_scene',
      description:
        'Manages scene-level operations: get_info, set_name, new_scene (with optional templateId), export_json, or import_json.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['get_info', 'set_name', 'new_scene', 'export_json', 'import_json'],
            description: 'Scene action to execute.',
          },
          sceneName: { type: 'string', description: 'Scene name for set_name or new_scene.' },
          templateId: {
            type: 'string',
            description: 'Optional scene template ID from list_presets for new_scene.',
          },
          sceneJson: {
            type: 'string',
            description: 'Serialized scene.redgpu.json string for import_json (max 5MB).',
          },
        },
        required: ['action'],
      },
    },
    {
      name: 'create_node',
      description:
        'Creates a new 3D primitive, light, camera, group, 3D/2D sprite, sprite sheet, 3D/2D text, particle emitter, 2D group, or GLTF asset instance.',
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
            description: 'Optional [x, y, z] position in meters (3D nodes).',
            items: { type: 'number' },
          },
          rotation: {
            type: 'array',
            description: 'Optional [rx, ry, rz] Euler rotation in degrees (3D nodes).',
            items: { type: 'number' },
          },
          scale: {
            type: 'array',
            description: 'Optional [sx, sy, sz] scale (3D nodes).',
            items: { type: 'number' },
          },
        },
        required: ['kind'],
      },
    },
    {
      name: 'delete_nodes',
      description:
        'Deletes one or more scene nodes by ID safely (Undoable; automatically deduplicates descendants).',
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
      description:
        'Moves a node in the hierarchy relative to targetId (or root when targetId omitted).',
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
      description:
        'Shows or hides one node (nodeId) or multiple nodes in a single Undo step (nodeIds).',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Single target node ID.' },
          nodeIds: {
            type: 'array',
            description: 'Optional multiple node IDs for single-step batch visibility update.',
            items: { type: 'string' },
          },
          visible: { type: 'boolean', description: 'true to show, false to hide.' },
        },
        required: ['visible'],
      },
    },
    {
      name: 'manage_nodes',
      description:
        'Performs node lifecycle operations: rename, duplicate, group, set_locked, set_scale_locked, or reset_transform (all Undoable).',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'rename',
              'duplicate',
              'group',
              'set_locked',
              'set_scale_locked',
              'reset_transform',
            ],
            description: 'Node operation to execute.',
          },
          nodeId: { type: 'string', description: 'Target node ID (for rename or set_locked).' },
          nodeIds: {
            type: 'array',
            description: 'Target node IDs (for duplicate, group, set_scale_locked, reset_transform).',
            items: { type: 'string' },
          },
          name: { type: 'string', description: 'New display name for rename.' },
          locked: { type: 'boolean', description: 'Lock state for set_locked or set_scale_locked.' },
        },
        required: ['action'],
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

  const handlers: Record<string, (args: Record<string, unknown>) => McpToolResult | Promise<McpToolResult>> = {
    get_scene_summary: () => {
      const parsed = parseSceneLite(host);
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
          selectedIds: host.getSelectedIds(),
          assetCount: host.listAssets().length,
          environment: host.getEnvironmentState(),
          postEffect: host.getPostEffectState(),
        },
      };
    },

    get_node_detail: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };
      const transform = host.getObjectTransform(nodeId);
      const transform2D = host.getTransform2DState ? host.getTransform2DState(nodeId) : null;
      if (!transform && !transform2D) {
        return { ok: false, error: `Node "${nodeId}" not found.` };
      }

      const data: Record<string, unknown> = {
        nodeId,
        transform,
        pbrMaterial: host.getPBRMaterialState(nodeId),
        light: host.getLightState(nodeId),
        camera: host.getCameraState(nodeId),
      };

      if (transform2D) data.transform2D = transform2D;
      const meshRenderState = host.getMeshRenderState?.(nodeId);
      if (meshRenderState) data.meshRenderState = meshRenderState;
      const customShader = host.getCustomShaderState?.(nodeId);
      if (customShader) data.customShader = customShader;
      const sprite3D = host.getSprite3DState?.(nodeId);
      if (sprite3D) data.sprite3D = sprite3D;
      const spriteSheet3D = host.getSpriteSheet3DState?.(nodeId);
      if (spriteSheet3D) data.spriteSheet3D = spriteSheet3D;
      const textField3D = host.getTextField3DState?.(nodeId);
      if (textField3D) data.textField3D = textField3D;
      const particleEmitter = host.getParticleEmitterState?.(nodeId);
      if (particleEmitter) data.particleEmitter = particleEmitter;
      const gltfInspection = host.getGltfInspection?.(nodeId);
      if (gltfInspection) data.gltfInspection = gltfInspection;
      const gltfSubnode = host.getGltfSubnodeInspection?.(nodeId);
      if (gltfSubnode) data.gltfSubnode = gltfSubnode;
      const sprite2D = host.getSprite2DState?.(nodeId);
      if (sprite2D) data.sprite2D = sprite2D;
      const spriteSheet2D = host.getSpriteSheet2DState?.(nodeId);
      if (spriteSheet2D) data.spriteSheet2D = spriteSheet2D;
      const textField2D = host.getTextField2DState?.(nodeId);
      if (textField2D) data.textField2D = textField2D;

      return { ok: true, data };
    },

    list_presets: () => ({
      ok: true,
      data: buildPresetsHelpPayload(getAllDeclarations()),
    }),

    manage_scene: async (args) => {
      const action = asString(args.action);
      if (action === 'get_info') {
        const parsed = parseSceneLite(host);
        return {
          ok: true,
          data: {
            sceneName: host.getSceneName ? host.getSceneName() : (parsed.sceneName ?? 'Untitled Scene'),
            nodeCount: (parsed.nodes?.length ?? 0) + (parsed.ui2d?.length ?? 0),
            assetCount: host.listAssets().length,
            selectedIds: host.getSelectedIds(),
          },
        };
      }
      if (action === 'set_name') {
        const sceneName = asString(args.sceneName);
        if (!sceneName) return { ok: false, error: 'sceneName is required for set_name.' };
        if (!host.setSceneName) return { ok: false, error: 'setSceneName is not available.' };
        host.setSceneName(sceneName);
        return { ok: true, data: { sceneName } };
      }
      if (action === 'new_scene') {
        if (!host.newScene) return { ok: false, error: 'newScene is not available.' };
        const templateId = asString(args.templateId) as SceneTemplateId | null;
        if (templateId && !SCENE_TEMPLATES.some((t) => t.id === templateId)) {
          return {
            ok: false,
            error: `Unknown templateId "${templateId}". Available: ${SCENE_TEMPLATES.map((t) => t.id).join(', ')}`,
          };
        }
        const sceneName = asString(args.sceneName);
        await host.newScene({
          ...(templateId ? { templateId } : {}),
          ...(sceneName ? { sceneName } : {}),
        });
        return {
          ok: true,
          data: {
            sceneName: host.getSceneName ? host.getSceneName() : (sceneName ?? 'Untitled Scene'),
            templateId: templateId ?? null,
          },
        };
      }
      if (action === 'export_json') {
        return { ok: true, data: { sceneJson: host.exportSceneJson() } };
      }
      if (action === 'import_json') {
        if (!host.importSceneJsonAsync) {
          return { ok: false, error: 'importSceneJsonAsync is not available.' };
        }
        const sceneJson = typeof args.sceneJson === 'string' ? args.sceneJson : '';
        if (sceneJson.trim().length === 0) {
          return { ok: false, error: 'sceneJson is required for import_json.' };
        }
        if (sceneJson.length > MAX_IMPORT_JSON_BYTES) {
          return { ok: false, error: 'sceneJson exceeds the 5MB safety limit.' };
        }
        await host.importSceneJsonAsync(sceneJson);
        return { ok: true, data: { imported: true } };
      }
      return {
        ok: false,
        error: 'action must be one of: get_info, set_name, new_scene, export_json, import_json.',
      };
    },

    create_node: async (args) => {
      const assetId = asString(args.assetId);
      const kind = asString(args.kind) as NodeKind | 'gltfModel' | null;
      let createdId: string | null = null;
      let resolvedKind: string = kind ?? 'gltfModel';

      if (kind === 'gltfModel' || assetId) {
        if (!assetId) {
          return { ok: false, error: 'assetId (from list_assets) is required for gltfModel.' };
        }
        createdId = await host.instantiateGltfAsset(assetId);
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
        createdId = host.addNode(kind, parentId);
        if (!createdId) {
          return { ok: false, error: `Failed to create node of kind "${kind}".` };
        }
      }

      const name = asString(args.name);
      if (name) {
        host.renameObject(createdId, name);
      }
      const pos = asVec3(args.position);
      const rot = asVec3(args.rotation);
      const scale = asVec3(args.scale);
      if (pos || rot || scale) {
        const current = host.getObjectTransform(createdId);
        if (current) {
          host.setObjectTransform(createdId, {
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
          transform: host.getObjectTransform(createdId),
          transform2D: host.getTransform2DState ? host.getTransform2DState(createdId) : null,
        },
      };
    },

    delete_nodes: (args) => {
      const rawIds = asStringArray(args.nodeIds);
      if (rawIds.length === 0) {
        return { ok: false, error: 'nodeIds (non-empty string array) is required.' };
      }

      const uniqueIds = Array.from(new Set(rawIds));
      const requestedSet = new Set(uniqueIds);
      const parentById = new Map<string, string | null>();
      const parsed = parseSceneLite(host);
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

      host.setSelection(topLevelIds);
      host.removeSelectedObjects();
      return { ok: true, data: { deletedIds: topLevelIds } };
    },

    select_nodes: (args) => {
      const ids = asStringArray(args.nodeIds);
      host.setSelection(ids);
      return { ok: true, data: { selectedIds: host.getSelectedIds() } };
    },

    set_transform: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };
      const current = host.getObjectTransform(nodeId);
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
      const ok = host.setObjectTransform(nodeId, next);
      return ok
        ? { ok: true, data: { nodeId, transform: next } }
        : { ok: false, error: `Failed to update transform for "${nodeId}".` };
    },

    reparent_node: (args) => {
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId is required.' };
      const targetId = asString(args.targetId);
      const placementRaw = asString(args.placement) as DropPlacement | null;
      const placement: DropPlacement =
        placementRaw && VALID_PLACEMENTS.includes(placementRaw) ? placementRaw : 'inside';
      const keepWorld =
        typeof args.keepWorldTransform === 'boolean' ? args.keepWorldTransform : true;
      const ok = host.reparentRelative(nodeId, targetId, placement, keepWorld);
      return ok
        ? { ok: true, data: { nodeId, targetId, placement } }
        : { ok: false, error: `Failed to reparent "${nodeId}".` };
    },

    set_node_visibility: (args) => {
      if (typeof args.visible !== 'boolean') {
        return { ok: false, error: 'visible (boolean) is required.' };
      }
      const batchIds = asStringArray(args.nodeIds);
      if (batchIds.length > 0) {
        if (host.setBatchNodeVisibility) {
          const ok = host.setBatchNodeVisibility(batchIds, args.visible);
          return ok
            ? { ok: true, data: { nodeIds: batchIds, visible: args.visible } }
            : { ok: false, error: 'Failed to update visibility for nodeIds.' };
        }
        let changed = false;
        for (let i = 0; i < batchIds.length; i += 1) {
          if (host.setNodeVisibility(batchIds[i], args.visible)) changed = true;
        }
        return changed
          ? { ok: true, data: { nodeIds: batchIds, visible: args.visible } }
          : { ok: false, error: 'Failed to update visibility for nodeIds.' };
      }
      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId or nodeIds is required.' };
      const ok = host.setNodeVisibility(nodeId, args.visible);
      return ok
        ? { ok: true, data: { nodeId, visible: args.visible } }
        : { ok: false, error: `Failed to set visibility for "${nodeId}".` };
    },

    manage_nodes: (args) => {
      const action = asString(args.action);
      if (action === 'rename') {
        const nodeId = asString(args.nodeId);
        const name = asString(args.name);
        if (!nodeId || !name) return { ok: false, error: 'nodeId and name are required.' };
        const ok = host.renameObject(nodeId, name);
        return ok
          ? { ok: true, data: { nodeId, name } }
          : { ok: false, error: `Failed to rename "${nodeId}".` };
      }
      if (action === 'set_locked') {
        const nodeId = asString(args.nodeId);
        if (!nodeId || typeof args.locked !== 'boolean') {
          return { ok: false, error: 'nodeId and locked (boolean) are required.' };
        }
        if (!host.setNodeLocked) return { ok: false, error: 'setNodeLocked is not available.' };
        const ok = host.setNodeLocked(nodeId, args.locked);
        return ok
          ? { ok: true, data: { nodeId, locked: args.locked } }
          : { ok: false, error: `Failed to set lock state for "${nodeId}".` };
      }
      if (action === 'set_scale_locked') {
        const ids = asStringArray(args.nodeIds);
        const single = asString(args.nodeId);
        const targets = ids.length > 0 ? ids : single ? [single] : host.getSelectedIds();
        if (targets.length === 0 || typeof args.locked !== 'boolean') {
          return { ok: false, error: 'nodeIds (or selection) and locked (boolean) are required.' };
        }
        if (!host.setNodesScaleLocked) {
          return { ok: false, error: 'setNodesScaleLocked is not available.' };
        }
        host.setNodesScaleLocked(targets, args.locked);
        return { ok: true, data: { nodeIds: targets, scaleLocked: args.locked } };
      }
      if (action === 'duplicate') {
        if (!host.duplicateSelectedObjects) {
          return { ok: false, error: 'duplicateSelectedObjects is not available.' };
        }
        const ids = asStringArray(args.nodeIds);
        if (ids.length > 0) host.setSelection(ids);
        const createdIds = host.duplicateSelectedObjects();
        return createdIds.length > 0
          ? { ok: true, data: { createdIds } }
          : { ok: false, error: 'No nodes duplicated (select or pass nodeIds).' };
      }
      if (action === 'group') {
        if (!host.groupSelectedObjects) {
          return { ok: false, error: 'groupSelectedObjects is not available.' };
        }
        const ids = asStringArray(args.nodeIds);
        if (ids.length > 0) host.setSelection(ids);
        const groupId = host.groupSelectedObjects();
        return groupId
          ? { ok: true, data: { groupId } }
          : { ok: false, error: 'Failed to group nodes (select or pass compatible 3D or 2D nodeIds).' };
      }
      if (action === 'reset_transform') {
        if (!host.resetSelectedTransforms) {
          return { ok: false, error: 'resetSelectedTransforms is not available.' };
        }
        const ids = asStringArray(args.nodeIds);
        if (ids.length > 0) host.setSelection(ids);
        const ok = host.resetSelectedTransforms();
        return ok
          ? { ok: true, data: { resetIds: host.getSelectedIds() } }
          : { ok: false, error: 'No nodes to reset transform.' };
      }
      return {
        ok: false,
        error:
          'action must be one of: rename, duplicate, group, set_locked, set_scale_locked, reset_transform.',
      };
    },

    undo_or_redo: (args) => {
      const action = asString(args.action);
      if (action === 'undo') {
        return { ok: host.undo(), data: { action: 'undo' } };
      }
      if (action === 'redo') {
        return { ok: host.redo(), data: { action: 'redo' } };
      }
      return { ok: false, error: 'action must be "undo" or "redo".' };
    },
  };

  return { declarations, handlers };
}
