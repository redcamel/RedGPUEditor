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
  parseSceneLite,
  type SerializedNodeLite,
} from '../McpValidation';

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

export function createSceneQueryMcpTools(
  host: McpToolHost,
  getAllDeclarations: () => McpToolDeclaration[]
): McpToolModule {
  const declarations: McpToolDeclaration[] = [
    {
      name: 'get_scene_summary',
      description:
        'Returns the current 3D/2D scene summary: scene name, all nodes (id, parentId, name, kind, position), selectedIds, asset count, and compact environment/post-effect summaries (pass includeFullEnv=true for all 100+ fields).',
      parameters: {
        type: 'object',
        properties: {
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

      return {
        ok: true,
        data: {
          sceneName: parsed.sceneName ?? 'Untitled Scene',
          nodeCount: flatNodes.length,
          nodes: flatNodes,
          selectedIds: host.getSelectedIds(),
          assetCount: host.listAssets().length,
          environment,
          postEffect,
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
