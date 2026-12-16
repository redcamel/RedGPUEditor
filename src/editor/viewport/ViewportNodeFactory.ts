import * as RedGPU from 'redgpu';
import { createStandardPrimitiveGeometry } from '../../runtime/appliers/PrimitiveGeometryFactory';
import { ASSET_KIND, type AssetRegistry } from '../core/AssetRegistry';
import { asRedGPUMesh } from './redgpuInternalTypes';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import {
  MATERIAL_TYPE,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
  type EmbeddedPbrTextureLabels,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import {
  DEFAULT_MESH_RENDER_STATE,
  NODE_KIND,
  PRIMITIVE_KIND,
  cloneMeshRenderState,
  isPrimitiveNodeKind,
  type EditorNodeMetadata,
  type MeshRenderStateSnapshot,
  type NodeKind,
  type PrimitiveKind,
} from '../core/PrimitiveTypes';
import {
  cloneParticleEmitterSnapshot,
  type ParticleEmitterSnapshot,
} from '../core/ParticleTypes';
import {
  SHADING_MODE,
  cloneCameraSnapshot,
  createDefaultCameraSnapshot,
  type CameraSnapshot,
  type ShadingMode,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneCustomShaderSnapshot,
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  cloneTextField3DSnapshot,
  type CustomShaderSnapshot,
  type GltfInspectionInfo,
  type GltfSubnodeInspectionInfo,
  type GltfSubnodeOverride,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
  type TextField3DSnapshot,
} from '../core/RuntimeSimulationTypes';
import type { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { LightBinding } from './ViewportEnvSimBridge';
import {
  ViewportGltfManager,
  type InstantiateGltfParams,
} from './ViewportGltfManager';
import {
  applyMaterialStateToRedGPUMaterial,
  buildEmbeddedPbrTextureLabels,
  createRedGPUMaterialForType,
} from './material/ViewportMaterialBridge';
import { ViewportMaterialRuntime } from './material/ViewportMaterialRuntime';
import { ViewportBillboardNodeHelper } from './ViewportBillboardNodeHelper';
import {
  GIZMO_ICON_KIND,
  ViewportGizmoIconManager,
  type GizmoIconKind,
} from './visualizers/ViewportGizmoIconManager';
import {
  ViewportParticleNodeHelper,
  type ParticlePlaybackAction,
} from './ViewportParticleNodeHelper';
import { ViewportTextureCache } from './material/ViewportTextureCache';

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
  spriteState?: Sprite3DSnapshot;
  spriteSheetState?: SpriteSheet3DSnapshot;
  textFieldState?: TextField3DSnapshot;
  particleState?: ParticleEmitterSnapshot;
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
  getShadingMode: () => ShadingMode;
  getSavedWireCastShadowMap: () => WeakMap<object, boolean>;
  getEnvironmentAssetId: () => string | null;
  getUserSceneChildren: (container?: { children: RedGPU.Display.Mesh[] }) => RedGPU.Display.Mesh[];
  onSpriteSheetPlaybackChanged?: (nodeId: string) => void;
  findParentContainer: (target: object) => SceneContainerLike<RedGPU.Display.Mesh> | null;
  applyShadingToSubtree: (root: object, mode: ShadingMode) => void;
  registerLightBinding: (mesh: RedGPU.Display.Mesh, binding: LightBinding) => void;
  applyLightBindingState: (
    mesh: RedGPU.Display.Mesh,
    binding: LightBinding,
    state: LightSnapshot
  ) => void;
  detachLightsForSubtree: (node: object) => void;
  setMeshShaderActive: (mesh: RedGPU.Display.Mesh, active: boolean) => void;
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
  #textureCache: ViewportTextureCache;
  #gltf: ViewportGltfManager;
  #billboard: ViewportBillboardNodeHelper;
  #gizmoIcons: ViewportGizmoIconManager;
  #particle: ViewportParticleNodeHelper;
  #materialRuntime: ViewportMaterialRuntime;

  constructor(deps: ViewportNodeFactoryDeps) {
    this.#deps = deps;
    this.#textureCache = new ViewportTextureCache({
      getRedGPUContext: deps.getRedGPUContext,
      getScene: deps.getScene,
      getUserSceneChildren: deps.getUserSceneChildren,
    });
    this.#billboard = new ViewportBillboardNodeHelper({
      idMap: deps.idMap,
      assetRegistry: deps.assetRegistry,
      nodeMetaMap: deps.nodeMetaMap,
      textureCache: this.#textureCache,
      getRedGPUContext: deps.getRedGPUContext,
      getShadingMode: deps.getShadingMode,
      applyShadingToSubtree: deps.applyShadingToSubtree,
      attachClickPicking: (mesh, id) => this.#attachClickPicking(mesh, id),
      applyInitialFlags: (node, options) => this.#applyInitialFlags(node, options),
      onSpriteSheetPlaybackChanged: deps.onSpriteSheetPlaybackChanged,
    });
    this.#gizmoIcons = new ViewportGizmoIconManager();
    this.#particle = new ViewportParticleNodeHelper({
      idMap: deps.idMap,
      nodeMetaMap: deps.nodeMetaMap,
      textureCache: this.#textureCache,
      gizmoIcons: this.#gizmoIcons,
      getRedGPUContext: deps.getRedGPUContext,
      attachClickPicking: (mesh, id, lockTarget) =>
        this.#deps.bindPickingHandler(mesh, lockTarget ?? mesh, () => id),
      applyInitialFlags: (node, options) => this.#applyInitialFlags(node, options),
    });
    this.#gltf = new ViewportGltfManager({
      idMap: deps.idMap,
      nodeMeta: deps.nodeMeta,
      nodeMetaMap: deps.nodeMetaMap,
      getRedGPUContext: deps.getRedGPUContext,
      getScene: deps.getScene,
      getShadingMode: deps.getShadingMode,
      getSavedWireCastShadowMap: deps.getSavedWireCastShadowMap,
      findParentContainer: deps.findParentContainer,
      applyShadingToSubtree: deps.applyShadingToSubtree,
      applyInitialFlags: (node, flags) => this.#applyInitialFlags(node, flags),
      getMeshRenderState: (mesh) => this.getMeshRenderState(mesh),
      applyMeshRenderState: (mesh, state) => this.applyMeshRenderState(mesh, state),
      getPBRMaterialState: (mesh) => this.getPBRMaterialState(mesh),
      applyPBRMaterialState: (mesh, state) => this.applyPBRMaterialState(mesh, state),
      getSharedMaterialId: (mesh) => this.getSharedMaterialId(mesh),
      getSharedMaterialPbrState: (sharedMaterialId) => {
        const entry = this.#deps.assetRegistry.get<PBRMaterialSnapshot>(sharedMaterialId);
        if (!entry || entry.kind !== ASSET_KIND.MATERIAL || entry.metadata?.shared !== true) {
          return null;
        }
        return clonePBRMaterialSnapshot(entry.resource);
      },
      setSharedMaterialBinding: (mesh, sharedMaterialId, pbrState) =>
        this.setSharedMaterialBinding(mesh, sharedMaterialId, pbrState),
      syncLibraryAssetRefCounts: () => this.syncLibraryAssetRefCounts(),
      bindPickingHandler: deps.bindPickingHandler,
      isAltPointerDown: deps.isAltPointerDown,
      isGltfRootOrSubnodeSelected: deps.isGltfRootOrSubnodeSelected,
    });
    this.#materialRuntime = new ViewportMaterialRuntime({
      idMap: deps.idMap,
      assetRegistry: deps.assetRegistry,
      nodeMetaMap: deps.nodeMetaMap,
      textureCache: this.#textureCache,
      getRedGPUContext: deps.getRedGPUContext,
      getScene: deps.getScene,
      getShadingMode: deps.getShadingMode,
      getSavedWireCastShadowMap: deps.getSavedWireCastShadowMap,
      getUserSceneChildren: deps.getUserSceneChildren,
      getEnvironmentAssetId: deps.getEnvironmentAssetId,
      setMeshShaderActive: deps.setMeshShaderActive,
      isGltfOriginalMaterial: (material) => this.#gltf.isOriginalMaterial(material),
      getGltfEmbeddedTextures: (node) => this.#gltf.getEmbeddedTextures(node),
      getGltfSubnodeMap: (rootNode) => this.#gltf.getSubnodeMap(rootNode),
    });
  }

  isGltfInternalSubmesh(node: object): boolean {
    return this.#gltf.isInternalSubmesh(node);
  }

  get textureCache(): ViewportTextureCache {
    return this.#textureCache;
  }

  setTextureSourceResolver(
    resolver: (assetId: string) => { rawUrl: string; mimeType: string } | null
  ): void {
    this.#textureCache.setSourceResolver(resolver);
  }

  evictTextureCache(assetIds: string[]): void {
    this.#textureCache.evict(assetIds);
  }

  acquireBitmapTexture(assetId: string | null): RedGPU.Resource.BitmapTexture | null {
    return this.#textureCache.acquire(assetId);
  }

  abortActiveLoads(): void {
    this.#gltf.abortActiveLoads();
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
      const groupAsMesh = asRedGPUMesh(group);
      const id = this.#deps.idMap.register(group, options?.id);
      const metadata: EditorNodeMetadata = { nodeKind: NODE_KIND.GROUP };
      this.#deps.nodeMetaMap.set(group, metadata);
      this.#applyInitialFlags(group, options);
      return { node: groupAsMesh, id, metadata };
    }

    if (isPrimitiveNodeKind(kind)) {
      const primitive = this.#createPrimitiveMesh(kind, options);
      if (!primitive) return null;
      this.#applyInitialFlags(primitive.mesh, options);
      return { node: primitive.mesh, id: primitive.id, metadata: primitive.metadata };
    }

    if (kind === NODE_KIND.SPRITE_3D) {
      return this.#billboard.createSprite3DNode(ctx, options);
    }

    if (kind === NODE_KIND.SPRITE_SHEET_3D) {
      return this.#billboard.createSpriteSheet3DNode(ctx, options);
    }

    if (kind === NODE_KIND.TEXT_FIELD_3D) {
      return this.#billboard.createTextField3DNode(ctx, options);
    }

    if (kind === NODE_KIND.PARTICLE_EMITTER) {
      return this.#particle.createParticleEmitterNode(ctx, options);
    }

    return this.#createLightOrCameraProxyNode(ctx, scene, kind, options);
  }

  #createLightOrCameraProxyNode(
    ctx: RedGPU.Context.RedGPUContext,
    scene: RedGPU.Display.Scene,
    kind: NodeKind,
    options?: CreateSceneNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } {
    let defaultName = 'Node';
    let defaultColor = '#ffffff';
    let gizmoIconKind: GizmoIconKind = GIZMO_ICON_KIND.CAMERA;

    if (kind === NODE_KIND.POINT_LIGHT) {
      defaultName = 'PointLight';
      defaultColor = '#facc15';
      gizmoIconKind = GIZMO_ICON_KIND.POINT_LIGHT;
    } else if (kind === NODE_KIND.SPOT_LIGHT) {
      defaultName = 'SpotLight';
      defaultColor = '#fb923c';
      gizmoIconKind = GIZMO_ICON_KIND.SPOT_LIGHT;
    } else if (kind === NODE_KIND.DIRECTIONAL_LIGHT) {
      defaultName = 'DirectionalLight';
      defaultColor = '#fde68a';
      gizmoIconKind = GIZMO_ICON_KIND.DIRECTIONAL_LIGHT;
    } else {
      defaultName = 'Camera';
      defaultColor = '#5b8af0';
      gizmoIconKind = GIZMO_ICON_KIND.CAMERA;
    }

    const colorHex = options?.colorHex ?? defaultColor;
    const mesh = new RedGPU.Display.Mesh(ctx);
    mesh.name = options?.name ?? `${defaultName}_${this.#deps.idMap.size + 1}`;
    const id = this.#deps.idMap.register(mesh, options?.id);

    const metadata: EditorNodeMetadata = {
      nodeKind: kind,
      colorHex,
    };
    this.#deps.nodeMetaMap.set(mesh, metadata);
    this.#gizmoIcons.attachIcon(ctx, mesh, id, gizmoIconKind, (iconMesh, iconId, lockTarget) =>
      this.#deps.bindPickingHandler(iconMesh, lockTarget ?? iconMesh, () => iconId)
    );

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
      mesh.y = 4;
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
      spriteState: meta?.spriteState ? cloneSprite3DSnapshot(meta.spriteState) : undefined,
      spriteSheetState: meta?.spriteSheetState
        ? cloneSpriteSheet3DSnapshot(meta.spriteSheetState)
        : undefined,
      textFieldState: meta?.textFieldState
        ? cloneTextField3DSnapshot(meta.textFieldState)
        : undefined,
      particleState: meta?.particleState
        ? cloneParticleEmitterSnapshot(meta.particleState)
        : undefined,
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

  async instantiateGltfAsset(
    params: InstantiateGltfParams
  ): Promise<{ node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null> {
    return this.#gltf.instantiateAsset(params);
  }

  getPBRMaterialState(mesh: RedGPU.Display.Mesh): PBRMaterialSnapshot | null {
    return this.#materialRuntime.getPBRMaterialState(mesh);
  }

  applyPBRMaterialState(mesh: RedGPU.Display.Mesh, nextState: PBRMaterialSnapshot): boolean {
    return this.#materialRuntime.applyPBRMaterialState(mesh, nextState);
  }

  getSharedMaterialId(mesh: RedGPU.Display.Mesh): string | null {
    return this.#materialRuntime.getSharedMaterialId(mesh);
  }

  setSharedMaterialBinding(
    mesh: RedGPU.Display.Mesh,
    sharedMaterialId: string | null,
    pbrState: PBRMaterialSnapshot
  ): boolean {
    return this.#materialRuntime.setSharedMaterialBinding(mesh, sharedMaterialId, pbrState);
  }

  syncSharedMaterialToScene(
    sharedMaterialId: string,
    nextPbrState: PBRMaterialSnapshot
  ): string[] {
    return this.#materialRuntime.syncSharedMaterialToScene(sharedMaterialId, nextPbrState);
  }

  isMeshRenderTarget(mesh: RedGPU.Display.Mesh): boolean {
    return this.#materialRuntime.isMeshRenderTarget(mesh);
  }

  hasMeshMaterial(mesh: RedGPU.Display.Mesh): boolean {
    return this.#materialRuntime.hasMeshMaterial(mesh);
  }

  getMeshRenderState(mesh: RedGPU.Display.Mesh): MeshRenderStateSnapshot | null {
    return this.#materialRuntime.getMeshRenderState(mesh);
  }

  applyMeshRenderState(mesh: RedGPU.Display.Mesh, state: MeshRenderStateSnapshot): boolean {
    return this.#materialRuntime.applyMeshRenderState(mesh, state);
  }

  getGltfInspection(mesh: RedGPU.Display.Mesh): GltfInspectionInfo | null {
    return this.#gltf.getInspection(mesh);
  }

  getGltfSubnodeInspection(mesh: RedGPU.Display.Mesh): GltfSubnodeInspectionInfo | null {
    return this.#gltf.getSubnodeInspection(mesh);
  }

  getEmbeddedPbrTextureLabels(mesh: RedGPU.Display.Mesh): EmbeddedPbrTextureLabels {
    return buildEmbeddedPbrTextureLabels(this.#gltf.getEmbeddedTextures(mesh));
  }

  getInitialGltfSubnodeTransform(node: object): TransformSnapshot | null {
    return this.#gltf.getInitialSubnodeTransform(node);
  }

  getGltfSubnodeOverrides(
    rootNode: object
  ): Record<string, GltfSubnodeOverride> | undefined {
    return this.#gltf.getSubnodeOverrides(rootNode);
  }

  applyGltfVariant(mesh: RedGPU.Display.Mesh, variant: string | null): boolean {
    return this.#gltf.applyVariant(mesh, variant);
  }

  playGltfAnimation(mesh: RedGPU.Display.Mesh, clipIndex: number | null): boolean {
    return this.#gltf.playAnimation(mesh, clipIndex);
  }

  getSprite3DState(mesh: RedGPU.Display.Mesh): Sprite3DSnapshot | null {
    return this.#billboard.getSprite3DState(mesh);
  }

  applySprite3DState(mesh: RedGPU.Display.Mesh, nextState: Sprite3DSnapshot): boolean {
    return this.#billboard.applySprite3DState(mesh, nextState);
  }

  getSpriteSheet3DState(mesh: RedGPU.Display.Mesh): SpriteSheet3DSnapshot | null {
    return this.#billboard.getSpriteSheet3DState(mesh);
  }

  applySpriteSheet3DState(
    mesh: RedGPU.Display.Mesh,
    nextState: SpriteSheet3DSnapshot
  ): boolean {
    return this.#billboard.applySpriteSheet3DState(mesh, nextState);
  }

  controlSpriteSheetPlayback(
    mesh: RedGPU.Display.Mesh,
    action: 'play' | 'pause' | 'stop'
  ): boolean {
    return this.#billboard.controlSpriteSheetPlayback(mesh, action);
  }

  getSpriteSheetPlaybackState(mesh: RedGPU.Display.Mesh): 'play' | 'pause' | 'stop' | null {
    return this.#billboard.getSpriteSheetPlaybackState(mesh);
  }

  getTextField3DState(mesh: RedGPU.Display.Mesh): TextField3DSnapshot | null {
    return this.#billboard.getTextField3DState(mesh);
  }

  applyTextField3DState(mesh: RedGPU.Display.Mesh, nextState: TextField3DSnapshot): boolean {
    return this.#billboard.applyTextField3DState(mesh, nextState);
  }

  getTextField3DPixelSize(mesh: RedGPU.Display.Mesh): number | null {
    return this.#billboard.getTextField3DPixelSize(mesh);
  }

  getParticleEmitterState(mesh: RedGPU.Display.Mesh): ParticleEmitterSnapshot | null {
    return this.#particle.getParticleEmitterState(mesh);
  }

  applyParticleEmitterState(
    mesh: RedGPU.Display.Mesh,
    nextState: ParticleEmitterSnapshot
  ): boolean {
    return this.#particle.applyParticleEmitterState(mesh, nextState);
  }

  controlParticlePlayback(
    mesh: RedGPU.Display.Mesh,
    action: ParticlePlaybackAction
  ): boolean {
    return this.#particle.controlParticlePlayback(mesh, action);
  }

  burstParticleEmitter(mesh: RedGPU.Display.Mesh, count: number): boolean {
    return this.#particle.burstParticleEmitter(mesh, count);
  }

  getParticlePlaybackState(mesh: RedGPU.Display.Mesh): boolean | null {
    return this.#particle.getParticlePlaybackState(mesh);
  }

  syncGizmoIconVisibility(selectedMeshes: Set<object>): void {
    this.#gizmoIcons.syncVisibility(selectedMeshes);
  }

  syncGizmoIconScales(
    camX: number,
    camY: number,
    camZ: number,
    fovDeg: number,
    viewportHeightPx: number
  ): void {
    this.#gizmoIcons.syncScales(camX, camY, camZ, fovDeg, viewportHeightPx);
  }

  findAssetReferenceNodeIds(assetId: string, extra2DRoots?: object[]): string[] {
    return this.#materialRuntime.findAssetReferenceNodeIds(assetId, extra2DRoots);
  }

  syncLibraryAssetRefCounts(extra2DRoots?: object[]): boolean {
    return this.#materialRuntime.syncLibraryAssetRefCounts(extra2DRoots);
  }

  releaseMeshAssets(mesh: object): void {
    this.#deps.detachLightsForSubtree(mesh);
    const asMesh = mesh as RedGPU.Display.Mesh;
    this.#deps.releaseMeshShaderResources(asMesh);
    this.#gltf.releaseNode(mesh);
    if (asMesh.material instanceof RedGPU.Material.ShaderMaterial) {
      asMesh.material.destroy();
    }
    this.#billboard.disposeIfTextField(mesh);
    this.#gizmoIcons.detachIcon(mesh);
    this.#particle.disposeIfParticleEmitter(mesh);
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

  syncSpriteSheetPlaybackStates(): void {
    this.#billboard.syncSpriteSheetPlaybackStates();
  }

  resetOnUnmount(): void {
    this.#gltf.resetOnUnmount();
    this.#billboard.resetOnUnmount();
    this.#textureCache.resetOnUnmount();
    this.#gizmoIcons.clear();
  }

  #createPrimitiveMesh(
    kind: PrimitiveKind,
    options?: CreateSceneNodeOptions
  ): { mesh: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return null;

    const geometry = createStandardPrimitiveGeometry(ctx, kind);
    let defaultName = 'Box';
    let defaultColor = '#5b8def';

    if (kind === PRIMITIVE_KIND.SPHERE) {
      defaultName = 'Sphere';
      defaultColor = '#e03e52';
    } else if (kind === PRIMITIVE_KIND.PLANE) {
      defaultName = 'Plane';
      defaultColor = '#5b8af0';
    } else if (kind === PRIMITIVE_KIND.GROUND) {
      defaultName = 'Ground';
      defaultColor = '#c8cfd8';
    } else if (kind === PRIMITIVE_KIND.CYLINDER) {
      defaultName = 'Cylinder';
      defaultColor = '#46a789';
    } else if (kind === PRIMITIVE_KIND.CONE) {
      defaultName = 'Cone';
      defaultColor = '#e09145';
    } else if (kind === PRIMITIVE_KIND.CAPSULE) {
      defaultName = 'Capsule';
      defaultColor = '#8b6de0';
    } else if (kind === PRIMITIVE_KIND.TORUS) {
      defaultName = 'Torus';
      defaultColor = '#d96b98';
    } else if (kind === PRIMITIVE_KIND.ROUNDED_BOX) {
      defaultName = 'RoundedBox';
      defaultColor = '#6196e6';
    } else {
      defaultName = 'Box';
      defaultColor = '#5b8def';
    }

    const pbrState = options?.pbrState
      ? clonePBRMaterialSnapshot(options.pbrState)
      : createDefaultPBRMaterialSnapshot(options?.colorHex ?? defaultColor);
    const colorHex = pbrState.baseColorHex;
    const material = createRedGPUMaterialForType(
      ctx,
      pbrState.materialType,
      colorHex,
      pbrState.customShader,
      (assetId) => this.#textureCache.acquire(assetId)
    );
    applyMaterialStateToRedGPUMaterial(material, pbrState, (assetId) =>
      this.#textureCache.acquire(assetId)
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
    if (pbrState.materialType === MATERIAL_TYPE.SHADER) {
      this.#deps.setMeshShaderActive(mesh, true);
    }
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
}
