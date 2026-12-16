import * as RedGPU from 'redgpu';
import { ASSET_KIND, type AssetRegistry } from '../../core/AssetRegistry';
import type { EditorObjectIdMap } from '../../core/EditorObjectIdMap';
import {
  MATERIAL_TYPE,
  PBR_TEXTURE_CHANNELS,
  clonePBRMaterialSnapshot,
  createDefaultPBRMaterialSnapshot,
  isExternalTextureAssetId,
  type PBRMaterialSnapshot,
} from '../../core/LookDevTypes';
import {
  GLTF_SUBNODE_ROLE,
  NODE_KIND,
  cloneMeshRenderState,
  isGltfSubnodeMetadata,
  isTextureTargetMetadata,
  type EditorNodeMetadata,
  type MeshRenderStateSnapshot,
} from '../../core/PrimitiveTypes';
import { isShaderPipelineChanged } from '../../core/RuntimeSimulationTypes';
import type { ShadingMode } from '../../core/RenderDiagnosticsTypes';
import {
  applyMaterialStateToRedGPUMaterial,
  applyRenderStateToSingleMesh,
  captureLiveMeshRenderState,
  captureLivePBRMaterialState,
  createRedGPUMaterialForType,
  isMatchingRedGPUMaterialType,
  normalizeCullMode,
  type EditableRedGPUMaterial,
  type EmbeddedPbrTextures,
} from './ViewportMaterialBridge';
import type { ViewportTextureCache } from './ViewportTextureCache';
import { asNamedChildrenHost, getNodeMaterialRaw } from '../redgpuInternalTypes';

export interface ViewportMaterialRuntimeDeps {
  idMap: EditorObjectIdMap;
  assetRegistry: AssetRegistry;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  textureCache: ViewportTextureCache;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getScene: () => RedGPU.Display.Scene | null;
  getShadingMode: () => ShadingMode;
  getSavedWireCastShadowMap: () => WeakMap<object, boolean>;
  getUserSceneChildren: (container?: { children: RedGPU.Display.Mesh[] }) => RedGPU.Display.Mesh[];
  getEnvironmentAssetId: () => string | null;
  setMeshShaderActive: (mesh: RedGPU.Display.Mesh, active: boolean) => void;
  isGltfOriginalMaterial: (material: unknown) => boolean;
  getGltfEmbeddedTextures: (node: object) => EmbeddedPbrTextures | undefined;
  getGltfSubnodeMap: (rootNode: object) => Map<string, RedGPU.Display.Mesh> | undefined;
}

export class ViewportMaterialRuntime {
  #deps: ViewportMaterialRuntimeDeps;

  constructor(deps: ViewportMaterialRuntimeDeps) {
    this.#deps = deps;
  }

  isPbrEditableMesh(mesh: RedGPU.Display.Mesh, meta?: EditorNodeMetadata): boolean {
    if (!meta) return false;
    if (isTextureTargetMetadata(meta)) return true;
    return (
      isGltfSubnodeMetadata(meta) &&
      (mesh.material instanceof RedGPU.Material.PBRMaterial ||
        mesh.material instanceof RedGPU.Material.ShaderMaterial ||
        mesh.material instanceof RedGPU.Material.ColorMaterial ||
        mesh.material instanceof RedGPU.Material.PhongMaterial ||
        mesh.material instanceof RedGPU.Material.BitmapMaterial)
    );
  }

