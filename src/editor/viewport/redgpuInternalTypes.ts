import type * as RedGPU from 'redgpu';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type {
  GltfJsonDataLike,
  GltfRuntimeNodeLike,
} from '../core/GltfHierarchyUtils';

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

export interface RedGPUInternalParentContainerHost {
  addChild?: (child: RedGPU.Display.Mesh) => unknown;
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

export function asRedGPULake(node: object): RedGPU.Water.Lake {
  return node as unknown as RedGPU.Water.Lake;
}

export function asTransformTarget(node: object): TransformSnapshot {
  return node as unknown as TransformSnapshot;
}

export function getNodeParent(node: object): unknown {
  return (node as unknown as { parent?: unknown }).parent;
}

export function getNodeParentWithAddChild(
  node: object
): RedGPUInternalParentContainerHost | null | undefined {
  return (node as unknown as { parent?: RedGPUInternalParentContainerHost | null }).parent;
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
