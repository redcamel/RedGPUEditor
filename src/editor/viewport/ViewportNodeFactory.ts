import * as RedGPU from 'redgpu';
import { ASSET_KIND, type AssetRegistry } from '../core/AssetRegistry';
import { asNamedChildrenHost, asRedGPUMesh, getNodeMaterialRaw } from './redgpuInternalTypes';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import {
  PBR_TEXTURE_CHANNELS,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
  isExternalTextureAssetId,
  type EmbeddedPbrTextureLabels,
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
  type MeshRenderStateSnapshot,
  type NodeKind,
  type PrimitiveKind,
} from '../core/PrimitiveTypes';
import {
  SHADING_MODE,
  cloneCameraSnapshot,
  createDefaultCameraSnapshot,
  type CameraSnapshot,
  type ShadingMode,
} from '../core/RenderDiagnosticsTypes';
import {
  cloneCustomShaderSnapshot,
  cloneLakeSnapshot,
  cloneSprite3DSnapshot,
  cloneSpriteSheet3DSnapshot,
  cloneTextField3DSnapshot,
  createDefaultLakeSnapshot,
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  createDefaultTextField3DSnapshot,
  encodeTextFieldHtml,
  resolveTextFieldBackgroundCss,
  type CustomShaderSnapshot,
  type GltfInspectionInfo,
  type GltfSubnodeInspectionInfo,
  type GltfSubnodeOverride,
  type LakeSnapshot,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
  type TextField3DSnapshot,
} from '../core/RuntimeSimulationTypes';
import type { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { ConsoleLogStore } from '../diagnostics/ConsoleLogStore';
import type { LightBinding } from './ViewportEnvSimBridge';
import {
  ViewportGltfManager,
  type InstantiateGltfParams,
} from './ViewportGltfManager';
import {
  DEFAULT_SPRITE_SHEET_TEXTURE_URL,
  applyMaterialStateToRedGPUMaterial,
  applyRenderStateToSingleMesh,
  buildEmbeddedPbrTextureLabels,
  captureLiveMeshRenderState,
  captureLivePBRMaterialState,
  createRedGPUMaterialForType,
  getDefaultBitmapTexture,
  isMatchingRedGPUMaterialType,
  normalizeCullMode,
  type EditableRedGPUMaterial,
} from './ViewportMaterialBridge';
import { ViewportTextureCache } from './ViewportTextureCache';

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
  lakeState?: LakeSnapshot;
  spriteState?: Sprite3DSnapshot;
  spriteSheetState?: SpriteSheet3DSnapshot;
  textFieldState?: TextField3DSnapshot;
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
  #textureCache: ViewportTextureCache;
  #gltf: ViewportGltfManager;
  #destroyedTextFields: WeakSet<object> = new WeakSet();

  constructor(deps: ViewportNodeFactoryDeps) {
    this.#deps = deps;
    this.#textureCache = new ViewportTextureCache({
      getRedGPUContext: deps.getRedGPUContext,
      getScene: deps.getScene,
      getUserSceneChildren: deps.getUserSceneChildren,
    });
    this.#gltf = new ViewportGltfManager({
      idMap: deps.idMap,
      nodeMeta: deps.nodeMeta,
      nodeMetaMap: deps.nodeMetaMap,
      getRedGPUContext: deps.getRedGPUContext,
      getScene: deps.getScene,
      getConsoleStore: deps.getConsoleStore,
      getShadingMode: deps.getShadingMode,
      getSavedWireCastShadowMap: deps.getSavedWireCastShadowMap,
      findParentContainer: deps.findParentContainer,
      applyShadingToSubtree: deps.applyShadingToSubtree,
      applyInitialFlags: (node, flags) => this.#applyInitialFlags(node, flags),
      getMeshRenderState: (mesh) => this.getMeshRenderState(mesh),
      applyMeshRenderState: (mesh, state) => this.applyMeshRenderState(mesh, state),
      getPBRMaterialState: (mesh) => this.getPBRMaterialState(mesh),
      applyPBRMaterialState: (mesh, state) => this.applyPBRMaterialState(mesh, state),
      bindPickingHandler: deps.bindPickingHandler,
      isAltPointerDown: deps.isAltPointerDown,
      isGltfRootOrSubnodeSelected: deps.isGltfRootOrSubnodeSelected,
    });
  }

  isGltfInternalSubmesh(node: object): boolean {
    return this.#gltf.isInternalSubmesh(node);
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

    if (kind === NODE_KIND.BOX || kind === NODE_KIND.SPHERE || kind === NODE_KIND.PLANE) {
      const primitive = this.#createPrimitiveMesh(kind, options);
      if (!primitive) return null;
      this.#applyInitialFlags(primitive.mesh, options);
      return { node: primitive.mesh, id: primitive.id, metadata: primitive.metadata };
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

    if (kind === NODE_KIND.SPRITE_3D) {
      const spriteState = options?.spriteState
        ? cloneSprite3DSnapshot(options.spriteState)
        : createDefaultSprite3DSnapshot();
      const texture =
        this.#textureCache.acquire(spriteState.textureAssetId) ?? getDefaultBitmapTexture(ctx);
      const material = new RedGPU.Material.BitmapMaterial(ctx, texture);
      const materialAssetId = this.#deps.assetRegistry.register(ASSET_KIND.MATERIAL, material, {
        name: 'Sprite3DMaterial',
        initialRefCount: 1,
        metadata: { nodeKind: kind },
      });
      const sprite = new RedGPU.Display.Sprite3D(ctx, material);
      sprite.name = options?.name ?? `Sprite3D_${this.#deps.idMap.size + 1}`;
      sprite.useBillboard = spriteState.useBillboard;
      sprite.usePixelSize = spriteState.usePixelSize;
      sprite.worldSize = spriteState.worldSize;
      sprite.pixelSize = spriteState.pixelSize;
      const id = this.#deps.idMap.register(sprite, options?.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.SPRITE_3D,
        materialAssetId,
        spriteState,
      };
      this.#deps.nodeMetaMap.set(sprite, metadata);
      this.#attachClickPicking(sprite, id);
      const shadingMode = this.#deps.getShadingMode();
      if (shadingMode !== SHADING_MODE.LIT) {
        this.#deps.applyShadingToSubtree(sprite, shadingMode);
      }
      this.#applyInitialFlags(sprite, options);
      return { node: sprite, id, metadata };
    }

    if (kind === NODE_KIND.SPRITE_SHEET_3D) {
      const spriteSheetState = options?.spriteSheetState
        ? cloneSpriteSheet3DSnapshot(options.spriteSheetState)
        : createDefaultSpriteSheet3DSnapshot();
      const resolvedUrl =
        this.#textureCache.resolveSourceUrl(spriteSheetState.textureAssetId) ??
        DEFAULT_SPRITE_SHEET_TEXTURE_URL;
      const info = new RedGPU.Display.SpriteSheetInfo(
        ctx,
        resolvedUrl,
        spriteSheetState.segmentW,
        spriteSheetState.segmentH,
        spriteSheetState.totalFrame,
        spriteSheetState.startIndex,
        spriteSheetState.loop,
        spriteSheetState.frameRate
      );
      const sheet = new RedGPU.Display.SpriteSheet3D(ctx, info);
      sheet.name = options?.name ?? `SpriteSheet3D_${this.#deps.idMap.size + 1}`;
      // ASpriteSheet setter resets loop to true internally; reapply configured playback props.
      sheet.loop = spriteSheetState.loop;
      sheet.frameRate = spriteSheetState.frameRate;
      sheet.useBillboard = spriteSheetState.useBillboard;
      sheet.usePixelSize = spriteSheetState.usePixelSize;
      sheet.worldSize = spriteSheetState.worldSize;
      sheet.pixelSize = spriteSheetState.pixelSize;
      const id = this.#deps.idMap.register(sheet, options?.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.SPRITE_SHEET_3D,
        spriteSheetState,
      };
      this.#deps.nodeMetaMap.set(sheet, metadata);
      this.#attachClickPicking(sheet, id);
      const shadingMode = this.#deps.getShadingMode();
      if (shadingMode !== SHADING_MODE.LIT) {
        this.#deps.applyShadingToSubtree(sheet, shadingMode);
      }
      this.#applyInitialFlags(sheet, options);
      return { node: sheet, id, metadata };
    }

    if (kind === NODE_KIND.TEXT_FIELD_3D) {
      const textFieldState = options?.textFieldState
        ? cloneTextField3DSnapshot(options.textFieldState)
        : createDefaultTextField3DSnapshot();
      const textField = new RedGPU.Display.TextField3D(
        ctx,
        encodeTextFieldHtml(textFieldState.text)
      );
      textField.name = options?.name ?? `TextField3D_${this.#deps.idMap.size + 1}`;
      this.#applyTextFieldProps(textField, textFieldState, null, true);
      const id = this.#deps.idMap.register(textField, options?.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.TEXT_FIELD_3D,
        textFieldState,
      };
      this.#deps.nodeMetaMap.set(textField, metadata);
      this.#attachClickPicking(textField, id);
      const shadingMode = this.#deps.getShadingMode();
      if (shadingMode !== SHADING_MODE.LIT) {
        this.#deps.applyShadingToSubtree(textField, shadingMode);
      }
      this.#applyInitialFlags(textField, options);
      return { node: textField, id, metadata };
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
      defaultColor = '#5b8af0';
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
      lakeState: meta?.lakeState ? cloneLakeSnapshot(meta.lakeState) : undefined,
      spriteState: meta?.spriteState ? cloneSprite3DSnapshot(meta.spriteState) : undefined,
      spriteSheetState: meta?.spriteSheetState
        ? cloneSpriteSheet3DSnapshot(meta.spriteSheetState)
        : undefined,
      textFieldState: meta?.textFieldState
        ? cloneTextField3DSnapshot(meta.textFieldState)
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

    const prevPbr = meta.pbrState ?? null;
    const normalized = Object.isFrozen(nextState)
      ? nextState
      : Object.freeze(clonePBRMaterialSnapshot(nextState));
    let material: EditableRedGPUMaterial;
    let replacedMaterial = false;
    if (isMatchingRedGPUMaterialType(mesh.material, normalized.materialType)) {
      material = mesh.material;
    } else {
      const prevMaterial = getNodeMaterialRaw(mesh);
      material = createRedGPUMaterialForType(ctx, normalized.materialType, normalized.baseColorHex);
      mesh.material = material;
      replacedMaterial = true;
      if (
        prevMaterial &&
        prevMaterial !== (material as unknown) &&
        !this.#deps.assetRegistry.getIdByResource(prevMaterial)
      ) {
        prevMaterial.destroy?.();
      }
    }

    const embeddedFallback = this.#gltf.getEmbeddedTextures(mesh);
    applyMaterialStateToRedGPUMaterial(
      material,
      normalized,
      (assetId) => this.#textureCache.acquire(assetId),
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
      const subnodes = this.#gltf.getSubnodeMap(mesh);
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
      this.#gltf.getSubnodeMap(mesh),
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
      const subnodes = this.#gltf.getSubnodeMap(mesh);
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
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.SPRITE_3D) return null;
    if (meta.spriteState) {
      return cloneSprite3DSnapshot(meta.spriteState);
    }
    return createDefaultSprite3DSnapshot();
  }

  applySprite3DState(mesh: RedGPU.Display.Mesh, nextState: Sprite3DSnapshot): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!ctx || meta?.nodeKind !== NODE_KIND.SPRITE_3D) return false;
    if (!(mesh instanceof RedGPU.Display.Sprite3D)) return false;

    const prev = meta.spriteState ?? null;
    const normalized = cloneSprite3DSnapshot(nextState);
    mesh.useBillboard = normalized.useBillboard;
    mesh.usePixelSize = normalized.usePixelSize;
    mesh.worldSize = normalized.worldSize;
    mesh.pixelSize = normalized.pixelSize;

    const textureChanged = !prev || prev.textureAssetId !== normalized.textureAssetId;
    if (textureChanged && mesh.material instanceof RedGPU.Material.BitmapMaterial) {
      mesh.material.diffuseTexture =
        this.#textureCache.acquire(normalized.textureAssetId) ?? getDefaultBitmapTexture(ctx);
    }

    meta.spriteState = normalized;
    return true;
  }

  getSpriteSheet3DState(mesh: RedGPU.Display.Mesh): SpriteSheet3DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.SPRITE_SHEET_3D) return null;
    if (meta.spriteSheetState) {
      return cloneSpriteSheet3DSnapshot(meta.spriteSheetState);
    }
    return createDefaultSpriteSheet3DSnapshot();
  }

  applySpriteSheet3DState(
    mesh: RedGPU.Display.Mesh,
    nextState: SpriteSheet3DSnapshot
  ): boolean {
    const ctx = this.#deps.getRedGPUContext();
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!ctx || meta?.nodeKind !== NODE_KIND.SPRITE_SHEET_3D) return false;
    if (!(mesh instanceof RedGPU.Display.SpriteSheet3D)) return false;

    const prev = meta.spriteSheetState ?? null;
    const normalized = cloneSpriteSheet3DSnapshot(nextState);

    const textureChanged = !prev || prev.textureAssetId !== normalized.textureAssetId;
    const gridChanged =
      !prev ||
      prev.segmentW !== normalized.segmentW ||
      prev.segmentH !== normalized.segmentH ||
      prev.totalFrame !== normalized.totalFrame ||
      prev.startIndex !== normalized.startIndex;

    if (textureChanged || gridChanged) {
      const resolvedUrl =
        this.#textureCache.resolveSourceUrl(normalized.textureAssetId) ??
        DEFAULT_SPRITE_SHEET_TEXTURE_URL;
      const nextInfo = new RedGPU.Display.SpriteSheetInfo(
        ctx,
        resolvedUrl,
        normalized.segmentW,
        normalized.segmentH,
        normalized.totalFrame,
        normalized.startIndex,
        normalized.loop,
        normalized.frameRate
      );
      mesh.spriteSheetInfo = nextInfo;
    }

    mesh.loop = normalized.loop;
    mesh.frameRate = normalized.frameRate;
    mesh.useBillboard = normalized.useBillboard;
    mesh.usePixelSize = normalized.usePixelSize;
    mesh.worldSize = normalized.worldSize;
    mesh.pixelSize = normalized.pixelSize;

    meta.spriteSheetState = normalized;
    return true;
  }

  controlSpriteSheetPlayback(
    mesh: RedGPU.Display.Mesh,
    action: 'play' | 'pause' | 'stop'
  ): boolean {
    if (!(mesh instanceof RedGPU.Display.SpriteSheet3D)) return false;
    if (action === 'play') {
      mesh.play();
    } else if (action === 'pause') {
      mesh.pause();
    } else {
      mesh.stop();
    }
    return true;
  }

  getSpriteSheetPlaybackState(mesh: RedGPU.Display.Mesh): 'play' | 'pause' | 'stop' | null {
    if (!(mesh instanceof RedGPU.Display.SpriteSheet3D)) return null;
    const state = mesh.state;
    if (state === 'play' || state === 'pause' || state === 'stop') {
      return state;
    }
    return null;
  }

  getTextField3DState(mesh: RedGPU.Display.Mesh): TextField3DSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.TEXT_FIELD_3D) return null;
    if (meta.textFieldState) {
      return cloneTextField3DSnapshot(meta.textFieldState);
    }
    return createDefaultTextField3DSnapshot();
  }

  applyTextField3DState(mesh: RedGPU.Display.Mesh, nextState: TextField3DSnapshot): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (meta?.nodeKind !== NODE_KIND.TEXT_FIELD_3D) return false;
    if (!(mesh instanceof RedGPU.Display.TextField3D)) return false;

    const prev = meta.textFieldState ?? null;
    const normalized = cloneTextField3DSnapshot(nextState);
    this.#applyTextFieldProps(mesh, normalized, prev, false);
    meta.textFieldState = normalized;
    return true;
  }

  getTextField3DPixelSize(mesh: RedGPU.Display.Mesh): number | null {
    if (!(mesh instanceof RedGPU.Display.TextField3D)) return null;
    const px = mesh.pixelSize;
    return Number.isFinite(px) ? Math.round(px) : null;
  }

  #applyTextFieldProps(
    tf: RedGPU.Display.TextField3D,
    next: TextField3DSnapshot,
    prev: TextField3DSnapshot | null,
    skipTextSetter: boolean
  ): void {
    if (!skipTextSetter && (!prev || prev.text !== next.text)) {
      tf.text = encodeTextFieldHtml(next.text);
    }
    if (!prev || prev.fontFamily !== next.fontFamily) {
      tf.fontFamily = next.fontFamily;
    }
    if (!prev || prev.fontSize !== next.fontSize) {
      tf.fontSize = next.fontSize;
    }
    if (!prev || prev.fontWeight !== next.fontWeight) {
      tf.fontWeight = next.fontWeight;
    }
    if (!prev || prev.fontStyle !== next.fontStyle) {
      tf.fontStyle = next.fontStyle;
    }
    if (!prev || prev.color !== next.color) {
      tf.color = next.color;
    }
    if (!prev || prev.background !== next.background || prev.backgroundOpacity !== next.backgroundOpacity) {
      tf.background = resolveTextFieldBackgroundCss(next.background, next.backgroundOpacity);
    }
    if (!prev || prev.padding !== next.padding) {
      tf.padding = next.padding;
    }
    if (!prev || prev.borderRadius !== next.borderRadius) {
      tf.borderRadius = next.borderRadius;
    }
    if (!prev || prev.letterSpacing !== next.letterSpacing) {
      tf.letterSpacing = next.letterSpacing;
    }
    if (!prev || prev.lineHeight !== next.lineHeight) {
      tf.lineHeight = next.lineHeight;
    }
    if (!prev || prev.textAlign !== next.textAlign) {
      tf.textAlign = next.textAlign;
    }
    if (!prev || prev.useBillboard !== next.useBillboard) {
      tf.useBillboard = next.useBillboard;
    }
    if (!prev || prev.usePixelSize !== next.usePixelSize) {
      tf.usePixelSize = next.usePixelSize;
    }
    if (!prev || prev.worldSize !== next.worldSize) {
      tf.worldSize = next.worldSize;
    }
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
            if (isExternalTextureAssetId(texId)) {
              counts.set(texId, (counts.get(texId) ?? 0) + 1);
            }
          }
        }
        const spriteTexId = meta?.spriteState?.textureAssetId ?? null;
        if (isExternalTextureAssetId(spriteTexId)) {
          counts.set(spriteTexId, (counts.get(spriteTexId) ?? 0) + 1);
        }
        const sheetTexId = meta?.spriteSheetState?.textureAssetId ?? null;
        if (isExternalTextureAssetId(sheetTexId)) {
          counts.set(sheetTexId, (counts.get(sheetTexId) ?? 0) + 1);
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
    this.#gltf.releaseNode(mesh);
    if (asMesh.material instanceof RedGPU.Material.ShaderMaterial) {
      asMesh.material.destroy();
    }
    if (mesh instanceof RedGPU.Display.TextField3D && !this.#destroyedTextFields.has(mesh)) {
      this.#destroyedTextFields.add(mesh);
      mesh.destroy();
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
    this.#gltf.resetOnUnmount();
    this.#textureCache.resetOnUnmount();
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
      defaultColor = '#5b8af0';
    } else {
      geometry = new RedGPU.Primitive.Box(ctx, 1, 1, 1);
      defaultName = 'Box';
      defaultColor = '#5b8def';
    }

    const pbrState = options?.pbrState
      ? clonePBRMaterialSnapshot(options.pbrState)
      : createDefaultPBRMaterialSnapshot(options?.colorHex ?? defaultColor);
    const colorHex = pbrState.baseColorHex;
    const material = createRedGPUMaterialForType(ctx, pbrState.materialType, colorHex);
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
