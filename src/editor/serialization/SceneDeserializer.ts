import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import {
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import {
  NODE_KIND,
  type MeshRenderStateSnapshot,
  type NodeKind,
  type PrimitiveKind,
} from '../core/PrimitiveTypes';
import {
  cloneCameraSnapshot,
  clonePostEffectSnapshot,
  type CameraSnapshot,
  type PostEffectSnapshot,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../core/ParticleTypes';
import { cloneGltfSubnodeOverrides } from '../core/GltfHierarchyUtils';
import {
  cloneCustomShaderSnapshot,
  cloneLakeSnapshot,
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  cloneTextField3DSnapshot,
  cloneWindSnapshot,
  type CustomShaderSnapshot,
  type GltfSubnodeOverride,
  type LakeSnapshot,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
  type TextField3DSnapshot,
  type WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import type {
  SerializedNode,
  SerializedScene,
  SerializedSharedMaterial,
} from './SceneSchema';
import { migrateSchema } from './migrateSchema';

export interface DeserializedNodeFactory<TNode = unknown> {
  createNode(params: {
    id: string;
    name: string;
    type: 'mesh' | 'group';
    nodeKind: NodeKind;
    visible: boolean;
    locked: boolean;
    scaleLocked: boolean;
    transform: TransformSnapshot;
    primitiveKind?: PrimitiveKind;
    colorHex?: string;
    pbr?: PBRMaterialSnapshot;
    sharedMaterialId?: string;
    light?: LightSnapshot;
    camera?: CameraSnapshot;
    lake?: LakeSnapshot;
    sprite?: Sprite3DSnapshot;
    spriteSheet?: SpriteSheet3DSnapshot;
    textField?: TextField3DSnapshot;
    particle?: ParticleEmitterSnapshot;
    customShader?: CustomShaderSnapshot;
    meshRenderState?: Partial<MeshRenderStateSnapshot>;
    modelAssetId?: string;
    gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
  }): TNode | null;
  attachChild(parent: TNode | null, child: TNode): void;
  restoreSharedMaterial?: (material: SerializedSharedMaterial) => void;
  applyEnvironment?: (environmentAssetId: string | null) => void;
  applyEnvironmentState?: (environment: EnvironmentSnapshot) => void;
  applyPostEffectState?: (postEffect: PostEffectSnapshot) => void;
  applyWindState?: (wind: WindSnapshot) => void;
}

function hydrateNode<TNode>(
  node: SerializedNode,
  scene: SerializedScene,
  parent: TNode | null,
  factory: DeserializedNodeFactory<TNode>
): void {
  const geometryAsset = node.geometryId ? scene.assets.geometries[node.geometryId] : undefined;
  const materialAsset = node.materialId ? scene.assets.materials[node.materialId] : undefined;
  const resolvedKind: NodeKind =
    node.nodeKind ??
    geometryAsset?.primitiveKind ??
    (node.type === 'group' ? NODE_KIND.GROUP : NODE_KIND.BOX);

  const created = factory.createNode({
    id: node.id,
    name: node.name,
    type: node.type,
    nodeKind: resolvedKind,
    visible: node.visible ?? true,
    locked: node.locked ?? false,
    scaleLocked: node.scaleLocked ?? false,
    transform: node.transform,
    primitiveKind: geometryAsset?.primitiveKind,
    colorHex: materialAsset?.colorHex ?? node.colorHex,
    pbr:
      node.sharedMaterialId && scene.sharedMaterials?.[node.sharedMaterialId]
        ? clonePBRMaterialSnapshot(scene.sharedMaterials[node.sharedMaterialId].pbr)
        : materialAsset?.pbr
          ? clonePBRMaterialSnapshot(materialAsset.pbr)
          : undefined,
    sharedMaterialId: node.sharedMaterialId,
    light: node.light ? cloneLightSnapshot(node.light) : undefined,
    camera: node.camera ? cloneCameraSnapshot(node.camera) : undefined,
    lake: node.lake ? cloneLakeSnapshot(node.lake) : undefined,
    sprite: node.sprite ? cloneSprite3DSnapshot(node.sprite) : undefined,
    spriteSheet: node.spriteSheet ? cloneSpriteSheet3DSnapshot(node.spriteSheet) : undefined,
    textField: node.textField ? cloneTextField3DSnapshot(node.textField) : undefined,
    particle: node.particle ? cloneParticleEmitterSnapshot(node.particle) : undefined,
    customShader: node.customShader ? cloneCustomShaderSnapshot(node.customShader) : undefined,
    meshRenderState: node.meshRenderState ? { ...node.meshRenderState } : undefined,
    modelAssetId: node.modelAssetId,
    gltfSubnodeOverrides: cloneGltfSubnodeOverrides(node.gltfSubnodeOverrides),
  });

  if (!created) return;
  factory.attachChild(parent, created);

  for (let i = 0; i < node.children.length; i += 1) {
    hydrateNode(node.children[i], scene, created, factory);
  }
}

export function deserializeScene<TNode>(
  rawJson: string | unknown,
  factory: DeserializedNodeFactory<TNode>
): SerializedScene {
  const parsed = typeof rawJson === 'string' ? (JSON.parse(rawJson) as unknown) : rawJson;
  const migrated = migrateSchema(parsed);

  if (migrated.sharedMaterials && factory.restoreSharedMaterial) {
    const sharedList = Object.values(migrated.sharedMaterials);
    for (let i = 0; i < sharedList.length; i += 1) {
      const entry = sharedList[i];
      factory.restoreSharedMaterial({
        id: entry.id,
        name: entry.name,
        pbr: clonePBRMaterialSnapshot(entry.pbr),
        ...(entry.previewBackdrop ? { previewBackdrop: entry.previewBackdrop } : {}),
      });
    }
  }

  for (let i = 0; i < migrated.nodes.length; i += 1) {
    hydrateNode(migrated.nodes[i], migrated, null, factory);
  }

  factory.applyEnvironment?.(migrated.environmentAssetId ?? null);
  if (migrated.environment) {
    factory.applyEnvironmentState?.(cloneEnvironmentSnapshot(migrated.environment));
  }
  if (migrated.postEffect) {
    factory.applyPostEffectState?.(clonePostEffectSnapshot(migrated.postEffect));
  }
  if (migrated.wind) {
    factory.applyWindState?.(cloneWindSnapshot(migrated.wind));
  }

  return migrated;
}
