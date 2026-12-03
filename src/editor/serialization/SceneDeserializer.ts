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
import { cloneGltfSubnodeOverrides } from '../core/GltfHierarchyUtils';
import {
  cloneCustomShaderSnapshot,
  cloneLakeSnapshot,
  cloneLandscapeSnapshot,
  cloneParticleEmitterSnapshot,
  clonePhysicsBodySnapshot,
  cloneWindSnapshot,
  type CustomShaderSnapshot,
  type GltfSubnodeOverride,
  type LakeSnapshot,
  type LandscapeSnapshot,
  type ParticleEmitterSnapshot,
  type PhysicsBodySnapshot,
  type WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import type { SerializedNode, SerializedScene } from './SceneSchema';
import { migrateSchema } from './migrateSchema';

export interface DeserializedNodeFactory<TNode = unknown> {
  createNode(params: {
    id: string;
    name: string;
    type: 'mesh' | 'group';
    nodeKind: NodeKind;
    visible: boolean;
    locked: boolean;
    transform: TransformSnapshot;
    primitiveKind?: PrimitiveKind;
    colorHex?: string;
    pbr?: PBRMaterialSnapshot;
    light?: LightSnapshot;
    camera?: CameraSnapshot;
    physics?: PhysicsBodySnapshot;
    particle?: ParticleEmitterSnapshot;
    lake?: LakeSnapshot;
    customShader?: CustomShaderSnapshot;
    meshRenderState?: Partial<MeshRenderStateSnapshot>;
    castShadow?: boolean;
    receiveShadow?: boolean;
    modelAssetId?: string;
    textureAssetId?: string;
    gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
  }): TNode | null;
  attachChild(parent: TNode | null, child: TNode): void;
  applyEnvironment?: (environmentAssetId: string | null) => void;
  applyEnvironmentState?: (environment: EnvironmentSnapshot) => void;
  applyPostEffectState?: (postEffect: PostEffectSnapshot) => void;
  applyWindState?: (wind: WindSnapshot) => void;
  applyLandscapeState?: (landscape: LandscapeSnapshot) => void;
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
    transform: node.transform,
    primitiveKind: geometryAsset?.primitiveKind,
    colorHex: materialAsset?.colorHex ?? node.colorHex,
    pbr: materialAsset?.pbr ? clonePBRMaterialSnapshot(materialAsset.pbr) : undefined,
    light: node.light ? cloneLightSnapshot(node.light) : undefined,
    camera: node.camera ? cloneCameraSnapshot(node.camera) : undefined,
    physics: node.physics ? clonePhysicsBodySnapshot(node.physics) : undefined,
    particle: node.particle ? cloneParticleEmitterSnapshot(node.particle) : undefined,
    lake: node.lake ? cloneLakeSnapshot(node.lake) : undefined,
    customShader: node.customShader ? cloneCustomShaderSnapshot(node.customShader) : undefined,
    meshRenderState: node.meshRenderState ? { ...node.meshRenderState } : undefined,
    castShadow: node.castShadow,
    receiveShadow: node.receiveShadow,
    modelAssetId: node.modelAssetId,
    textureAssetId: node.textureAssetId,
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
  if (migrated.landscape) {
    factory.applyLandscapeState?.(cloneLandscapeSnapshot(migrated.landscape));
  }

  return migrated;
}
