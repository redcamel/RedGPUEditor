import type {
  LightKind,
  LightSnapshot,
  MeshRenderStateSnapshot,
  PBRMaterialSnapshot,
} from './LookDevTypes';
export {
  DEFAULT_MESH_RENDER_STATE,
  MESH_CULL_MODE,
  cloneMeshRenderState,
  type MeshCullMode,
  type MeshRenderStateSnapshot,
} from './LookDevTypes';
import type { CameraSnapshot } from './RenderDiagnosticsTypes';
import type { ParticleEmitterSnapshot } from './ParticleTypes';
import type {
  CustomShaderSnapshot,
  LakeSnapshot,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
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
  WATER_LAKE: 'waterLake',
  SPRITE_3D: 'sprite3D',
  SPRITE_SHEET_3D: 'spriteSheet3D',
  TEXT_FIELD_3D: 'textField3D',
  PARTICLE_EMITTER: 'particleEmitter',
} as const);

export type NodeKind = (typeof NODE_KIND)[keyof typeof NODE_KIND];

export const GLTF_SUBNODE_ROLE = Object.freeze({
  GROUP: 'group',
  MESH: 'mesh',
  JOINT: 'joint',
} as const);

export type GltfSubnodeRole = (typeof GLTF_SUBNODE_ROLE)[keyof typeof GLTF_SUBNODE_ROLE];

export function isLightNodeKind(kind: NodeKind | null | undefined): kind is LightKind {
  return (
    kind === 'directionalLight' ||
    kind === 'pointLight' ||
    kind === 'spotLight'
  );
}

export interface EditorNodeMetadata {
  nodeKind: NodeKind;
  primitiveKind?: PrimitiveKind;
  geometryAssetId?: string;
  materialAssetId?: string;
  sharedMaterialId?: string;
  modelAssetId?: string;
  gltfRootId?: string;
  gltfNodePath?: string;
  gltfSubnodeRole?: GltfSubnodeRole;
  gltfMaterialName?: string;
  gltfPrimitiveIndex?: number;
  colorHex?: string;
  pbrState?: PBRMaterialSnapshot;
  lightState?: LightSnapshot;
  cameraState?: CameraSnapshot;
  lakeState?: LakeSnapshot;
  spriteState?: Sprite3DSnapshot;
  spriteSheetState?: SpriteSheet3DSnapshot;
  textFieldState?: TextField3DSnapshot;
  particleState?: ParticleEmitterSnapshot;
  customShaderState?: CustomShaderSnapshot;
  meshRenderState?: MeshRenderStateSnapshot;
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
