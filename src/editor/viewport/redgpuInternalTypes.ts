import type * as RedGPU from 'redgpu';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';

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

export function asRedGPUMesh(node: object): RedGPU.Display.Mesh {
  return node as unknown as RedGPU.Display.Mesh;
}

export function asTransformTarget(node: object): TransformSnapshot {
  return node as unknown as TransformSnapshot;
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
