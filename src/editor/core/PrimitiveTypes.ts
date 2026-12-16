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
  Sprite2DSnapshot,
  SpriteSheet2DSnapshot,
  TextField2DSnapshot,
  Transform2DSnapshot,
} from './UI2DTypes';
import type {
  CustomShaderSnapshot,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
} from './RuntimeSimulationTypes';

export const PRIMITIVE_KIND = Object.freeze({
  BOX: 'box',
  SPHERE: 'sphere',
  PLANE: 'plane',
  GROUND: 'ground',
  CYLINDER: 'cylinder',
  CONE: 'cone',
  CAPSULE: 'capsule',
  TORUS: 'torus',
  ROUNDED_BOX: 'roundedBox',
} as const);

export type PrimitiveKind = (typeof PRIMITIVE_KIND)[keyof typeof PRIMITIVE_KIND];

export const NODE_KIND = Object.freeze({
  BOX: 'box',
  SPHERE: 'sphere',
  PLANE: 'plane',
  GROUND: 'ground',
  CYLINDER: 'cylinder',
  CONE: 'cone',
  CAPSULE: 'capsule',
  TORUS: 'torus',
  ROUNDED_BOX: 'roundedBox',
  GROUP: 'group',
  CAMERA: 'camera',
  DIRECTIONAL_LIGHT: 'directionalLight',
  POINT_LIGHT: 'pointLight',
  SPOT_LIGHT: 'spotLight',
  GLTF_MODEL: 'gltfModel',
  SPRITE_3D: 'sprite3D',
  SPRITE_SHEET_3D: 'spriteSheet3D',
  TEXT_FIELD_3D: 'textField3D',
  PARTICLE_EMITTER: 'particleEmitter',
  GROUP_2D: 'group2d',
  SPRITE_2D: 'sprite2d',
  SPRITE_SHEET_2D: 'spriteSheet2d',
  TEXT_FIELD_2D: 'textField2d',
} as const);

export type NodeKind = (typeof NODE_KIND)[keyof typeof NODE_KIND];

export const GLTF_SUBNODE_ROLE = Object.freeze({
  GROUP: 'group',
  MESH: 'mesh',
  JOINT: 'joint',
} as const);

export type GltfSubnodeRole = (typeof GLTF_SUBNODE_ROLE)[keyof typeof GLTF_SUBNODE_ROLE];

const PRIMITIVE_KIND_SET: Set<string> = new Set(Object.values(PRIMITIVE_KIND));

export function isPrimitiveNodeKind(kind: NodeKind | null | undefined): kind is PrimitiveKind {
  return typeof kind === 'string' && PRIMITIVE_KIND_SET.has(kind);
}

export function isLightNodeKind(kind: NodeKind | null | undefined): kind is LightKind {
  return (
    kind === 'directionalLight' ||
    kind === 'pointLight' ||
    kind === 'spotLight'
  );
}

export function is2DNodeKind(kind: NodeKind | null | undefined): boolean {
  return (
    kind === NODE_KIND.GROUP_2D ||
    kind === NODE_KIND.SPRITE_2D ||
    kind === NODE_KIND.SPRITE_SHEET_2D ||
    kind === NODE_KIND.TEXT_FIELD_2D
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
  spriteState?: Sprite3DSnapshot;
  spriteSheetState?: SpriteSheet3DSnapshot;
  textFieldState?: TextField3DSnapshot;
  particleState?: ParticleEmitterSnapshot;
  transform2DState?: Transform2DSnapshot;
  sprite2DState?: Sprite2DSnapshot;
  spriteSheet2DState?: SpriteSheet2DSnapshot;
  textField2DState?: TextField2DSnapshot;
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
