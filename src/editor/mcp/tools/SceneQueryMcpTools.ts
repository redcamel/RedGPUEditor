import { ANIMATION_PROPERTY, EASING_PRESET } from '../../core/AnimationTypes';
import { ENVIRONMENT_PRESETS } from '../../core/EnvironmentPresets';
import { PARTICLE_PRESETS } from '../../core/ParticlePresets';
import { PBR_PRESETS } from '../../core/PbrPresets';
import { GENERAL_POST_EFFECT_DEFINITIONS } from '../../core/PostEffectCatalog';
import { SHADING_MODE, type ShadingMode } from '../../core/RenderDiagnosticsTypes';
import { RENDERING_PRESETS } from '../../core/RenderingPresets';
import { SCENE_TEMPLATES, type SceneTemplateId } from '../../core/SceneTemplateCatalog';
import { SHADER_PRESETS } from '../../core/ShaderTypes';
import type { McpToolHost, McpToolModule } from '../McpHostTypes';
import type { McpToolDeclaration, McpToolResult } from '../McpTypes';
import {
  CREATABLE_NODE_KINDS,
  asString,
  asStringArray,
  isFiniteNumber,
  parseSceneLite,
  type SerializedNodeLite,
} from '../McpValidation';

const VALID_SHADING_MODES: ShadingMode[] = Object.values(SHADING_MODE);
const MAX_IMPORT_JSON_BYTES = 5 * 1024 * 1024;
const MAX_BATCH_DETAIL_NODES = 50;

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

