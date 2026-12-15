import type { AnimationClip } from '../core/AnimationTypes';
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
import type { ParticleEmitterSnapshot } from '../core/ParticleTypes';
import type {
  Sprite2DSnapshot,
  SpriteSheet2DSnapshot,
  TextField2DSnapshot,
  Transform2DSnapshot,
} from '../core/UI2DTypes';
import type {
  CustomShaderSnapshot,
  GltfSubnodeOverride,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
  WindSnapshot,
} from '../core/RuntimeSimulationTypes';

export const SCENE_SCHEMA_VERSION = '1.4.0';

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

export interface SerializedSharedMaterial {
  id: string;
  name: string;
  pbr: PBRMaterialSnapshot;
  previewBackdrop?: 'checker' | 'black' | 'white';
}

export interface SerializedNode {
  id: string;
  name: string;
  type: 'mesh' | 'group';
  nodeKind?: NodeKind;
  visible?: boolean;
  locked?: boolean;
  scaleLocked?: boolean;
  colorHex?: string;
  transform: TransformSnapshot;
  geometryId?: string;
  materialId?: string;
  sharedMaterialId?: string;
  modelAssetId?: string;
  gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
  light?: LightSnapshot;
  camera?: CameraSnapshot;
  sprite?: Sprite3DSnapshot;
  spriteSheet?: SpriteSheet3DSnapshot;
  textField?: TextField3DSnapshot;
  particle?: ParticleEmitterSnapshot;
  customShader?: CustomShaderSnapshot;
  meshRenderState?: Partial<MeshRenderStateSnapshot>;
  children: SerializedNode[];
}

export interface SerializedNode2D {
  id: string;
  name: string;
  nodeKind: NodeKind;
  visible?: boolean;
  locked?: boolean;
  transform2D: Transform2DSnapshot;
  sprite2D?: Sprite2DSnapshot;
  spriteSheet2D?: SpriteSheet2DSnapshot;
  textField2D?: TextField2DSnapshot;
  children: SerializedNode2D[];
}

export interface RuntimeCameraConfig {
  centerX: number;
  centerY: number;
  centerZ: number;
  distance: number;
  pan: number;
  tilt: number;
  minDistance?: number;
  maxDistance?: number;
  minTilt?: number;
  maxTilt?: number;
  lockControls?: boolean;
}

export interface SerializedScene {
  schemaVersion: string;
  sceneId: string;
  sceneName?: string;
  environmentAssetId?: string;
  environment?: EnvironmentSnapshot;
  postEffect?: PostEffectSnapshot;
  wind?: WindSnapshot;
  runtimeCamera?: RuntimeCameraConfig;
  sharedMaterials?: Record<string, SerializedSharedMaterial>;
  assets: SerializedAssetTable;
  nodes: SerializedNode[];
  ui2d?: SerializedNode2D[];
  animations?: AnimationClip[];
  activeAnimationId?: string;
}
