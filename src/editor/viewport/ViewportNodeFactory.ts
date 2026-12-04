import * as RedGPU from 'redgpu';
import { ASSET_KIND, type AssetRegistry } from '../core/AssetRegistry';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import {
  assignGltfNodePaths,
  buildGltfSubnodeId,
  cloneGltfSubnodeOverrides,
  computeGltfSubnodeOverride,
  extractGltfSubnodePrimitiveInfo,
  type GltfJsonDataLike,
  type GltfRuntimeNodeLike,
} from '../core/GltfHierarchyUtils';
import {
  PBR_TEXTURE_CHANNELS,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import {
  DEFAULT_MESH_RENDER_STATE,
  GLTF_SUBNODE_ROLE,
  NODE_KIND,
  PRIMITIVE_KIND,
  cloneMeshRenderState,
  isGltfSubnodeMetadata,
  isTextureTargetMetadata,
  type EditorNodeMetadata,
  type GltfSubnodeRole,
  type MeshRenderStateSnapshot,
  type NodeKind,
  type PrimitiveKind,
} from '../core/PrimitiveTypes';
import {
  CONSOLE_LEVEL,
  SHADING_MODE,
  cloneCameraSnapshot,
  createDefaultCameraSnapshot,
  type CameraSnapshot,
  type ShadingMode,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneCustomShaderSnapshot,
  cloneLakeSnapshot,
  cloneParticleEmitterSnapshot,
  createDefaultLakeSnapshot,
  createDefaultParticleEmitterSnapshot,
  type CustomShaderSnapshot,
  type GltfInspectionInfo,
  type GltfSubnodeInspectionInfo,
  type GltfSubnodeOverride,
  type LakeSnapshot,
  type ParticleEmitterSnapshot,
} from '../core/RuntimeSimulationTypes';
import type { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import {
  captureTransform,
  type TransformSnapshot,
} from '../core/commands/SetTransformCommand';
import type { ConsoleLogStore } from '../diagnostics/ConsoleLogStore';
import type { LightBinding } from './ViewportEnvSimBridge';
import { inspectGltfRoot, inspectGltfSubnode } from './ViewportGltfInspector';
import {
  applyPBRStateToMaterial,
  applyRenderStateToSingleMesh,
  captureEmbeddedPbrTextures,
  captureLiveMeshRenderState,
  captureLivePBRMaterialState,
  normalizeCullMode,
  type EmbeddedPbrTextures,
} from './ViewportMaterialBridge';

export interface CreateSceneNodeOptions {
  id?: string;
  name?: string;
  colorHex?: string;
  visible?: boolean;
  locked?: boolean;
  scaleLocked?: boolean;
  sharedMaterialId?: string;
  pbrState?: PBRMaterialSnapshot;
  lightState?: LightSnapshot;
  cameraState?: CameraSnapshot;
  particleState?: ParticleEmitterSnapshot;
  lakeState?: LakeSnapshot;
  customShaderState?: CustomShaderSnapshot;
  meshRenderState?: Partial<MeshRenderStateSnapshot>;
}

export interface ViewportNodeFactoryDeps {
  idMap: EditorObjectIdMap;
  assetRegistry: AssetRegistry;
  nodeMeta: SceneNodeMeta;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getScene: () => RedGPU.Display.Scene | null;
  getConsoleStore: () => ConsoleLogStore | null;
  getShadingMode: () => ShadingMode;
  getSavedWireCastShadowMap: () => WeakMap<object, boolean>;
  getEnvironmentAssetId: () => string | null;
  getUserSceneChildren: (container?: { children: RedGPU.Display.Mesh[] }) => RedGPU.Display.Mesh[];
  findParentContainer: (target: object) => SceneContainerLike<RedGPU.Display.Mesh> | null;
  applyShadingToSubtree: (root: object, mode: ShadingMode) => void;
  applyParticleState: (mesh: RedGPU.Display.Mesh, state: ParticleEmitterSnapshot) => boolean;
  applyLakeState: (mesh: RedGPU.Display.Mesh, state: LakeSnapshot) => boolean;
  registerLightBinding: (mesh: RedGPU.Display.Mesh, binding: LightBinding) => void;
  applyLightBindingState: (
    mesh: RedGPU.Display.Mesh,
    binding: LightBinding,
    state: LightSnapshot
  ) => void;
  detachLightsForSubtree: (node: object) => void;
  syncWaterRegistration: (node: object, attached: boolean) => void;
  releaseMeshShaderResources: (mesh: RedGPU.Display.Mesh) => void;
  syncNodeFlags: (node: object) => void;
  bindPickingHandler: (
    targetMesh: RedGPU.Display.Mesh,
    lockCheckNode: object,
    resolveSelectionId: () => string
  ) => void;
  isAltPointerDown: () => boolean;
  isGltfRootOrSubnodeSelected: (rootId: string) => boolean;
}

export class ViewportNodeFactory {
  #deps: ViewportNodeFactoryDeps;
  #gltfInternalSubmeshes: WeakSet<object> = new WeakSet();
  #textureCache: Map<string, RedGPU.Resource.BitmapTexture> = new Map();
  #activeLoadControllers: Set<AbortController> = new Set();
  #gltfLoaderMap: WeakMap<object, RedGPU.GLTFLoader> = new WeakMap();
  #gltfSubnodeMap: WeakMap<object, Map<string, RedGPU.Display.Mesh>> = new WeakMap();
  #initialGltfTransforms: WeakMap<object, TransformSnapshot> = new WeakMap();
  #initialGltfRenderStates: WeakMap<object, MeshRenderStateSnapshot> = new WeakMap();
  #initialGltfPbrStates: WeakMap<object, PBRMaterialSnapshot> = new WeakMap();
  #embeddedGltfTextures: WeakMap<object, EmbeddedPbrTextures> = new WeakMap();
  #textureSourceResolver:
    | ((assetId: string) => { rawUrl: string; mimeType: string } | null)
    | null = null;

  constructor(deps: ViewportNodeFactoryDeps) {
    this.#deps = deps;
  }

  isGltfInternalSubmesh(node: object): boolean {
    return this.#gltfInternalSubmeshes.has(node);
  }

  setTextureSourceResolver(
    resolver: (assetId: string) => { rawUrl: string; mimeType: string } | null
  ): void {
    this.#textureSourceResolver = resolver;
  }

  evictTextureCache(assetIds: string[]): void {
    for (let i = 0; i < assetIds.length; i += 1) {
      this.#textureCache.delete(assetIds[i]);
    }
  }

  abortActiveLoads(): void {
    for (const controller of this.#activeLoadControllers) {
      controller.abort();
    }
    this.#activeLoadControllers.clear();
  }

  createSceneNode(
    kind: NodeKind,
    options?: CreateSceneNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null {
    const ctx = this.#deps.getRedGPUContext();
    const scene = this.#deps.getScene();
    if (!ctx || !scene) return null;
    if (kind === NODE_KIND.GLTF_MODEL) return null;

    if (kind === NODE_KIND.GROUP) {
      const groupName = options?.name ?? `Group_${this.#deps.idMap.size + 1}`;
      const group = new RedGPU.Display.Group3D(groupName);
      const groupAsMesh = group as unknown as RedGPU.Display.Mesh;
      const id = this.#deps.idMap.register(group, options?.id);
      const metadata: EditorNodeMetadata = { nodeKind: NODE_KIND.GROUP };
      this.#deps.nodeMetaMap.set(group, metadata);
      this.#applyInitialFlags(group, options);
      return { node: groupAsMesh, id, metadata };
    }

    if (kind === NODE_KIND.BOX || kind === NODE_KIND.SPHERE || kind === NODE_KIND.PLANE) {
      const primitive = this.#createPrimitiveMesh(kind, options);
      if (!primitive) return null;
      this.#applyInitialFlags(primitive.mesh, options);
      return { node: primitive.mesh, id: primitive.id, metadata: primitive.metadata };
    }

    if (kind === NODE_KIND.PARTICLE_EMITTER) {
      const ParticleEmitterCtor = (RedGPU.Display as Record<string, unknown>)['ParticleEmitter'] as
        | (new (context: RedGPU.Context.RedGPUContext) => RedGPU.Display.Mesh)
        | undefined;
      if (!ParticleEmitterCtor) {
        console.warn('[ViewportNodeFactory] RedGPU.Display.ParticleEmitter is not exported by the installed redgpu build.');
        return null;
      }
      const particleState = options?.particleState
        ? cloneParticleEmitterSnapshot(options.particleState)
        : createDefaultParticleEmitterSnapshot();
      const emitter = new ParticleEmitterCtor(ctx);
      emitter.name = options?.name ?? `ParticleEmitter_${this.#deps.idMap.size + 1}`;
      const id = this.#deps.idMap.register(emitter, options?.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.PARTICLE_EMITTER,
        particleState,
      };
      this.#deps.nodeMetaMap.set(emitter, metadata);
      this.#deps.applyParticleState(emitter, particleState);
      this.#attachClickPicking(emitter, id);
      this.#applyInitialFlags(emitter, options);
      return { node: emitter, id, metadata };
    }

    if (kind === NODE_KIND.WATER_LAKE) {
      const lakeState = options?.lakeState
        ? cloneLakeSnapshot(options.lakeState)
        : createDefaultLakeSnapshot();
      const lake = new RedGPU.Water.Lake(ctx, lakeState.width, lakeState.height, 32, 32);
      lake.name = options?.name ?? `WaterLake_${this.#deps.idMap.size + 1}`;
      const id = this.#deps.idMap.register(lake, options?.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.WATER_LAKE,
        lakeState,
      };
      this.#deps.nodeMetaMap.set(lake, metadata);
      this.#deps.applyLakeState(lake, lakeState);
      this.#attachClickPicking(lake, id);
      this.#applyInitialFlags(lake, options);
      return { node: lake, id, metadata };
    }

    let proxyGeometry: RedGPU.Primitive.Box | RedGPU.Primitive.Sphere | RedGPU.Primitive.Cylinder;
    let defaultName = 'Node';
    let defaultColor = '#ffffff';

    if (kind === NODE_KIND.POINT_LIGHT) {
      proxyGeometry = new RedGPU.Primitive.Sphere(ctx, 0.22, 12, 8);
      defaultName = 'PointLight';
      defaultColor = '#facc15';
    } else if (kind === NODE_KIND.SPOT_LIGHT) {
      proxyGeometry = new RedGPU.Primitive.Cylinder(ctx, 0.04, 0.22, 0.42, 12, 1);
      defaultName = 'SpotLight';
      defaultColor = '#fb923c';
    } else if (kind === NODE_KIND.DIRECTIONAL_LIGHT) {
      proxyGeometry = new RedGPU.Primitive.Box(ctx, 0.3, 0.3, 0.3);
      defaultName = 'DirectionalLight';
      defaultColor = '#fde68a';
    } else {
      proxyGeometry = new RedGPU.Primitive.Box(ctx, 0.36, 0.24, 0.48);
      defaultName = 'Camera';
      defaultColor = '#38bdf8';
    }

    const colorHex = options?.colorHex ?? defaultColor;
    const material = new RedGPU.Material.ColorMaterial(ctx, colorHex);
    const geometryAssetId = this.#deps.assetRegistry.register(ASSET_KIND.GEOMETRY, proxyGeometry, {
      name: `${defaultName}ProxyGeo`,
      initialRefCount: 1,
      metadata: { nodeKind: kind },
    });
    const materialAssetId = this.#deps.assetRegistry.register(ASSET_KIND.MATERIAL, material, {
      name: `${defaultName}ProxyMat`,
      initialRefCount: 1,
      metadata: { colorHex },
    });

    const mesh = new RedGPU.Display.Mesh(ctx, proxyGeometry, material);
    mesh.name = options?.name ?? `${defaultName}_${this.#deps.idMap.size + 1}`;
    const id = this.#deps.idMap.register(mesh, options?.id);

    const metadata: EditorNodeMetadata = {
      nodeKind: kind,
      geometryAssetId,
      materialAssetId,
      colorHex,
    };
    this.#deps.nodeMetaMap.set(mesh, metadata);
    this.#attachClickPicking(mesh, id);

    if (kind === NODE_KIND.POINT_LIGHT) {
      const lightState = options?.lightState
        ? cloneLightSnapshot(options.lightState)
        : createDefaultLightSnapshot('pointLight', colorHex);
      const light = new RedGPU.Light.PointLight(lightState.colorHex, lightState.intensity);
      const binding: LightBinding = { kind: 'pointLight', light };
      this.#deps.registerLightBinding(mesh, binding);
      metadata.lightState = lightState;
      this.#deps.applyLightBindingState(mesh, binding, lightState);
      scene.lightManager.addPointLight(light);
    } else if (kind === NODE_KIND.SPOT_LIGHT) {
      const lightState = options?.lightState
        ? cloneLightSnapshot(options.lightState)
        : createDefaultLightSnapshot('spotLight', colorHex);
      const light = new RedGPU.Light.SpotLight(lightState.colorHex, lightState.intensity);
      const binding: LightBinding = { kind: 'spotLight', light };
      this.#deps.registerLightBinding(mesh, binding);
      metadata.lightState = lightState;
      this.#deps.applyLightBindingState(mesh, binding, lightState);
      scene.lightManager.addSpotLight(light);
    } else if (kind === NODE_KIND.DIRECTIONAL_LIGHT) {
      const lightState = options?.lightState
        ? cloneLightSnapshot(options.lightState)
        : createDefaultLightSnapshot('directionalLight', colorHex);
      const light = new RedGPU.Light.DirectionalLight(
        [-1, -2, -1],
        lightState.colorHex,
        lightState.intensity
      );
      const binding: LightBinding = { kind: 'directionalLight', light };
      this.#deps.registerLightBinding(mesh, binding);
      metadata.lightState = lightState;
      this.#deps.applyLightBindingState(mesh, binding, lightState);
      scene.lightManager.addDirectionalLight(light);
    } else if (kind === NODE_KIND.CAMERA) {
      metadata.cameraState = options?.cameraState
        ? cloneCameraSnapshot(options.cameraState)
        : createDefaultCameraSnapshot();
    }

    this.#applyInitialFlags(mesh, options);
    return { node: mesh, id, metadata };
  }

  cloneSceneNode(
    sourceNode: RedGPU.Display.Mesh,
    offsetX: number = 0.5
  ): { node: RedGPU.Display.Mesh; id: string } | null {
    const meta = this.#deps.nodeMetaMap.get(sourceNode);
    const kind: NodeKind = meta?.nodeKind ?? NODE_KIND.BOX;
    const flags = this.#deps.nodeMeta.getFlags(sourceNode);

    const cloned = this.createSceneNode(kind, {
      name: `${sourceNode.name || kind}_copy`,
      colorHex: meta?.colorHex,
      visible: flags.visible,
      locked: false,
      scaleLocked: flags.scaleLocked,
      sharedMaterialId: meta?.sharedMaterialId,
      pbrState: meta?.pbrState ? clonePBRMaterialSnapshot(meta.pbrState) : undefined,
      lightState: meta?.lightState ? cloneLightSnapshot(meta.lightState) : undefined,
      cameraState: meta?.cameraState ? cloneCameraSnapshot(meta.cameraState) : undefined,
      particleState: meta?.particleState
        ? cloneParticleEmitterSnapshot(meta.particleState)
        : undefined,
      lakeState: meta?.lakeState ? cloneLakeSnapshot(meta.lakeState) : undefined,
      customShaderState: meta?.customShaderState
        ? cloneCustomShaderSnapshot(meta.customShaderState)
        : undefined,
      meshRenderState: meta?.meshRenderState
        ? cloneMeshRenderState(meta.meshRenderState)
        : undefined,
    });
    if (!cloned) return null;

    cloned.node.x = sourceNode.x + offsetX;
    cloned.node.y = sourceNode.y;
    cloned.node.z = sourceNode.z;
    cloned.node.rotationX = sourceNode.rotationX;
    cloned.node.rotationY = sourceNode.rotationY;
    cloned.node.rotationZ = sourceNode.rotationZ;
    cloned.node.scaleX = sourceNode.scaleX;
    cloned.node.scaleY = sourceNode.scaleY;
    cloned.node.scaleZ = sourceNode.scaleZ;

    const children = this.#deps.getUserSceneChildren(sourceNode);
    for (let i = 0; i < children.length; i += 1) {
      const childClone = this.cloneSceneNode(children[i], 0);
      if (childClone) {
        cloned.node.addChild(childClone.node);
      }
    }

    return { node: cloned.node, id: cloned.id };
  }

  async instantiateGltfAsset(params: {
    assetId: string;
    url: string;
    name: string;
    id?: string;
    visible?: boolean;
    locked?: boolean;
    scaleLocked?: boolean;
    meshRenderState?: Partial<MeshRenderStateSnapshot>;
    gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
  }): Promise<{ node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null> {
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
      this.#gltfLoaderMap.set(rootNode, loader);

      this.#indexAndBindGltfSubtree(rootNode, id, loader);
      if (params.meshRenderState) {
        const baseState =
          this.getMeshRenderState(rootNode) ?? cloneMeshRenderState(DEFAULT_MESH_RENDER_STATE);
        this.applyMeshRenderState(rootNode, {
          ...baseState,
          ...params.meshRenderState,
        });
      }
      if (params.gltfSubnodeOverrides) {
        this.applyGltfSubnodeOverrides(rootNode, params.gltfSubnodeOverrides);
      }
      this.#applyInitialFlags(rootNode, {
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
        this.#deps
          .getConsoleStore()
          ?.push(CONSOLE_LEVEL.ERROR, 'GLTF', `Failed to load "${params.name}": ${message}`);
      }
      throw err;
    } finally {
      this.#activeLoadControllers.delete(abortController);
    }
  }

  getPBRMaterialState(mesh: RedGPU.Display.Mesh): PBRMaterialSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!this.#isPbrEditableMesh(mesh, meta)) return null;
    if (meta?.pbrState) {
      return clonePBRMaterialSnapshot(meta.pbrState);
    }
    if (mesh.material instanceof RedGPU.Material.PBRMaterial) {
      return captureLivePBRMaterialState(mesh.material);
    }
    return createDefaultPBRMaterialSnapshot(meta?.colorHex ?? '#5b8def');
  }

  applyPBRMaterialState(
    mesh: RedGPU.Display.Mesh,
    nextState: PBRMaterialSnapshot
  ): boolean {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return false;
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || !this.#isPbrEditableMesh(mesh, meta)) return false;

    const normalized = clonePBRMaterialSnapshot(nextState);
    let material: RedGPU.Material.PBRMaterial;
    if (mesh.material instanceof RedGPU.Material.PBRMaterial) {
      material = mesh.material;
    } else {
      const prevMaterial = mesh.material as unknown as { destroy?: () => void } | undefined;
      material = new RedGPU.Material.PBRMaterial(ctx);
      mesh.material = material;
      if (
        prevMaterial &&
        prevMaterial !== (material as unknown) &&
        !this.#deps.assetRegistry.getIdByResource(prevMaterial)
      ) {
        prevMaterial.destroy?.();
      }
    }

    const embeddedFallback = this.#embeddedGltfTextures.get(mesh);
    applyPBRStateToMaterial(
      material,
      normalized,
      (assetId) =>
        this.#acquireCachedBitmapTexture(assetId) as RedGPU.Resource.BitmapTexture | null,
      embeddedFallback,
      Boolean(meta.meshRenderState?.transparent)
    );

    meta.pbrState = normalized;
    meta.colorHex = normalized.baseColorHex;
    this.syncLibraryAssetRefCounts();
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
    if (!meta || !this.#isPbrEditableMesh(mesh, meta) || isGltfSubnodeMetadata(meta)) return false;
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

    walk(scene as unknown as { children?: RedGPU.Display.Mesh[] });
    return affectedIds;
  }

  isMeshRenderTarget(mesh: RedGPU.Display.Mesh): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta) return false;
    return isTextureTargetMetadata(meta) || meta.nodeKind === NODE_KIND.GLTF_MODEL;
  }

  hasMeshMaterial(mesh: RedGPU.Display.Mesh): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta) return false;
    if ((mesh as unknown as { material?: unknown }).material) return true;
    if (meta.nodeKind === NODE_KIND.GLTF_MODEL && !isGltfSubnodeMetadata(meta)) {
      const subnodes = this.#gltfSubnodeMap.get(mesh);
      if (subnodes) {
        for (const sub of subnodes.values()) {
          if ((sub as unknown as { material?: unknown }).material) return true;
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
      this.#gltfSubnodeMap.get(mesh),
      this.#deps.getSavedWireCastShadowMap()
    );
  }

  applyMeshRenderState(
    mesh: RedGPU.Display.Mesh,
    state: MeshRenderStateSnapshot
  ): boolean {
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
      const subnodes = this.#gltfSubnodeMap.get(mesh);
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

  getGltfInspection(mesh: RedGPU.Display.Mesh): GltfInspectionInfo | null {
    const loader = this.#gltfLoaderMap.get(mesh);
    if (!loader) return null;
    return inspectGltfRoot(mesh, loader, this.#deps.nodeMetaMap, this.#deps.idMap);
  }

  getGltfSubnodeInspection(mesh: RedGPU.Display.Mesh): GltfSubnodeInspectionInfo | null {
    return inspectGltfSubnode(mesh, this.#deps.nodeMetaMap, this.#deps.idMap, (target) =>
      this.#deps.findParentContainer(target)
    );
  }

  getInitialGltfSubnodeTransform(node: object): TransformSnapshot | null {
    const initial = this.#initialGltfTransforms.get(node);
    return initial ? { ...initial } : null;
  }

  getGltfSubnodeOverrides(
    rootNode: object
  ): Record<string, GltfSubnodeOverride> | undefined {
    const subnodeMap = this.#gltfSubnodeMap.get(rootNode);
    if (!subnodeMap) return undefined;

    const overrides: Record<string, GltfSubnodeOverride> = {};
    let count = 0;
    for (const [nodePath, subnode] of subnodeMap.entries()) {
      const initial = this.#initialGltfTransforms.get(subnode);
      if (!initial) continue;
      const current = captureTransform(subnode as unknown as TransformSnapshot);
      const visible = this.#deps.nodeMeta.isVisible(subnode);
      const initialRenderState = this.#initialGltfRenderStates.get(subnode);
      const currentRenderState = this.getMeshRenderState(subnode) ?? undefined;
      const initialPbr = this.#initialGltfPbrStates.get(subnode);
      const currentPbr = this.getPBRMaterialState(subnode) ?? undefined;
      const diff = computeGltfSubnodeOverride(
        initial,
        current,
        visible,
        1e-5,
        initialRenderState,
        currentRenderState,
        initialPbr,
        currentPbr
      );
      if (diff) {
        overrides[nodePath] = diff;
        count += 1;
      }
    }
    return count > 0 ? cloneGltfSubnodeOverrides(overrides) : undefined;
  }

  applyGltfSubnodeOverrides(
    rootNode: object,
    overrides?: Record<string, GltfSubnodeOverride>
  ): void {
    if (!overrides) return;
    const subnodeMap = this.#gltfSubnodeMap.get(rootNode);
    if (!subnodeMap) return;

    const paths = Object.keys(overrides);
    for (let i = 0; i < paths.length; i += 1) {
      const nodePath = paths[i];
      const subnode = subnodeMap.get(nodePath);
      if (!subnode) continue;
      const ov = overrides[nodePath];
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
          this.getMeshRenderState(subnode) ?? cloneMeshRenderState(DEFAULT_MESH_RENDER_STATE);
        this.applyMeshRenderState(subnode, {
          ...baseRender,
          ...ov.meshRenderState,
        });
      }
      if (ov.pbr) {
        const basePbr = this.getPBRMaterialState(subnode);
        if (basePbr) {
          this.applyPBRMaterialState(subnode, {
            ...basePbr,
            ...ov.pbr,
          });
        }
      }
    }
  }

  applyGltfVariant(mesh: RedGPU.Display.Mesh, variant: string | null): boolean {
    const loader = this.#gltfLoaderMap.get(mesh);
    if (!loader) return false;
    loader.applyMaterialVariant(variant);
    return true;
  }

  playGltfAnimation(mesh: RedGPU.Display.Mesh, clipIndex: number | null): boolean {
    const loader = this.#gltfLoaderMap.get(mesh);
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

  syncLibraryAssetRefCounts(): boolean {
    const counts = new Map<string, number>();

    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.#deps.getUserSceneChildren(container);
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const meta = this.#deps.nodeMetaMap.get(node);
        if (meta?.modelAssetId) {
          counts.set(meta.modelAssetId, (counts.get(meta.modelAssetId) ?? 0) + 1);
        }
        if (meta?.sharedMaterialId) {
          counts.set(meta.sharedMaterialId, (counts.get(meta.sharedMaterialId) ?? 0) + 1);
        }
        if (meta?.pbrState) {
          for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
            const texId = meta.pbrState[PBR_TEXTURE_CHANNELS[c]];
            if (texId) {
              counts.set(texId, (counts.get(texId) ?? 0) + 1);
            }
          }
        }
        walk(node);
      }
    };

    if (this.#deps.getScene()) {
      walk();
    }
    const envAssetId = this.#deps.getEnvironmentAssetId();
    if (envAssetId) {
      counts.set(envAssetId, (counts.get(envAssetId) ?? 0) + 1);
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

  releaseMeshAssets(mesh: object): void {
    this.#deps.detachLightsForSubtree(mesh);
    this.#deps.syncWaterRegistration(mesh, false);
    const asMesh = mesh as RedGPU.Display.Mesh;
    this.#deps.releaseMeshShaderResources(asMesh);
    this.#gltfLoaderMap.delete(mesh);
    this.#gltfSubnodeMap.delete(mesh);
    this.#initialGltfTransforms.delete(mesh);
    this.#initialGltfRenderStates.delete(mesh);
    this.#initialGltfPbrStates.delete(mesh);
    this.#embeddedGltfTextures.delete(mesh);
    this.#gltfInternalSubmeshes.delete(mesh);
    if (asMesh.material instanceof RedGPU.Material.ShaderMaterial) {
      asMesh.material.destroy();
    }
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta) {
      if (meta.geometryAssetId) {
        this.#deps.assetRegistry.release(meta.geometryAssetId);
      }
      if (meta.materialAssetId) {
        this.#deps.assetRegistry.release(meta.materialAssetId);
      }
      this.#deps.nodeMetaMap.delete(mesh);
    }

    const container = mesh as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.releaseMeshAssets(container.children[i]);
      }
    }
  }

  resetOnUnmount(): void {
    this.abortActiveLoads();
    this.#textureCache.clear();
    this.#gltfLoaderMap = new WeakMap();
    this.#gltfSubnodeMap = new WeakMap();
    this.#initialGltfTransforms = new WeakMap();
    this.#initialGltfRenderStates = new WeakMap();
    this.#initialGltfPbrStates = new WeakMap();
    this.#embeddedGltfTextures = new WeakMap();
  }

  #createPrimitiveMesh(
    kind: PrimitiveKind,
    options?: CreateSceneNodeOptions
  ): { mesh: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return null;

    let geometry: RedGPU.Primitive.Box | RedGPU.Primitive.Sphere | RedGPU.Primitive.Plane;
    let defaultName = 'Box';
    let defaultColor = '#5b8def';

    if (kind === PRIMITIVE_KIND.SPHERE) {
      geometry = new RedGPU.Primitive.Sphere(ctx, 0.75, 24, 16);
      defaultName = 'Sphere';
      defaultColor = '#e03e52';
    } else if (kind === PRIMITIVE_KIND.PLANE) {
      geometry = new RedGPU.Primitive.Plane(ctx, 2, 2);
      defaultName = 'Plane';
      defaultColor = '#38bdf8';
    } else {
      geometry = new RedGPU.Primitive.Box(ctx, 1, 1, 1);
      defaultName = 'Box';
      defaultColor = '#5b8def';
    }

    const pbrState = options?.pbrState
      ? clonePBRMaterialSnapshot(options.pbrState)
      : createDefaultPBRMaterialSnapshot(options?.colorHex ?? defaultColor);
    const colorHex = pbrState.baseColorHex;
    const material = new RedGPU.Material.PBRMaterial(ctx);
    applyPBRStateToMaterial(
      material,
      pbrState,
      (assetId) =>
        this.#acquireCachedBitmapTexture(assetId) as RedGPU.Resource.BitmapTexture | null
    );

    const geometryAssetId = this.#deps.assetRegistry.register(ASSET_KIND.GEOMETRY, geometry, {
      name: `${defaultName}Geometry`,
      initialRefCount: 1,
      metadata: { primitiveKind: kind },
    });
    const materialAssetId = this.#deps.assetRegistry.register(ASSET_KIND.MATERIAL, material, {
      name: `${defaultName}Material`,
      initialRefCount: 1,
      metadata: { colorHex },
    });

    const resolvedMeshRenderState: MeshRenderStateSnapshot = {
      ...DEFAULT_MESH_RENDER_STATE,
      ...(options?.meshRenderState ?? {}),
    };
    const mesh = new RedGPU.Display.Mesh(ctx, geometry, material);
    mesh.name = options?.name ?? `${defaultName}_${this.#deps.idMap.size + 1}`;
    const id = this.#deps.idMap.register(mesh, options?.id);

    const metadata: EditorNodeMetadata = {
      nodeKind: kind,
      primitiveKind: kind,
      geometryAssetId,
      materialAssetId,
      ...(options?.sharedMaterialId ? { sharedMaterialId: options.sharedMaterialId } : {}),
      colorHex,
      pbrState,
      customShaderState: options?.customShaderState
        ? cloneCustomShaderSnapshot(options.customShaderState)
        : undefined,
      meshRenderState: cloneMeshRenderState(resolvedMeshRenderState),
    };
    this.#deps.nodeMetaMap.set(mesh, metadata);
    this.applyMeshRenderState(mesh, resolvedMeshRenderState);
    this.#attachClickPicking(mesh, id);
    const shadingMode = this.#deps.getShadingMode();
    if (shadingMode !== SHADING_MODE.LIT) {
      this.#deps.applyShadingToSubtree(mesh, shadingMode);
    }

    return { mesh, id, metadata };
  }

  #isPbrEditableMesh(mesh: RedGPU.Display.Mesh, meta?: EditorNodeMetadata): boolean {
    if (!meta) return false;
    if (isTextureTargetMetadata(meta)) return true;
    return isGltfSubnodeMetadata(meta) && mesh.material instanceof RedGPU.Material.PBRMaterial;
  }

  #indexAndBindGltfSubtree(
    rootNode: RedGPU.Display.Mesh,
    rootId: string,
    loader?: RedGPU.GLTFLoader
  ): void {
    this.#deps.bindPickingHandler(rootNode, rootNode, () => rootId);

    const indexed = assignGltfNodePaths(
      rootNode as unknown as { name?: string; children?: RedGPU.Display.Mesh[] }
    );
    const gltfData = (loader as unknown as { gltfData?: GltfJsonDataLike } | undefined)?.gltfData;
    const primitiveInfoMap = extractGltfSubnodePrimitiveInfo(
      gltfData,
      rootNode as unknown as GltfRuntimeNodeLike
    );
    const subnodeMap = new Map<string, RedGPU.Display.Mesh>();
    const wireShadowMap = this.#deps.getSavedWireCastShadowMap();

    for (let i = 0; i < indexed.length; i += 1) {
      const entry = indexed[i];
      const subnode = entry.node as unknown as RedGPU.Display.Mesh;
      this.#gltfInternalSubmeshes.add(subnode);

      const candidate = subnode as unknown as {
        isJoint?: boolean;
        geometry?: unknown;
      };
      const role: GltfSubnodeRole = candidate.isJoint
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
      this.#initialGltfTransforms.set(
        subnode,
        captureTransform(subnode as unknown as TransformSnapshot)
      );
      this.#initialGltfRenderStates.set(
        subnode,
        captureLiveMeshRenderState(subnode, this.#deps.nodeMetaMap.get(subnode), undefined, wireShadowMap)
      );
      if (subnode.material instanceof RedGPU.Material.PBRMaterial) {
        const mat = subnode.material;
        this.#initialGltfPbrStates.set(subnode, captureLivePBRMaterialState(mat));
        this.#embeddedGltfTextures.set(subnode, captureEmbeddedPbrTextures(mat));
      }
      subnodeMap.set(entry.nodePath, subnode);

      this.#deps.bindPickingHandler(subnode, rootNode, () =>
        this.#deps.isAltPointerDown() || this.#deps.isGltfRootOrSubnodeSelected(rootId)
          ? subnodeId
          : rootId
      );
    }

    this.#gltfSubnodeMap.set(rootNode, subnodeMap);
  }

  #attachClickPicking(mesh: RedGPU.Display.Mesh, id: string): void {
    this.#deps.bindPickingHandler(mesh, mesh, () => id);
  }

  #applyInitialFlags(node: object, options?: CreateSceneNodeOptions): void {
    const visible = options?.visible ?? true;
    const locked = options?.locked ?? false;
    const scaleLocked = options?.scaleLocked ?? false;
    this.#deps.nodeMeta.setVisible(node, visible);
    this.#deps.nodeMeta.setLocked(node, locked);
    this.#deps.nodeMeta.setScaleLocked(node, scaleLocked);
    this.#deps.syncNodeFlags(node);
  }

  #acquireCachedBitmapTexture(assetId: string | null): RedGPU.Resource.BitmapTexture | null {
    const ctx = this.#deps.getRedGPUContext();
    if (!assetId || !ctx) return null;
    const existing = this.#textureCache.get(assetId);
    if (existing) return existing;
    const resolved = this.#textureSourceResolver?.(assetId);
    if (!resolved) return null;

    const created = new RedGPU.Resource.BitmapTexture(
      ctx,
      {
        src: resolved.rawUrl,
        cacheKey: assetId,
        mimeType: resolved.mimeType,
      },
      {
        onLoad: (loadedTex) => {
          if (loadedTex) {
            this.#repackOrmForTexture(loadedTex);
          }
        },
      }
    );
    this.#textureCache.set(assetId, created);
    return created;
  }

  #repackOrmForTexture(loadedTex: RedGPU.Resource.BitmapTexture): void {
    if (!this.#deps.getScene()) return;
    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.#deps.getUserSceneChildren(container);
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        if (node.material instanceof RedGPU.Material.PBRMaterial) {
          if (
            node.material.metallicRoughnessTexture === loadedTex ||
            node.material.occlusionTexture === loadedTex
          ) {
            void node.material.setupPackORMTexture().catch(() => {});
          }
        }
        walk(node);
      }
    };
    walk();
  }
}
