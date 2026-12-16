import * as RedGPU from 'redgpu';
import {
  MATERIAL_TYPE,
  createDefaultPBRMaterialSnapshot,
  normalizeMaterialType,
  type PBRMaterialSnapshot,
} from '../editor/core/LookDevTypes';
import {
  DEFAULT_MESH_RENDER_STATE,
  type MeshRenderStateSnapshot,
} from '../editor/core/PrimitiveTypes';
import type { CustomShaderSnapshot } from '../editor/core/ShaderTypes';
import type { SerializedSharedMaterial } from '../editor/serialization/SceneSchema';
import {
  applyMaterialStateToRedGPUMaterial,
  createRedGPUMaterialForType,
  type EditableRedGPUMaterial,
  type EmbeddedPbrTextures,
} from '../editor/viewport/material/ViewportMaterialBridge';
import { asMeshRenderStateHost } from '../editor/viewport/redgpuInternalTypes';
import type { RuntimeTextureResolver } from './RuntimeTextureResolver';

export function buildRuntimeMaterial(
  ctx: RedGPU.Context.RedGPUContext,
  textureResolver: RuntimeTextureResolver,
  options: {
    colorHex?: string;
    pbr?: PBRMaterialSnapshot;
    shared?: SerializedSharedMaterial;
    customShader?: CustomShaderSnapshot;
    forceTransparent?: boolean;
    embeddedFallback?: EmbeddedPbrTextures;
  }
): EditableRedGPUMaterial {
  const sourcePbr = options.shared?.pbr ?? options.pbr;
  const activeNodeShader = options.customShader?.enabled ? options.customShader : undefined;
  const effectivePbr: PBRMaterialSnapshot = sourcePbr
    ? {
        ...sourcePbr,
        ...(activeNodeShader
          ? { materialType: MATERIAL_TYPE.SHADER, customShader: activeNodeShader }
          : {}),
      }
    : {
        ...createDefaultPBRMaterialSnapshot(options.colorHex ?? '#c0c8d6'),
        ...(activeNodeShader
          ? { materialType: MATERIAL_TYPE.SHADER, customShader: activeNodeShader }
          : {}),
      };

  const materialType = normalizeMaterialType(effectivePbr.materialType);
  const acquireTex = (assetId: string | null): RedGPU.Resource.BitmapTexture | null => {
    const acquired = textureResolver.acquire(assetId);
    if (acquired) return acquired;
    if (materialType === MATERIAL_TYPE.BITMAP || materialType === MATERIAL_TYPE.SHADER) {
      return textureResolver.getFallbackTexture();
    }
    return null;
  };

  const material = createRedGPUMaterialForType(
    ctx,
    materialType,
    effectivePbr.baseColorHex,
    effectivePbr.customShader,
    acquireTex
  );

  applyMaterialStateToRedGPUMaterial(
    material,
    effectivePbr,
    acquireTex,
    options.embeddedFallback,
    Boolean(options.forceTransparent),
    null
  );

  return material;
}

export function applyMeshRenderStateRuntime(
  mesh: RedGPU.Display.Mesh,
  renderState?: Partial<MeshRenderStateSnapshot>,
  visible?: boolean,
  preserveOriginalCullMode: boolean = false
): void {
  if (typeof visible === 'boolean') {
    mesh.visible = visible;
  }
  const raw = asMeshRenderStateHost(mesh);
  const castShadow = renderState?.castShadow ?? DEFAULT_MESH_RENDER_STATE.castShadow;
  const receiveShadow = renderState?.receiveShadow ?? DEFAULT_MESH_RENDER_STATE.receiveShadow;
  const ignoreFrustumCulling =
    renderState?.ignoreFrustumCulling ?? DEFAULT_MESH_RENDER_STATE.ignoreFrustumCulling;

  raw.castShadow = castShadow;
  raw.receiveShadow = receiveShadow;
  raw.ignoreFrustumCulling = ignoreFrustumCulling;
  if (raw.material && typeof renderState?.transparent === 'boolean') {
    raw.material.transparent = renderState.transparent;
  }
  if (raw.primitiveState) {
    if (typeof renderState?.cullMode === 'string') {
      raw.primitiveState.cullMode = renderState.cullMode;
    } else if (!preserveOriginalCullMode) {
      raw.primitiveState.cullMode = DEFAULT_MESH_RENDER_STATE.cullMode;
    }
  }
}
