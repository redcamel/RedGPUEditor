import * as RedGPU from 'redgpu';
import {
  assignGltfNodePaths,
  buildGltfSubnodeId,
} from '../editor/core/GltfHierarchyUtils';
import {
  MATERIAL_TYPE,
  createDefaultPBRMaterialSnapshot,
  normalizeMaterialType,
  type PBRMaterialSnapshot,
} from '../editor/core/LookDevTypes';
import type { MeshRenderStateSnapshot } from '../editor/core/PrimitiveTypes';
import type { GltfSubnodeOverride } from '../editor/core/RuntimeSimulationTypes';
import type { SerializedSharedMaterial } from '../editor/serialization/SceneSchema';
import {
  applyMaterialStateToRedGPUMaterial,
  captureEmbeddedPbrTextures,
  captureLivePBRMaterialState,
} from '../editor/viewport/material/ViewportMaterialBridge';
import {
  applyMeshRenderStateRuntime,
  buildRuntimeMaterial,
} from './RuntimeMaterialFactory';
import type { RuntimeTextureResolver } from './RuntimeTextureResolver';

interface GltfMeshCandidate {
  x?: number;
  y?: number;
  z?: number;
  rotationX?: number;
  rotationY?: number;
  rotationZ?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  visible?: boolean;
  material?: unknown;
  children?: unknown[];
}

function applyRootRenderStateToSubtree(
  root: object,
  renderState?: Partial<MeshRenderStateSnapshot>
): void {
  const stack: object[] = [root];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;
    if (cur instanceof RedGPU.Display.Mesh) {
      // Preserve GLTF loader's per-submesh cullMode (e.g. doubleSided='none' or negative-scale='front' like CesiumMilkTruck wheels)
      applyMeshRenderStateRuntime(cur, renderState, undefined, true);
    }
    const host = cur as GltfMeshCandidate;
    if (Array.isArray(host.children)) {
      for (let i = 0; i < host.children.length; i += 1) {
        const child = host.children[i];
        if (child && typeof child === 'object') stack.push(child);
      }
    }
  }
}

export function applyRuntimeGltfPostLoad(
  ctx: RedGPU.Context.RedGPUContext,
  rootNodeId: string,
  resultMesh: RedGPU.Display.Mesh,
  textureResolver: RuntimeTextureResolver,
  sharedMaterials: Record<string, SerializedSharedMaterial>,
  nodesById: Map<string, object>,
  rootRenderState?: Partial<MeshRenderStateSnapshot>,
  overrides?: Record<string, GltfSubnodeOverride>,
  shaderMaterials?: RedGPU.Material.ShaderMaterial[]
): void {
  applyRootRenderStateToSubtree(resultMesh, rootRenderState);

  const pathEntries = assignGltfNodePaths(resultMesh);
  for (let i = 0; i < pathEntries.length; i += 1) {
    const entry = pathEntries[i];
    const subnodeId = buildGltfSubnodeId(rootNodeId, entry.nodePath);
    nodesById.set(subnodeId, entry.node);

    const ov = overrides?.[entry.nodePath];
    if (!ov) continue;

    const target = entry.node as GltfMeshCandidate & {
      parent?: { removeChild?: (child: object) => void };
    };
    if (ov.deleted === true) {
      if (target.parent && typeof target.parent.removeChild === 'function') {
        target.parent.removeChild(entry.node);
      } else {
        target.visible = false;
      }
      continue;
    }
    if (ov.transform) {
      const tf = ov.transform;
      if (typeof tf.x === 'number') target.x = tf.x;
      if (typeof tf.y === 'number') target.y = tf.y;
      if (typeof tf.z === 'number') target.z = tf.z;
      if (typeof tf.rotationX === 'number') target.rotationX = tf.rotationX;
      if (typeof tf.rotationY === 'number') target.rotationY = tf.rotationY;
      if (typeof tf.rotationZ === 'number') target.rotationZ = tf.rotationZ;
      if (typeof tf.scaleX === 'number') target.scaleX = tf.scaleX;
      if (typeof tf.scaleY === 'number') target.scaleY = tf.scaleY;
      if (typeof tf.scaleZ === 'number') target.scaleZ = tf.scaleZ;
    }
    if (typeof ov.visible === 'boolean') {
      target.visible = ov.visible;
    }

    if (entry.node instanceof RedGPU.Display.Mesh) {
      const shared = ov.sharedMaterialId ? sharedMaterials[ov.sharedMaterialId] : undefined;
      if (shared || ov.pbr) {
        const existingMat = entry.node.material;
        const isExistingPbr = existingMat instanceof RedGPU.Material.PBRMaterial;
        const embeddedFallback = isExistingPbr
          ? captureEmbeddedPbrTextures(existingMat)
          : undefined;
        const liveBase = isExistingPbr
          ? captureLivePBRMaterialState(existingMat)
          : createDefaultPBRMaterialSnapshot();
        const mergedPbr: PBRMaterialSnapshot = shared
          ? { ...shared.pbr }
          : { ...liveBase, ...ov.pbr };
        const nextType = normalizeMaterialType(mergedPbr.materialType);

        if (!shared && isExistingPbr && nextType === MATERIAL_TYPE.PBR) {
          applyMaterialStateToRedGPUMaterial(
            existingMat,
            mergedPbr,
            (assetId) => textureResolver.acquire(assetId),
            embeddedFallback,
            Boolean(ov.meshRenderState?.transparent),
            null
          );
        } else {
          const nextMat = buildRuntimeMaterial(ctx, textureResolver, {
            pbr: mergedPbr,
            shared,
            forceTransparent: ov.meshRenderState?.transparent,
            embeddedFallback: shared ? undefined : embeddedFallback,
          });
          if (shaderMaterials && nextMat instanceof RedGPU.Material.ShaderMaterial) {
            shaderMaterials.push(nextMat);
          }
          entry.node.material = nextMat;
        }
      }
      if (ov.meshRenderState) {
        applyMeshRenderStateRuntime(entry.node, ov.meshRenderState, ov.visible, true);
      }
    }
  }
}
