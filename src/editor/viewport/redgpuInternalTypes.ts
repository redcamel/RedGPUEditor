import type * as RedGPU from 'redgpu';
import type { DestroyableAsset } from '../core/AssetRegistry';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import type {
  GltfJsonDataLike,
  GltfRuntimeNodeLike,
} from '../core/GltfHierarchyUtils';
import type { SerializableNodeLike } from '../serialization/SceneSerializer';

export interface RedGPUInternalDestroyable {
  destroy?: () => void;
}

export interface RedGPUInternalMeshRenderStateHost {
  castShadow?: boolean;
  receiveShadow?: boolean;
  ignoreFrustumCulling?: boolean;
  material?: { transparent?: boolean; destroy?: () => void };
  primitiveState?: { cullMode?: string };
}

export interface RedGPUInternalNamedChildrenHost {
  name?: string;
  children?: RedGPU.Display.Mesh[];
}

export interface RedGPUInternalGltfSubnodeCandidate {
  animationInfo?: {
    skinInfo?: {
      joints?: object[];
      usedJoints?: number[];
    };
  };
  modelMatrix?: Float32Array | number[];
  geometry?: unknown;
}

export function asRedGPUMesh(node: object): RedGPU.Display.Mesh {
  return node as unknown as RedGPU.Display.Mesh;
}

export function getNodeParent(node: object): unknown {
  return (node as unknown as { parent?: unknown }).parent;
}

export function getNodeMaterialRaw(node: object): RedGPUInternalDestroyable | undefined {
  return (node as unknown as { material?: RedGPUInternalDestroyable }).material;
}

export function asMeshRenderStateHost(node: object): RedGPUInternalMeshRenderStateHost {
  return node as unknown as RedGPUInternalMeshRenderStateHost;
}

export function clearViewSkybox(view: RedGPU.Display.View3D): void {
  view.skybox = null as unknown as RedGPU.Display.SkyBox;
}

export function clearViewIbl(view: RedGPU.Display.View3D): void {
  view.ibl = null as unknown as RedGPU.Resource.IBL;
}

export function clearViewSkyAtmosphere(view: RedGPU.Display.View3D): void {
  view.skyAtmosphere = null as unknown as RedGPU.Display.SkyAtmosphere;
}

export function resetViewCastingLists(
  view: RedGPU.Display.View3D | null,
  scene: RedGPU.Display.Scene | null
): void {
  if (view) {
    const pickingManager = (
      view as unknown as { pickingManager?: { resetCastingList?: () => void } }
    ).pickingManager;
    pickingManager?.resetCastingList?.();
  }
  if (scene) {
    const directionalShadowManager = (
      scene as unknown as {
        shadowManager?: { directionalShadowManager?: { resetCastingList?: () => void } };
      }
    ).shadowManager?.directionalShadowManager;
    directionalShadowManager?.resetCastingList?.();
  }
}

export function clearMeshGeometryAndMaterial(mesh: RedGPU.Display.Mesh): void {
  mesh.geometry = null as unknown as RedGPU.Primitive.Sphere;
  mesh.material = null as unknown as RedGPU.Material.PBRMaterial;
}

export function setPbrEmissiveStrength(
  material: RedGPU.Material.PBRMaterial,
  strength: number
): void {
  (material as unknown as { emissiveStrength: number }).emissiveStrength = strength;
}

export function asNamedChildrenHost(node: object): RedGPUInternalNamedChildrenHost {
  return node as unknown as RedGPUInternalNamedChildrenHost;
}

export function asGltfRuntimeNode(node: object): GltfRuntimeNodeLike {
  return node as unknown as GltfRuntimeNodeLike;
}

export function getGltfLoaderData(loader: unknown): GltfJsonDataLike | undefined {
  return (loader as { gltfData?: GltfJsonDataLike } | undefined)?.gltfData;
}

export function asGltfSubnodeCandidate(node: object): RedGPUInternalGltfSubnodeCandidate {
  return node as unknown as RedGPUInternalGltfSubnodeCandidate;
}

export function asAssetResource(value: object): DestroyableAsset {
  return value as unknown as DestroyableAsset;
}

export function getNodeMaterialName(node: object): string | undefined {
  return (node as unknown as { material?: { name?: string } }).material?.name?.trim();
}

export function asSerializableNodeList(nodes: object[]): SerializableNodeLike[] {
  return nodes as unknown as SerializableNodeLike[];
}

export function asSceneContainerLike<TChild = RedGPU.Display.Mesh>(
  node: object
): SceneContainerLike<TChild> {
  return node as unknown as SceneContainerLike<TChild>;
}

export function asPositionLike(node: unknown): { x?: number; y?: number; z?: number } {
  return node as unknown as { x?: number; y?: number; z?: number };
}

export function asObjectKey(value: unknown): object {
  return value as unknown as object;
}

export function getGltfClipName(clip: unknown): string | undefined {
  const c = clip as unknown as { name?: string; clipName?: string } | null | undefined;
  return c?.name || c?.clipName;
}

export function getGpuUncapturedErrorMessage(event: Event): string | undefined {
  return (event as unknown as { error?: { message?: string } }).error?.message;
}

export function asNullableBitmapTexture(
  tex: RedGPU.Resource.BitmapTexture | null
): RedGPU.Resource.BitmapTexture {
  return tex as unknown as RedGPU.Resource.BitmapTexture;
}

export interface RedGPURawBitmapTextureLike {
  width?: number;
  height?: number;
  gpuTexture?: { width?: number; height?: number } | null;
}

export function asRawBitmapTexture(
  tex: RedGPU.Resource.BitmapTexture
): RedGPURawBitmapTextureLike {
  return tex as unknown as RedGPURawBitmapTextureLike;
}

export function asRecordHost<T = Record<string, unknown>>(target: object): T {
  return target as unknown as T;
}

export function getShaderFragmentModule(candidate: object): GPUShaderModule | undefined {
  return (
    candidate as unknown as {
      gpuRenderInfo?: { fragmentShaderModule?: GPUShaderModule };
    }
  ).gpuRenderInfo?.fragmentShaderModule;
}

export function getPreprocessedFragmentSource(candidate: object): string | null {
  const variant = (
    candidate as unknown as {
      gpuRenderInfo?: {
        fragmentShaderSourceVariant?: { getVariant?: (key: string) => string };
      };
    }
  ).gpuRenderInfo?.fragmentShaderSourceVariant;
  if (!variant || typeof variant.getVariant !== 'function') return null;
  try {
    const src = variant.getVariant('none');
    return typeof src === 'string' && src.length > 0 ? src : null;
  } catch {
    return null;
  }
}

export interface RedGPUMeshGeometryCountsLike {
  indexBuffer?: { indexCount?: number };
  vertexBuffer?: { vertexCount?: number };
}

export function getMeshGeometryCounts(node: object): RedGPUMeshGeometryCountsLike | undefined {
  return (node as unknown as { geometry?: RedGPUMeshGeometryCountsLike }).geometry;
}

export function getNodeModelMatrix(node: unknown): Float32Array | undefined {
  return (node as { modelMatrix?: Float32Array } | null | undefined)?.modelMatrix;
}