export function createSceneQueryMcpTools(
  host: McpToolHost,
  getAllDeclarations: () => McpToolDeclaration[]
): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'get_scene_summary',
      description:
        'Returns the current 3D/2D scene summary with optional filtering (parentId, nameContains, kind, includeTransform=false, maxNodes) to keep large-scene queries compact, plus selectedIds, asset count, and environment/post-effect summaries.',
      parameters: {
        type: 'object',
        properties: {
          parentId: {
            type: 'string',
            description: 'Optional parent/group node ID to return only its descendant nodes.',
          },
          nameContains: {
            type: 'string',
            description: 'Optional case-insensitive substring filter on node names (e.g. "Door_", "Win_").',
          },
          kind: {
            type: 'string',
            description: 'Optional NodeKind filter (e.g. "box", "cylinder", "pointLight").',
          },
          includeTransform: {
            type: 'boolean',
            description: 'Include node position array (default true; set false for ultra-compact ID/name lookup).',
          },
          maxNodes: {
            type: 'number',
            description: 'Optional cap on returned nodes (1..500).',
          },
          includeFullEnv: {
            type: 'boolean',
            description: 'If true, returns full EnvironmentSnapshot and PostEffectSnapshot objects.',
          },
        },
      },
    },
    {
      name: 'get_node_detail',
      description:
        'Returns full component state and worldAABB (worldBounds: min/max/size/center) for one node (nodeId), or compact worldBounds+transform for up to 50 nodes (nodeIds) in a single call for gap/alignment verification.',
      parameters: {
        type: 'object',
        properties: {
          nodeId: { type: 'string', description: 'Single target node ID for full component detail.' },
          nodeIds: {
            type: 'array',
            description: 'Optional array of up to 50 node IDs for compact batch worldBounds + transform lookup.',
            items: { type: 'string' },
          },
        },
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

  const handlers: Record<
    string,
    (args: Record<string, unknown>) => McpToolResult | Promise<McpToolResult>
  > = {
    get_scene_summary: (args) => {
      const parsed = parseSceneLite(host);
      const filterParentId = asString(args.parentId);
      const nameFilter = asString(args.nameContains)?.toLowerCase() ?? null;
      const kindFilter = asString(args.kind);
      const includeTransform = args.includeTransform !== false;
      const maxNodes = isFiniteNumber(args.maxNodes)
        ? Math.max(1, Math.min(500, Math.floor(args.maxNodes)))
        : null;

      let totalNodeCount = 0;
      const matchedNodes: Array<{
        id: string;
        parentId: string | null;
        name: string;
        kind: string;
        visible: boolean;
        position?: [number, number, number];
      }> = [];

      const visit = (
        nodes: SerializedNodeLite[] | undefined,
        parentId: string | null,
        insideTargetParent: boolean
      ) => {
        if (!Array.isArray(nodes)) return;
        for (let i = 0; i < nodes.length; i += 1) {
          const n = nodes[i];
          if (n && typeof n.id === 'string') {
            totalNodeCount += 1;
            const nodeName = n.name ?? n.id;
            const nodeKind = n.nodeKind ?? n.type ?? 'unknown';
            const matchesParent = !filterParentId || insideTargetParent;
            const matchesName = !nameFilter || nodeName.toLowerCase().includes(nameFilter);
            const matchesKind = !kindFilter || nodeKind === kindFilter;
            if (matchesParent && matchesName && matchesKind) {
              const entry: {
                id: string;
                parentId: string | null;
                name: string;
                kind: string;
                visible: boolean;
                position?: [number, number, number];
              } = {
                id: n.id,
                parentId,
                name: nodeName,
                kind: nodeKind,
                visible: n.visible !== false,
              };
              if (includeTransform) {
                const t = n.transform;
                entry.position = t ? [t.x, t.y, t.z] : [0, 0, 0];
              }
              matchedNodes.push(entry);
            }
            if (n.children) {
              visit(n.children, n.id, insideTargetParent || n.id === filterParentId);
            }
          }
        }
      };

      visit(parsed.nodes, null, false);
      visit(parsed.ui2d, null, false);

      const truncated = maxNodes !== null && matchedNodes.length > maxNodes;
      const returnedNodes = truncated ? matchedNodes.slice(0, maxNodes) : matchedNodes;

      const envFull = host.getEnvironmentState();
      const postFull = host.getPostEffectState();
      const includeFullEnv = args.includeFullEnv === true;
      const environment = includeFullEnv
        ? envFull
        : {
            skyMode: envFull.skyMode,
            useSkyAtmosphere: envFull.useSkyAtmosphere,
            toneMappingMode: envFull.toneMappingMode,
            iblIntensity: envFull.iblIntensity,
            useAmbientLight: envFull.useAmbientLight,
            ambientLux: envFull.ambientLux,
          };
      const postEffect = includeFullEnv
        ? postFull
        : {
            aaMode: postFull.aaMode,
            useAutoExposure: postFull.useAutoExposure,
            useBloom: postFull.useBloom,
            useSSAO: postFull.useSSAO,
            useSSR: postFull.useSSR,
          };

      const hasFilter = Boolean(filterParentId || nameFilter || kindFilter || maxNodes !== null);
      return {
        ok: true,
        data: {
          sceneName: parsed.sceneName ?? 'Untitled Scene',
          nodeCount: returnedNodes.length,
          ...(hasFilter
            ? {
                totalNodeCount,
                filteredCount: matchedNodes.length,
                truncated,
              }
            : {}),
          nodes: returnedNodes,
          selectedIds: host.getSelectedIds(),
          assetCount: host.listAssets().length,
          environment,
          postEffect,
        },
      };
    },

    get_node_detail: (args) => {
      const batchIds = asStringArray(args.nodeIds);
      if (batchIds.length > 0) {
        if (batchIds.length > MAX_BATCH_DETAIL_NODES) {
          return {
            ok: false,
            error: `nodeIds length (${batchIds.length}) exceeds maximum limit of ${MAX_BATCH_DETAIL_NODES}.`,
          };
        }
        const bounds = batchIds.map((id) => ({
          nodeId: id,
          transform: host.getObjectTransform(id),
          worldBounds: host.getNodeWorldBounds ? host.getNodeWorldBounds(id) : null,
        }));
        return {
          ok: true,
          data: {
            count: bounds.length,
            bounds,
          },
        };
      }

      const nodeId = asString(args.nodeId);
      if (!nodeId) return { ok: false, error: 'nodeId or nodeIds is required.' };
      const transform = host.getObjectTransform(nodeId);
      const transform2D = host.getTransform2DState ? host.getTransform2DState(nodeId) : null;
      if (!transform && !transform2D) {
        return { ok: false, error: `Node "${nodeId}" not found.` };
      }

      const data: Record<string, unknown> = {
        nodeId,
        transform,
        worldBounds: host.getNodeWorldBounds ? host.getNodeWorldBounds(nodeId) : null,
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
