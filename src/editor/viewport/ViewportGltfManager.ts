import * as RedGPU from 'redgpu';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import {
  assignGltfNodePaths,
  buildGltfSubnodeId,
  cloneGltfSubnodeOverrides,
  computeGltfSubnodeOverride,
  extractGltfSubnodePrimitiveInfo,
} from '../core/GltfHierarchyUtils';
import type { PBRMaterialSnapshot } from '../core/LookDevTypes';
import {
  DEFAULT_MESH_RENDER_STATE,
  GLTF_SUBNODE_ROLE,
  NODE_KIND,
  cloneMeshRenderState,
  isGltfSubnodeMetadata,
  type EditorNodeMetadata,
  type GltfSubnodeRole,
  type MeshRenderStateSnapshot,
} from '../core/PrimitiveTypes';
import { SHADING_MODE, type ShadingMode } from '../core/RenderDiagnosticsTypes';
import type {
  GltfInspectionInfo,
  GltfSubnodeInspectionInfo,
  GltfSubnodeOverride,
} from '../core/RuntimeSimulationTypes';
import type { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import { captureTransform, type TransformSnapshot } from '../core/commands/SetTransformCommand';
import { asTransformTarget } from '../core/redgpuTypeAdapters';
import { inspectGltfRoot, inspectGltfSubnode } from './ViewportGltfInspector';
import {
  asGltfRuntimeNode,
  asGltfSubnodeCandidate,
  asNamedChildrenHost,
  asRedGPUMesh,
  getGltfLoaderData,
} from './redgpuInternalTypes';
import {
  captureEmbeddedPbrTextures,
  captureLiveMeshRenderState,
  captureLivePBRMaterialState,
  type EmbeddedPbrTextures,
} from './material/ViewportMaterialBridge';

export interface InstantiateGltfParams {
  assetId: string;
  url: string;
  name: string;
  id?: string;
  visible?: boolean;
  locked?: boolean;
  scaleLocked?: boolean;
  meshRenderState?: Partial<MeshRenderStateSnapshot>;
  gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
}

export interface ViewportGltfManagerDeps {
  idMap: EditorObjectIdMap;
  nodeMeta: SceneNodeMeta;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getScene: () => RedGPU.Display.Scene | null;
  getShadingMode: () => ShadingMode;
  getSavedWireCastShadowMap: () => WeakMap<object, boolean>;
  findParentContainer: (target: object) => SceneContainerLike<RedGPU.Display.Mesh> | null;
  applyShadingToSubtree: (root: object, mode: ShadingMode) => void;
  applyInitialFlags: (
    node: object,
    flags: { visible?: boolean; locked?: boolean; scaleLocked?: boolean }
  ) => void;
  getMeshRenderState: (mesh: RedGPU.Display.Mesh) => MeshRenderStateSnapshot | null;
  applyMeshRenderState: (mesh: RedGPU.Display.Mesh, state: MeshRenderStateSnapshot) => boolean;
  getPBRMaterialState: (mesh: RedGPU.Display.Mesh) => PBRMaterialSnapshot | null;
  applyPBRMaterialState: (mesh: RedGPU.Display.Mesh, state: PBRMaterialSnapshot) => boolean;
  getSharedMaterialId: (mesh: RedGPU.Display.Mesh) => string | null;
  getSharedMaterialPbrState: (sharedMaterialId: string) => PBRMaterialSnapshot | null;
  setSharedMaterialBinding: (
    mesh: RedGPU.Display.Mesh,
    sharedMaterialId: string | null,
    pbrState: PBRMaterialSnapshot
  ) => boolean;
  syncLibraryAssetRefCounts: () => boolean;
  bindPickingHandler: (
    targetMesh: RedGPU.Display.Mesh,
    lockCheckNode: object,
    resolveSelectionId: () => string
  ) => void;
  isAltPointerDown: () => boolean;
  isGltfRootOrSubnodeSelected: (rootId: string) => boolean;
}

export class ViewportGltfManager {
  #deps: ViewportGltfManagerDeps;
  #internalSubmeshes: WeakSet<object> = new WeakSet();
  #activeLoadControllers: Set<AbortController> = new Set();
  #loaderMap: WeakMap<object, RedGPU.GLTFLoader> = new WeakMap();
  #subnodeMap: WeakMap<object, Map<string, RedGPU.Display.Mesh>> = new WeakMap();
  #initialTransforms: WeakMap<object, TransformSnapshot> = new WeakMap();
  #initialNames: WeakMap<object, string> = new WeakMap();
  #initialRenderStates: WeakMap<object, MeshRenderStateSnapshot> = new WeakMap();
  #initialPbrStates: WeakMap<object, PBRMaterialSnapshot> = new WeakMap();
  #embeddedTextures: WeakMap<object, EmbeddedPbrTextures> = new WeakMap();
  #originalMaterials: WeakSet<object> = new WeakSet();

  constructor(deps: ViewportGltfManagerDeps) {
    this.#deps = deps;
  }

  isInternalSubmesh(node: object): boolean {
    return this.#internalSubmeshes.has(node);
  }

  getEmbeddedTextures(node: object): EmbeddedPbrTextures | undefined {
    return this.#embeddedTextures.get(node);
  }

  isOriginalMaterial(material: unknown): boolean {
    return material !== null && typeof material === 'object' && this.#originalMaterials.has(material);
  }

  getSubnodeMap(rootNode: object): Map<string, RedGPU.Display.Mesh> | undefined {
    return this.#subnodeMap.get(rootNode);
  }

  releaseNode(node: object): void {
    this.#loaderMap.delete(node);
    this.#subnodeMap.delete(node);
    this.#initialTransforms.delete(node);
    this.#initialNames.delete(node);
    this.#initialRenderStates.delete(node);
    this.#initialPbrStates.delete(node);
    this.#embeddedTextures.delete(node);
    this.#internalSubmeshes.delete(node);
  }

  abortActiveLoads(): void {
    for (const controller of this.#activeLoadControllers) {
      controller.abort();
    }
    this.#activeLoadControllers.clear();
  }

  async instantiateAsset(
    params: InstantiateGltfParams
  ): Promise<{ node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null> {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx || !this.#deps.getScene()) return null;

    const abortController = new AbortController();
    this.#activeLoadControllers.add(abortController);
    try {
      const loader = await RedGPU.GLTFLoader.loadAsync(ctx, params.url, {
        signal: abortController.signal,
      });
      if (abortController.signal.aborted || this.#deps.getRedGPUContext() !== ctx) {
        return null;
      }

      const rootNode = loader.resultMesh;
      rootNode.name = params.name;
      const id = this.#deps.idMap.register(rootNode, params.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.GLTF_MODEL,
        modelAssetId: params.assetId,
      };
      this.#deps.nodeMetaMap.set(rootNode, metadata);
      this.#loaderMap.set(rootNode, loader);

      this.#indexAndBindSubtree(rootNode, id, loader);
      if (params.meshRenderState) {
        const baseState =
          this.#deps.getMeshRenderState(rootNode) ??
          cloneMeshRenderState(DEFAULT_MESH_RENDER_STATE);
        this.#deps.applyMeshRenderState(rootNode, {
          ...baseState,
          ...params.meshRenderState,
        });
      }
      if (params.gltfSubnodeOverrides) {
        this.applySubnodeOverrides(rootNode, params.gltfSubnodeOverrides);
      }
      this.#deps.applyInitialFlags(rootNode, {
        visible: params.visible,
        locked: params.locked,
        scaleLocked: params.scaleLocked,
      });
      const shadingMode = this.#deps.getShadingMode();
      if (shadingMode !== SHADING_MODE.LIT) {
        this.#deps.applyShadingToSubtree(rootNode, shadingMode);
      }

      return { node: rootNode, id, metadata };
    } catch (err) {
      if (!abortController.signal.aborted) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[GLTF] Failed to load "${params.name}": ${message}`);
      }
      throw err;
    } finally {
      this.#activeLoadControllers.delete(abortController);
    }
  }

  getInspection(mesh: RedGPU.Display.Mesh): GltfInspectionInfo | null {
    const loader = this.#loaderMap.get(mesh);
    if (!loader) return null;
    return inspectGltfRoot(mesh, loader, this.#deps.nodeMetaMap, this.#deps.idMap);
  }

  getSubnodeInspection(mesh: RedGPU.Display.Mesh): GltfSubnodeInspectionInfo | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    const rootNode = isGltfSubnodeMetadata(meta)
      ? this.#deps.idMap.getObject<RedGPU.Display.Mesh>(meta.gltfRootId)
      : null;
    const loader = rootNode ? this.#loaderMap.get(rootNode) : undefined;
    return inspectGltfSubnode(
      mesh,
      this.#deps.nodeMetaMap,
      this.#deps.idMap,
      (target) => this.#deps.findParentContainer(target),
      loader
    );
  }

  getInitialSubnodeTransform(node: object): TransformSnapshot | null {
    const initial = this.#initialTransforms.get(node);
    return initial ? { ...initial } : null;
  }

  #collectAttachedSubtreeSet(rootNode: object): Set<object> {
    const attached = new Set<object>();
    const walk = (node: object) => {
      attached.add(node);
      const children = (node as { children?: object[] }).children;
      if (!Array.isArray(children)) return;
      for (let i = 0; i < children.length; i += 1) {
        walk(children[i]);
      }
    };
    walk(rootNode);
    return attached;
  }

  getSubnodeOverrides(rootNode: object): Record<string, GltfSubnodeOverride> | undefined {
    const subnodeMap = this.#subnodeMap.get(rootNode);
    if (!subnodeMap) return undefined;

    const attachedSet = this.#collectAttachedSubtreeSet(rootNode);
    const overrides: Record<string, GltfSubnodeOverride> = {};
    let count = 0;
    for (const [nodePath, subnode] of subnodeMap.entries()) {
      const initial = this.#initialTransforms.get(subnode);
      if (!initial) continue;
      if (!attachedSet.has(subnode)) {
        overrides[nodePath] = { deleted: true };
        count += 1;
        continue;
      }
      const current = captureTransform(asTransformTarget(subnode));
      const visible = this.#deps.nodeMeta.isVisible(subnode);
      const initialRenderState = this.#initialRenderStates.get(subnode);
      const currentRenderState = this.#deps.getMeshRenderState(subnode) ?? undefined;
      const initialPbr = this.#initialPbrStates.get(subnode);
      const currentPbr = this.#deps.getPBRMaterialState(subnode) ?? undefined;
      const initialName = this.#initialNames.get(subnode);
      const currentName = subnode.name ?? '';
      const currentSharedMaterialId = this.#deps.getSharedMaterialId(subnode);
      const diff = computeGltfSubnodeOverride(
        initial,
        current,
        visible,
        1e-5,
        initialRenderState,
        currentRenderState,
        initialPbr,
        currentPbr,
        initialName,
        currentName,
        currentSharedMaterialId
      );
      if (diff) {
        overrides[nodePath] = diff;
        count += 1;
      }
    }
    return count > 0 ? cloneGltfSubnodeOverrides(overrides) : undefined;
  }

  applySubnodeOverrides(
    rootNode: object,
    overrides?: Record<string, GltfSubnodeOverride>
  ): void {
    if (!overrides) return;
    const subnodeMap = this.#subnodeMap.get(rootNode);
    if (!subnodeMap) return;

    const paths = Object.keys(overrides);
    for (let i = 0; i < paths.length; i += 1) {
      const nodePath = paths[i];
      const subnode = subnodeMap.get(nodePath);
      if (!subnode) continue;
      const ov = overrides[nodePath];
      if (ov.deleted === true) {
        this.#deps.findParentContainer(subnode)?.removeChild(subnode);
        continue;
      }
      if (typeof ov.name === 'string' && ov.name.trim()) {
        subnode.name = ov.name.trim();
      }
      if (typeof ov.visible === 'boolean') {
        this.#deps.nodeMeta.setVisible(subnode, ov.visible);
      }
      if (ov.transform) {
        const tf = ov.transform;
        if (typeof tf.x === 'number') subnode.x = tf.x;
        if (typeof tf.y === 'number') subnode.y = tf.y;
        if (typeof tf.z === 'number') subnode.z = tf.z;
        if (typeof tf.rotationX === 'number') subnode.rotationX = tf.rotationX;
        if (typeof tf.rotationY === 'number') subnode.rotationY = tf.rotationY;
        if (typeof tf.rotationZ === 'number') subnode.rotationZ = tf.rotationZ;
        if (typeof tf.scaleX === 'number') subnode.scaleX = tf.scaleX;
        if (typeof tf.scaleY === 'number') subnode.scaleY = tf.scaleY;
        if (typeof tf.scaleZ === 'number') subnode.scaleZ = tf.scaleZ;
      }
      if (ov.meshRenderState) {
        const baseRender =
          this.#deps.getMeshRenderState(subnode) ??
          cloneMeshRenderState(DEFAULT_MESH_RENDER_STATE);
        this.#deps.applyMeshRenderState(subnode, {
          ...baseRender,
          ...ov.meshRenderState,
        });
      }
      let restoredSharedMaterial = false;
      if (ov.sharedMaterialId) {
        const sharedPbr = this.#deps.getSharedMaterialPbrState(ov.sharedMaterialId);
        if (sharedPbr) {
          this.#deps.setSharedMaterialBinding(subnode, ov.sharedMaterialId, sharedPbr);
          restoredSharedMaterial = true;
        }
      }
      if (!restoredSharedMaterial && ov.pbr) {
        const basePbr = this.#deps.getPBRMaterialState(subnode);
        if (basePbr) {
          this.#deps.applyPBRMaterialState(subnode, {
            ...basePbr,
            ...ov.pbr,
          });
        }
      }
    }
    this.#deps.syncLibraryAssetRefCounts();
  }

  applyVariant(mesh: RedGPU.Display.Mesh, variant: string | null): boolean {
    const loader = this.#loaderMap.get(mesh);
    if (!loader) return false;
    loader.applyMaterialVariant(variant);
    return true;
  }

  playAnimation(mesh: RedGPU.Display.Mesh, clipIndex: number | null): boolean {
    const loader = this.#loaderMap.get(mesh);
    if (!loader) return false;
    loader.stopAnimation();
    if (clipIndex !== null) {
      const clip = loader.parsingResult?.animations?.[clipIndex];
      if (clip) {
        loader.playAnimation(clip);
      }
    }
    return true;
  }

  resetOnUnmount(): void {
    this.abortActiveLoads();
    this.#loaderMap = new WeakMap();
    this.#subnodeMap = new WeakMap();
    this.#initialTransforms = new WeakMap();
    this.#initialNames = new WeakMap();
    this.#initialRenderStates = new WeakMap();
    this.#initialPbrStates = new WeakMap();
    this.#embeddedTextures = new WeakMap();
    this.#originalMaterials = new WeakSet();
  }

  #indexAndBindSubtree(
    rootNode: RedGPU.Display.Mesh,
    rootId: string,
    loader?: RedGPU.GLTFLoader
  ): void {
    this.#deps.bindPickingHandler(rootNode, rootNode, () => rootId);

    const indexed = assignGltfNodePaths(asNamedChildrenHost(rootNode));
    const gltfData = getGltfLoaderData(loader);
    const primitiveInfoMap = extractGltfSubnodePrimitiveInfo(
      gltfData,
      asGltfRuntimeNode(rootNode)
    );
    const subnodeMap = new Map<string, RedGPU.Display.Mesh>();
    const wireShadowMap = this.#deps.getSavedWireCastShadowMap();

    // Collect official RedGPU skeleton joint nodes from all skinned meshes (animationInfo.skinInfo.joints).
    const jointNodes = new Set<object>();
    const collectJointsFrom = (node: object) => {
      const joints = asGltfSubnodeCandidate(node).animationInfo?.skinInfo?.joints;
      if (!Array.isArray(joints)) return;
      for (let j = 0; j < joints.length; j += 1) {
        if (joints[j]) jointNodes.add(joints[j]);
      }
    };
    collectJointsFrom(rootNode);
    for (let i = 0; i < indexed.length; i += 1) {
      collectJointsFrom(indexed[i].node);
    }

    for (let i = 0; i < indexed.length; i += 1) {
      const entry = indexed[i];
      const subnode = asRedGPUMesh(entry.node);
      this.#internalSubmeshes.add(subnode);

      const candidate = asGltfSubnodeCandidate(subnode);
      const role: GltfSubnodeRole = jointNodes.has(subnode)
        ? GLTF_SUBNODE_ROLE.JOINT
        : candidate.geometry
          ? GLTF_SUBNODE_ROLE.MESH
          : GLTF_SUBNODE_ROLE.GROUP;

      const primInfo = primitiveInfoMap.get(subnode);
      const subnodeId = buildGltfSubnodeId(rootId, entry.nodePath);
      this.#deps.idMap.register(subnode, subnodeId);
      this.#deps.nodeMetaMap.set(subnode, {
        nodeKind: NODE_KIND.GLTF_MODEL,
        gltfRootId: rootId,
        gltfNodePath: entry.nodePath,
        gltfSubnodeRole: role,
        ...(primInfo?.materialName ? { gltfMaterialName: primInfo.materialName } : {}),
        ...(typeof primInfo?.primitiveIndex === 'number'
          ? { gltfPrimitiveIndex: primInfo.primitiveIndex }
          : {}),
      });
      this.#initialTransforms.set(
        subnode,
        captureTransform(asTransformTarget(subnode))
      );
      this.#initialNames.set(subnode, subnode.name ?? '');
      this.#initialRenderStates.set(
        subnode,
        captureLiveMeshRenderState(
          subnode,
          this.#deps.nodeMetaMap.get(subnode),
          undefined,
          wireShadowMap
        )
      );
      if (subnode.material && typeof subnode.material === 'object') {
        this.#originalMaterials.add(subnode.material);
      }
      if (subnode.material instanceof RedGPU.Material.PBRMaterial) {
        const mat = subnode.material;
        this.#initialPbrStates.set(subnode, captureLivePBRMaterialState(mat));
        this.#embeddedTextures.set(subnode, captureEmbeddedPbrTextures(mat));
      }
      subnodeMap.set(entry.nodePath, subnode);

      this.#deps.bindPickingHandler(subnode, rootNode, () =>
        this.#deps.isAltPointerDown() || this.#deps.isGltfRootOrSubnodeSelected(rootId)
          ? subnodeId
          : rootId
      );
    }

    this.#subnodeMap.set(rootNode, subnodeMap);
  }
}