  getPBRMaterialState(mesh: RedGPU.Display.Mesh): PBRMaterialSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!this.isPbrEditableMesh(mesh, meta)) return null;
    if (meta?.pbrState) {
      return clonePBRMaterialSnapshot(meta.pbrState);
    }
    if (mesh.material instanceof RedGPU.Material.PBRMaterial) {
      return captureLivePBRMaterialState(mesh.material);
    }
    return createDefaultPBRMaterialSnapshot(meta?.colorHex ?? '#5b8def');
  }

  applyPBRMaterialState(mesh: RedGPU.Display.Mesh, nextState: PBRMaterialSnapshot): boolean {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return false;
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || !this.isPbrEditableMesh(mesh, meta)) return false;

    const prevPbr = meta.pbrState ?? null;
    const normalized = Object.isFrozen(nextState)
      ? nextState
      : Object.freeze(clonePBRMaterialSnapshot(nextState));
    let material: EditableRedGPUMaterial;
    let replacedMaterial = false;
    const needsShaderRebuild =
      normalized.materialType === MATERIAL_TYPE.SHADER &&
      isShaderPipelineChanged(prevPbr?.customShader, normalized.customShader);
    const requiresUniqueClone =
      this.#deps.isGltfOriginalMaterial(mesh.material) ||
      this.#isMaterialReferencedInScene(mesh.material, mesh);
    if (
      !needsShaderRebuild &&
      !requiresUniqueClone &&
      isMatchingRedGPUMaterialType(mesh.material, normalized.materialType)
    ) {
      material = mesh.material;
    } else {
      const prevMaterial = getNodeMaterialRaw(mesh);
      material = createRedGPUMaterialForType(
        ctx,
        normalized.materialType,
        normalized.baseColorHex,
        normalized.customShader,
        (assetId) => this.#deps.textureCache.acquire(assetId)
      );
      mesh.material = material;
      replacedMaterial = true;
      if (
        prevMaterial &&
        prevMaterial !== (material as unknown) &&
        !this.#deps.assetRegistry.getIdByResource(prevMaterial) &&
        !this.#deps.isGltfOriginalMaterial(prevMaterial) &&
        !this.#isMaterialReferencedInScene(prevMaterial, mesh)
      ) {
        prevMaterial.destroy?.();
      }
    }
    this.#deps.setMeshShaderActive(mesh, normalized.materialType === MATERIAL_TYPE.SHADER);

    const embeddedFallback = meta.sharedMaterialId
      ? undefined
      : this.#deps.getGltfEmbeddedTextures(mesh);
    applyMaterialStateToRedGPUMaterial(
      material,
      normalized,
      (assetId) => this.#deps.textureCache.acquire(assetId),
      embeddedFallback,
      Boolean(meta.meshRenderState?.transparent),
      replacedMaterial ? null : prevPbr
    );
    if (material.dirtyPipeline) {
      mesh.dirtyPipeline = true;
    }

    meta.pbrState = normalized;
    meta.colorHex = normalized.baseColorHex;

    let textureChanged = replacedMaterial || !prevPbr;
    if (!textureChanged && prevPbr) {
      for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
        const channel = PBR_TEXTURE_CHANNELS[i];
        if (prevPbr[channel] !== normalized[channel]) {
          textureChanged = true;
          break;
        }
      }
    }
    if (textureChanged) {
      this.syncLibraryAssetRefCounts();
    }
    return true;
  }

  getSharedMaterialId(mesh: RedGPU.Display.Mesh): string | null {
    return this.#deps.nodeMetaMap.get(mesh)?.sharedMaterialId ?? null;
  }

  setSharedMaterialBinding(
    mesh: RedGPU.Display.Mesh,
    sharedMaterialId: string | null,
    pbrState: PBRMaterialSnapshot
  ): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || !this.isPbrEditableMesh(mesh, meta)) return false;
    if (sharedMaterialId) {
      const entry = this.#deps.assetRegistry.get(sharedMaterialId);
      const isValidShared =
        Boolean(entry) && entry?.kind === ASSET_KIND.MATERIAL && entry.metadata?.shared === true;
      meta.sharedMaterialId = isValidShared ? sharedMaterialId : undefined;
    } else {
      meta.sharedMaterialId = undefined;
    }
    return this.applyPBRMaterialState(mesh, pbrState);
  }

  syncSharedMaterialToScene(
    sharedMaterialId: string,
    nextPbrState: PBRMaterialSnapshot
  ): string[] {
    const scene = this.#deps.getScene();
    if (!scene) return [];
    const affectedIds: string[] = [];

    const walk = (container: { children?: RedGPU.Display.Mesh[] }) => {
      const children = container.children;
      if (!Array.isArray(children)) return;
      for (let i = 0; i < children.length; i += 1) {
        const node = children[i];
        const meta = this.#deps.nodeMetaMap.get(node);
        if (meta?.sharedMaterialId === sharedMaterialId) {
          this.applyPBRMaterialState(node, nextPbrState);
          const id = this.#deps.idMap.getId(node);
          if (id) affectedIds.push(id);
        }
        walk(node);
      }
    };

    walk(asNamedChildrenHost(scene));
    return affectedIds;
  }

  isMeshRenderTarget(mesh: RedGPU.Display.Mesh): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta) return false;
    if (isGltfSubnodeMetadata(meta)) {
      return meta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.MESH;
    }
    return isTextureTargetMetadata(meta) || meta.nodeKind === NODE_KIND.GLTF_MODEL;
  }

  hasMeshMaterial(mesh: RedGPU.Display.Mesh): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta) return false;
    if (getNodeMaterialRaw(mesh)) return true;
    if (meta.nodeKind === NODE_KIND.GLTF_MODEL && !isGltfSubnodeMetadata(meta)) {
      const subnodes = this.#deps.getGltfSubnodeMap(mesh);
      if (subnodes) {
        for (const sub of subnodes.values()) {
          if (getNodeMaterialRaw(sub)) return true;
        }
      }
    }
    return false;
  }

  getMeshRenderState(mesh: RedGPU.Display.Mesh): MeshRenderStateSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || !this.isMeshRenderTarget(mesh)) return null;
    if (meta.meshRenderState) {
      return cloneMeshRenderState(meta.meshRenderState);
    }
    return captureLiveMeshRenderState(
      mesh,
      meta,
      this.#deps.getGltfSubnodeMap(mesh),
      this.#deps.getSavedWireCastShadowMap()
    );
  }

  applyMeshRenderState(mesh: RedGPU.Display.Mesh, state: MeshRenderStateSnapshot): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || !this.isMeshRenderTarget(mesh)) return false;

    const normalized: MeshRenderStateSnapshot = {
      transparent: Boolean(state.transparent),
      castShadow: Boolean(state.castShadow),
      receiveShadow: Boolean(state.receiveShadow),
      cullMode: normalizeCullMode(state.cullMode),
      ignoreFrustumCulling: Boolean(state.ignoreFrustumCulling),
    };

    meta.meshRenderState = cloneMeshRenderState(normalized);

    const shadingMode = this.#deps.getShadingMode();
    const wireShadowMap = this.#deps.getSavedWireCastShadowMap();
    const isGltfRoot = meta.nodeKind === NODE_KIND.GLTF_MODEL && !isGltfSubnodeMetadata(meta);
    if (isGltfRoot) {
      applyRenderStateToSingleMesh(mesh, normalized, shadingMode, wireShadowMap);
      const subnodes = this.#deps.getGltfSubnodeMap(mesh);
      if (subnodes) {
        for (const sub of subnodes.values()) {
          applyRenderStateToSingleMesh(sub, normalized, shadingMode, wireShadowMap);
          const subMeta = this.#deps.nodeMetaMap.get(sub);
          if (subMeta) {
            const prevSub =
              subMeta.meshRenderState ??
              captureLiveMeshRenderState(sub, subMeta, undefined, wireShadowMap);
            subMeta.meshRenderState = {
              ...prevSub,
              transparent: normalized.transparent,
              castShadow: normalized.castShadow,
              receiveShadow: normalized.receiveShadow,
              cullMode: normalized.cullMode,
              ignoreFrustumCulling: normalized.ignoreFrustumCulling,
            };
          }
        }
      }
      return true;
    }

    applyRenderStateToSingleMesh(mesh, normalized, shadingMode, wireShadowMap);
    return true;
  }

  findAssetReferenceNodeIds(assetId: string, extra2DRoots?: object[]): string[] {
    if (!assetId) return [];
    const matchedIds: string[] = [];
    const seen = new Set<string>();

    const checkNode = (node: object, is2D: boolean) => {
      let matched = false;
      this.#visitNodeAssetRefs(node, is2D, (refId) => {
        if (refId === assetId) matched = true;
      });
      if (matched) {
        const nodeId = this.#deps.idMap.getId(node);
        if (nodeId && !seen.has(nodeId)) {
          seen.add(nodeId);
          matchedIds.push(nodeId);
        }
      }
    };

    const walkAttachedSubtree = (root: object) => {
      const children = (root as { children?: object[] }).children;
      if (!Array.isArray(children)) return;
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        checkNode(child, false);
        walkAttachedSubtree(child);
      }
    };

    const walk3D = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.#deps.getUserSceneChildren(container);
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        checkNode(node, false);
        if (this.#deps.getGltfSubnodeMap(node)) {
          walkAttachedSubtree(node);
        }
        walk3D(node);
      }
    };

    const walk2D = (list: object[]) => {
      for (let i = 0; i < list.length; i += 1) {
        const node = list[i];
        checkNode(node, true);
        const children = (node as { children?: object[] }).children;
        if (Array.isArray(children) && children.length > 0) {
          walk2D(children);
        }
      }
    };

    if (this.#deps.getScene()) {
      walk3D();
    }
    if (extra2DRoots && extra2DRoots.length > 0) {
      walk2D(extra2DRoots);
    }
    return matchedIds;
  }

  syncLibraryAssetRefCounts(extra2DRoots?: object[]): boolean {
    const counts = new Map<string, number>();
    const bump = (id: string) => {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    };

    const walk2D = (list: object[]) => {
      for (let i = 0; i < list.length; i += 1) {
        const node = list[i];
        this.#visitNodeAssetRefs(node, true, bump);
        const children = (node as { children?: object[] }).children;
        if (Array.isArray(children) && children.length > 0) {
          walk2D(children);
        }
      }
    };

    const walkAttachedSubtree = (root: object) => {
      const children = (root as { children?: object[] }).children;
      if (!Array.isArray(children)) return;
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        this.#visitNodeAssetRefs(child, false, bump);
        walkAttachedSubtree(child);
      }
    };

    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.#deps.getUserSceneChildren(container);
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        this.#visitNodeAssetRefs(node, false, bump);
        if (this.#deps.getGltfSubnodeMap(node)) {
          walkAttachedSubtree(node);
        }
        walk(node);
      }
    };

    if (this.#deps.getScene()) {
      walk();
    }
    if (extra2DRoots && extra2DRoots.length > 0) {
      walk2D(extra2DRoots);
    }
    const envAssetId = this.#deps.getEnvironmentAssetId();
    if (envAssetId) {
      bump(envAssetId);
    }

    let changed = false;
    const allEntries = this.#deps.assetRegistry.listByKind();
    for (let i = 0; i < allEntries.length; i += 1) {
      const entry = allEntries[i];
      if (!entry.keepAliveWhenUnused) continue;
      const nextCount = counts.get(entry.id) ?? 0;
      if (this.#deps.assetRegistry.setRefCount(entry.id, nextCount)) {
        changed = true;
      }
    }
    return changed;
  }

  #isMaterialReferencedInScene(
    material: unknown,
    excludeMesh: RedGPU.Display.Mesh
  ): boolean {
    const scene = this.#deps.getScene();
    if (!scene) return false;

    const walk = (container: { children?: RedGPU.Display.Mesh[] }): boolean => {
      const children = container.children;
      if (!Array.isArray(children)) return false;
      for (let i = 0; i < children.length; i += 1) {
        const node = children[i];
        if (node !== excludeMesh && getNodeMaterialRaw(node) === material) {
          return true;
        }
        if (walk(node)) return true;
      }
      return false;
    };

    return walk(asNamedChildrenHost(scene));
  }

  #visitNodeAssetRefs(node: object, is2D: boolean, onRef: (assetId: string) => void): void {
    const meta = this.#deps.nodeMetaMap.get(node);
    if (!meta) return;
    if (is2D) {
      const s2dTex = meta.sprite2DState?.textureAssetId ?? null;
      if (isExternalTextureAssetId(s2dTex)) onRef(s2dTex);
      const ss2dTex = meta.spriteSheet2DState?.textureAssetId ?? null;
      if (isExternalTextureAssetId(ss2dTex)) onRef(ss2dTex);
      return;
    }
    if (meta.modelAssetId) onRef(meta.modelAssetId);
    if (meta.sharedMaterialId) onRef(meta.sharedMaterialId);
    if (meta.pbrState) {
      for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
        const texId = meta.pbrState[PBR_TEXTURE_CHANNELS[c]];
        if (isExternalTextureAssetId(texId)) onRef(texId);
      }
      const shaderUniforms = meta.pbrState.customShader?.uniforms;
      if (shaderUniforms) {
        for (let u = 0; u < shaderUniforms.length; u += 1) {
          const entry = shaderUniforms[u];
          if (entry.kind === 'texture' && typeof entry.value === 'string') {
            if (isExternalTextureAssetId(entry.value)) onRef(entry.value);
          }
        }
      }
    }
    const spriteTexId = meta.spriteState?.textureAssetId ?? null;
    if (isExternalTextureAssetId(spriteTexId)) onRef(spriteTexId);
    const sheetTexId = meta.spriteSheetState?.textureAssetId ?? null;
    if (isExternalTextureAssetId(sheetTexId)) onRef(sheetTexId);
    const particleTexId = meta.particleState?.textureAssetId ?? null;
    if (isExternalTextureAssetId(particleTexId)) onRef(particleTexId);
  }
}
