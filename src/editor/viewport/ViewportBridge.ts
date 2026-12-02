import * as RedGPU from 'redgpu';
import { ASSET_KIND, AssetRegistry } from '../core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { isEditorInternal, markEditorInternal } from '../core/EditorInternalTag';
import { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { EditorState } from '../core/EditorState';
import {
  NODE_KIND,
  PRIMITIVE_KIND,
  isTextureTargetMetadata,
  type EditorNodeMetadata,
  type EditorPrimitiveMetadata,
  type NodeKind,
  type PrimitiveKind,
} from '../core/PrimitiveTypes';
import { SceneNodeMeta } from '../core/SceneNodeMeta';
import {
  PBR_TEXTURE_CHANNELS,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
  hexToRgb01,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import type { BatchTransformItem } from '../core/commands/BatchTransformCommand';
import { EditorCameraController } from './EditorCameraController';
import { SelectionHighlighter } from './SelectionHighlighter';
import { TransformGizmo, type GizmoTargetEntry } from './gizmo/TransformGizmo';

export {
  NODE_KIND,
  PRIMITIVE_KIND,
  type EditorNodeMetadata,
  type EditorPrimitiveMetadata,
  type NodeKind,
  type PrimitiveKind,
};

type DynamicLightInstance =
  | RedGPU.Light.PointLight
  | RedGPU.Light.SpotLight
  | RedGPU.Light.DirectionalLight;

interface LightBinding {
  kind: 'pointLight' | 'spotLight' | 'directionalLight';
  light: DynamicLightInstance;
}

export interface CreateSceneNodeOptions {
  id?: string;
  name?: string;
  colorHex?: string;
  visible?: boolean;
  locked?: boolean;
  pbrState?: PBRMaterialSnapshot;
  lightState?: LightSnapshot;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export class ViewportBridge {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #idMap: EditorObjectIdMap;
  #assetRegistry: AssetRegistry;
  #nodeMeta: SceneNodeMeta;
  #nodeMetaMap: WeakMap<object, EditorNodeMetadata> = new WeakMap();
  #nodeLightMap: WeakMap<object, LightBinding> = new WeakMap();
  #trackedLightNodes: Set<RedGPU.Display.Mesh> = new Set();
  #gltfInternalSubmeshes: WeakSet<object> = new WeakSet();
  #textureCache: Map<string, RedGPU.Resource.BitmapTexture> = new Map();
  #iblCache: Map<string, { ibl: RedGPU.Resource.IBL; skybox: RedGPU.Display.SkyBox }> = new Map();
  #activeLoadControllers: Set<AbortController> = new Set();
  #environmentAssetId: string | null = null;
  #activeIbl: RedGPU.Resource.IBL | null = null;
  #skyAtmosphere: RedGPU.Display.SkyAtmosphere | null = null;
  #environmentState: EnvironmentSnapshot = createDefaultEnvironmentSnapshot();

  #canvas: HTMLCanvasElement | null = null;
  #redGPUContext: RedGPU.Context.RedGPUContext | null = null;
  #scene: RedGPU.Display.Scene | null = null;
  #view: RedGPU.Display.View3D | null = null;
  #controller: RedGPU.Camera.OrbitController | null = null;
  #cameraFlyController: EditorCameraController | null = null;
  #transformGizmo: TransformGizmo | null = null;
  #selectionHighlighter: SelectionHighlighter | null = null;
  #canvasAbortController: AbortController | null = null;
  #lastPointerDownModifiers: { ctrlOrMeta: boolean; shift: boolean } = {
    ctrlOrMeta: false,
    shift: false,
  };
  #pointerDownPos: { x: number; y: number } = { x: 0, y: 0 };
  #meshClickedSincePointerDown: boolean = false;
  #onApplyBatchTransform: ((items: BatchTransformItem[], mergeKey: string) => void) | null = null;
  #textureSourceResolver:
    | ((assetId: string) => { rawUrl: string; mimeType: string } | null)
    | null = null;
  #lastFrameTimeMs: number = 0;
  #renderer: RedGPU.Renderer | null = null;

  #resizeRafId: number = 0;
  #pendingWidth: number = 0;
  #pendingHeight: number = 0;
  #mountGeneration: number = 0;
  #initQueue: Promise<void> = Promise.resolve();
  #initError: string | null = null;
  #readyCallbacks: Array<() => void> = [];
  #backgroundRgb: [number, number, number] = [18, 21, 28];

  constructor(
    eventBus: EditorEventBus,
    state: EditorState,
    idMap: EditorObjectIdMap,
    assetRegistry: AssetRegistry,
    nodeMeta: SceneNodeMeta = new SceneNodeMeta()
  ) {
    this.#eventBus = eventBus;
    this.#state = state;
    this.#idMap = idMap;
    this.#assetRegistry = assetRegistry;
    this.#nodeMeta = nodeMeta;
  }

  get redGPUContext(): RedGPU.Context.RedGPUContext | null {
    return this.#redGPUContext;
  }

  get scene(): RedGPU.Display.Scene | null {
    return this.#scene;
  }

  get view(): RedGPU.Display.View3D | null {
    return this.#view;
  }

  get isReady(): boolean {
    return this.#redGPUContext !== null && this.#scene !== null;
  }

  get environmentAssetId(): string | null {
    return this.#environmentAssetId;
  }

  isGltfInternalSubmesh(node: object): boolean {
    return this.#gltfInternalSubmeshes.has(node);
  }

  setBackgroundColor(r: number, g: number, b: number): void {
    this.#backgroundRgb = [r, g, b];
    if (this.#redGPUContext) {
      this.#redGPUContext.backgroundColor = new RedGPU.Color.ColorRGBA(r, g, b, 1);
    }
  }

  get initError(): string | null {
    return this.#initError;
  }

  onReady(callback: () => void): () => void {
    if (this.isReady) {
      callback();
      return () => {};
    }
    this.#readyCallbacks.push(callback);
    return () => {
      const idx = this.#readyCallbacks.indexOf(callback);
      if (idx !== -1) {
        this.#readyCallbacks.splice(idx, 1);
      }
    };
  }

  setBatchTransformHandler(
    handler: (items: BatchTransformItem[], mergeKey: string) => void
  ): void {
    this.#onApplyBatchTransform = handler;
  }

  setTextureSourceResolver(
    resolver: (assetId: string) => { rawUrl: string; mimeType: string } | null
  ): void {
    this.#textureSourceResolver = resolver;
  }

  get gizmo(): TransformGizmo | null {
    return this.#transformGizmo;
  }

  getSelectedTargets(): GizmoTargetEntry[] {
    const selectedIds = this.#state.selectedIds;
    const targets: GizmoTargetEntry[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (mesh) {
        targets.push({ id, mesh });
      }
    }
    return targets;
  }

  getTransformableSelectedTargets(): GizmoTargetEntry[] {
    const selectedIds = this.#state.selectedIds;
    const targets: GizmoTargetEntry[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (mesh && !this.#nodeMeta.isLocked(mesh)) {
        targets.push({ id, mesh });
      }
    }
    return targets;
  }

  getNodeMetadata(node: object): EditorNodeMetadata | null {
    return this.#nodeMetaMap.get(node) ?? null;
  }

  getPrimitiveMetadata(mesh: object): EditorPrimitiveMetadata | null {
    return this.getNodeMetadata(mesh);
  }

  async mount(canvas: HTMLCanvasElement): Promise<void> {
    if (this.#canvas === canvas && this.isReady) return;
    this.unmount();

    const generation = ++this.#mountGeneration;
    this.#canvas = canvas;
    this.#initError = null;

    const runInit = async () => {
      if (generation !== this.#mountGeneration) return;

      await RedGPU.init(
        canvas,
        (redGPUContext) => {
          if (generation !== this.#mountGeneration) {
            redGPUContext.destroy();
            return;
          }

          this.#redGPUContext = redGPUContext;
          redGPUContext.backgroundColor = new RedGPU.Color.ColorRGBA(
            this.#backgroundRgb[0],
            this.#backgroundRgb[1],
            this.#backgroundRgb[2],
            1
          );

          const scene = new RedGPU.Display.Scene();
          const directionalLight = new RedGPU.Light.DirectionalLight();
          directionalLight.direction = [-1, -2, -1];
          markEditorInternal(directionalLight);
          scene.lightManager.addDirectionalLight(directionalLight);
          scene.lightManager.ambientLight = new RedGPU.Light.AmbientLight(
            this.#environmentState.ambientColorHex,
            this.#environmentState.ambientLux
          );

          const controller = new RedGPU.Camera.OrbitController(redGPUContext);
          controller.distance = 12;
          controller.tilt = -28;
          controller.pan = 35;

          const flyController = new EditorCameraController(controller);
          flyController.attach(canvas);

          const view = new RedGPU.Display.View3D(redGPUContext, scene, controller, 'EditorMainView');
          view.grid = true;
          view.axis = true;
          redGPUContext.addView(view);

          const gizmo = new TransformGizmo({
            redGPUContext,
            scene,
            view,
            controller,
            canvas,
            state: this.#state,
            eventBus: this.#eventBus,
            getSelectedTargets: () => this.getTransformableSelectedTargets(),
            onApplyTransforms: (items, mergeKey) => {
              this.#onApplyBatchTransform?.(items, mergeKey);
            },
          });

          const highlighter = new SelectionHighlighter(this.#eventBus, () =>
            this.getSelectedTargets().map((t) => t.mesh)
          );

          const canvasEvents = new AbortController();
          this.#canvasAbortController = canvasEvents;
          canvas.addEventListener(
            'pointerdown',
            (event) => {
              if (event.button !== 0) return;
              this.#lastPointerDownModifiers.ctrlOrMeta = event.ctrlKey || event.metaKey;
              this.#lastPointerDownModifiers.shift = event.shiftKey;
              this.#pointerDownPos.x = event.clientX;
              this.#pointerDownPos.y = event.clientY;
              this.#meshClickedSincePointerDown = false;
            },
            { capture: true, signal: canvasEvents.signal }
          );
          canvas.addEventListener(
            'pointerup',
            (event) => {
              if (event.button !== 0 || gizmo.isDragging) return;
              if (
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                this.#lastPointerDownModifiers.ctrlOrMeta ||
                this.#lastPointerDownModifiers.shift
              ) {
                return;
              }
              const dist = Math.hypot(
                event.clientX - this.#pointerDownPos.x,
                event.clientY - this.#pointerDownPos.y
              );
              if (dist >= 4) return;
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  if (!this.#meshClickedSincePointerDown && !gizmo.isDragging) {
                    this.#state.clearSelection();
                  }
                });
              });
            },
            { signal: canvasEvents.signal }
          );

          this.#lastFrameTimeMs = performance.now();
          const renderer = new RedGPU.Renderer();
          renderer.start(redGPUContext, (timeMs: number) => {
            const dt = (timeMs - this.#lastFrameTimeMs) * 0.001;
            this.#lastFrameTimeMs = timeMs;
            flyController.update(dt);
            this.#syncLightsFromProxies();
            gizmo.update();
          });

          this.#scene = scene;
          this.#controller = controller;
          this.#cameraFlyController = flyController;
          this.#transformGizmo = gizmo;
          this.#selectionHighlighter = highlighter;
          this.#view = view;
          this.#renderer = renderer;

          this.applyEnvironmentState(this.#environmentState);
          this.#state.setScene(scene, 'editor-scene-1');

          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            this.requestResize(rect.width, rect.height);
          }

          const callbacks = this.#readyCallbacks.splice(0, this.#readyCallbacks.length);
          for (let i = 0; i < callbacks.length; i += 1) {
            callbacks[i]();
          }
        },
        (errorMessage) => {
          if (generation !== this.#mountGeneration) return;
          this.#initError = errorMessage ?? 'WebGPU initialization failed.';
          this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: 'init-failed' });
        }
      );
    };

    this.#initQueue = this.#initQueue.then(runInit, runInit);
    await this.#initQueue;
  }

  requestResize(width: number, height: number): void {
    const safeWidth = Math.floor(width);
    const safeHeight = Math.floor(height);
    if (safeWidth <= 0 || safeHeight <= 0) return;

    this.#pendingWidth = safeWidth;
    this.#pendingHeight = safeHeight;

    if (this.#resizeRafId !== 0) return;
    const generation = this.#mountGeneration;
    this.#resizeRafId = requestAnimationFrame(() => {
      this.#resizeRafId = 0;
      if (generation !== this.#mountGeneration || !this.#redGPUContext) return;
      if (this.#pendingWidth <= 0 || this.#pendingHeight <= 0) return;
      this.#redGPUContext.setSize(this.#pendingWidth, this.#pendingHeight);
    });
  }

  createSceneNode(
    kind: NodeKind,
    options?: CreateSceneNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null {
    const ctx = this.#redGPUContext;
    const scene = this.#scene;
    if (!ctx || !scene) return null;
    if (kind === NODE_KIND.GLTF_MODEL) return null;

    if (kind === NODE_KIND.GROUP) {
      const groupName = options?.name ?? `Group_${this.#idMap.size + 1}`;
      const group = new RedGPU.Display.Group3D(groupName);
      const groupAsMesh = group as unknown as RedGPU.Display.Mesh;
      const id = this.#idMap.register(group, options?.id);
      const metadata: EditorNodeMetadata = { nodeKind: NODE_KIND.GROUP };
      this.#nodeMetaMap.set(group, metadata);
      this.#applyInitialFlags(group, options);
      return { node: groupAsMesh, id, metadata };
    }

    if (
      kind === NODE_KIND.BOX ||
      kind === NODE_KIND.SPHERE ||
      kind === NODE_KIND.PLANE
    ) {
      const primitive = this.createPrimitiveMesh(kind, options);
      if (!primitive) return null;
      this.#applyInitialFlags(primitive.mesh, options);
      return { node: primitive.mesh, id: primitive.id, metadata: primitive.metadata };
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
    const geometryAssetId = this.#assetRegistry.register(ASSET_KIND.GEOMETRY, proxyGeometry, {
      name: `${defaultName}ProxyGeo`,
      initialRefCount: 1,
      metadata: { nodeKind: kind },
    });
    const materialAssetId = this.#assetRegistry.register(ASSET_KIND.MATERIAL, material, {
      name: `${defaultName}ProxyMat`,
      initialRefCount: 1,
      metadata: { colorHex },
    });

    const mesh = new RedGPU.Display.Mesh(ctx, proxyGeometry, material);
    mesh.name = options?.name ?? `${defaultName}_${this.#idMap.size + 1}`;
    const id = this.#idMap.register(mesh, options?.id);

    const metadata: EditorNodeMetadata = {
      nodeKind: kind,
      geometryAssetId,
      materialAssetId,
      colorHex,
    };
    this.#nodeMetaMap.set(mesh, metadata);
    this.#attachClickPicking(mesh, id);

    if (kind === NODE_KIND.POINT_LIGHT) {
      const lightState = options?.lightState
        ? cloneLightSnapshot(options.lightState)
        : createDefaultLightSnapshot('pointLight', colorHex);
      const light = new RedGPU.Light.PointLight(lightState.colorHex, lightState.intensity);
      const binding: LightBinding = { kind: 'pointLight', light };
      this.#nodeLightMap.set(mesh, binding);
      this.#trackedLightNodes.add(mesh);
      metadata.lightState = lightState;
      this.#applyLightBindingState(mesh, binding, lightState);
      scene.lightManager.addPointLight(light);
    } else if (kind === NODE_KIND.SPOT_LIGHT) {
      const lightState = options?.lightState
        ? cloneLightSnapshot(options.lightState)
        : createDefaultLightSnapshot('spotLight', colorHex);
      const light = new RedGPU.Light.SpotLight(lightState.colorHex, lightState.intensity);
      const binding: LightBinding = { kind: 'spotLight', light };
      this.#nodeLightMap.set(mesh, binding);
      this.#trackedLightNodes.add(mesh);
      metadata.lightState = lightState;
      this.#applyLightBindingState(mesh, binding, lightState);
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
      this.#nodeLightMap.set(mesh, binding);
      this.#trackedLightNodes.add(mesh);
      metadata.lightState = lightState;
      this.#applyLightBindingState(mesh, binding, lightState);
      scene.lightManager.addDirectionalLight(light);
    }

    this.#applyInitialFlags(mesh, options);
    return { node: mesh, id, metadata };
  }

  createPrimitiveMesh(
    kind: PrimitiveKind,
    options?: CreateSceneNodeOptions
  ): { mesh: RedGPU.Display.Mesh; id: string; metadata: EditorPrimitiveMetadata } | null {
    const ctx = this.#redGPUContext;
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
    this.#applyPBRStateToMaterial(material, pbrState);

    const geometryAssetId = this.#assetRegistry.register(ASSET_KIND.GEOMETRY, geometry, {
      name: `${defaultName}Geometry`,
      initialRefCount: 1,
      metadata: { primitiveKind: kind },
    });
    const materialAssetId = this.#assetRegistry.register(ASSET_KIND.MATERIAL, material, {
      name: `${defaultName}Material`,
      initialRefCount: 1,
      metadata: { colorHex },
    });

    const castShadow = options?.castShadow ?? true;
    const receiveShadow = options?.receiveShadow ?? true;
    const mesh = new RedGPU.Display.Mesh(ctx, geometry, material);
    mesh.name = options?.name ?? `${defaultName}_${this.#idMap.size + 1}`;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    const id = this.#idMap.register(mesh, options?.id);

    const metadata: EditorNodeMetadata = {
      nodeKind: kind,
      primitiveKind: kind,
      geometryAssetId,
      materialAssetId,
      colorHex,
      textureAssetId: pbrState.baseColorTextureId ?? undefined,
      pbrState,
      castShadow,
      receiveShadow,
    };
    this.#nodeMetaMap.set(mesh, metadata);
    this.#attachClickPicking(mesh, id);

    return { mesh, id, metadata };
  }

  cloneSceneNode(
    sourceNode: RedGPU.Display.Mesh,
    offsetX: number = 0.5
  ): { node: RedGPU.Display.Mesh; id: string } | null {
    const meta = this.#nodeMetaMap.get(sourceNode);
    const kind: NodeKind = meta?.nodeKind ?? NODE_KIND.BOX;
    const flags = this.#nodeMeta.getFlags(sourceNode);

    const cloned = this.createSceneNode(kind, {
      name: `${sourceNode.name || kind}_copy`,
      colorHex: meta?.colorHex,
      visible: flags.visible,
      locked: false,
      pbrState: meta?.pbrState ? clonePBRMaterialSnapshot(meta.pbrState) : undefined,
      lightState: meta?.lightState ? cloneLightSnapshot(meta.lightState) : undefined,
      castShadow: meta?.castShadow,
      receiveShadow: meta?.receiveShadow,
    });
    if (!cloned) return null;

    if (!meta?.pbrState && meta?.textureAssetId) {
      const currentPbr = this.getPBRMaterialState(cloned.node);
      if (currentPbr) {
        currentPbr.baseColorTextureId = meta.textureAssetId;
        this.applyPBRMaterialState(cloned.node, currentPbr);
      }
    }

    cloned.node.x = sourceNode.x + offsetX;
    cloned.node.y = sourceNode.y;
    cloned.node.z = sourceNode.z;
    cloned.node.rotationX = sourceNode.rotationX;
    cloned.node.rotationY = sourceNode.rotationY;
    cloned.node.rotationZ = sourceNode.rotationZ;
    cloned.node.scaleX = sourceNode.scaleX;
    cloned.node.scaleY = sourceNode.scaleY;
    cloned.node.scaleZ = sourceNode.scaleZ;

    const children = this.getUserSceneChildren(sourceNode);
    for (let i = 0; i < children.length; i += 1) {
      const childClone = this.cloneSceneNode(children[i], 0);
      if (childClone) {
        cloned.node.addChild(childClone.node);
      }
    }

    return { node: cloned.node, id: cloned.id };
  }

  attachLightsForSubtree(node: object): void {
    const scene = this.#scene;
    if (!scene) return;
    const binding = this.#nodeLightMap.get(node);
    if (binding) {
      const lm = scene.lightManager;
      if (binding.kind === 'pointLight' && !lm.pointLights.includes(binding.light as RedGPU.Light.PointLight)) {
        lm.addPointLight(binding.light as RedGPU.Light.PointLight);
      } else if (binding.kind === 'spotLight' && !lm.spotLights.includes(binding.light as RedGPU.Light.SpotLight)) {
        lm.addSpotLight(binding.light as RedGPU.Light.SpotLight);
      } else if (
        binding.kind === 'directionalLight' &&
        !lm.directionalLights.includes(binding.light as RedGPU.Light.DirectionalLight)
      ) {
        lm.addDirectionalLight(binding.light as RedGPU.Light.DirectionalLight);
      }
      this.#trackedLightNodes.add(node as RedGPU.Display.Mesh);
      this.syncNodeFlags(node);
    }

    const container = node as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.attachLightsForSubtree(container.children[i]);
      }
    }
  }

  detachLightsForSubtree(node: object): void {
    const scene = this.#scene;
    if (!scene) return;
    const binding = this.#nodeLightMap.get(node);
    if (binding) {
      const lm = scene.lightManager;
      if (binding.kind === 'pointLight') {
        lm.removePointLight(binding.light as RedGPU.Light.PointLight);
      } else if (binding.kind === 'spotLight') {
        lm.removeSpotLight(binding.light as RedGPU.Light.SpotLight);
      } else if (binding.kind === 'directionalLight') {
        lm.removeDirectionalLight(binding.light as RedGPU.Light.DirectionalLight);
      }
      this.#trackedLightNodes.delete(node as RedGPU.Display.Mesh);
    }

    const container = node as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.detachLightsForSubtree(container.children[i]);
      }
    }
  }

  syncNodeFlags(node: object): void {
    const binding = this.#nodeLightMap.get(node);
    if (binding) {
      binding.light.intensityMultiplier = this.#nodeMeta.isVisible(node) ? 1 : 0;
    }
  }

  async instantiateGltfAsset(params: {
    assetId: string;
    url: string;
    name: string;
    id?: string;
    visible?: boolean;
    locked?: boolean;
  }): Promise<{ node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null> {
    const ctx = this.#redGPUContext;
    if (!ctx || !this.#scene) return null;

    const abortController = new AbortController();
    this.#activeLoadControllers.add(abortController);
    try {
      const loader = await RedGPU.GLTFLoader.loadAsync(ctx, params.url, {
        signal: abortController.signal,
      });
      if (abortController.signal.aborted || this.#redGPUContext !== ctx) {
        return null;
      }

      const rootNode = loader.resultMesh;
      rootNode.name = params.name;
      const id = this.#idMap.register(rootNode, params.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.GLTF_MODEL,
        modelAssetId: params.assetId,
      };
      this.#nodeMetaMap.set(rootNode, metadata);

      this.#attachSubtreeClickPicking(rootNode, rootNode, id, false);
      this.#applyInitialFlags(rootNode, {
        visible: params.visible,
        locked: params.locked,
      });

      return { node: rootNode, id, metadata };
    } finally {
      this.#activeLoadControllers.delete(abortController);
    }
  }

  getPBRMaterialState(mesh: RedGPU.Display.Mesh): PBRMaterialSnapshot | null {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!isTextureTargetMetadata(meta)) return null;
    if (meta.pbrState) {
      return clonePBRMaterialSnapshot(meta.pbrState);
    }
    const fallback = createDefaultPBRMaterialSnapshot(meta.colorHex ?? '#5b8def');
    fallback.baseColorTextureId = meta.textureAssetId ?? null;
    return fallback;
  }

  applyPBRMaterialState(
    mesh: RedGPU.Display.Mesh,
    nextState: PBRMaterialSnapshot
  ): boolean {
    const ctx = this.#redGPUContext;
    if (!ctx) return false;
    const meta = this.#nodeMetaMap.get(mesh);
    if (!isTextureTargetMetadata(meta)) return false;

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
        !this.#assetRegistry.getIdByResource(prevMaterial)
      ) {
        prevMaterial.destroy?.();
      }
    }

    this.#applyPBRStateToMaterial(material, normalized);

    meta.pbrState = normalized;
    meta.colorHex = normalized.baseColorHex;
    meta.textureAssetId = normalized.baseColorTextureId ?? undefined;
    this.syncLibraryAssetRefCounts();
    return true;
  }

  setMeshShadowFlags(
    mesh: RedGPU.Display.Mesh,
    flags: { castShadow: boolean; receiveShadow: boolean }
  ): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!isTextureTargetMetadata(meta)) return false;
    mesh.castShadow = flags.castShadow;
    mesh.receiveShadow = flags.receiveShadow;
    meta.castShadow = flags.castShadow;
    meta.receiveShadow = flags.receiveShadow;
    return true;
  }

  getLightState(mesh: RedGPU.Display.Mesh): LightSnapshot | null {
    const meta = this.#nodeMetaMap.get(mesh);
    const binding = this.#nodeLightMap.get(mesh);
    if (!meta || !binding) return null;
    if (meta.lightState) {
      return cloneLightSnapshot(meta.lightState);
    }
    return createDefaultLightSnapshot(binding.kind, meta.colorHex);
  }

  applyLightState(mesh: RedGPU.Display.Mesh, nextState: LightSnapshot): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    const binding = this.#nodeLightMap.get(mesh);
    if (!meta || !binding) return false;
    const normalized = cloneLightSnapshot(nextState);
    this.#applyLightBindingState(mesh, binding, normalized);
    meta.lightState = normalized;
    meta.colorHex = normalized.colorHex;
    return true;
  }

  getEnvironmentState(): EnvironmentSnapshot {
    return cloneEnvironmentSnapshot(this.#environmentState);
  }

  applyEnvironmentState(nextState: EnvironmentSnapshot): boolean {
    const ctx = this.#redGPUContext;
    const view = this.#view;
    const scene = this.#scene;
    if (!ctx || !view || !scene) return false;

    const normalized = cloneEnvironmentSnapshot(nextState);
    this.#environmentState = normalized;

    view.toneMappingManager.mode = normalized.toneMappingMode;
    view.toneMappingManager.contrast = normalized.toneMappingContrast;
    view.toneMappingManager.brightness = normalized.toneMappingBrightness;

    if (!scene.lightManager.ambientLight) {
      scene.lightManager.ambientLight = new RedGPU.Light.AmbientLight(
        normalized.ambientColorHex,
        normalized.ambientLux
      );
    } else {
      scene.lightManager.ambientLight.color.setColorByHEX(normalized.ambientColorHex);
      scene.lightManager.ambientLight.lux = normalized.ambientLux;
    }

    const dirShadow = scene.shadowManager.directionalShadowManager;
    if (dirShadow) {
      dirShadow.bias = normalized.shadowBias;
      dirShadow.strength = normalized.shadowStrength;
    }

    if (view.skybox) {
      view.skybox.blur = normalized.skyboxBlur;
      view.skybox.opacity = normalized.skyboxOpacity;
      view.skybox.intensityMultiplier = normalized.skyboxIntensity;
    }

    if (normalized.useSkyAtmosphere) {
      if (!this.#skyAtmosphere) {
        this.#skyAtmosphere = new RedGPU.Display.SkyAtmosphere(ctx);
        view.skyAtmosphere = this.#skyAtmosphere;
      }
      this.#skyAtmosphere.cloudCoverage = normalized.cloudCoverage;
      this.#skyAtmosphere.cloudDensity = normalized.cloudDensity;
      this.#skyAtmosphere.sunSize = normalized.sunSize;
    } else if (this.#skyAtmosphere) {
      view.skyAtmosphere = null as unknown as RedGPU.Display.SkyAtmosphere;
      this.#skyAtmosphere.destroy();
      this.#skyAtmosphere = null;
    }

    return true;
  }

  applyTextureToMesh(
    mesh: RedGPU.Display.Mesh,
    textureAsset: { assetId: string; rawUrl: string; mimeType: string } | null
  ): boolean {
    const ctx = this.#redGPUContext;
    if (!ctx) return false;
    const current = this.getPBRMaterialState(mesh);
    if (!current) return false;

    if (textureAsset !== null && !this.#textureCache.has(textureAsset.assetId)) {
      const created = new RedGPU.Resource.BitmapTexture(
        ctx,
        {
          src: textureAsset.rawUrl,
          cacheKey: textureAsset.assetId,
          mimeType: textureAsset.mimeType,
        },
        {
          onLoad: (loadedTex) => {
            if (loadedTex) {
              this.#repackOrmForTexture(loadedTex);
            }
          },
        }
      );
      this.#textureCache.set(textureAsset.assetId, created);
    }

    current.baseColorTextureId = textureAsset ? textureAsset.assetId : null;
    return this.applyPBRMaterialState(mesh, current);
  }

  applyEnvironmentAsset(
    hdrAsset: {
      assetId: string;
      source: string | [string, string, string, string, string, string];
    } | null
  ): boolean {
    const ctx = this.#redGPUContext;
    const view = this.#view;
    if (!ctx || !view) return false;

    this.#environmentAssetId = null;
    if (this.#activeIbl) {
      view.skybox = null as unknown as RedGPU.Display.SkyBox;
      view.ibl = null as unknown as RedGPU.Resource.IBL;
      this.#activeIbl = null;
    }

    if (hdrAsset === null) {
      this.syncLibraryAssetRefCounts();
      return true;
    }

    let cached = this.#iblCache.get(hdrAsset.assetId);
    if (!cached) {
      const ibl = new RedGPU.Resource.IBL(ctx, hdrAsset.source);
      const skybox = new RedGPU.Display.SkyBox(ctx, ibl.environmentTexture);
      cached = { ibl, skybox };
      this.#iblCache.set(hdrAsset.assetId, cached);
    }

    cached.skybox.blur = this.#environmentState.skyboxBlur;
    cached.skybox.opacity = this.#environmentState.skyboxOpacity;
    cached.skybox.intensityMultiplier = this.#environmentState.skyboxIntensity;
    view.ibl = cached.ibl;
    view.skybox = cached.skybox;
    this.#activeIbl = cached.ibl;
    this.#environmentAssetId = hdrAsset.assetId;
    this.syncLibraryAssetRefCounts();
    return true;
  }

  evictTextureCache(assetIds: string[]): void {
    for (let i = 0; i < assetIds.length; i += 1) {
      this.#textureCache.delete(assetIds[i]);
      this.#iblCache.delete(assetIds[i]);
    }
  }

  syncLibraryAssetRefCounts(): boolean {
    const counts = new Map<string, number>();

    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.getUserSceneChildren(container);
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const meta = this.#nodeMetaMap.get(node);
        if (meta?.modelAssetId) {
          counts.set(meta.modelAssetId, (counts.get(meta.modelAssetId) ?? 0) + 1);
        }
        if (meta?.pbrState) {
          for (let c = 0; c < PBR_TEXTURE_CHANNELS.length; c += 1) {
            const texId = meta.pbrState[PBR_TEXTURE_CHANNELS[c]];
            if (texId) {
              counts.set(texId, (counts.get(texId) ?? 0) + 1);
            }
          }
        } else if (meta?.textureAssetId) {
          counts.set(meta.textureAssetId, (counts.get(meta.textureAssetId) ?? 0) + 1);
        }
        walk(node);
      }
    };

    if (this.#scene) {
      walk();
    }
    if (this.#environmentAssetId) {
      counts.set(this.#environmentAssetId, (counts.get(this.#environmentAssetId) ?? 0) + 1);
    }

    let changed = false;
    const allEntries = this.#assetRegistry.listByKind();
    for (let i = 0; i < allEntries.length; i += 1) {
      const entry = allEntries[i];
      if (!entry.keepAliveWhenUnused) continue;
      const nextCount = counts.get(entry.id) ?? 0;
      if (this.#assetRegistry.setRefCount(entry.id, nextCount)) {
        changed = true;
      }
    }
    return changed;
  }

  releaseMeshAssets(mesh: object): void {
    this.detachLightsForSubtree(mesh);
    const meta = this.#nodeMetaMap.get(mesh);
    if (meta) {
      if (meta.geometryAssetId) {
        this.#assetRegistry.release(meta.geometryAssetId);
      }
      if (meta.materialAssetId) {
        this.#assetRegistry.release(meta.materialAssetId);
      }
      this.#nodeMetaMap.delete(mesh);
    }

    const container = mesh as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.releaseMeshAssets(container.children[i]);
      }
    }
  }

  findParentContainer(
    targetNode: object
  ): SceneContainerLike<RedGPU.Display.Mesh> | null {
    const scene = this.#scene;
    if (!scene) return null;

    const search = (
      container: SceneContainerLike<RedGPU.Display.Mesh>
    ): SceneContainerLike<RedGPU.Display.Mesh> | null => {
      const children = container.children;
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        if (child === targetNode) {
          return container;
        }
        if (Array.isArray(child.children) && child.children.length > 0) {
          const found = search(child as unknown as SceneContainerLike<RedGPU.Display.Mesh>);
          if (found) return found;
        }
      }
      return null;
    };

    return search(scene as unknown as SceneContainerLike<RedGPU.Display.Mesh>);
  }

  getUserSceneChildren(container?: { children: RedGPU.Display.Mesh[] }): RedGPU.Display.Mesh[] {
    const targetContainer = container ?? this.#scene;
    if (!targetContainer) return [];
    const result: RedGPU.Display.Mesh[] = [];
    const children = targetContainer.children;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (!isEditorInternal(child) && !this.#gltfInternalSubmeshes.has(child)) {
        result.push(child);
      }
    }
    return result;
  }

  focusOnSelection(): void {
    const controller = this.#controller;
    if (!controller) return;

    const targets = this.getSelectedTargets();
    if (targets.length === 0) {
      controller.centerX = 0;
      controller.centerY = 0;
      controller.centerZ = 0;
      controller.distance = 12;
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < targets.length; i += 1) {
      const m = targets[i].mesh;
      const halfX = Math.max(0.5, Math.abs(m.scaleX) * 0.75);
      const halfY = Math.max(0.5, Math.abs(m.scaleY) * 0.75);
      const halfZ = Math.max(0.5, Math.abs(m.scaleZ) * 0.75);
      if (m.x - halfX < minX) minX = m.x - halfX;
      if (m.y - halfY < minY) minY = m.y - halfY;
      if (m.z - halfZ < minZ) minZ = m.z - halfZ;
      if (m.x + halfX > maxX) maxX = m.x + halfX;
      if (m.y + halfY > maxY) maxY = m.y + halfY;
      if (m.z + halfZ > maxZ) maxZ = m.z + halfZ;
    }

    const centerX = (minX + maxX) * 0.5;
    const centerY = (minY + maxY) * 0.5;
    const centerZ = (minZ + maxZ) * 0.5;
    const radius = Math.hypot(maxX - centerX, maxY - centerY, maxZ - centerZ);

    controller.centerX = centerX;
    controller.centerY = centerY;
    controller.centerZ = centerZ;
    controller.distance = Math.max(3.5, radius * 3.0);
  }

  unmount(): void {
    this.#mountGeneration += 1;
    for (const controller of this.#activeLoadControllers) {
      controller.abort();
    }
    this.#activeLoadControllers.clear();
    if (this.#resizeRafId !== 0) {
      cancelAnimationFrame(this.#resizeRafId);
      this.#resizeRafId = 0;
    }
    if (this.#canvasAbortController) {
      this.#canvasAbortController.abort();
      this.#canvasAbortController = null;
    }
    if (this.#view) {
      this.#view.skybox = null as unknown as RedGPU.Display.SkyBox;
      this.#view.ibl = null as unknown as RedGPU.Resource.IBL;
    }
    this.#activeIbl = null;
    for (const cached of this.#iblCache.values()) {
      cached.ibl.destroy();
    }
    this.#iblCache.clear();
    if (this.#skyAtmosphere) {
      if (this.#view) {
        this.#view.skyAtmosphere = null as unknown as RedGPU.Display.SkyAtmosphere;
      }
      this.#skyAtmosphere.destroy();
      this.#skyAtmosphere = null;
    }
    this.#environmentAssetId = null;
    this.#environmentState = createDefaultEnvironmentSnapshot();
    this.#textureCache.clear();
    if (this.#scene) {
      const existingChildren = this.getUserSceneChildren();
      for (let i = 0; i < existingChildren.length; i += 1) {
        this.releaseMeshAssets(existingChildren[i]);
      }
    }
    if (this.#selectionHighlighter) {
      this.#selectionHighlighter.dispose();
      this.#selectionHighlighter = null;
    }
    if (this.#transformGizmo) {
      this.#transformGizmo.dispose();
      this.#transformGizmo = null;
    }
    if (this.#cameraFlyController) {
      this.#cameraFlyController.detach();
      this.#cameraFlyController = null;
    }
    if (this.#renderer && this.#redGPUContext) {
      this.#renderer.stop(this.#redGPUContext);
      this.#renderer.destroy(this.#redGPUContext);
    }
    if (this.#redGPUContext && !this.#redGPUContext.destroyed) {
      this.#redGPUContext.destroy();
    }
    this.#trackedLightNodes.clear();
    this.#renderer = null;
    this.#view = null;
    this.#controller = null;
    this.#scene = null;
    this.#redGPUContext = null;
    this.#canvas = null;
    this.syncLibraryAssetRefCounts();
  }

  get controller(): RedGPU.Camera.OrbitController | null {
    return this.#controller;
  }

  #attachSubtreeClickPicking(
    node: RedGPU.Display.Mesh,
    lockTarget: object,
    selectId: string,
    markInternalSubmesh: boolean
  ): void {
    if (markInternalSubmesh) {
      this.#gltfInternalSubmeshes.add(node);
    }
    node.addListener?.(RedGPU.Picking.PICKING_EVENT_TYPE.CLICK, () => {
      if (isEditorInternal(lockTarget) || this.#nodeMeta.isLocked(lockTarget)) return;
      if (this.#transformGizmo?.isDragging) return;
      this.#meshClickedSincePointerDown = true;
      if (this.#lastPointerDownModifiers.ctrlOrMeta || this.#lastPointerDownModifiers.shift) {
        this.#state.toggleSelection(selectId);
      } else {
        this.#state.setSelection([selectId]);
      }
    });

    const children = (node as { children?: RedGPU.Display.Mesh[] }).children;
    if (Array.isArray(children)) {
      for (let i = 0; i < children.length; i += 1) {
        this.#attachSubtreeClickPicking(children[i], lockTarget, selectId, true);
      }
    }
  }

  #attachClickPicking(mesh: RedGPU.Display.Mesh, id: string): void {
    this.#attachSubtreeClickPicking(mesh, mesh, id, false);
  }

  #applyInitialFlags(node: object, options?: CreateSceneNodeOptions): void {
    const visible = options?.visible ?? true;
    const locked = options?.locked ?? false;
    this.#nodeMeta.setVisible(node, visible);
    this.#nodeMeta.setLocked(node, locked);
    this.syncNodeFlags(node);
  }

  #syncLightsFromProxies(): void {
    for (const proxy of this.#trackedLightNodes) {
      const binding = this.#nodeLightMap.get(proxy);
      if (!binding) continue;
      if (binding.kind === 'pointLight') {
        const light = binding.light as RedGPU.Light.PointLight;
        light.x = proxy.x;
        light.y = proxy.y;
        light.z = proxy.z;
      } else if (binding.kind === 'spotLight') {
        const light = binding.light as RedGPU.Light.SpotLight;
        light.x = proxy.x;
        light.y = proxy.y;
        light.z = proxy.z;
      }
    }
  }

  #acquireCachedBitmapTexture(assetId: string | null): RedGPU.Resource.BitmapTexture | null {
    if (!assetId || !this.#redGPUContext) return null;
    const existing = this.#textureCache.get(assetId);
    if (existing) return existing;
    const resolved = this.#textureSourceResolver?.(assetId);
    if (!resolved) return null;

    const created = new RedGPU.Resource.BitmapTexture(
      this.#redGPUContext,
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
    if (!this.#scene) return;
    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.getUserSceneChildren(container);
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

  #applyPBRStateToMaterial(
    material: RedGPU.Material.PBRMaterial,
    state: PBRMaterialSnapshot
  ): void {
    const baseRgb = hexToRgb01(state.baseColorHex);
    const emissiveRgb = hexToRgb01(state.emissiveHex);
    const sheenRgb = hexToRgb01(state.sheenColorHex);
    const specularRgb = hexToRgb01(state.specularColorHex);

    material.baseColorFactor = [baseRgb[0], baseRgb[1], baseRgb[2], state.opacity];
    material.opacity = state.opacity;
    material.transparent = state.opacity < 0.999;
    material.metallicFactor = state.metallicFactor;
    material.roughnessFactor = state.roughnessFactor;
    material.emissiveFactor = emissiveRgb;
    (material as unknown as { emissiveStrength: number }).emissiveStrength =
      state.emissiveStrength;
    material.normalScale = state.normalScale;
    material.occlusionStrength = state.occlusionStrength;
    material.doubleSided = state.doubleSided;
    material.useKHR_materials_unlit = state.unlit;
    material.KHR_materials_ior = state.ior;

    material.useKHR_materials_clearcoat = state.useClearcoat;
    material.KHR_clearcoatFactor = state.clearcoatFactor;
    material.KHR_clearcoatRoughnessFactor = state.clearcoatRoughnessFactor;

    material.useKHR_materials_transmission = state.useTransmission;
    material.KHR_transmissionFactor = state.transmissionFactor;

    material.useKHR_materials_sheen = state.useSheen;
    material.KHR_sheenColorFactor = sheenRgb;
    material.KHR_sheenRoughnessFactor = state.sheenRoughnessFactor;

    material.useKHR_materials_iridescence = state.useIridescence;
    material.KHR_iridescenceFactor = state.iridescenceFactor;
    material.KHR_iridescenceIor = state.iridescenceIor;

    material.useKHR_materials_specular = state.useSpecular;
    material.KHR_specularFactor = state.specularFactor;
    material.KHR_specularColorFactor = specularRgb;

    material.useKHR_materials_anisotropy = state.useAnisotropy;
    material.KHR_anisotropyStrength = state.anisotropyStrength;
    material.KHR_anisotropyRotation = state.anisotropyRotation;

    const baseColorTex = this.#acquireCachedBitmapTexture(state.baseColorTextureId);
    const normalTex = this.#acquireCachedBitmapTexture(state.normalTextureId);
    const mrTex = this.#acquireCachedBitmapTexture(state.metallicRoughnessTextureId);
    const aoTex = this.#acquireCachedBitmapTexture(state.occlusionTextureId);
    const emissiveTex = this.#acquireCachedBitmapTexture(state.emissiveTextureId);

    material.baseColorTexture =
      (baseColorTex as RedGPU.Resource.BitmapTexture) ??
      (null as unknown as RedGPU.Resource.BitmapTexture);
    material.normalTexture =
      (normalTex as RedGPU.Resource.BitmapTexture) ??
      (null as unknown as RedGPU.Resource.BitmapTexture);
    material.useNormalTexture = Boolean(normalTex);
    material.metallicRoughnessTexture =
      (mrTex as RedGPU.Resource.BitmapTexture) ??
      (null as unknown as RedGPU.Resource.BitmapTexture);
    material.occlusionTexture =
      (aoTex as RedGPU.Resource.BitmapTexture) ??
      (null as unknown as RedGPU.Resource.BitmapTexture);
    material.emissiveTexture =
      (emissiveTex as RedGPU.Resource.BitmapTexture) ??
      (null as unknown as RedGPU.Resource.BitmapTexture);

    if (mrTex || aoTex) {
      void material.setupPackORMTexture().catch(() => {});
    }
  }

  #applyLightBindingState(
    proxyMesh: RedGPU.Display.Mesh,
    binding: LightBinding,
    state: LightSnapshot
  ): void {
    binding.light.color.setColorByHEX(state.colorHex);
    binding.light.enableDebugger = state.enableDebugger;

    if (proxyMesh.material instanceof RedGPU.Material.ColorMaterial) {
      proxyMesh.material.color.setColorByHEX(state.colorHex);
    }

    if (binding.kind === 'directionalLight') {
      const dirLight = binding.light as RedGPU.Light.DirectionalLight;
      dirLight.lux = state.intensity;
      dirLight.elevation = state.elevation;
      dirLight.azimuth = state.azimuth;
    } else if (binding.kind === 'pointLight') {
      const pointLight = binding.light as RedGPU.Light.PointLight;
      pointLight.lumen = state.intensity;
      pointLight.radius = state.radius;
    } else if (binding.kind === 'spotLight') {
      const spotLight = binding.light as RedGPU.Light.SpotLight;
      spotLight.lumen = state.intensity;
      spotLight.radius = state.radius;
      spotLight.innerCutoff = state.innerCutoff;
      spotLight.outerCutoff = Math.max(state.innerCutoff, state.outerCutoff);
    }
  }
}
