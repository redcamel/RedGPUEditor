import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type {
  EnvironmentSnapshot,
  LightSnapshot,
  PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import type {
  MeshRenderStateSnapshot,
  NodeKind,
  PrimitiveKind,
} from '../core/PrimitiveTypes';
import type {
  CameraSnapshot,
  PostEffectSnapshot,
} from '../core/RenderDiagnosticsTypes';
import type {
  CustomShaderSnapshot,
  GltfSubnodeOverride,
  LakeSnapshot,
  LandscapeSnapshot,
  ParticleEmitterSnapshot,
  PhysicsBodySnapshot,
  WindSnapshot,
} from '../core/RuntimeSimulationTypes';

export const SCENE_SCHEMA_VERSION = '1.3.0';

export interface SerializedGeometryAsset {
  id: string;
  kind: 'geometry';
  primitiveKind: PrimitiveKind;
}

export interface SerializedMaterialAsset {
  id: string;
  kind: 'material';
  colorHex: string;
  pbr?: PBRMaterialSnapshot;
}

export interface SerializedExternalAsset {
  id: string;
  kind: 'texture' | 'gltf' | 'hdr';
  name: string;
  mimeType?: string;
}

export interface SerializedAssetTable {
  geometries: Record<string, SerializedGeometryAsset>;
  materials: Record<string, SerializedMaterialAsset>;
  textures?: Record<string, SerializedExternalAsset>;
  gltfModels?: Record<string, SerializedExternalAsset>;
  hdrEnvironments?: Record<string, SerializedExternalAsset>;
}

export interface SerializedNode {
  id: string;
  name: string;
  type: 'mesh' | 'group';
  nodeKind?: NodeKind;
  visible?: boolean;
  locked?: boolean;
  colorHex?: string;
  transform: TransformSnapshot;
  geometryId?: string;
  materialId?: string;
  modelAssetId?: string;
  textureAssetId?: string;
  gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
  light?: LightSnapshot;
  camera?: CameraSnapshot;
  physics?: PhysicsBodySnapshot;
  particle?: ParticleEmitterSnapshot;
  lake?: LakeSnapshot;
  customShader?: CustomShaderSnapshot;
  meshRenderState?: Partial<MeshRenderStateSnapshot>;
  castShadow?: boolean;
  receiveShadow?: boolean;
  children: SerializedNode[];
}

export interface SerializedScene {
  schemaVersion: string;
  sceneId: string;
  environmentAssetId?: string;
  environment?: EnvironmentSnapshot;
  postEffect?: PostEffectSnapshot;
  wind?: WindSnapshot;
  landscape?: LandscapeSnapshot;
  assets: SerializedAssetTable;
  nodes: SerializedNode[];
}
