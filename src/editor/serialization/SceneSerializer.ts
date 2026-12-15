import { cloneAnimationClip, type AnimationClip } from '../core/AnimationTypes';
import { isEditorInternal } from '../core/EditorInternalTag';
import {
  PBR_TEXTURE_CHANNELS,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  isExternalTextureAssetId,
  type EnvironmentSnapshot,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import { captureTransform, type TransformSnapshot } from '../core/commands/SetTransformCommand';
import {
  DEFAULT_MESH_RENDER_STATE,
  NODE_KIND,
  type EditorNodeMetadata,
} from '../core/PrimitiveTypes';
import {
  cloneCameraSnapshot,
  clonePostEffectSnapshot,
  type PostEffectSnapshot,
} from '../core/RenderDiagnosticsTypes';
import { cloneParticleEmitterSnapshot } from '../core/ParticleTypes';
import {
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  cloneTransform2DSnapshot,
} from '../core/UI2DTypes';
import {
  cloneGltfSubnodeOverrides,
  computeMeshRenderStateDelta,
} from '../core/GltfHierarchyUtils';
import {
  cloneCustomShaderSnapshot,
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  cloneTextField3DSnapshot,
  cloneWindSnapshot,
  type GltfSubnodeOverride,
  type WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import type { NodeEditorFlags } from '../core/SceneNodeMeta';
import {
  SCENE_SCHEMA_VERSION,
  type SerializedAssetTable,
  type SerializedNode,
  type SerializedNode2D,
  type SerializedScene,
  type SerializedSharedMaterial,
} from './SceneSchema';

export interface SerializableNodeLike extends TransformSnapshot {
  name?: string;
  children?: SerializableNodeLike[];
}

export interface SerializeSceneContext {
  sceneId: string;
  sceneName?: string;
  environmentAssetId?: string | null;
  environment?: EnvironmentSnapshot | null;
  postEffect?: PostEffectSnapshot | null;
  wind?: WindSnapshot | null;
  animations?: AnimationClip[] | null;
  activeAnimationId?: string | null;
  getNodeId: (node: object) => string;
  getNodeMetadata?: (node: object) => EditorNodeMetadata | null;
  getNodeFlags?: (node: object) => NodeEditorFlags;
  getAssetInfo?: (id: string) => { name: string; mimeType?: string } | null;
  getSharedMaterial?: (id: string) => SerializedSharedMaterial | null;
  listSharedMaterials?: () => SerializedSharedMaterial[];
  shouldSkipChild?: (node: object) => boolean;
  getGltfSubnodeOverrides?: (node: object) => Record<string, GltfSubnodeOverride> | undefined;
  root2DChildren?: SerializableNodeLike[];
}

function registerTextureAsset(
  textureId: string,
  ctx: SerializeSceneContext,
  assets: SerializedAssetTable
): void {
  if (!assets.textures) assets.textures = {};
  if (!assets.textures[textureId]) {
    const info = ctx.getAssetInfo?.(textureId);
    assets.textures[textureId] = {
      id: textureId,
      kind: 'texture',
      name: info?.name ?? textureId,
      ...(info?.mimeType ? { mimeType: info.mimeType } : {}),
    };
  }
}

function serializeNode(
  node: SerializableNodeLike,
  ctx: SerializeSceneContext,
  assets: SerializedAssetTable,
  sharedMaterials: Record<string, SerializedSharedMaterial>
): SerializedNode | null {
  if (isEditorInternal(node) || ctx.shouldSkipChild?.(node)) {
    return null;
  }

  const id = ctx.getNodeId(node);
  const meta = ctx.getNodeMetadata?.(node) ?? null;
  const nodeKind = meta?.nodeKind ?? meta?.primitiveKind ?? NODE_KIND.GROUP;

  let geometryId: string | undefined;
  let materialId: string | undefined;

  if (meta?.primitiveKind && meta.geometryAssetId && meta.materialAssetId) {
    geometryId = meta.geometryAssetId;
    materialId = meta.materialAssetId;

    if (!assets.geometries[geometryId]) {
      assets.geometries[geometryId] = {
        id: geometryId,
        kind: 'geometry',
        primitiveKind: meta.primitiveKind,
      };
    }

    if (!assets.materials[materialId]) {
      assets.materials[materialId] = {
        id: materialId,
        kind: 'material',
        colorHex: meta.colorHex ?? '#ffffff',
        ...(meta.pbrState ? { pbr: clonePBRMaterialSnapshot(meta.pbrState) } : {}),
      };
    }
  }

  const serializedChildren: SerializedNode[] = [];
  if (Array.isArray(node.children)) {
    for (let i = 0; i < node.children.length; i += 1) {
      const childSerialized = serializeNode(node.children[i], ctx, assets, sharedMaterials);
      if (childSerialized) {
        serializedChildren.push(childSerialized);
      }
    }
  }

  const flags = ctx.getNodeFlags ? ctx.getNodeFlags(node) : null;

  const result: SerializedNode = {
    id,
    name: node.name ?? id,
    type: nodeKind === NODE_KIND.GROUP ? 'group' : 'mesh',
    nodeKind,
    transform: captureTransform(node),
    children: serializedChildren,
  };

  if (geometryId) {
    result.geometryId = geometryId;
  }
  if (materialId) {
    result.materialId = materialId;
  }
  if (meta?.colorHex && !materialId) {
    result.colorHex = meta.colorHex;
  }
  const registerPbrTextures = (pbr: Partial<PBRMaterialSnapshot> | undefined) => {
    if (!pbr) return;
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      const channelTexId = pbr[PBR_TEXTURE_CHANNELS[i]];
      if (isExternalTextureAssetId(channelTexId)) {
        registerTextureAsset(channelTexId, ctx, assets);
      }
    }
    const shaderUniforms = pbr.customShader?.uniforms;
    if (shaderUniforms) {
      for (let u = 0; u < shaderUniforms.length; u += 1) {
        const entry = shaderUniforms[u];
        if (entry.kind === 'texture' && typeof entry.value === 'string') {
          if (isExternalTextureAssetId(entry.value)) {
            registerTextureAsset(entry.value, ctx, assets);
          }
        }
      }
    }
  };

  const ensureSharedMaterialRegistered = (sharedId: string) => {
    if (sharedMaterials[sharedId]) return;
    const sharedInfo = ctx.getSharedMaterial?.(sharedId);
    if (!sharedInfo) return;
    const clonedPbr = clonePBRMaterialSnapshot(sharedInfo.pbr);
    sharedMaterials[sharedId] = {
      id: sharedInfo.id,
      name: sharedInfo.name,
      pbr: clonedPbr,
      ...(sharedInfo.previewBackdrop ? { previewBackdrop: sharedInfo.previewBackdrop } : {}),
    };
    registerPbrTextures(clonedPbr);
  };

  if (meta?.modelAssetId) {
    result.modelAssetId = meta.modelAssetId;
    const overrides = ctx.getGltfSubnodeOverrides?.(node);
    const clonedOverrides = cloneGltfSubnodeOverrides(overrides);
    if (clonedOverrides) {
      result.gltfSubnodeOverrides = clonedOverrides;
      const ovKeys = Object.keys(clonedOverrides);
      for (let i = 0; i < ovKeys.length; i += 1) {
        const ov = clonedOverrides[ovKeys[i]];
        if (ov?.sharedMaterialId) {
          ensureSharedMaterialRegistered(ov.sharedMaterialId);
        }
        if (ov?.pbr) {
          registerPbrTextures(ov.pbr);
        }
      }
    }
    if (!assets.gltfModels) assets.gltfModels = {};
    if (!assets.gltfModels[meta.modelAssetId]) {
      const info = ctx.getAssetInfo?.(meta.modelAssetId);
      assets.gltfModels[meta.modelAssetId] = {
        id: meta.modelAssetId,
        kind: 'gltf',
        name: info?.name ?? node.name ?? meta.modelAssetId,
        ...(info?.mimeType ? { mimeType: info.mimeType } : {}),
      };
    }
  }
  if (meta?.sharedMaterialId) {
    result.sharedMaterialId = meta.sharedMaterialId;
    ensureSharedMaterialRegistered(meta.sharedMaterialId);
  }
  if (meta?.pbrState) {
    registerPbrTextures(meta.pbrState);
  }
  if (meta?.lightState) {
    result.light = cloneLightSnapshot(meta.lightState);
  }
  if (meta?.cameraState) {
    result.camera = cloneCameraSnapshot(meta.cameraState);
  }
  if (meta?.spriteState) {
    const cloned = cloneSprite3DSnapshot(meta.spriteState);
    result.sprite = cloned;
    if (isExternalTextureAssetId(cloned.textureAssetId)) {
      registerTextureAsset(cloned.textureAssetId, ctx, assets);
    }
  }
  if (meta?.spriteSheetState) {
    const cloned = cloneSpriteSheet3DSnapshot(meta.spriteSheetState);
    result.spriteSheet = cloned;
    if (isExternalTextureAssetId(cloned.textureAssetId)) {
      registerTextureAsset(cloned.textureAssetId, ctx, assets);
    }
  }
  if (meta?.textFieldState) {
    result.textField = cloneTextField3DSnapshot(meta.textFieldState);
  }
  if (meta?.particleState) {
    const cloned = cloneParticleEmitterSnapshot(meta.particleState);
    result.particle = cloned;
    if (isExternalTextureAssetId(cloned.textureAssetId)) {
      registerTextureAsset(cloned.textureAssetId, ctx, assets);
    }
  }
  if (meta?.customShaderState) {
    result.customShader = cloneCustomShaderSnapshot(meta.customShaderState);
  }
  if (meta?.meshRenderState) {
    const delta = computeMeshRenderStateDelta(DEFAULT_MESH_RENDER_STATE, meta.meshRenderState);
    if (delta) {
      result.meshRenderState = delta;
    }
  }
  if (flags) {
    result.visible = flags.visible;
    result.locked = flags.locked;
    if (flags.scaleLocked) {
      result.scaleLocked = true;
    }
  }

  return result;
}

function serializeNode2D(
  node: SerializableNodeLike,
  ctx: SerializeSceneContext,
  assets: SerializedAssetTable
): SerializedNode2D | null {
  if (isEditorInternal(node) || ctx.shouldSkipChild?.(node)) return null;

  const id = ctx.getNodeId(node);
  const meta = ctx.getNodeMetadata?.(node) ?? null;
  const flags = ctx.getNodeFlags?.(node);
  const children: SerializedNode2D[] = [];
  if (Array.isArray(node.children)) {
    for (let i = 0; i < node.children.length; i += 1) {
      const child = serializeNode2D(node.children[i], ctx, assets);
      if (child) children.push(child);
    }
  }

  const result: SerializedNode2D = {
    id,
    name: node.name || id,
    nodeKind: meta?.nodeKind ?? NODE_KIND.GROUP_2D,
    transform2D: cloneTransform2DSnapshot(meta?.transform2DState),
    children,
  };

  if (meta?.sprite2DState) {
    const cloned = cloneSprite2DSnapshot(meta.sprite2DState);
    result.sprite2D = cloned;
    if (isExternalTextureAssetId(cloned.textureAssetId)) {
      registerTextureAsset(cloned.textureAssetId, ctx, assets);
    }
  }
  if (meta?.spriteSheet2DState) {
    const cloned = cloneSpriteSheet2DSnapshot(meta.spriteSheet2DState);
    result.spriteSheet2D = cloned;
    if (isExternalTextureAssetId(cloned.textureAssetId)) {
      registerTextureAsset(cloned.textureAssetId, ctx, assets);
    }
  }
  if (meta?.textField2DState) {
    result.textField2D = cloneTextField2DSnapshot(meta.textField2DState);
  }
  if (flags) {
    result.visible = flags.visible;
    result.locked = flags.locked;
  }

  return result;
}

export function serializeScene(
  rootChildren: SerializableNodeLike[],
  ctx: SerializeSceneContext
): SerializedScene {
  const assets: SerializedAssetTable = {
    geometries: {},
    materials: {},
  };
  const sharedMaterials: Record<string, SerializedSharedMaterial> = {};
  const nodes: SerializedNode[] = [];

  for (let i = 0; i < rootChildren.length; i += 1) {
    const serialized = serializeNode(rootChildren[i], ctx, assets, sharedMaterials);
    if (serialized) {
      nodes.push(serialized);
    }
  }

  const allShared = ctx.listSharedMaterials?.();
  if (allShared) {
    for (let i = 0; i < allShared.length; i += 1) {
      const info = allShared[i];
      if (!sharedMaterials[info.id]) {
        const clonedPbr = clonePBRMaterialSnapshot(info.pbr);
        sharedMaterials[info.id] = {
          id: info.id,
          name: info.name,
          pbr: clonedPbr,
          ...(info.previewBackdrop ? { previewBackdrop: info.previewBackdrop } : {}),
        };
        for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
          const texId = clonedPbr[PBR_TEXTURE_CHANNELS[c]];
          if (isExternalTextureAssetId(texId)) registerTextureAsset(texId, ctx, assets);
        }
        const shaderUniforms = clonedPbr.customShader?.uniforms;
        if (shaderUniforms) {
          for (let u = 0; u < shaderUniforms.length; u += 1) {
            const entry = shaderUniforms[u];
            if (entry.kind === 'texture' && typeof entry.value === 'string') {
              if (isExternalTextureAssetId(entry.value)) registerTextureAsset(entry.value, ctx, assets);
            }
          }
        }
      }
    }
  }

  const ui2d: SerializedNode2D[] = [];
  if (Array.isArray(ctx.root2DChildren)) {
    for (let i = 0; i < ctx.root2DChildren.length; i += 1) {
      const serialized = serializeNode2D(ctx.root2DChildren[i], ctx, assets);
      if (serialized) {
        ui2d.push(serialized);
      }
    }
  }

  const trimmedSceneName = typeof ctx.sceneName === 'string' ? ctx.sceneName.trim() : '';
  const sceneResult: SerializedScene = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    sceneId: ctx.sceneId,
    ...(trimmedSceneName ? { sceneName: trimmedSceneName } : {}),
    ...(Object.keys(sharedMaterials).length > 0 ? { sharedMaterials } : {}),
    assets,
    nodes,
    ...(ui2d.length > 0 ? { ui2d } : {}),
  };

  if (ctx.environmentAssetId) {
    sceneResult.environmentAssetId = ctx.environmentAssetId;
    const info = ctx.getAssetInfo?.(ctx.environmentAssetId);
    assets.hdrEnvironments = {
      [ctx.environmentAssetId]: {
        id: ctx.environmentAssetId,
        kind: 'hdr',
        name: info?.name ?? ctx.environmentAssetId,
        ...(info?.mimeType ? { mimeType: info.mimeType } : {}),
      },
    };
  }

  if (ctx.environment) {
    sceneResult.environment = cloneEnvironmentSnapshot(ctx.environment);
  }

  if (ctx.postEffect) {
    sceneResult.postEffect = clonePostEffectSnapshot(ctx.postEffect);
  }

  if (ctx.wind) {
    sceneResult.wind = cloneWindSnapshot(ctx.wind);
  }

  if (Array.isArray(ctx.animations) && ctx.animations.length > 0) {
    const hasTracks = ctx.animations.some((clip) => clip.tracks.length > 0);
    if (hasTracks || ctx.animations.length > 1) {
      sceneResult.animations = ctx.animations.map(cloneAnimationClip);
      if (ctx.activeAnimationId) {
        sceneResult.activeAnimationId = ctx.activeAnimationId;
      }
    }
  }

  return sceneResult;
}
