import * as RedGPU from 'redgpu';
import { ASSET_KIND, AssetRegistry } from '../core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { isEditorInternal } from '../core/EditorInternalTag';
import { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { EditorState } from '../core/EditorState';
import {
  DEFAULT_MESH_RENDER_STATE,
  GLTF_SUBNODE_ROLE,
  MESH_CULL_MODE,
  NODE_KIND,
  PRIMITIVE_KIND,
  cloneMeshRenderState,
  isGltfSubnodeMetadata,
  isTextureTargetMetadata,
  type EditorNodeMetadata,
  type GltfSubnodeRole,
  type MeshCullMode,
  type MeshRenderStateSnapshot,
  type NodeKind,
  type PrimitiveKind,
} from '../core/PrimitiveTypes';
import {
  assignGltfNodePaths,
  buildGltfSubnodeId,
  cloneGltfSubnodeOverrides,
  computeGltfSubnodeOverride,
} from '../core/GltfHierarchyUtils';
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
import {
  CONVOLUTION_PRESET,
  GENERAL_POST_EFFECT_KIND,
  type GeneralPostEffectEntry,
  type GeneralPostEffectKind,
} from '../core/PostEffectCatalog';
import {
  AA_MODE,
  CAMERA_PRESET,
  CONSOLE_LEVEL,
  SHADING_MODE,
  VIEWPORT_LAYOUT,
  cloneCameraSnapshot,
  clonePostEffectSnapshot,
  createDefaultCameraSnapshot,
  createDefaultPostEffectSnapshot,
  createEmptyPerformanceMetrics,
  type CameraPreset,
  type CameraSnapshot,
  type PerformanceMetricsSnapshot,
  type PostEffectSnapshot,
  type ShadingMode,
  type ViewportLayout,
} from '../core/RenderDiagnosticsTypes';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import type { BatchTransformItem } from '../core/commands/BatchTransformCommand';
import {
  captureTransform,
  type TransformSnapshot,
} from '../core/commands/SetTransformCommand';
import {
  cloneCustomShaderSnapshot,
  cloneLakeSnapshot,
  cloneLandscapeSnapshot,
  cloneParticleEmitterSnapshot,
  clonePhysicsBodySnapshot,
  cloneWindSnapshot,
  createDefaultCustomShaderSnapshot,
  createDefaultLakeSnapshot,
  createDefaultLandscapeSnapshot,
  createDefaultParticleEmitterSnapshot,
  createDefaultPhysicsBodySnapshot,
  createDefaultWindSnapshot,
  type CustomShaderSnapshot,
  type GltfInspectionInfo,
  type GltfSubnodeBreadcrumbItem,
  type GltfSubnodeInspectionInfo,
  type GltfSubnodeOverride,
  type LakeSnapshot,
  type LandscapeSnapshot,
  type ParticleEmitterSnapshot,
  type PhysicsBodySnapshot,
  type WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import type { ConsoleLogStore } from '../diagnostics/ConsoleLogStore';
import {
  buildRedGpuUniformMap,
  colorFloatArrayToHex,
  formatWgslCompilationMessages,
} from '../shader/ShaderUniformUtils';
import { EditorCameraController } from './EditorCameraController';
import { SelectionHighlighter } from './SelectionHighlighter';
import { TransformGizmo, type GizmoTargetEntry } from './gizmo/TransformGizmo';

type DynamicLightInstance =
  | RedGPU.Light.PointLight
  | RedGPU.Light.SpotLight
  | RedGPU.Light.DirectionalLight;

type RedGPUGeneralPostEffect =
  | RedGPU.PostEffect.Core.ASingleComputePassPostEffect
  | RedGPU.PostEffect.Core.ASingleRenderPassPostEffect
  | RedGPU.PostEffect.Core.AMultiPassPostEffect;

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
  cameraState?: CameraSnapshot;
  physicsState?: PhysicsBodySnapshot;
  particleState?: ParticleEmitterSnapshot;
  lakeState?: LakeSnapshot;
  customShaderState?: CustomShaderSnapshot;
  meshRenderState?: Partial<MeshRenderStateSnapshot>;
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
  #postEffectState: PostEffectSnapshot = createDefaultPostEffectSnapshot();
  #generalEffectInstances: Map<string, RedGPUGeneralPostEffect> = new Map();
  #activeGeneralEffectSignature: string = '';
  #shadingMode: ShadingMode = SHADING_MODE.LIT;
  #viewportLayout: ViewportLayout = VIEWPORT_LAYOUT.SINGLE;
  #showGrid: boolean = true;
  #showAxis: boolean = true;
  #quadAuxViews: RedGPU.Display.View3D[] = [];
  #pipCameraNodeId: string | null = null;
  #pipView: RedGPU.Display.View3D | null = null;
  #pipPerspCamera: RedGPU.Camera.PerspectiveCamera | null = null;
  #pipOrthoCamera: RedGPU.Camera.OrthographicCamera | null = null;
  #consoleStore: ConsoleLogStore | null = null;
  #unlitOverrideMaterial: RedGPU.Material.ColorMaterial | null = null;
  #savedLitMaterials: WeakMap<object, unknown> = new WeakMap();
  #savedWireCastShadow: WeakMap<object, boolean> = new WeakMap();
  #windState: WindSnapshot = createDefaultWindSnapshot();
  #landscapeState: LandscapeSnapshot = createDefaultLandscapeSnapshot();
  #landscape: RedGPU.Landscape.Landscape | null = null;
  #gltfLoaderMap: WeakMap<object, RedGPU.GLTFLoader> = new WeakMap();
  #gltfSubnodeMap: WeakMap<object, Map<string, RedGPU.Display.Mesh>> = new WeakMap();
  #initialGltfTransforms: WeakMap<object, TransformSnapshot> = new WeakMap();
  #initialGltfRenderStates: WeakMap<object, MeshRenderStateSnapshot> = new WeakMap();
  #savedPbrBeforeShader: WeakMap<object, RedGPU.Material.PBRMaterial> = new WeakMap();
  #activeShaderMeshes: Set<RedGPU.Display.Mesh> = new Set();
  #shaderElapsedSec: number = 0;
  #shaderPaused: boolean = false;
  #physicsWorld: RedGPU.Physics.IPhysicsEngine | null = null;
  #activePhysicsBodies: RedGPU.Physics.IPhysicsBody[] = [];
  #onRuntimeFrame: ((dtSec: number) => void) | null = null;
  #gizmoInteractionLocked: boolean = false;

  #frameTimeRing: Float32Array = new Float32Array(60);
  #frameRingCursor: number = 0;
  #frameRingCount: number = 0;
  #lastPerfEmitMs: number = 0;
  #fpsAccumFrames: number = 0;
  #fpsAccumMs: number = 0;
  #lastPerformanceMetrics: PerformanceMetricsSnapshot = createEmptyPerformanceMetrics();

  #canvas: HTMLCanvasElement | null = null;
  #redGPUContext: RedGPU.Context.RedGPUContext | null = null;
  #scene: RedGPU.Display.Scene | null = null;
  #view: RedGPU.Display.View3D | null = null;
  #controller: RedGPU.Camera.OrbitController | null = null;
  #cameraFlyController: EditorCameraController | null = null;
  #transformGizmo: TransformGizmo | null = null;
  #selectionHighlighter: SelectionHighlighter | null = null;
  #canvasAbortController: AbortController | null = null;
  #lastPointerDownModifiers: { ctrlOrMeta: boolean; shift: boolean; alt: boolean } = {
    ctrlOrMeta: false,
    shift: false,
    alt: false,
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

  setConsoleStore(store: ConsoleLogStore): void {
    this.#consoleStore = store;
  }

  setRuntimeFrameHandler(handler: (dtSec: number) => void): void {
    this.#onRuntimeFrame = handler;
  }

  setGizmoInteractionLocked(locked: boolean): void {
    this.#gizmoInteractionLocked = locked;
  }

  setShaderPaused(paused: boolean): void {
    this.#shaderPaused = paused;
  }

  get shadingMode(): ShadingMode {
    return this.#shadingMode;
  }

  get viewportLayout(): ViewportLayout {
    return this.#viewportLayout;
  }

  get pipCameraNodeId(): string | null {
    return this.#pipCameraNodeId;
  }

  get showGrid(): boolean {
    return this.#showGrid;
  }

  get showAxis(): boolean {
    return this.#showAxis;
  }

  getPerformanceMetrics(): PerformanceMetricsSnapshot {
    return {
      ...this.#lastPerformanceMetrics,
      vramBreakdown: { ...this.#lastPerformanceMetrics.vramBreakdown },
      frameTimeHistory: [...this.#lastPerformanceMetrics.frameTimeHistory],
    };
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

  #getTransformableSelectedTargets(): GizmoTargetEntry[] {
    if (this.#gizmoInteractionLocked) return [];
    const selectedIds = this.#state.selectedIds;
    const targets: GizmoTargetEntry[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (!mesh || this.#nodeMeta.isLocked(mesh)) continue;
      const meta = this.#nodeMetaMap.get(mesh);
      if (isGltfSubnodeMetadata(meta)) {
        const rootNode = this.#idMap.getObject<RedGPU.Display.Mesh>(meta.gltfRootId);
        if (rootNode && this.#nodeMeta.isLocked(rootNode)) continue;
      }
      targets.push({ id, mesh });
    }
    return targets;
  }

  getNodeMetadata(node: object): EditorNodeMetadata | null {
    return this.#nodeMetaMap.get(node) ?? null;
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
          const ambientLight = new RedGPU.Light.AmbientLight(
            this.#environmentState.ambientColorHex,
            this.#environmentState.useAmbientLight ? this.#environmentState.ambientLux : 0
          );
          ambientLight.intensityMultiplier = this.#environmentState.useAmbientLight ? 1 : 0;
          scene.lightManager.ambientLight = ambientLight;

          const controller = new RedGPU.Camera.OrbitController(redGPUContext);
          controller.distance = 12;
          controller.tilt = -28;
          controller.pan = 35;

          const flyController = new EditorCameraController(controller);
          flyController.attach(canvas);

          const view = new RedGPU.Display.View3D(redGPUContext, scene, controller, 'EditorMainView');
          view.grid = this.#showGrid;
          view.axis = this.#showAxis;
          redGPUContext.addView(view);

          const gizmo = new TransformGizmo({
            redGPUContext,
            scene,
            view,
            controller,
            canvas,
            state: this.#state,
            eventBus: this.#eventBus,
            getSelectedTargets: () => this.#getTransformableSelectedTargets(),
            onApplyTransforms: (items, mergeKey) => {
              this.#onApplyBatchTransform?.(items, mergeKey);
            },
          });

          const highlighter = new SelectionHighlighter(this.#eventBus, () =>
            this.getSelectedTargets().map((t) => t.mesh)
          );

          const canvasEvents = new AbortController();
          this.#canvasAbortController = canvasEvents;
          redGPUContext.gpuDevice?.addEventListener?.(
            'uncapturederror',
            (event) => {
              const errEvent = event as unknown as { error?: { message?: string } };
              const msg = errEvent.error?.message || 'Unknown WebGPU uncaptured error';
              this.#consoleStore?.push(CONSOLE_LEVEL.ERROR, 'WebGPU', msg);
            },
            { signal: canvasEvents.signal }
          );
          canvas.addEventListener(
            'pointerdown',
            (event) => {
              if (event.button !== 0) return;
              this.#lastPointerDownModifiers.ctrlOrMeta = event.ctrlKey || event.metaKey;
              this.#lastPointerDownModifiers.shift = event.shiftKey;
              this.#lastPointerDownModifiers.alt = event.altKey;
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
          this.#lastPerfEmitMs = this.#lastFrameTimeMs;
          const renderer = new RedGPU.Renderer();
          renderer.start(redGPUContext, (timeMs: number) => {
            const dtMs = Math.max(0, timeMs - this.#lastFrameTimeMs);
            const dt = dtMs * 0.001;
            this.#lastFrameTimeMs = timeMs;
            flyController.update(dt);
            this.#syncLightsFromProxies();
            this.#syncPipCameraFromProxy();
            this.#onRuntimeFrame?.(dt);
            this.#advanceActiveShaderTime(dt);
            gizmo.update();
            this.#recordFrameSample(timeMs, dtMs);
          });

          this.#scene = scene;
          this.#controller = controller;
          this.#cameraFlyController = flyController;
          this.#transformGizmo = gizmo;
          this.#selectionHighlighter = highlighter;
          this.#view = view;
          this.#renderer = renderer;

          this.applyEnvironmentState(this.#environmentState);
          this.applyPostEffectState(this.#postEffectState);
          this.applyWindState(this.#windState);
          this.applyLandscapeState(this.#landscapeState);
          this.#consoleStore?.push(
            CONSOLE_LEVEL.INFO,
            'WebGPU',
            'RedGPUContext and View3D initialized.'
          );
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
          this.#consoleStore?.push(CONSOLE_LEVEL.ERROR, 'WebGPU', this.#initError);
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
      this.#syncQuadOrthoBounds();
      this.#syncPipOrthoBounds();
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
      const primitive = this.#createPrimitiveMesh(kind, options);
      if (!primitive) return null;
      this.#applyInitialFlags(primitive.mesh, options);
      return { node: primitive.mesh, id: primitive.id, metadata: primitive.metadata };
    }

    if (kind === NODE_KIND.PARTICLE_EMITTER) {
      const particleState = options?.particleState
        ? cloneParticleEmitterSnapshot(options.particleState)
        : createDefaultParticleEmitterSnapshot();
      const emitter = new RedGPU.Display.ParticleEmitter(ctx);
      emitter.name = options?.name ?? `ParticleEmitter_${this.#idMap.size + 1}`;
      const id = this.#idMap.register(emitter, options?.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.PARTICLE_EMITTER,
        particleState,
      };
      this.#nodeMetaMap.set(emitter, metadata);
      this.applyParticleState(emitter, particleState);
      this.#attachClickPicking(emitter, id);
      this.#applyInitialFlags(emitter, options);
      return { node: emitter, id, metadata };
    }

    if (kind === NODE_KIND.WATER_LAKE) {
      const lakeState = options?.lakeState
        ? cloneLakeSnapshot(options.lakeState)
        : createDefaultLakeSnapshot();
      const lake = new RedGPU.Water.Lake(ctx, lakeState.width, lakeState.height, 32, 32);
      lake.name = options?.name ?? `WaterLake_${this.#idMap.size + 1}`;
      const id = this.#idMap.register(lake, options?.id);
      const metadata: EditorNodeMetadata = {
        nodeKind: NODE_KIND.WATER_LAKE,
        lakeState,
      };
      this.#nodeMetaMap.set(lake, metadata);
      this.applyLakeState(lake, lakeState);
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
    } else if (kind === NODE_KIND.CAMERA) {
      metadata.cameraState = options?.cameraState
        ? cloneCameraSnapshot(options.cameraState)
        : createDefaultCameraSnapshot();
    }

    this.#applyInitialFlags(mesh, options);
    return { node: mesh, id, metadata };
  }

  #createPrimitiveMesh(
    kind: PrimitiveKind,
    options?: CreateSceneNodeOptions
  ): { mesh: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null {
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

    const castShadow = options?.meshRenderState?.castShadow ?? options?.castShadow ?? true;
    const receiveShadow = options?.meshRenderState?.receiveShadow ?? options?.receiveShadow ?? true;
    const resolvedMeshRenderState: MeshRenderStateSnapshot = {
      ...DEFAULT_MESH_RENDER_STATE,
      ...(options?.meshRenderState ?? {}),
      castShadow,
      receiveShadow,
    };
    const mesh = new RedGPU.Display.Mesh(ctx, geometry, material);
    mesh.name = options?.name ?? `${defaultName}_${this.#idMap.size + 1}`;
    const id = this.#idMap.register(mesh, options?.id);

    const metadata: EditorNodeMetadata = {
      nodeKind: kind,
      primitiveKind: kind,
      geometryAssetId,
      materialAssetId,
      colorHex,
      textureAssetId: pbrState.baseColorTextureId ?? undefined,
      pbrState,
      physicsState: options?.physicsState
        ? clonePhysicsBodySnapshot(options.physicsState)
        : undefined,
      customShaderState: options?.customShaderState
        ? cloneCustomShaderSnapshot(options.customShaderState)
        : undefined,
      meshRenderState: cloneMeshRenderState(resolvedMeshRenderState),
      castShadow,
      receiveShadow,
    };
    this.#nodeMetaMap.set(mesh, metadata);
    this.applyMeshRenderState(mesh, resolvedMeshRenderState);
    this.#attachClickPicking(mesh, id);
    if (this.#shadingMode !== SHADING_MODE.LIT) {
      this.#applyShadingToSubtree(mesh, this.#shadingMode);
    }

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
      cameraState: meta?.cameraState ? cloneCameraSnapshot(meta.cameraState) : undefined,
      physicsState: meta?.physicsState ? clonePhysicsBodySnapshot(meta.physicsState) : undefined,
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
    physicsState?: PhysicsBodySnapshot;
    meshRenderState?: Partial<MeshRenderStateSnapshot>;
    gltfSubnodeOverrides?: Record<string, GltfSubnodeOverride>;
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
        ...(params.physicsState
          ? { physicsState: clonePhysicsBodySnapshot(params.physicsState) }
          : {}),
      };
      this.#nodeMetaMap.set(rootNode, metadata);
      this.#gltfLoaderMap.set(rootNode, loader);

      this.#indexAndBindGltfSubtree(rootNode, id);
      if (params.meshRenderState) {
        const baseState = this.getMeshRenderState(rootNode) ?? cloneMeshRenderState(DEFAULT_MESH_RENDER_STATE);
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
      });
      if (this.#shadingMode !== SHADING_MODE.LIT) {
        this.#applyShadingToSubtree(rootNode, this.#shadingMode);
      }

      return { node: rootNode, id, metadata };
    } catch (err) {
      if (!abortController.signal.aborted) {
        const message = err instanceof Error ? err.message : String(err);
        this.#consoleStore?.push(CONSOLE_LEVEL.ERROR, 'GLTF', `Failed to load "${params.name}": ${message}`);
      }
      throw err;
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

  isMeshRenderTarget(mesh: RedGPU.Display.Mesh): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta) return false;
    return isTextureTargetMetadata(meta) || meta.nodeKind === NODE_KIND.GLTF_MODEL;
  }

  hasMeshMaterial(mesh: RedGPU.Display.Mesh): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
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

  #normalizeCullMode(raw: unknown): MeshCullMode {
    if (raw === MESH_CULL_MODE.FRONT) return MESH_CULL_MODE.FRONT;
    if (raw === MESH_CULL_MODE.NONE) return MESH_CULL_MODE.NONE;
    return MESH_CULL_MODE.BACK;
  }

  #captureLiveMeshRenderState(mesh: RedGPU.Display.Mesh): MeshRenderStateSnapshot {
    const rawMesh = mesh as unknown as {
      opacity?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      ignoreFrustumCulling?: boolean;
      material?: { transparent?: boolean };
      primitiveState?: { cullMode?: string };
    };
    const meta = this.#nodeMetaMap.get(mesh);
    let sampleMat = rawMesh.material;
    let samplePrimitive = rawMesh.primitiveState;
    if (
      (!sampleMat || !samplePrimitive) &&
      meta?.nodeKind === NODE_KIND.GLTF_MODEL &&
      !isGltfSubnodeMetadata(meta)
    ) {
      const subnodes = this.#gltfSubnodeMap.get(mesh);
      if (subnodes) {
        for (const sub of subnodes.values()) {
          const s = sub as unknown as {
            material?: { transparent?: boolean };
            primitiveState?: { cullMode?: string };
          };
          if (!sampleMat && s.material) sampleMat = s.material;
          if (!samplePrimitive && s.primitiveState) samplePrimitive = s.primitiveState;
          if (sampleMat && samplePrimitive) break;
        }
      }
    }

    const rawOpacity = typeof rawMesh.opacity === 'number' && Number.isFinite(rawMesh.opacity)
      ? Math.max(0, Math.min(1, rawMesh.opacity))
      : DEFAULT_MESH_RENDER_STATE.opacity;
    const savedWireCast = this.#savedWireCastShadow.get(mesh);

    return {
      opacity: rawOpacity,
      transparent: Boolean(sampleMat?.transparent ?? DEFAULT_MESH_RENDER_STATE.transparent),
      castShadow:
        savedWireCast !== undefined
          ? savedWireCast
          : typeof rawMesh.castShadow === 'boolean'
            ? rawMesh.castShadow
            : DEFAULT_MESH_RENDER_STATE.castShadow,
      receiveShadow:
        typeof rawMesh.receiveShadow === 'boolean'
          ? rawMesh.receiveShadow
          : DEFAULT_MESH_RENDER_STATE.receiveShadow,
      cullMode: this.#normalizeCullMode(samplePrimitive?.cullMode),
      ignoreFrustumCulling: Boolean(
        rawMesh.ignoreFrustumCulling ?? DEFAULT_MESH_RENDER_STATE.ignoreFrustumCulling
      ),
    };
  }

  getMeshRenderState(mesh: RedGPU.Display.Mesh): MeshRenderStateSnapshot | null {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta || !this.isMeshRenderTarget(mesh)) return null;
    if (meta.meshRenderState) {
      return cloneMeshRenderState(meta.meshRenderState);
    }
    return this.#captureLiveMeshRenderState(mesh);
  }

  #applyRenderStateToSingleMesh(
    target: RedGPU.Display.Mesh,
    state: MeshRenderStateSnapshot,
    applyOpacity: boolean
  ): void {
    const raw = target as unknown as {
      opacity?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      ignoreFrustumCulling?: boolean;
      material?: { transparent?: boolean };
      primitiveState?: { cullMode?: string };
    };
    if (applyOpacity && typeof raw.opacity === 'number') {
      raw.opacity = state.opacity;
    }
    raw.receiveShadow = state.receiveShadow;
    raw.ignoreFrustumCulling = state.ignoreFrustumCulling;
    if (this.#shadingMode === SHADING_MODE.WIREFRAME) {
      this.#savedWireCastShadow.set(target, state.castShadow);
      raw.castShadow = false;
    } else {
      raw.castShadow = state.castShadow;
    }
    if (raw.material) {
      raw.material.transparent = state.transparent;
    }
    if (raw.primitiveState) {
      raw.primitiveState.cullMode = state.cullMode;
    }
  }

  applyMeshRenderState(
    mesh: RedGPU.Display.Mesh,
    state: MeshRenderStateSnapshot
  ): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta || !this.isMeshRenderTarget(mesh)) return false;

    const normalized: MeshRenderStateSnapshot = {
      opacity: Math.max(0, Math.min(1, Number.isFinite(state.opacity) ? state.opacity : 1)),
      transparent: Boolean(state.transparent),
      castShadow: Boolean(state.castShadow),
      receiveShadow: Boolean(state.receiveShadow),
      cullMode: this.#normalizeCullMode(state.cullMode),
      ignoreFrustumCulling: Boolean(state.ignoreFrustumCulling),
    };

    meta.meshRenderState = cloneMeshRenderState(normalized);
    meta.castShadow = normalized.castShadow;
    meta.receiveShadow = normalized.receiveShadow;

    const isGltfRoot = meta.nodeKind === NODE_KIND.GLTF_MODEL && !isGltfSubnodeMetadata(meta);
    if (isGltfRoot) {
      // Root opacity propagates down via RedGPU getCombinedOpacity()
      (mesh as unknown as { opacity: number }).opacity = normalized.opacity;
      this.#applyRenderStateToSingleMesh(mesh, normalized, false);
      const subnodes = this.#gltfSubnodeMap.get(mesh);
      if (subnodes) {
        for (const sub of subnodes.values()) {
          this.#applyRenderStateToSingleMesh(sub, normalized, false);
          const subMeta = this.#nodeMetaMap.get(sub);
          if (subMeta) {
            const prevSub = subMeta.meshRenderState ?? this.#captureLiveMeshRenderState(sub);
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

    this.#applyRenderStateToSingleMesh(mesh, normalized, true);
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

    const effectiveAmbientLux = normalized.useAmbientLight ? normalized.ambientLux : 0;
    const ambientMultiplier = normalized.useAmbientLight ? 1 : 0;
    if (!scene.lightManager.ambientLight) {
      const ambientLight = new RedGPU.Light.AmbientLight(
        normalized.ambientColorHex,
        effectiveAmbientLux
      );
      ambientLight.intensityMultiplier = ambientMultiplier;
      scene.lightManager.ambientLight = ambientLight;
    } else {
      scene.lightManager.ambientLight.color.setColorByHEX(normalized.ambientColorHex);
      scene.lightManager.ambientLight.lux = effectiveAmbientLux;
      scene.lightManager.ambientLight.intensityMultiplier = ambientMultiplier;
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

  getPostEffectState(): PostEffectSnapshot {
    return clonePostEffectSnapshot(this.#postEffectState);
  }

  applyPostEffectState(nextState: PostEffectSnapshot): boolean {
    const ctx = this.#redGPUContext;
    const view = this.#view;
    const normalized = clonePostEffectSnapshot(nextState);
    this.#postEffectState = normalized;

    if (!ctx || !view) return false;

    const aa = ctx.antialiasingManager;
    if (normalized.aaMode === AA_MODE.MSAA) {
      aa.useMSAA = true;
    } else {
      // Explicitly disable MSAA first so RedGPU regenerates msaaID and rebuilds
      // GBuffer textures, HZB bind groups, and pipelines for sampleCount=1.
      if (aa.useMSAA) {
        aa.useMSAA = false;
      }
      if (normalized.aaMode === AA_MODE.TAA) {
        aa.useTAA = true;
      } else if (normalized.aaMode === AA_MODE.FXAA) {
        aa.useFXAA = true;
      } else {
        aa.useTAA = false;
        aa.useFXAA = false;
      }
    }

    const bem = view.builtInEffectManager;
    bem.useBloom = normalized.useBloom;
    if (normalized.useBloom) {
      const bloom = bem.bloom;
      bloom.threshold = normalized.bloomThreshold;
      bloom.intensity = normalized.bloomIntensity;
      bloom.radius = normalized.bloomRadius;
    }

    bem.useSSAO = normalized.useSSAO;
    if (normalized.useSSAO) {
      const ssao = bem.ssao;
      ssao.radius = normalized.ssaoRadius;
      ssao.intensity = normalized.ssaoIntensity;
    }

    bem.useSSR = normalized.useSSR;
    if (normalized.useSSR) {
      const ssr = bem.ssr;
      ssr.reflectionIntensity = normalized.ssrIntensity;
      ssr.maxDistance = normalized.ssrMaxDistance;
    }

    bem.useDOF = normalized.useDOF;
    if (normalized.useDOF) {
      const dof = bem.dof;
      dof.focusDistance = normalized.dofFocusDistance;
      dof.aperture = normalized.dofAperture;
      dof.focalLength = normalized.dofFocalLength;
    }

    bem.useFog = normalized.useFog;
    if (normalized.useFog) {
      const fog = bem.fog;
      fog.density = normalized.fogDensity;
      fog.nearDistance = normalized.fogNear;
      fog.farDistance = Math.max(normalized.fogNear + 0.1, normalized.fogFar);
      fog.fogColor.setColorByHEX(normalized.fogColorHex);
    }

    bem.useHeightFog = normalized.useHeightFog;
    if (normalized.useHeightFog) {
      const heightFog = bem.heightFog;
      heightFog.density = normalized.heightFogDensity;
      heightFog.baseHeight = normalized.heightFogBaseHeight;
      heightFog.height = Math.max(0.1, normalized.heightFogHeight);
      heightFog.farDistance = Math.max(0.1, normalized.heightFogFar);
      heightFog.fogColor.setColorByHEX(normalized.heightFogColorHex);
    }

    bem.useLensFlare = normalized.useLensFlare;
    if (normalized.useLensFlare) {
      const lensFlare = bem.lensFlare;
      lensFlare.intensity = normalized.lensFlareIntensity;
      lensFlare.threshold = normalized.lensFlareThreshold;
    }

    bem.useLensDistortion = normalized.useLensDistortion;
    if (normalized.useLensDistortion) {
      bem.lensDistortion.distortion = normalized.lensDistortionStrength;
    }

    bem.useVignetting = normalized.useVignetting;
    if (normalized.useVignetting) {
      bem.vignetting.intensity = normalized.vignettingIntensity;
    }

    bem.useChromaticAberration = normalized.useChromaticAberration;
    if (normalized.useChromaticAberration) {
      bem.chromaticAberration.intensity = normalized.chromaticIntensity;
    }

    bem.useFilmGrain = normalized.useFilmGrain;
    if (normalized.useFilmGrain) {
      bem.filmGrain.filmGrainIntensity = normalized.filmGrainIntensity;
    }

    this.#syncGeneralPostEffects(ctx, view, normalized.generalEffects);

    return true;
  }

  getCameraState(mesh: RedGPU.Display.Mesh): CameraSnapshot | null {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.CAMERA) return null;
    return meta.cameraState ? cloneCameraSnapshot(meta.cameraState) : createDefaultCameraSnapshot();
  }

  applyCameraState(mesh: RedGPU.Display.Mesh, nextState: CameraSnapshot): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.CAMERA) return false;
    const normalized = cloneCameraSnapshot(nextState);
    meta.cameraState = normalized;

    const nodeId = this.#idMap.getId(mesh);
    if (nodeId && nodeId === this.#pipCameraNodeId && this.#pipView) {
      const wantsOrtho = normalized.projection === 'orthographic';
      const cam = wantsOrtho ? this.#pipOrthoCamera : this.#pipPerspCamera;
      if (cam && this.#pipView.camera !== cam) {
        this.#pipView.camera = cam;
      }
      this.#syncPipCameraProperties(normalized);
      this.#syncPipCameraFromProxy();
    }
    return true;
  }

  setShadingMode(mode: ShadingMode): void {
    this.#shadingMode = mode;
    if (this.#scene) {
      this.#applyShadingToSubtree(this.#scene, mode);
    }
    this.#emitViewportConfig();
  }

  setShowGrid(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.#showGrid === next) return;
    this.#showGrid = next;
    if (this.#view) {
      this.#view.grid = next;
    }
    for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
      this.#quadAuxViews[i].grid = next;
    }
    this.#emitViewportConfig();
  }

  setShowAxis(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.#showAxis === next) return;
    this.#showAxis = next;
    if (this.#view) {
      this.#view.axis = next;
    }
    for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
      this.#quadAuxViews[i].axis = next;
    }
    this.#emitViewportConfig();
  }

  setViewportLayout(layout: ViewportLayout): void {
    this.#viewportLayout = layout;
    const ctx = this.#redGPUContext;
    const view = this.#view;
    const scene = this.#scene;
    if (!ctx || !view || !scene) {
      this.#emitViewportConfig();
      return;
    }

    if (layout === VIEWPORT_LAYOUT.QUAD) {
      view.setPosition(0, 0);
      view.setSize('50%', '50%');

      if (this.#quadAuxViews.length === 0) {
        const defs: Array<{
          name: string;
          x: string | number;
          y: string | number;
          pos: [number, number, number];
        }> = [
          { name: 'EditorTopView', x: '50%', y: 0, pos: [0, 18, 0.001] },
          { name: 'EditorFrontView', x: 0, y: '50%', pos: [0, 0, 18] },
          { name: 'EditorRightView', x: '50%', y: '50%', pos: [18, 0, 0] },
        ];

        for (let i = 0; i < defs.length; i += 1) {
          const def = defs[i];
          const ortho = new RedGPU.Camera.OrthographicCamera();
          ortho.nearClipping = 0.1;
          ortho.farClipping = 250;
          ortho.setPosition(def.pos[0], def.pos[1], def.pos[2]);
          ortho.lookAt(0, 0, 0);

          const auxView = new RedGPU.Display.View3D(ctx, scene, ortho, def.name);
          auxView.grid = this.#showGrid;
          auxView.axis = this.#showAxis;
          auxView.setPosition(def.x, def.y);
          auxView.setSize('50%', '50%');
          this.#quadAuxViews.push(auxView);
        }
      }

      for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
        const auxView = this.#quadAuxViews[i];
        auxView.grid = this.#showGrid;
        auxView.axis = this.#showAxis;
        if (!ctx.viewList.includes(auxView)) {
          ctx.addView(auxView);
        }
      }
      this.#syncQuadOrthoBounds();

      // Keep PIP overlay above aux views when active
      if (this.#pipCameraNodeId && this.#pipView && ctx.viewList.includes(this.#pipView)) {
        ctx.removeView(this.#pipView);
        ctx.addView(this.#pipView);
      }
    } else {
      this.#detachQuadAuxViews();
      view.setPosition(0, 0);
      view.setSize('100%', '100%');
    }

    this.#emitViewportConfig();
  }

  applyCameraPreset(preset: CameraPreset): void {
    const controller = this.#controller;
    if (!controller) return;

    if (preset === CAMERA_PRESET.TOP) {
      controller.pan = 0;
      controller.tilt = -89.9;
      controller.distance = 16;
    } else if (preset === CAMERA_PRESET.FRONT) {
      controller.pan = 0;
      controller.tilt = 0;
      controller.distance = 14;
    } else if (preset === CAMERA_PRESET.RIGHT) {
      controller.pan = 90;
      controller.tilt = 0;
      controller.distance = 14;
    } else if (preset === CAMERA_PRESET.ISOMETRIC) {
      controller.pan = 45;
      controller.tilt = -35.264;
      controller.distance = 15;
    } else {
      controller.pan = 35;
      controller.tilt = -28;
      controller.distance = 12;
    }
  }

  setPipCameraNode(nodeId: string | null): void {
    const ctx = this.#redGPUContext;
    const scene = this.#scene;
    if (!nodeId || !ctx || !scene) {
      this.#pipCameraNodeId = null;
      this.#detachPipView();
      this.#emitViewportConfig();
      return;
    }

    const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    const meta = mesh ? this.#nodeMetaMap.get(mesh) : null;
    if (!mesh || !meta || meta.nodeKind !== NODE_KIND.CAMERA) {
      this.#pipCameraNodeId = null;
      this.#detachPipView();
      this.#emitViewportConfig();
      return;
    }

    this.#pipCameraNodeId = nodeId;
    const state = this.getCameraState(mesh) ?? createDefaultCameraSnapshot();

    if (!this.#pipPerspCamera) {
      this.#pipPerspCamera = new RedGPU.Camera.PerspectiveCamera();
    }
    if (!this.#pipOrthoCamera) {
      this.#pipOrthoCamera = new RedGPU.Camera.OrthographicCamera();
    }

    const cam =
      state.projection === 'orthographic'
        ? this.#pipOrthoCamera
        : this.#pipPerspCamera;

    if (!this.#pipView) {
      const pipView = new RedGPU.Display.View3D(ctx, scene, cam, 'EditorCameraPIP');
      pipView.grid = false;
      pipView.axis = false;
      pipView.setPosition('72%', '72%');
      pipView.setSize('26%', '26%');
      this.#pipView = pipView;
    } else {
      this.#pipView.camera = cam;
    }

    if (ctx.viewList.includes(this.#pipView)) {
      ctx.removeView(this.#pipView);
    }
    ctx.addView(this.#pipView);

    this.#syncPipCameraProperties(state);
    this.#syncPipCameraFromProxy();
    this.#emitViewportConfig();
  }

  syncWaterRegistration(node: object, attached: boolean): void {
    const scene = this.#scene;
    if (!scene) return;

    const meta = this.#nodeMetaMap.get(node);
    if (meta?.nodeKind === NODE_KIND.WATER_LAKE) {
      const lake = node as unknown as RedGPU.Water.Lake;
      const lakeAsChild = node as unknown as RedGPU.Display.Mesh;
      if (attached) {
        if (scene.children.includes(lakeAsChild) && !scene.waterChildren.includes(lake)) {
          scene.addWater(lake);
        }
      } else if (scene.waterChildren.includes(lake)) {
        if (scene.children.includes(lakeAsChild)) {
          scene.removeWater(lake);
        } else {
          const prevParent = (
            lakeAsChild as unknown as {
              parent?: { addChild?: (child: RedGPU.Display.Mesh) => unknown } | null;
            }
          ).parent;
          scene.addChild(lakeAsChild);
          scene.removeWater(lake);
          if (
            prevParent &&
            prevParent !== (scene as unknown) &&
            typeof prevParent.addChild === 'function'
          ) {
            prevParent.addChild(lakeAsChild);
          }
        }
      }
    }

    const container = node as { children?: object[] };
    if (Array.isArray(container.children)) {
      for (let i = 0; i < container.children.length; i += 1) {
        this.syncWaterRegistration(container.children[i], attached);
      }
    }
  }

  getWindState(): WindSnapshot {
    return cloneWindSnapshot(this.#windState);
  }

  applyWindState(nextState: WindSnapshot): boolean {
    const normalized = cloneWindSnapshot(nextState);
    this.#windState = normalized;
    const scene = this.#scene;
    if (!scene) return false;

    const wm = scene.windManager;
    wm.enabled = normalized.enabled;
    wm.directionAngle = normalized.directionAngle;
    wm.speed = Math.max(0, normalized.speed);
    wm.strength = Math.max(0, normalized.strength);
    return true;
  }

  getLandscapeState(): LandscapeSnapshot {
    return cloneLandscapeSnapshot(this.#landscapeState);
  }

  applyLandscapeState(nextState: LandscapeSnapshot): boolean {
    const normalized = cloneLandscapeSnapshot(nextState);
    const prevWorldSize = this.#landscapeState.worldSize;
    this.#landscapeState = normalized;
    const ctx = this.#redGPUContext;
    const scene = this.#scene;
    if (!ctx || !scene) return false;

    if (!normalized.enabled) {
      if (this.#landscape) {
        scene.landscape = null;
        this.#landscape.destroy();
        this.#landscape = null;
      }
      return true;
    }

    if (this.#landscape && prevWorldSize !== normalized.worldSize) {
      scene.landscape = null;
      this.#landscape.destroy();
      this.#landscape = null;
    }

    if (!this.#landscape) {
      const worldSize = Math.max(32, normalized.worldSize);
      this.#landscape = new RedGPU.Landscape.Landscape(ctx, worldSize);
      scene.landscape = this.#landscape;
    }

    this.#landscape.heightScale = Math.max(0, normalized.heightScale);
    this.#landscape.debuggerManager.landscapeWireframe = normalized.wireframe;
    return true;
  }

  getPhysicsState(mesh: RedGPU.Display.Mesh): PhysicsBodySnapshot | null {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta) return null;
    if (
      !meta.primitiveKind &&
      meta.nodeKind !== NODE_KIND.GLTF_MODEL &&
      meta.nodeKind !== NODE_KIND.GROUP
    ) {
      return null;
    }
    if (meta.physicsState) {
      return clonePhysicsBodySnapshot(meta.physicsState);
    }
    return createDefaultPhysicsBodySnapshot(this.#defaultColliderShapeForNode(meta));
  }

  applyPhysicsState(mesh: RedGPU.Display.Mesh, nextState: PhysicsBodySnapshot): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta) return false;
    meta.physicsState = clonePhysicsBodySnapshot(nextState);
    return true;
  }

  getParticleState(mesh: RedGPU.Display.Mesh): ParticleEmitterSnapshot | null {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.PARTICLE_EMITTER) return null;
    return meta.particleState
      ? cloneParticleEmitterSnapshot(meta.particleState)
      : createDefaultParticleEmitterSnapshot();
  }

  applyParticleState(mesh: RedGPU.Display.Mesh, nextState: ParticleEmitterSnapshot): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.PARTICLE_EMITTER) return false;
    const normalized = cloneParticleEmitterSnapshot(nextState);
    meta.particleState = normalized;

    const emitter = mesh as unknown as RedGPU.Display.ParticleEmitter;
    emitter.particleNum = Math.max(1, Math.min(50000, Math.round(normalized.particleNum)));
    emitter.minLife = Math.max(0.05, normalized.minLife);
    emitter.maxLife = Math.max(emitter.minLife, normalized.maxLife);
    emitter.minStartScale = Math.max(0.01, normalized.minStartScale);
    emitter.maxStartScale = Math.max(emitter.minStartScale, normalized.maxStartScale);
    emitter.minEndScale = Math.max(0, normalized.minEndScale);
    emitter.maxEndScale = Math.max(emitter.minEndScale, normalized.maxEndScale);
    emitter.minEndY = normalized.minEndY;
    emitter.maxEndY = Math.max(normalized.minEndY, normalized.maxEndY);
    emitter.useBillboard = normalized.useBillboard;
    return true;
  }

  getLakeState(mesh: RedGPU.Display.Mesh): LakeSnapshot | null {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.WATER_LAKE) return null;
    return meta.lakeState ? cloneLakeSnapshot(meta.lakeState) : createDefaultLakeSnapshot();
  }

  applyLakeState(mesh: RedGPU.Display.Mesh, nextState: LakeSnapshot): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.WATER_LAKE) return false;
    const normalized = cloneLakeSnapshot(nextState);
    meta.lakeState = normalized;

    const lake = mesh as unknown as RedGPU.Water.Lake;
    lake.waveAmplitude = Math.max(0, normalized.waveAmplitude);
    lake.waveWavelength = Math.max(0.1, normalized.waveWavelength);
    lake.interactionEnabled = normalized.interactionEnabled;
    lake.material.baseColor.setColorByHEX(normalized.baseColorHex);
    lake.material.deepColor.setColorByHEX(normalized.deepColorHex);
    lake.material.opacity = Math.max(0, Math.min(1, normalized.opacity));
    lake.material.roughness = Math.max(0, Math.min(1, normalized.roughness));
    lake.material.refractionStrength = Math.max(0, Math.min(1, normalized.refractionStrength));
    lake.material.flowRateScale = Math.max(0, normalized.flowRateScale);
    return true;
  }

  getCustomShaderState(mesh: RedGPU.Display.Mesh): CustomShaderSnapshot | null {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!isTextureTargetMetadata(meta)) return null;
    return meta.customShaderState
      ? cloneCustomShaderSnapshot(meta.customShaderState)
      : createDefaultCustomShaderSnapshot();
  }

  async applyCustomShaderStateAsync(
    mesh: RedGPU.Display.Mesh,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    const ctx = this.#redGPUContext;
    const meta = this.#nodeMetaMap.get(mesh);
    const nodeId = this.#idMap.getId(mesh) ?? 'unknown';
    if (!ctx || !isTextureTargetMetadata(meta)) {
      return { ok: false, error: 'ShaderMaterial target is unavailable.' };
    }

    const normalized = cloneCustomShaderSnapshot(nextState);

    if (!normalized.enabled) {
      const prevShader =
        mesh.material instanceof RedGPU.Material.ShaderMaterial ? mesh.material : null;
      const savedPbr = this.#savedPbrBeforeShader.get(mesh);
      if (savedPbr) {
        mesh.material = savedPbr;
        this.#savedPbrBeforeShader.delete(mesh);
      } else {
        this.applyPBRMaterialState(
          mesh,
          meta.pbrState ?? createDefaultPBRMaterialSnapshot(meta.colorHex ?? '#5b8def')
        );
      }
      this.#activeShaderMeshes.delete(mesh);
      if (prevShader && prevShader !== (mesh.material as unknown)) {
        prevShader.destroy();
      }
      meta.customShaderState = normalized;
      this.#eventBus.emit(EDITOR_EVENT.SHADER_COMPILED, {
        targetId: nodeId,
        ok: true,
        error: null,
      });
      return { ok: true, error: null };
    }

    let candidate: RedGPU.Material.ShaderMaterial | null = null;
    try {
      const uniformMap = buildRedGpuUniformMap(normalized.uniforms, normalized.fragmentBody);
      candidate = new RedGPU.Material.ShaderMaterial(ctx, {
        label: normalized.label || 'CustomShader',
        fragmentBody: normalized.fragmentBody,
        ...(normalized.helpers.trim() ? { helpers: normalized.helpers.trim() } : {}),
        uniforms: uniformMap,
        transparent: normalized.transparent,
      });

      const shaderMod = (
        candidate as unknown as {
          gpuRenderInfo?: { fragmentShaderModule?: GPUShaderModule };
        }
      ).gpuRenderInfo?.fragmentShaderModule;

      if (shaderMod && typeof shaderMod.getCompilationInfo === 'function') {
        const compInfo = await shaderMod.getCompilationInfo();
        const errText = formatWgslCompilationMessages(compInfo.messages);
        if (errText) {
          candidate.destroy();
          this.#consoleStore?.push(CONSOLE_LEVEL.ERROR, 'WGSL', errText);
          this.#eventBus.emit(EDITOR_EVENT.SHADER_COMPILED, {
            targetId: nodeId,
            ok: false,
            error: errText,
          });
          return { ok: false, error: errText };
        }
      }

      if (mesh.material instanceof RedGPU.Material.PBRMaterial && !this.#savedPbrBeforeShader.has(mesh)) {
        this.#savedPbrBeforeShader.set(mesh, mesh.material);
      }
      const prevShader =
        mesh.material instanceof RedGPU.Material.ShaderMaterial ? mesh.material : null;
      mesh.material = candidate;
      this.#savedLitMaterials.delete(mesh);
      this.#activeShaderMeshes.add(mesh);
      if (prevShader && prevShader !== candidate) {
        prevShader.destroy();
      }

      meta.customShaderState = normalized;
      this.#eventBus.emit(EDITOR_EVENT.SHADER_COMPILED, {
        targetId: nodeId,
        ok: true,
        error: null,
      });
      return { ok: true, error: null };
    } catch (err) {
      if (candidate) {
        try {
          candidate.destroy();
        } catch {
          // Ignore partial destruction failure.
        }
      }
      const message = err instanceof Error ? err.message : String(err);
      this.#consoleStore?.push(CONSOLE_LEVEL.ERROR, 'WGSL', message);
      this.#eventBus.emit(EDITOR_EVENT.SHADER_COMPILED, {
        targetId: nodeId,
        ok: false,
        error: message,
      });
      return { ok: false, error: message };
    }
  }

  updateCustomShaderUniform(
    mesh: RedGPU.Display.Mesh,
    name: string,
    value: number | number[]
  ): boolean {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!meta?.customShaderState) return false;
    if (mesh.material instanceof RedGPU.Material.ShaderMaterial) {
      mesh.material.setUniform(name, value);
    }
    const existing = meta.customShaderState.uniforms.find((u) => u.name === name);
    if (existing) {
      existing.value = Array.isArray(value) ? [...value] : value;
    }
    return true;
  }

  getGltfInspection(mesh: RedGPU.Display.Mesh): GltfInspectionInfo | null {
    const loader = this.#gltfLoaderMap.get(mesh);
    if (!loader) return null;

    const submeshes: GltfInspectionInfo['submeshes'] = [];
    const walk = (node: object) => {
      const m = node as {
        name?: string;
        geometry?: { indexBuffer?: { indexCount?: number }; vertexBuffer?: { vertexCount?: number } };
        material?: { name?: string };
        children?: object[];
      };
      if (node !== mesh && m.geometry) {
        const indices = m.geometry.indexBuffer?.indexCount ?? 0;
        const verts = m.geometry.vertexBuffer?.vertexCount ?? 0;
        const tri = indices > 0 ? Math.round(indices / 3) : Math.round(verts / 3);
        const subMeta = this.#nodeMetaMap.get(node);
        submeshes.push({
          name: m.name || `Submesh_${submeshes.length + 1}`,
          triangleCount: tri,
          materialName: m.material?.name || 'DefaultPBR',
          nodeId: this.#idMap.getId(node) ?? undefined,
          nodePath: subMeta?.gltfNodePath,
        });
      }
      if (Array.isArray(m.children)) {
        for (let i = 0; i < m.children.length; i += 1) {
          walk(m.children[i]);
        }
      }
    };
    walk(mesh);

    const parsedMats = loader.parsingResult?.materials ?? [];
    const materials = parsedMats.map((mat, index) => ({
      index,
      name: mat.name || `Material_${index + 1}`,
      baseColorHex: colorFloatArrayToHex(mat.baseColorFactor ?? [1, 1, 1, 1]),
      metallic: mat.metallicFactor ?? 1,
      roughness: mat.roughnessFactor ?? 1,
    }));

    const variants = [...(loader.materialVariants ?? [])];
    const activeVariant = loader.activeMaterialVariant ?? null;

    const parsedAnims = loader.parsingResult?.animations ?? [];
    const animations = parsedAnims.map((clip, index) => ({
      index,
      name:
        (clip as unknown as { name?: string }).name ||
        (clip as unknown as { clipName?: string }).clipName ||
        `Clip_${index + 1}`,
    }));

    const activeClip = loader.activeAnimations?.[0]?.targetGLTFParsedSingleClip;
    const activeAnimationIndex = activeClip
      ? parsedAnims.findIndex((c) => c === activeClip)
      : -1;

    return {
      submeshes,
      materials,
      variants,
      activeVariant,
      animations,
      activeAnimationIndex: activeAnimationIndex >= 0 ? activeAnimationIndex : null,
    };
  }

  getGltfSubnodeInspection(mesh: RedGPU.Display.Mesh): GltfSubnodeInspectionInfo | null {
    const meta = this.#nodeMetaMap.get(mesh);
    if (!isGltfSubnodeMetadata(meta)) return null;

    const rootNode = this.#idMap.getObject<RedGPU.Display.Mesh>(meta.gltfRootId);
    const rootName = rootNode?.name || 'GLTFModel';
    const breadcrumbs: GltfSubnodeBreadcrumbItem[] = [];
    let current: object | null = mesh;
    let guard = 0;
    while (current && guard < 128) {
      const cid = this.#idMap.getId(current);
      const cname = (current as { name?: string }).name || (cid ? cid.slice(0, 8) : 'Node');
      if (cid) {
        breadcrumbs.push({ id: cid, name: cname });
      }
      if (current === rootNode) break;
      current = this.findParentContainer(current);
      guard += 1;
    }
    breadcrumbs.reverse();

    const m = mesh as unknown as {
      geometry?: { indexBuffer?: { indexCount?: number }; vertexBuffer?: { vertexCount?: number } };
      material?: {
        name?: string;
        baseColorFactor?: number[];
        color?: { hex?: string };
        metallicFactor?: number;
        roughnessFactor?: number;
        baseColorTexture?: { src?: unknown; cacheKey?: string };
        normalTexture?: { src?: unknown; cacheKey?: string };
        metallicRoughnessTexture?: { src?: unknown; cacheKey?: string };
        occlusionTexture?: { src?: unknown; cacheKey?: string };
        emissiveTexture?: { src?: unknown; cacheKey?: string };
      };
    };

    let vertexCount: number | null = null;
    let triangleCount: number | null = null;
    if (m.geometry) {
      const verts = m.geometry.vertexBuffer?.vertexCount ?? 0;
      const indices = m.geometry.indexBuffer?.indexCount ?? 0;
      vertexCount = verts;
      triangleCount = indices > 0 ? Math.round(indices / 3) : Math.round(verts / 3);
    }

    const mat = m.material;
    const textureNames: string[] = [];
    const textureSlots: Array<[string, { src?: unknown; cacheKey?: string } | undefined]> = [
      ['BaseColor', mat?.baseColorTexture],
      ['Normal', mat?.normalTexture],
      ['MetallicRoughness', mat?.metallicRoughnessTexture],
      ['Occlusion', mat?.occlusionTexture],
      ['Emissive', mat?.emissiveTexture],
    ];
    for (let i = 0; i < textureSlots.length; i += 1) {
      const [slotLabel, tex] = textureSlots[i];
      if (tex) {
        const key = typeof tex.cacheKey === 'string' && tex.cacheKey ? ` (${tex.cacheKey})` : '';
        textureNames.push(`${slotLabel}${key}`);
      }
    }

    let baseColorHex: string | null = null;
    if (Array.isArray(mat?.baseColorFactor)) {
      baseColorHex = colorFloatArrayToHex(mat.baseColorFactor);
    } else if (typeof mat?.color?.hex === 'string') {
      baseColorHex = mat.color.hex;
    }

    return {
      rootId: meta.gltfRootId,
      rootName,
      nodePath: meta.gltfNodePath,
      role: meta.gltfSubnodeRole,
      breadcrumbs,
      vertexCount,
      triangleCount,
      materialName: mat ? mat.name || 'DefaultPBR' : null,
      baseColorHex,
      metallic: typeof mat?.metallicFactor === 'number' ? mat.metallicFactor : null,
      roughness: typeof mat?.roughnessFactor === 'number' ? mat.roughnessFactor : null,
      textureNames,
    };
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
      const visible = this.#nodeMeta.isVisible(subnode);
      const initialRenderState = this.#initialGltfRenderStates.get(subnode);
      const currentRenderState = this.getMeshRenderState(subnode) ?? undefined;
      const diff = computeGltfSubnodeOverride(
        initial,
        current,
        visible,
        1e-5,
        initialRenderState,
        currentRenderState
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
        this.#nodeMeta.setVisible(subnode, ov.visible);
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

  async startPhysicsSimulationAsync(): Promise<void> {
    this.stopPhysicsSimulation();
    const scene = this.#scene;
    if (!scene) return;

    const targets: Array<{ mesh: RedGPU.Display.Mesh; state: PhysicsBodySnapshot }> = [];
    const collect = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const nodes = this.getUserSceneChildren(container);
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        const meta = this.#nodeMetaMap.get(n);
        if (meta?.physicsState?.enabled) {
          targets.push({ mesh: n, state: meta.physicsState });
        }
        collect(n);
      }
    };
    collect();

    if (targets.length === 0) return;

    const { RapierPhysics } = await import('redgpu/physics/rapier');
    if (this.#scene !== scene) return;

    const physics = new RapierPhysics();
    await physics.init();
    if (this.#scene !== scene) {
      physics.destroy();
      return;
    }

    for (let i = 0; i < targets.length; i += 1) {
      const { mesh, state } = targets[i];
      const body = physics.createBody(mesh, {
        type: state.bodyType,
        shape: state.shape,
        mass: state.mass,
        friction: state.friction,
        restitution: state.restitution,
        linearDamping: state.linearDamping,
        angularDamping: state.angularDamping,
        isSensor: state.isSensor,
      });
      this.#activePhysicsBodies.push(body);
    }

    this.#physicsWorld = physics;
  }

  stepPhysicsSimulation(dtSec: number): void {
    if (this.#physicsWorld) {
      this.#physicsWorld.step(dtSec);
    }
  }

  stopPhysicsSimulation(): void {
    if (this.#physicsWorld) {
      for (let i = 0; i < this.#activePhysicsBodies.length; i += 1) {
        try {
          this.#physicsWorld.removeBody(this.#activePhysicsBodies[i]);
        } catch {
          // Ignore already removed body.
        }
      }
      this.#activePhysicsBodies.length = 0;
      this.#physicsWorld.destroy?.();
      this.#physicsWorld = null;
    }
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
    this.syncWaterRegistration(mesh, false);
    const asMesh = mesh as RedGPU.Display.Mesh;
    this.#activeShaderMeshes.delete(asMesh);
    this.#savedPbrBeforeShader.delete(mesh);
    this.#gltfLoaderMap.delete(mesh);
    this.#gltfSubnodeMap.delete(mesh);
    this.#initialGltfTransforms.delete(mesh);
    this.#initialGltfRenderStates.delete(mesh);
    this.#gltfInternalSubmeshes.delete(mesh);
    if (asMesh.material instanceof RedGPU.Material.ShaderMaterial) {
      asMesh.material.destroy();
    }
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

  getHierarchyChildren(container?: { children: RedGPU.Display.Mesh[] }): RedGPU.Display.Mesh[] {
    const targetContainer = container ?? this.#scene;
    if (!targetContainer) return [];
    const result: RedGPU.Display.Mesh[] = [];
    const children = targetContainer.children;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (!isEditorInternal(child)) {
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
      const mm = (m as unknown as { modelMatrix?: ArrayLike<number> }).modelMatrix;
      const hasWorldMatrix =
        mm &&
        typeof mm.length === 'number' &&
        mm.length >= 16 &&
        Number.isFinite(mm[12]) &&
        Number.isFinite(mm[13]) &&
        Number.isFinite(mm[14]);
      const worldX = hasWorldMatrix ? mm[12] : m.x;
      const worldY = hasWorldMatrix ? mm[13] : m.y;
      const worldZ = hasWorldMatrix ? mm[14] : m.z;
      const halfX = Math.max(0.5, Math.abs(m.scaleX) * 0.75);
      const halfY = Math.max(0.5, Math.abs(m.scaleY) * 0.75);
      const halfZ = Math.max(0.5, Math.abs(m.scaleZ) * 0.75);
      if (worldX - halfX < minX) minX = worldX - halfX;
      if (worldY - halfY < minY) minY = worldY - halfY;
      if (worldZ - halfZ < minZ) minZ = worldZ - halfZ;
      if (worldX + halfX > maxX) maxX = worldX + halfX;
      if (worldY + halfY > maxY) maxY = worldY + halfY;
      if (worldZ + halfZ > maxZ) maxZ = worldZ + halfZ;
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
    this.#detachQuadAuxViews();
    this.#detachPipView();
    this.#quadAuxViews.length = 0;
    this.#pipView = null;
    this.#pipPerspCamera = null;
    this.#pipOrthoCamera = null;
    if (this.#unlitOverrideMaterial) {
      this.#unlitOverrideMaterial.destroy();
      this.#unlitOverrideMaterial = null;
    }
    this.#savedLitMaterials = new WeakMap();
    this.#savedWireCastShadow = new WeakMap();
    this.stopPhysicsSimulation();
    if (this.#landscape) {
      if (this.#scene) {
        this.#scene.landscape = null;
      }
      this.#landscape.destroy();
      this.#landscape = null;
    }
    this.#activeShaderMeshes.clear();
    this.#savedPbrBeforeShader = new WeakMap();
    this.#gltfLoaderMap = new WeakMap();
    this.#gltfSubnodeMap = new WeakMap();
    this.#initialGltfTransforms = new WeakMap();
    this.#initialGltfRenderStates = new WeakMap();
    this.#shaderElapsedSec = 0;
    this.#shaderPaused = false;
    this.#gizmoInteractionLocked = false;
    this.#windState = createDefaultWindSnapshot();
    this.#landscapeState = createDefaultLandscapeSnapshot();
    this.#pipCameraNodeId = null;
    this.#generalEffectInstances.clear();
    this.#activeGeneralEffectSignature = '';
    this.#postEffectState = createDefaultPostEffectSnapshot();
    this.#frameRingCursor = 0;
    this.#frameRingCount = 0;
    this.#fpsAccumFrames = 0;
    this.#fpsAccumMs = 0;
    this.#lastPerformanceMetrics = createEmptyPerformanceMetrics();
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

  #isGltfRootOrSubnodeSelected(rootId: string): boolean {
    const selectedIds = this.#state.selectedIds;
    for (let i = 0; i < selectedIds.length; i += 1) {
      const selectedId = selectedIds[i];
      if (selectedId === rootId) return true;
      const selectedObj = this.#idMap.getObject(selectedId);
      if (selectedObj) {
        const meta = this.#nodeMetaMap.get(selectedObj);
        if (meta?.gltfRootId === rootId) return true;
      }
    }
    return false;
  }

  #bindPickingHandler(
    node: RedGPU.Display.Mesh,
    lockTarget: object,
    resolveSelectId: () => string
  ): void {
    node.addListener?.(RedGPU.Picking.PICKING_EVENT_TYPE.CLICK, () => {
      if (isEditorInternal(lockTarget) || this.#nodeMeta.isLocked(lockTarget)) return;
      if (this.#transformGizmo?.isDragging) return;
      this.#meshClickedSincePointerDown = true;
      const selectId = resolveSelectId();
      if (this.#lastPointerDownModifiers.ctrlOrMeta || this.#lastPointerDownModifiers.shift) {
        this.#state.toggleSelection(selectId);
      } else {
        this.#state.setSelection([selectId]);
      }
    });
  }

  #indexAndBindGltfSubtree(rootNode: RedGPU.Display.Mesh, rootId: string): void {
    this.#bindPickingHandler(rootNode, rootNode, () => rootId);

    const indexed = assignGltfNodePaths(
      rootNode as unknown as { name?: string; children?: RedGPU.Display.Mesh[] }
    );
    const subnodeMap = new Map<string, RedGPU.Display.Mesh>();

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

      const subnodeId = buildGltfSubnodeId(rootId, entry.nodePath);
      this.#idMap.register(subnode, subnodeId);
      this.#nodeMetaMap.set(subnode, {
        nodeKind: NODE_KIND.GLTF_MODEL,
        gltfRootId: rootId,
        gltfNodePath: entry.nodePath,
        gltfSubnodeRole: role,
      });
      this.#initialGltfTransforms.set(
        subnode,
        captureTransform(subnode as unknown as TransformSnapshot)
      );
      this.#initialGltfRenderStates.set(
        subnode,
        this.#captureLiveMeshRenderState(subnode)
      );
      subnodeMap.set(entry.nodePath, subnode);

      this.#bindPickingHandler(subnode, rootNode, () =>
        this.#lastPointerDownModifiers.alt || this.#isGltfRootOrSubnodeSelected(rootId)
          ? subnodeId
          : rootId
      );
    }

    this.#gltfSubnodeMap.set(rootNode, subnodeMap);
  }

  #attachClickPicking(mesh: RedGPU.Display.Mesh, id: string): void {
    this.#bindPickingHandler(mesh, mesh, () => id);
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

  #syncPipCameraFromProxy(): void {
    const pipView = this.#pipView;
    const nodeId = this.#pipCameraNodeId;
    const ctx = this.#redGPUContext;
    if (!pipView || !nodeId || !ctx || !ctx.viewList.includes(pipView)) return;

    const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!mesh) return;

    const cam = pipView.camera as RedGPU.Camera.PerspectiveCamera;
    cam.setPosition(mesh.x, mesh.y, mesh.z);
    cam.rotationX = mesh.rotationX;
    cam.rotationY = mesh.rotationY;
    cam.rotationZ = mesh.rotationZ;
  }

  #syncPipCameraProperties(state: CameraSnapshot): void {
    const pipView = this.#pipView;
    if (!pipView) return;
    const cam = pipView.camera;
    if (cam instanceof RedGPU.Camera.OrthographicCamera) {
      cam.nearClipping = state.near;
      cam.farClipping = Math.max(state.near + 0.1, state.far);
      this.#syncPipOrthoBounds(state.orthoZoom);
    } else if (cam instanceof RedGPU.Camera.PerspectiveCamera) {
      cam.fieldOfView = state.fov;
      cam.nearClipping = state.near;
      cam.farClipping = Math.max(state.near + 0.1, state.far);
    }
  }

  #syncPipOrthoBounds(zoomOverride?: number): void {
    const pipView = this.#pipView;
    if (!pipView) return;
    const cam = pipView.camera;
    if (!(cam instanceof RedGPU.Camera.OrthographicCamera)) return;

    let orthoZoom = zoomOverride ?? 1;
    if (zoomOverride === undefined && this.#pipCameraNodeId) {
      const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(this.#pipCameraNodeId);
      const state = mesh ? this.getCameraState(mesh) : null;
      if (state) {
        orthoZoom = state.orthoZoom;
      }
    }

    const aspect = Math.max(0.1, pipView.aspect || 1);
    const halfH = 10 / Math.max(0.1, orthoZoom);
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.left = -halfH * aspect;
    cam.right = halfH * aspect;
  }

  #syncQuadOrthoBounds(): void {
    for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
      const auxView = this.#quadAuxViews[i];
      const cam = auxView.camera;
      if (cam instanceof RedGPU.Camera.OrthographicCamera) {
        const aspect = Math.max(0.1, auxView.aspect || 1);
        const halfH = 10;
        cam.top = halfH;
        cam.bottom = -halfH;
        cam.left = -halfH * aspect;
        cam.right = halfH * aspect;
      }
    }
  }

  #detachQuadAuxViews(): void {
    const ctx = this.#redGPUContext;
    if (!ctx) return;
    for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
      const auxView = this.#quadAuxViews[i];
      if (ctx.viewList.includes(auxView)) {
        ctx.removeView(auxView);
      }
    }
  }

  #detachPipView(): void {
    const ctx = this.#redGPUContext;
    if (!this.#pipView || !ctx) return;
    if (ctx.viewList.includes(this.#pipView)) {
      ctx.removeView(this.#pipView);
    }
  }

  #applyShadingToSubtree(root: object, mode: ShadingMode): void {
    const ctx = this.#redGPUContext;
    if (!ctx) return;

    const visit = (node: object) => {
      if (isEditorInternal(node)) return;

      const mesh = node as RedGPU.Display.Mesh;
      if (mesh.geometry && mesh.primitiveState) {
        if (mode === SHADING_MODE.WIREFRAME) {
          if (!this.#savedWireCastShadow.has(mesh)) {
            this.#savedWireCastShadow.set(mesh, Boolean(mesh.castShadow));
          }
          // WebGPU forbids non-zero depthBias with LineList; suspend CSM casting in Wireframe.
          mesh.castShadow = false;
          mesh.primitiveState.topology = 'line-list';
        } else {
          mesh.primitiveState.topology = 'triangle-list';
          if (this.#savedWireCastShadow.has(mesh)) {
            mesh.castShadow = this.#savedWireCastShadow.get(mesh) ?? false;
            this.#savedWireCastShadow.delete(mesh);
          }
        }

        if (mode === SHADING_MODE.UNLIT) {
          if (!this.#unlitOverrideMaterial) {
            this.#unlitOverrideMaterial = new RedGPU.Material.ColorMaterial(ctx, '#cbd5e1');
          }
          if (!this.#savedLitMaterials.has(mesh)) {
            this.#savedLitMaterials.set(mesh, mesh.material);
          }
          mesh.material = this.#unlitOverrideMaterial;
        } else if (this.#savedLitMaterials.has(mesh)) {
          mesh.material = this.#savedLitMaterials.get(mesh) as RedGPU.Material.PBRMaterial;
          this.#savedLitMaterials.delete(mesh);
        }

        if ('enableDebugger' in mesh) {
          if (mode === SHADING_MODE.BOUNDS) {
            mesh.enableDebugger = true;
            if (mesh.drawDebugger) {
              mesh.drawDebugger.debugMode = 'AABB';
            }
          } else {
            mesh.enableDebugger = false;
          }
        }
      }

      const children = (node as { children?: object[] }).children;
      if (Array.isArray(children)) {
        for (let i = 0; i < children.length; i += 1) {
          visit(children[i]);
        }
      }
    };

    visit(root);
    this.#selectionHighlighter?.sync();
  }

  #recordFrameSample(timeMs: number, dtMs: number): void {
    this.#frameTimeRing[this.#frameRingCursor] = dtMs;
    this.#frameRingCursor = (this.#frameRingCursor + 1) % 60;
    if (this.#frameRingCount < 60) {
      this.#frameRingCount += 1;
    }

    this.#fpsAccumFrames += 1;
    this.#fpsAccumMs += dtMs;

    if (timeMs - this.#lastPerfEmitMs >= 250) {
      this.#collectAndEmitPerformance(timeMs);
    }
  }

  #collectAndEmitPerformance(nowMs: number): void {
    const view = this.#view;
    const ctx = this.#redGPUContext;
    if (!view || !ctx) return;

    const avgMs =
      this.#fpsAccumFrames > 0 ? this.#fpsAccumMs / this.#fpsAccumFrames : 16.67;
    const fps = avgMs > 0 ? Math.min(240, Math.round(1000 / avgMs)) : 0;

    this.#lastPerfEmitMs = nowMs;
    this.#fpsAccumFrames = 0;
    this.#fpsAccumMs = 0;

    const stateData = view.renderViewStateData;
    const rr = stateData.renderResults;
    const rm = ctx.resourceManager;

    const texturesBytes =
      (rm.managedBitmapTextureState?.videoMemory ?? 0) +
      (rm.managedTextureArrayState?.videoMemory ?? 0);
    const cubeHdrBytes =
      (rm.managedCubeTextureState?.videoMemory ?? 0) +
      (rm.managedHDRTextureState?.videoMemory ?? 0);
    const geometryBytes =
      (rm.managedVertexBufferState?.videoMemory ?? 0) +
      (rm.managedIndexBufferState?.videoMemory ?? 0);
    const buffersBytes =
      (rm.managedUniformBufferState?.videoMemory ?? 0) +
      (rm.managedStorageBufferState?.videoMemory ?? 0);
    const postEffectBytes = view.builtInEffectManager?.videoMemorySize ?? 0;

    const count = this.#frameRingCount;
    const history: number[] = new Array(count);
    const startIdx =
      count === 60 ? this.#frameRingCursor : (this.#frameRingCursor - count + 60) % 60;
    for (let i = 0; i < count; i += 1) {
      history[i] = this.#frameTimeRing[(startIdx + i) % 60];
    }

    const metrics: PerformanceMetricsSnapshot = {
      fps,
      frameTimeMs: Number(avgMs.toFixed(2)),
      cpuRecordingMs: Number((stateData.viewRenderCPURecordingTime ?? 0).toFixed(2)),
      drawCalls: rr?.numDrawCalls ?? 0,
      triangles: Math.round(rr?.numTriangles ?? 0),
      objects: rr?.num3DObjects ?? 0,
      vramTotalBytes:
        texturesBytes + cubeHdrBytes + geometryBytes + buffersBytes + postEffectBytes,
      vramBreakdown: {
        texturesBytes,
        cubeHdrBytes,
        geometryBytes,
        buffersBytes,
        postEffectBytes,
      },
      frameTimeHistory: history,
    };

    this.#lastPerformanceMetrics = metrics;
    this.#eventBus.emit(EDITOR_EVENT.PERFORMANCE_UPDATED, metrics);
  }

  #emitViewportConfig(): void {
    this.#eventBus.emit(EDITOR_EVENT.VIEWPORT_CONFIG_CHANGED, {
      shadingMode: this.#shadingMode,
      layout: this.#viewportLayout,
      pipCameraNodeId: this.#pipCameraNodeId,
      showGrid: this.#showGrid,
      showAxis: this.#showAxis,
    });
  }

  #advanceActiveShaderTime(dtSec: number): void {
    if (this.#shaderPaused || this.#activeShaderMeshes.size === 0) return;
    const clamped = dtSec > 0 ? (dtSec > 0.05 ? 0.05 : dtSec) : 0;
    if (clamped <= 0) return;
    this.#shaderElapsedSec += clamped;
    for (const mesh of this.#activeShaderMeshes) {
      const mat = mesh.material;
      if (mat instanceof RedGPU.Material.ShaderMaterial && mat.getUniform('uTime') !== undefined) {
        mat.setUniform('uTime', this.#shaderElapsedSec);
      }
    }
  }

  #defaultColliderShapeForNode(meta: EditorNodeMetadata): 'box' | 'sphere' | 'capsule' | 'cylinder' {
    return meta.primitiveKind === PRIMITIVE_KIND.SPHERE ? 'sphere' : 'box';
  }

  #syncGeneralPostEffects(
    ctx: RedGPU.Context.RedGPUContext,
    view: RedGPU.Display.View3D,
    entries: GeneralPostEffectEntry[]
  ): void {
    const manager = view.postEffectManager;
    if (!manager) return;

    const enabledEntries: GeneralPostEffectEntry[] = [];
    const signatureParts: string[] = [];
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      if (!entry.enabled) continue;
      enabledEntries.push(entry);
      signatureParts.push(`${entry.id}:${entry.kind}`);
    }
    const nextSignature = signatureParts.join('|');

    if (nextSignature === this.#activeGeneralEffectSignature) {
      for (let i = 0; i < enabledEntries.length; i += 1) {
        const entry = enabledEntries[i];
        const cached = this.#generalEffectInstances.get(entry.id);
        if (cached) {
          this.#applyGeneralEffectParams(cached, entry);
        }
      }
      return;
    }

    manager.removeAllEffect();
    this.#generalEffectInstances.clear();
    this.#activeGeneralEffectSignature = nextSignature;

    for (let i = 0; i < enabledEntries.length; i += 1) {
      const entry = enabledEntries[i];
      const instance = this.#createGeneralEffectInstance(ctx, entry.kind);
      if (!instance) continue;
      this.#applyGeneralEffectParams(instance, entry);
      this.#generalEffectInstances.set(entry.id, instance);
      manager.addEffect(instance);
    }
  }

  #createGeneralEffectInstance(
    ctx: RedGPU.Context.RedGPUContext,
    kind: GeneralPostEffectKind
  ): RedGPUGeneralPostEffect | null {
    switch (kind) {
      case GENERAL_POST_EFFECT_KIND.BRIGHTNESS_CONTRAST:
        return new RedGPU.PostEffect.BrightnessContrast(ctx);
      case GENERAL_POST_EFFECT_KIND.COLOR_BALANCE:
        return new RedGPU.PostEffect.ColorBalance(ctx);
      case GENERAL_POST_EFFECT_KIND.COLOR_TEMPERATURE_TINT:
        return new RedGPU.PostEffect.ColorTemperatureTint(ctx);
      case GENERAL_POST_EFFECT_KIND.GRAYSCALE:
        return new RedGPU.PostEffect.Grayscale(ctx);
      case GENERAL_POST_EFFECT_KIND.HUE_SATURATION:
        return new RedGPU.PostEffect.HueSaturation(ctx);
      case GENERAL_POST_EFFECT_KIND.INVERT:
        return new RedGPU.PostEffect.Invert(ctx);
      case GENERAL_POST_EFFECT_KIND.THRESHOLD:
        return new RedGPU.PostEffect.Threshold(ctx);
      case GENERAL_POST_EFFECT_KIND.VIBRANCE:
        return new RedGPU.PostEffect.Vibrance(ctx);
      case GENERAL_POST_EFFECT_KIND.BLUR:
        return new RedGPU.PostEffect.Blur(ctx);
      case GENERAL_POST_EFFECT_KIND.GAUSSIAN_BLUR:
        return new RedGPU.PostEffect.GaussianBlur(ctx);
      case GENERAL_POST_EFFECT_KIND.BLUR_X:
        return new RedGPU.PostEffect.BlurX(ctx);
      case GENERAL_POST_EFFECT_KIND.BLUR_Y:
        return new RedGPU.PostEffect.BlurY(ctx);
      case GENERAL_POST_EFFECT_KIND.DIRECTIONAL_BLUR:
        return new RedGPU.PostEffect.DirectionalBlur(ctx);
      case GENERAL_POST_EFFECT_KIND.RADIAL_BLUR:
        return new RedGPU.PostEffect.RadialBlur(ctx);
      case GENERAL_POST_EFFECT_KIND.ZOOM_BLUR:
        return new RedGPU.PostEffect.ZoomBlur(ctx);
      case GENERAL_POST_EFFECT_KIND.SHARPEN:
        return new RedGPU.PostEffect.Sharpen(ctx);
      case GENERAL_POST_EFFECT_KIND.CONVOLUTION:
        return new RedGPU.PostEffect.Convolution(ctx);
      default:
        return null;
    }
  }

  #applyGeneralEffectParams(
    instance: RedGPUGeneralPostEffect,
    entry: GeneralPostEffectEntry
  ): void {
    if (
      entry.kind === GENERAL_POST_EFFECT_KIND.CONVOLUTION &&
      instance instanceof RedGPU.PostEffect.Convolution
    ) {
      const preset = entry.params.preset;
      if (preset === CONVOLUTION_PRESET.NORMAL) {
        instance.kernel = RedGPU.PostEffect.Convolution.NORMAL;
      } else if (preset === CONVOLUTION_PRESET.SHARPEN) {
        instance.kernel = RedGPU.PostEffect.Convolution.SHARPEN;
      } else if (preset === CONVOLUTION_PRESET.BLUR) {
        instance.kernel = RedGPU.PostEffect.Convolution.BLUR;
      } else if (preset === CONVOLUTION_PRESET.EMBOSS) {
        instance.kernel = RedGPU.PostEffect.Convolution.EMBOSS;
      } else {
        instance.kernel = RedGPU.PostEffect.Convolution.EDGE;
      }
      return;
    }

    const target = instance as unknown as Record<string, unknown>;
    const params = entry.params;
    for (const key in params) {
      if (key === 'preset') continue;
      target[key] = params[key];
    }
  }
}
