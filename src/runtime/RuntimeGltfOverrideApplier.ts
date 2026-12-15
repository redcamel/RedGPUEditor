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
} from '../editor/viewport/ViewportMaterialBridge';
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
      applyMeshRenderStateRuntime(cur, renderState);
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

    const target = entry.node as GltfMeshCandidate;
    if (ov.transform) {
      target.x = ov.transform.x;
      target.y = ov.transform.y;
      target.z = ov.transform.z;
      target.rotationX = ov.transform.rotationX;
      target.rotationY = ov.transform.rotationY;
      target.rotationZ = ov.transform.rotationZ;
      target.scaleX = ov.transform.scaleX;
      target.scaleY = ov.transform.scaleY;
      target.scaleZ = ov.transform.scaleZ;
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
        applyMeshRenderStateRuntime(entry.node, ov.meshRenderState, ov.visible);
      }
    }
  }
}
