import type { LightSnapshot, PBRMaterialSnapshot } from './LookDevTypes';
import type { CameraSnapshot } from './RenderDiagnosticsTypes';
import type {
  CustomShaderSnapshot,
  LakeSnapshot,
  ParticleEmitterSnapshot,
  PhysicsBodySnapshot,
} from './RuntimeSimulationTypes';

export const PRIMITIVE_KIND = Object.freeze({
  BOX: 'box',
  SPHERE: 'sphere',
  PLANE: 'plane',
} as const);

export type PrimitiveKind = (typeof PRIMITIVE_KIND)[keyof typeof PRIMITIVE_KIND];

export const NODE_KIND = Object.freeze({
  BOX: 'box',
  SPHERE: 'sphere',
  PLANE: 'plane',
  GROUP: 'group',
  CAMERA: 'camera',
  DIRECTIONAL_LIGHT: 'directionalLight',
  POINT_LIGHT: 'pointLight',
  SPOT_LIGHT: 'spotLight',
  GLTF_MODEL: 'gltfModel',
  PARTICLE_EMITTER: 'particleEmitter',
  WATER_LAKE: 'waterLake',
} as const);

export type NodeKind = (typeof NODE_KIND)[keyof typeof NODE_KIND];

export const GLTF_SUBNODE_ROLE = Object.freeze({
  GROUP: 'group',
  MESH: 'mesh',
  JOINT: 'joint',
} as const);

export type GltfSubnodeRole = (typeof GLTF_SUBNODE_ROLE)[keyof typeof GLTF_SUBNODE_ROLE];

export interface EditorNodeMetadata {
  nodeKind: NodeKind;
  primitiveKind?: PrimitiveKind;
  geometryAssetId?: string;
  materialAssetId?: string;
  modelAssetId?: string;
  textureAssetId?: string;
  gltfRootId?: string;
  gltfNodePath?: string;
  gltfSubnodeRole?: GltfSubnodeRole;
  colorHex?: string;
  pbrState?: PBRMaterialSnapshot;
  lightState?: LightSnapshot;
  cameraState?: CameraSnapshot;
  physicsState?: PhysicsBodySnapshot;
  particleState?: ParticleEmitterSnapshot;
  lakeState?: LakeSnapshot;
  customShaderState?: CustomShaderSnapshot;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export function isTextureTargetMetadata(
  meta: EditorNodeMetadata | null | undefined
): meta is EditorNodeMetadata & { primitiveKind: PrimitiveKind } {
  return Boolean(meta?.primitiveKind);
}

export function isGltfSubnodeMetadata(
  meta: EditorNodeMetadata | null | undefined
): meta is EditorNodeMetadata & {
  gltfRootId: string;
  gltfNodePath: string;
  gltfSubnodeRole: GltfSubnodeRole;
} {
  return Boolean(meta?.gltfRootId && meta?.gltfNodePath && meta?.gltfSubnodeRole);
}
