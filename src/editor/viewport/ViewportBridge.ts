import * as RedGPU from 'redgpu';
import { AssetRegistry } from '../core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { isEditorInternal } from '../core/EditorInternalTag';
import { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { EditorState, GIZMO_MODE } from '../core/EditorState';
import {
  hexToRgb01,
  type EmbeddedPbrTextureLabels,
  type EnvironmentSnapshot,
  type LightSnapshot,
  type PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import {
  GLTF_SUBNODE_ROLE,
  NODE_KIND,
  isGltfSubnodeMetadata,
  type EditorNodeMetadata,
  type MeshRenderStateSnapshot,
  type NodeKind,
} from '../core/PrimitiveTypes';
import {
  CONSOLE_LEVEL,
  type CameraSnapshot,
  type PerformanceMetricsSnapshot,
  type PostEffectSnapshot,
  type ShadingMode,
  type ViewportLayout,
} from '../core/RenderDiagnosticsTypes';
import type {
  CustomShaderSnapshot,
  GltfInspectionInfo,
  GltfSubnodeInspectionInfo,
  GltfSubnodeOverride,
  LakeSnapshot,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
  WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import type { BatchTransformItem } from '../core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { ConsoleLogStore } from '../diagnostics/ConsoleLogStore';
import {
  CameraFrustumVisualizer,
  type CameraFrustumTarget,
} from './CameraFrustumVisualizer';
import { LightVisualizer, type LightVisualizerTarget } from './LightVisualizer';
import { DropPlacementMarker } from './DropPlacementMarker';
import { DropTargetHighlighter } from './DropTargetHighlighter';
import { ParticleShapeVisualizer } from './ParticleShapeVisualizer';
import type { ParticleEmitterSnapshot } from '../core/ParticleTypes';
import type { ParticlePlaybackAction } from './ViewportParticleNodeHelper';
import { EditorCameraController } from './EditorCameraController';
import {
  OffscreenPreviewRenderer,
  PREVIEW_BACKDROP,
  type PreviewBackdrop,
} from './OffscreenPreviewRenderer';
import { SelectionHighlighter } from './SelectionHighlighter';
import { SpriteSelectionOutlineFactory } from './SpriteSelectionOutlineFactory';
import {
  ViewportCameraManager,
  type CameraPoseChangeListener,
} from './ViewportCameraManager';
import type { ViewportCameraPoseSnapshot } from '../serialization/ViewportPrefsStore';
import { ViewportEnvSimBridge } from './ViewportEnvSimBridge';
import { ViewportInteractionController } from './ViewportInteractionController';
import { ViewportMarqueeController } from './ViewportMarqueeController';
import type { MarqueeRectSnapshot } from './ViewportMarqueeSelector';
import {
  ViewportNodeFactory,
  type CreateSceneNodeOptions,
} from './ViewportNodeFactory';
import { ViewportPerfMonitor } from './ViewportPerfMonitor';
import { ViewportShaderShadingBridge } from './ViewportShaderShadingBridge';
import { GIZMO_AXIS_MASK } from './gizmo/GizmoTypes';
import { TransformGizmo, type GizmoTargetEntry } from './gizmo/TransformGizmo';
import { asSceneContainerLike } from './redgpuInternalTypes';

export type { CreateSceneNodeOptions, MarqueeRectSnapshot };

export class ViewportBridge {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #idMap: EditorObjectIdMap;
  #nodeMeta: SceneNodeMeta;
  #nodeMetaMap: WeakMap<object, EditorNodeMetadata> = new WeakMap();
  #consoleStore: ConsoleLogStore | null = null;

  #perfMonitor: ViewportPerfMonitor;
  #cameraManager: ViewportCameraManager;
  #shaderShading: ViewportShaderShadingBridge;
  #envSim: ViewportEnvSimBridge;
  #interaction: ViewportInteractionController;
  #nodeFactory: ViewportNodeFactory;

  #canvas: HTMLCanvasElement | null = null;
  #redGPUContext: RedGPU.Context.RedGPUContext | null = null;
  #scene: RedGPU.Display.Scene | null = null;
  #view: RedGPU.Display.View3D | null = null;
  #controller: EditorCameraController | null = null;
  #transformGizmo: TransformGizmo | null = null;
  #selectionHighlighter: SelectionHighlighter | null = null;
  #dropPlacementMarker: DropPlacementMarker | null = null;
  #dropTargetHighlighter: DropTargetHighlighter | null = null;
  #particleShapeVisualizer: ParticleShapeVisualizer | null = null;
  #lightVisualizer: LightVisualizer | null = null;
  #cameraFrustumVisualizer: CameraFrustumVisualizer | null = null;
  #particleVisUnsubscribers: Array<() => void> = [];
  #marquee: ViewportMarqueeController;
  #onApplyBatchTransform: ((items: BatchTransformItem[], mergeKey: string) => void) | null = null;
  #onGizmoDuplicateForDrag: (() => boolean) | null = null;
  #lastFrameTimeMs: number = 0;
  #renderer: RedGPU.Renderer | null = null;
  #offscreenPreview: OffscreenPreviewRenderer | null = null;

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
    this.#nodeMeta = nodeMeta;

    this.#perfMonitor = new ViewportPerfMonitor(eventBus);

    this.#cameraManager = new ViewportCameraManager({
      idMap,
      nodeMetaMap: this.#nodeMetaMap,
      getRedGPUContext: () => this.#redGPUContext,
      getScene: () => this.#scene,
      getView: () => this.#view,
      getCanvas: () => this.#canvas,
      getController: () => this.#controller,
      getSelectedTargets: () => this.getSelectedTargets(),
      isGizmoDragging: () => Boolean(this.#transformGizmo?.isDragging),
      emitViewportConfig: () => this.#emitViewportConfig(),
    });

    this.#shaderShading = new ViewportShaderShadingBridge({
      eventBus,
      idMap,
      nodeMetaMap: this.#nodeMetaMap,
      getRedGPUContext: () => this.#redGPUContext,
      getScene: () => this.#scene,
      getConsoleStore: () => this.#consoleStore,
      applyPBRMaterialState: (mesh, pbrState) => this.applyPBRMaterialState(mesh, pbrState),
      syncSelectionHighlight: () => {
        this.#selectionHighlighter?.sync();
      },
      emitViewportConfig: () => this.#emitViewportConfig(),
    });

    this.#envSim = new ViewportEnvSimBridge({
      nodeMetaMap: this.#nodeMetaMap,
      getRedGPUContext: () => this.#redGPUContext,
      getScene: () => this.#scene,
      getView: () => this.#view,
      syncNodeFlags: (node) => this.syncNodeFlags(node),
      syncLibraryAssetRefCounts: () => this.syncLibraryAssetRefCounts(),
      applyBackgroundColorOverride: (hex) => this.#applyBackgroundColorOverride(hex),
    });

    this.#interaction = new ViewportInteractionController({
      eventBus,
      state,
      idMap,
      nodeMeta,
      nodeMetaMap: this.#nodeMetaMap,
      cameraManager: this.#cameraManager,
      getScene: () => this.#scene,
      getTransformGizmo: () => this.#transformGizmo,
      getMarquee: () => this.#marquee,
      getConsoleStore: () => this.#consoleStore,
    });

    this.#nodeFactory = new ViewportNodeFactory({
      idMap,
      assetRegistry,
      nodeMeta,
      nodeMetaMap: this.#nodeMetaMap,
      getRedGPUContext: () => this.#redGPUContext,
      getScene: () => this.#scene,
      getConsoleStore: () => this.#consoleStore,
      getShadingMode: () => this.#shaderShading.shadingMode,
      getSavedWireCastShadowMap: () => this.#shaderShading.savedWireCastShadowMap,
      getEnvironmentAssetId: () => this.#envSim.environmentAssetId,
      getUserSceneChildren: (container) => this.getUserSceneChildren(container),
      findParentContainer: (target) => this.findParentContainer(target),
      applyShadingToSubtree: (root, mode) => this.#shaderShading.applyShadingToSubtree(root, mode),
      applyLakeState: (mesh, lState) => this.#envSim.applyLakeState(mesh, lState),
      registerLightBinding: (mesh, binding) => this.#envSim.registerLightBinding(mesh, binding),
      applyLightBindingState: (mesh, binding, lState) =>
        this.#envSim.applyLightBindingState(mesh, binding, lState),
      detachLightsForSubtree: (node) => this.#envSim.detachLightsForSubtree(node),
      syncWaterRegistration: (node, attached) => this.#envSim.syncWaterRegistration(node, attached),
      releaseMeshShaderResources: (mesh) => this.#shaderShading.releaseMeshShaderResources(mesh),
      syncNodeFlags: (node) => this.syncNodeFlags(node),
      bindPickingHandler: (targetMesh, lockTarget, resolveSelectId) =>
        this.#interaction.bindPickingHandler(targetMesh, lockTarget, resolveSelectId),
      isAltPointerDown: () => this.#interaction.isAltPointerDown(),
      isGltfRootOrSubnodeSelected: (rootId) => this.#interaction.isGltfRootOrSubnodeSelected(rootId),
    });

    this.#marquee = new ViewportMarqueeController({
      state,
      idMap,
      nodeMeta,
      nodeMetaMap: this.#nodeMetaMap,
      getCanvas: () => this.#canvas,
      getScene: () => this.#scene,
      getUserSceneChildren: (container) => this.getUserSceneChildren(container),
      resolveViewAtPoint: (cx, cy, out) => this.#cameraManager.resolveViewAtPoint(cx, cy, out),
      isInteractionBlocked: () =>
        Boolean(
          this.#transformGizmo?.isDragging ||
            this.#controller?.isInteracting ||
            this.#cameraManager.isAnyOrthoInteracting()
        ),
      getLastPointerDownModifiers: () => this.#interaction.lastPointerDownModifiers,
    });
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

  get controller(): EditorCameraController | null {
    return this.#controller;
  }

  get isReady(): boolean {
    return this.#redGPUContext !== null && this.#scene !== null && this.#view !== null;
  }

  get environmentAssetId(): string | null {
    return this.#envSim.environmentAssetId;
  }

  isGltfInternalSubmesh(node: object): boolean {
    return this.#nodeFactory.isGltfInternalSubmesh(node);
  }

  setBackgroundColor(r: number, g: number, b: number): void {
    this.#backgroundRgb = [r, g, b];
    if (this.#redGPUContext && !this.#envSim.getEnvironmentState().useCustomBackground) {
      this.#redGPUContext.backgroundColor = new RedGPU.Color.ColorRGBA(r, g, b, 1);
    }
  }

  #applyBackgroundColorOverride(hex: string | null): void {
    if (!this.#redGPUContext) return;
    if (hex) {
      const rgb = hexToRgb01(hex);
      this.#redGPUContext.backgroundColor = new RedGPU.Color.ColorRGBA(
        Math.round(rgb[0] * 255),
        Math.round(rgb[1] * 255),
        Math.round(rgb[2] * 255),
        1
      );
    } else {
      this.#redGPUContext.backgroundColor = new RedGPU.Color.ColorRGBA(
        this.#backgroundRgb[0],
        this.#backgroundRgb[1],
        this.#backgroundRgb[2],
        1
      );
    }
  }

  getPrimaryDirectionalLightNode(): RedGPU.Display.Mesh | null {
    return this.#envSim.getPrimaryDirectionalLightNode();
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

  setGizmoDuplicateHandler(handler: () => boolean): void {
    this.#onGizmoDuplicateForDrag = handler;
  }

  onGizmoDragFeedback(
    listener: (active: boolean, clientX: number, clientY: number, label: string) => void
  ): () => void {
    return this.#interaction.onGizmoDragFeedback(listener);
  }

  onMarqueeChange(listener: (rect: MarqueeRectSnapshot) => void): () => void {
    return this.#marquee.onChange(listener);
  }

  screenToGroundPoint(
    clientX: number,
    clientY: number
  ): { x: number; y: number; z: number } | null {
    return this.#cameraManager.screenToGroundPoint(clientX, clientY);
  }

  pickNodeAtScreenPoint(clientX: number, clientY: number): string | null {
    return this.#interaction.pickNodeAtScreenPoint(clientX, clientY);
  }

  setDropPlacementPreview(
    point: { x: number; y: number; z: number } | null,
    snapped: boolean = false
  ): void {
    this.#dropTargetHighlighter?.clear();
    if (!point) {
      this.#dropPlacementMarker?.hide();
      return;
    }
    this.#dropPlacementMarker?.show(point.x, point.y, point.z, snapped);
  }

  setDropHoverTargets(nodeIds: string[]): void {
    this.#dropPlacementMarker?.hide();
    if (!this.#dropTargetHighlighter) return;
    if (nodeIds.length === 0) {
      this.#dropTargetHighlighter.clear();
      return;
    }
    const meshes: RedGPU.Display.Mesh[] = [];
    for (let i = 0; i < nodeIds.length; i += 1) {
      const obj = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeIds[i]);
      if (obj) {
        meshes.push(obj);
      }
    }
    this.#dropTargetHighlighter.setTargets(meshes);
  }

  clearDropPreviews(): void {
    this.#dropPlacementMarker?.hide();
    this.#dropTargetHighlighter?.clear();
  }

  setTextureSourceResolver(
    resolver: (assetId: string) => { rawUrl: string; mimeType: string } | null
  ): void {
    this.#nodeFactory.setTextureSourceResolver(resolver);
  }

  setConsoleStore(store: ConsoleLogStore): void {
    this.#consoleStore = store;
  }

  get shadingMode(): ShadingMode {
    return this.#shaderShading.shadingMode;
  }

  get viewportLayout(): ViewportLayout {
    return this.#cameraManager.viewportLayout;
  }

  get pipCameraNodeId(): string | null {
    return this.#cameraManager.pipCameraNodeId;
  }

  get showGrid(): boolean {
    return this.#cameraManager.showGrid;
  }

  get showAxis(): boolean {
    return this.#cameraManager.showAxis;
  }

  get showViewCube(): boolean {
    return this.#cameraManager.showViewCube;
  }

  getPerformanceMetrics(): PerformanceMetricsSnapshot {
    return this.#perfMonitor.getMetrics();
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

  getNodeMetadata(node: object): EditorNodeMetadata | null {
    return this.#nodeMetaMap.get(node) ?? null;
  }

  // --- Mount / Resize / Unmount ---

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
          const initialEnv = this.#envSim.getEnvironmentState();
          const ambientLight = new RedGPU.Light.AmbientLight(
            initialEnv.ambientColorHex,
            initialEnv.useAmbientLight ? initialEnv.ambientLux : 0
          );
          ambientLight.intensityMultiplier = initialEnv.useAmbientLight ? 1 : 0;
          scene.lightManager.ambientLight = ambientLight;

          const camera = new RedGPU.Camera.PerspectiveCamera();
          camera.fieldOfView = 60;
          camera.nearClipping = 0.1;
          camera.farClipping = 1000;

          const savedPose = this.#cameraManager.getInitialCameraPose();
          const controller = new EditorCameraController(camera, {
            centerX: savedPose ? savedPose.centerX : 0,
            centerY: savedPose ? savedPose.centerY : 0,
            centerZ: savedPose ? savedPose.centerZ : 0,
            distance: savedPose ? savedPose.distance : 12,
            tilt: savedPose ? savedPose.tilt : -28,
            pan: savedPose ? savedPose.pan : 35,
          });

          const view = new RedGPU.Display.View3D(redGPUContext, scene, camera, 'EditorMainView');
          view.grid = this.#cameraManager.showGrid;
          view.axis = this.#cameraManager.showAxis;
          redGPUContext.addView(view);

          const gizmo = new TransformGizmo({
            redGPUContext,
            scene,
            view,
            camera,
            canvas,
            state: this.#state,
            eventBus: this.#eventBus,
            getSelectedTargets: () => this.#getTransformableSelectedTargets(),
            onApplyTransforms: (items, mergeKey) => {
              this.#onApplyBatchTransform?.(items, mergeKey);
            },
            onDuplicateForDrag: () => Boolean(this.#onGizmoDuplicateForDrag?.()),
            onDragFeedback: (active, clientX, clientY, label) => {
              this.#interaction.emitGizmoDragFeedback(active, clientX, clientY, label);
            },
            isScaleLocked: (mesh) => this.#nodeMeta.isScaleLocked(mesh),
            getAllowedAxisMask: (targets, mode) => {
              if (mode === GIZMO_MODE.ROTATE) {
                for (let i = 0; i < targets.length; i += 1) {
                  const meta = this.#nodeMetaMap.get(targets[i].mesh);
                  if (meta?.nodeKind === NODE_KIND.CAMERA) {
                    return GIZMO_AXIS_MASK.X | GIZMO_AXIS_MASK.Y;
                  }
                }
              }
              return GIZMO_AXIS_MASK.ALL;
            },
            resolveViewAtPoint: (clientX, clientY, out) =>
              this.#cameraManager.resolveViewAtPoint(clientX, clientY, out),
          });
          controller.setInteractionBlockedChecker(() => gizmo.isDragging);
          controller.setPointerRegionChecker((clientX, clientY) =>
            this.#cameraManager.isPointInMainView(clientX, clientY)
          );
          controller.attach(canvas);

          const outlineFactory = new SpriteSelectionOutlineFactory(redGPUContext);
          const highlighter = new SelectionHighlighter(
            this.#eventBus,
            () => this.getSelectedTargets().map((t) => t.mesh),
            {
              scene,
              createSlot: () => outlineFactory.createSlot(),
              disposeFactory: () => outlineFactory.dispose(),
            }
          );
          const dropPlacementMarker = new DropPlacementMarker(redGPUContext, scene);
          const dropTargetHighlighter = new DropTargetHighlighter(redGPUContext, scene);
          const particleShapeVisualizer = new ParticleShapeVisualizer(redGPUContext, scene);
          const lightVisualizer = new LightVisualizer(redGPUContext, scene);
          const cameraFrustumVisualizer = new CameraFrustumVisualizer(redGPUContext, scene);
          const selectedGizmoSet = new Set<object>();
          const activeLightTargets: LightVisualizerTarget[] = [];
          const activeCameraTargets: CameraFrustumTarget[] = [];
          const syncSelectionVisualizers = () => {
            const targets = this.getSelectedTargets();
            selectedGizmoSet.clear();
            for (let i = 0; i < targets.length; i += 1) {
              selectedGizmoSet.add(targets[i].mesh);
            }
            this.#nodeFactory.syncGizmoIconVisibility(selectedGizmoSet);

            let selectedLightMesh: RedGPU.Display.Mesh | null = null;
            let selectedCameraMesh: RedGPU.Display.Mesh | null = null;
            activeLightTargets.length = 0;
            activeCameraTargets.length = 0;

            if (targets.length === 1) {
              const targetMesh = targets[0].mesh;
              const particleState = this.#nodeFactory.getParticleEmitterState(targetMesh);
              if (particleState) {
                particleShapeVisualizer.setTarget(targetMesh, particleState);
              } else {
                particleShapeVisualizer.hide();
              }
              const cameraState = this.#cameraManager.getCameraState(targetMesh);
              if (cameraState) {
                selectedCameraMesh = targetMesh;
                activeCameraTargets.push({ mesh: targetMesh, state: cameraState });
              }
              const binding = this.#envSim.getLightBinding(targetMesh);
              if (binding) {
                selectedLightMesh = targetMesh;
                activeLightTargets.push({ mesh: targetMesh, binding });
              }
            } else {
              particleShapeVisualizer.hide();
            }

            this.#envSim.collectPinnedLightTargets(activeLightTargets, selectedLightMesh);
            lightVisualizer.setTargets(activeLightTargets);

            this.#cameraManager.collectPinnedCameraTargets(
              activeCameraTargets,
              selectedCameraMesh
            );
            cameraFrustumVisualizer.setTargets(activeCameraTargets);
          };
          this.#particleVisUnsubscribers.push(
            this.#eventBus.on(EDITOR_EVENT.SELECTION_CHANGED, syncSelectionVisualizers),
            this.#eventBus.on(EDITOR_EVENT.HIERARCHY_CHANGED, syncSelectionVisualizers),
            this.#eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
              if (
                payload.property === 'particle' ||
                payload.property === 'light' ||
                payload.property === 'camera' ||
                payload.property === 'environment'
              ) {
                syncSelectionVisualizers();
              }
            })
          );
          syncSelectionVisualizers();

          this.#interaction.bindCanvasSelectionEvents(canvas, redGPUContext, gizmo);

          this.#lastFrameTimeMs = performance.now();
          this.#perfMonitor.setLastEmitTime(this.#lastFrameTimeMs);
          const renderer = new RedGPU.Renderer();
          renderer.start(redGPUContext, (timeMs: number) => {
            const dtMs = Math.max(0, timeMs - this.#lastFrameTimeMs);
            const dt = dtMs * 0.001;
            this.#lastFrameTimeMs = timeMs;
            controller.update(dt);
            this.#envSim.syncLightsFromProxies();
            this.#cameraManager.syncPipCameraFromProxy();
            this.#shaderShading.advanceActiveShaderTime(dt);
            gizmo.update();
            highlighter.update();
            dropTargetHighlighter.update();
            particleShapeVisualizer.update();
            lightVisualizer.update();
            cameraFrustumVisualizer.update();
            this.#nodeFactory.syncGizmoIconScales(
              camera.x,
              camera.y,
              camera.z,
              camera.fieldOfView,
              canvas.clientHeight
            );
            this.#cameraManager.notifyCameraOrientationIfChanged();
            this.#perfMonitor.recordFrameSample(timeMs, dtMs, this.#view, this.#redGPUContext);
          });

          this.#scene = scene;
          this.#controller = controller;
          this.#transformGizmo = gizmo;
          this.#selectionHighlighter = highlighter;
          this.#dropPlacementMarker = dropPlacementMarker;
          this.#dropTargetHighlighter = dropTargetHighlighter;
          this.#particleShapeVisualizer = particleShapeVisualizer;
          this.#lightVisualizer = lightVisualizer;
          this.#cameraFrustumVisualizer = cameraFrustumVisualizer;
          this.#view = view;
          this.#renderer = renderer;

          this.#envSim.applyEnvironmentState(this.#envSim.getEnvironmentState());
          this.#envSim.applyPostEffectState(this.#envSim.getPostEffectState());
          this.#envSim.applyWindState(this.#envSim.getWindState());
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
      this.#cameraManager.syncOrthoBoundsOnResize();
    });
  }

  unmount(): void {
    this.#mountGeneration += 1;
    this.#nodeFactory.abortActiveLoads();
    if (this.#resizeRafId !== 0) {
      cancelAnimationFrame(this.#resizeRafId);
      this.#resizeRafId = 0;
    }
    this.#interaction.abortCanvasEvents();
    this.#marquee.cancel();
    if (this.#offscreenPreview) {
      this.#offscreenPreview.dispose();
      this.#offscreenPreview = null;
    }
    this.#envSim.resetOnUnmount();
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
    if (this.#dropPlacementMarker) {
      this.#dropPlacementMarker.dispose();
      this.#dropPlacementMarker = null;
    }
    if (this.#dropTargetHighlighter) {
      this.#dropTargetHighlighter.dispose();
      this.#dropTargetHighlighter = null;
    }
    for (let i = 0; i < this.#particleVisUnsubscribers.length; i += 1) {
      this.#particleVisUnsubscribers[i]();
    }
    this.#particleVisUnsubscribers.length = 0;
    if (this.#particleShapeVisualizer) {
      this.#particleShapeVisualizer.dispose();
      this.#particleShapeVisualizer = null;
    }
    if (this.#lightVisualizer) {
      this.#lightVisualizer.dispose();
      this.#lightVisualizer = null;
    }
    if (this.#cameraFrustumVisualizer) {
      this.#cameraFrustumVisualizer.dispose();
      this.#cameraFrustumVisualizer = null;
    }
    if (this.#transformGizmo) {
      this.#transformGizmo.dispose();
      this.#transformGizmo = null;
    }
    if (this.#controller) {
      this.#controller.detach();
      this.#controller = null;
    }
    this.#cameraManager.resetOnUnmount();
    this.#shaderShading.resetOnUnmount();
    this.#nodeFactory.resetOnUnmount();
    this.#perfMonitor.reset();
    if (this.#renderer && this.#redGPUContext) {
      this.#renderer.stop(this.#redGPUContext);
      this.#renderer.destroy(this.#redGPUContext);
    }
    if (this.#redGPUContext && !this.#redGPUContext.destroyed) {
      this.#redGPUContext.destroy();
    }
    this.#renderer = null;
    this.#view = null;
    this.#controller = null;
    this.#scene = null;
    this.#redGPUContext = null;
    this.#canvas = null;
    this.syncLibraryAssetRefCounts();
  }

  // --- Node Factory, PBR, GLTF & Asset Lifecycle ---

  createSceneNode(
    kind: NodeKind,
    options?: CreateSceneNodeOptions
  ): { node: RedGPU.Display.Mesh; id: string; metadata: EditorNodeMetadata } | null {
    return this.#nodeFactory.createSceneNode(kind, options);
  }

  cloneSceneNode(
    sourceNode: RedGPU.Display.Mesh,
    offsetX: number = 0.5
  ): { node: RedGPU.Display.Mesh; id: string } | null {
    return this.#nodeFactory.cloneSceneNode(sourceNode, offsetX);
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
    return this.#nodeFactory.instantiateGltfAsset(params);
  }

  getPBRMaterialState(mesh: RedGPU.Display.Mesh): PBRMaterialSnapshot | null {
    return this.#nodeFactory.getPBRMaterialState(mesh);
  }

  renderMaterialPreview(
    state: PBRMaterialSnapshot,
    sourceNode?: object | null,
    backdrop: PreviewBackdrop = PREVIEW_BACKDROP.CHECKER
  ): Promise<string | null> {
    if (!this.#redGPUContext || !this.#renderer || this.#redGPUContext.destroyed) {
      return Promise.resolve(null);
    }
    if (!this.#offscreenPreview) {
      this.#offscreenPreview = new OffscreenPreviewRenderer(
        () => this.#redGPUContext,
        () => this.#renderer
      );
    }
    const liveMaterial =
      sourceNode && 'material' in sourceNode
        ? (sourceNode as { material?: unknown }).material ?? null
        : null;
    return this.#offscreenPreview.renderMaterialPreview(
      state,
      (assetId) => this.#nodeFactory.acquireBitmapTexture(assetId),
      liveMaterial,
      backdrop
    );
  }

  renderGltfPreview(url: string): Promise<string | null> {
    if (!this.#redGPUContext || !this.#renderer || this.#redGPUContext.destroyed) {
      return Promise.resolve(null);
    }
    if (!this.#offscreenPreview) {
      this.#offscreenPreview = new OffscreenPreviewRenderer(
        () => this.#redGPUContext,
        () => this.#renderer
      );
    }
    return this.#offscreenPreview.renderGltfPreview(url);
  }

  applyPBRMaterialState(mesh: RedGPU.Display.Mesh, nextState: PBRMaterialSnapshot): boolean {
    return this.#nodeFactory.applyPBRMaterialState(mesh, nextState);
  }

  getSharedMaterialId(mesh: RedGPU.Display.Mesh): string | null {
    return this.#nodeFactory.getSharedMaterialId(mesh);
  }

  setSharedMaterialBinding(
    mesh: RedGPU.Display.Mesh,
    sharedMaterialId: string | null,
    pbrState: PBRMaterialSnapshot
  ): boolean {
    return this.#nodeFactory.setSharedMaterialBinding(mesh, sharedMaterialId, pbrState);
  }

  syncSharedMaterialToScene(
    sharedMaterialId: string,
    nextPbrState: PBRMaterialSnapshot
  ): string[] {
    return this.#nodeFactory.syncSharedMaterialToScene(sharedMaterialId, nextPbrState);
  }

  isMeshRenderTarget(mesh: RedGPU.Display.Mesh): boolean {
    return this.#nodeFactory.isMeshRenderTarget(mesh);
  }

  hasMeshMaterial(mesh: RedGPU.Display.Mesh): boolean {
    return this.#nodeFactory.hasMeshMaterial(mesh);
  }

  getMeshRenderState(mesh: RedGPU.Display.Mesh): MeshRenderStateSnapshot | null {
    return this.#nodeFactory.getMeshRenderState(mesh);
  }

  applyMeshRenderState(mesh: RedGPU.Display.Mesh, state: MeshRenderStateSnapshot): boolean {
    return this.#nodeFactory.applyMeshRenderState(mesh, state);
  }

  getGltfInspection(mesh: RedGPU.Display.Mesh): GltfInspectionInfo | null {
    return this.#nodeFactory.getGltfInspection(mesh);
  }

  getGltfSubnodeInspection(mesh: RedGPU.Display.Mesh): GltfSubnodeInspectionInfo | null {
    return this.#nodeFactory.getGltfSubnodeInspection(mesh);
  }

  getEmbeddedPbrTextureLabels(mesh: RedGPU.Display.Mesh): EmbeddedPbrTextureLabels {
    return this.#nodeFactory.getEmbeddedPbrTextureLabels(mesh);
  }

  getInitialGltfSubnodeTransform(node: object): TransformSnapshot | null {
    return this.#nodeFactory.getInitialGltfSubnodeTransform(node);
  }

  getGltfSubnodeOverrides(rootNode: object): Record<string, GltfSubnodeOverride> | undefined {
    return this.#nodeFactory.getGltfSubnodeOverrides(rootNode);
  }

  applyGltfVariant(mesh: RedGPU.Display.Mesh, variant: string | null): boolean {
    return this.#nodeFactory.applyGltfVariant(mesh, variant);
  }

  playGltfAnimation(mesh: RedGPU.Display.Mesh, clipIndex: number | null): boolean {
    return this.#nodeFactory.playGltfAnimation(mesh, clipIndex);
  }

  getSprite3DState(mesh: RedGPU.Display.Mesh): Sprite3DSnapshot | null {
    return this.#nodeFactory.getSprite3DState(mesh);
  }

  applySprite3DState(mesh: RedGPU.Display.Mesh, nextState: Sprite3DSnapshot): boolean {
    return this.#nodeFactory.applySprite3DState(mesh, nextState);
  }

  getSpriteSheet3DState(mesh: RedGPU.Display.Mesh): SpriteSheet3DSnapshot | null {
    return this.#nodeFactory.getSpriteSheet3DState(mesh);
  }

  applySpriteSheet3DState(
    mesh: RedGPU.Display.Mesh,
    nextState: SpriteSheet3DSnapshot
  ): boolean {
    return this.#nodeFactory.applySpriteSheet3DState(mesh, nextState);
  }

  controlSpriteSheetPlayback(
    mesh: RedGPU.Display.Mesh,
    action: 'play' | 'pause' | 'stop'
  ): boolean {
    return this.#nodeFactory.controlSpriteSheetPlayback(mesh, action);
  }

  getSpriteSheetPlaybackState(mesh: RedGPU.Display.Mesh): 'play' | 'pause' | 'stop' | null {
    return this.#nodeFactory.getSpriteSheetPlaybackState(mesh);
  }

  getTextField3DState(mesh: RedGPU.Display.Mesh): TextField3DSnapshot | null {
    return this.#nodeFactory.getTextField3DState(mesh);
  }

  applyTextField3DState(mesh: RedGPU.Display.Mesh, nextState: TextField3DSnapshot): boolean {
    return this.#nodeFactory.applyTextField3DState(mesh, nextState);
  }

  getTextField3DPixelSize(mesh: RedGPU.Display.Mesh): number | null {
    return this.#nodeFactory.getTextField3DPixelSize(mesh);
  }

  getParticleEmitterState(mesh: RedGPU.Display.Mesh): ParticleEmitterSnapshot | null {
    return this.#nodeFactory.getParticleEmitterState(mesh);
  }

  applyParticleEmitterState(
    mesh: RedGPU.Display.Mesh,
    nextState: ParticleEmitterSnapshot
  ): boolean {
    return this.#nodeFactory.applyParticleEmitterState(mesh, nextState);
  }

  controlParticlePlayback(
    mesh: RedGPU.Display.Mesh,
    action: ParticlePlaybackAction
  ): boolean {
    return this.#nodeFactory.controlParticlePlayback(mesh, action);
  }

  burstParticleEmitter(mesh: RedGPU.Display.Mesh, count: number): boolean {
    return this.#nodeFactory.burstParticleEmitter(mesh, count);
  }

  getParticlePlaybackState(mesh: RedGPU.Display.Mesh): boolean | null {
    return this.#nodeFactory.getParticlePlaybackState(mesh);
  }

  evictTextureCache(assetIds: string[]): void {
    this.#nodeFactory.evictTextureCache(assetIds);
    this.#envSim.evictIblCache(assetIds);
  }

  syncLibraryAssetRefCounts(): boolean {
    return this.#nodeFactory.syncLibraryAssetRefCounts();
  }

  releaseMeshAssets(mesh: object): void {
    this.#nodeFactory.releaseMeshAssets(mesh);
  }

  // --- Lights, Environment, PostEffect & Simulation ---

  attachLightsForSubtree(node: object): void {
    this.#envSim.attachLightsForSubtree(node);
  }

  detachLightsForSubtree(node: object): void {
    this.#envSim.detachLightsForSubtree(node);
  }

  syncNodeFlags(node: object): void {
    const binding = this.#envSim.getLightBinding(node);
    if (binding) {
      binding.light.intensityMultiplier = this.#nodeMeta.isVisible(node) ? 1 : 0;
    }
  }

  getLightState(mesh: RedGPU.Display.Mesh): LightSnapshot | null {
    return this.#envSim.getLightState(mesh);
  }

  getSpotLightDirection(mesh: RedGPU.Display.Mesh): { x: number; y: number; z: number } | null {
    return this.#envSim.getSpotLightDirection(mesh);
  }

  applyLightState(mesh: RedGPU.Display.Mesh, nextState: LightSnapshot): boolean {
    return this.#envSim.applyLightState(mesh, nextState);
  }

  getEnvironmentState(): EnvironmentSnapshot {
    return this.#envSim.getEnvironmentState();
  }

  applyEnvironmentState(nextState: EnvironmentSnapshot): boolean {
    return this.#envSim.applyEnvironmentState(nextState);
  }

  applyEnvironmentAsset(
    hdrAsset: {
      assetId: string;
      source: string | [string, string, string, string, string, string];
    } | null
  ): boolean {
    return this.#envSim.applyEnvironmentAsset(hdrAsset);
  }

  getPostEffectState(): PostEffectSnapshot {
    return this.#envSim.getPostEffectState();
  }

  applyPostEffectState(nextState: PostEffectSnapshot): boolean {
    return this.#envSim.applyPostEffectState(nextState);
  }

  syncWaterRegistration(node: object, attached: boolean): void {
    this.#envSim.syncWaterRegistration(node, attached);
  }

  getWindState(): WindSnapshot {
    return this.#envSim.getWindState();
  }

  applyWindState(nextState: WindSnapshot): boolean {
    return this.#envSim.applyWindState(nextState);
  }

  getLakeState(mesh: RedGPU.Display.Mesh): LakeSnapshot | null {
    return this.#envSim.getLakeState(mesh);
  }

  applyLakeState(mesh: RedGPU.Display.Mesh, nextState: LakeSnapshot): boolean {
    return this.#envSim.applyLakeState(mesh, nextState);
  }

  // --- Camera, Layout, Shading & Custom Shaders ---

  getCameraState(mesh: RedGPU.Display.Mesh): CameraSnapshot | null {
    return this.#cameraManager.getCameraState(mesh);
  }

  applyCameraState(mesh: RedGPU.Display.Mesh, nextState: CameraSnapshot): boolean {
    return this.#cameraManager.applyCameraState(mesh, nextState);
  }

  setShadingMode(mode: ShadingMode): void {
    this.#shaderShading.setShadingMode(mode);
    this.#envSim.setGBufferDebugShadingMode(mode);
  }

  setShowGrid(enabled: boolean): void {
    this.#cameraManager.setShowGrid(enabled);
  }

  setShowAxis(enabled: boolean): void {
    this.#cameraManager.setShowAxis(enabled);
  }

  setShowViewCube(enabled: boolean): void {
    this.#cameraManager.setShowViewCube(enabled);
  }

  setViewportLayout(layout: ViewportLayout): void {
    this.#cameraManager.setViewportLayout(layout);
  }

  get quadSplit(): { x: number; y: number } {
    return this.#cameraManager.quadSplit;
  }

  setQuadSplit(x: number, y: number): void {
    this.#cameraManager.setQuadSplit(x, y);
  }

  getCameraOrientation(out: Float32Array): boolean {
    return this.#cameraManager.getCameraOrientation(out);
  }

  setCameraOrientation(panDeg: number, tiltDeg: number): void {
    this.#cameraManager.setCameraOrientation(panDeg, tiltDeg);
  }

  orbitCameraByDelta(deltaPanDeg: number, deltaTiltDeg: number): void {
    this.#cameraManager.orbitCameraByDelta(deltaPanDeg, deltaTiltDeg);
  }

  onCameraOrientationChange(listener: (pan: number, tilt: number) => void): () => void {
    return this.#cameraManager.onCameraOrientationChange(listener);
  }

  setCameraPose(pose: ViewportCameraPoseSnapshot): void {
    this.#cameraManager.setCameraPose(pose);
  }

  getCameraPose(): ViewportCameraPoseSnapshot | null {
    return this.#cameraManager.getCameraPose();
  }

  onCameraPoseChange(listener: CameraPoseChangeListener): () => void {
    return this.#cameraManager.onCameraPoseChange(listener);
  }

  setPipCameraNode(nodeId: string | null): void {
    this.#cameraManager.setPipCameraNode(nodeId);
  }

  focusOnSelection(): void {
    this.#cameraManager.focusOnSelection();
  }

  getCustomShaderState(mesh: RedGPU.Display.Mesh): CustomShaderSnapshot | null {
    return this.#shaderShading.getCustomShaderState(mesh);
  }

  async applyCustomShaderStateAsync(
    mesh: RedGPU.Display.Mesh,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    return this.#shaderShading.applyCustomShaderStateAsync(mesh, nextState);
  }

  updateCustomShaderUniform(
    mesh: RedGPU.Display.Mesh,
    name: string,
    value: number | number[]
  ): boolean {
    return this.#shaderShading.updateCustomShaderUniform(mesh, name, value);
  }

  // --- Scene Traversal & Picking ---

  findParentContainer(targetNode: object): SceneContainerLike<RedGPU.Display.Mesh> | null {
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
          const found = search(asSceneContainerLike(child));
          if (found) return found;
        }
      }
      return null;
    };

    return search(asSceneContainerLike(scene));
  }

  getUserSceneChildren(container?: { children: RedGPU.Display.Mesh[] }): RedGPU.Display.Mesh[] {
    const targetContainer = container ?? this.#scene;
    if (!targetContainer) return [];
    const result: RedGPU.Display.Mesh[] = [];
    const children = targetContainer.children;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (!isEditorInternal(child) && !this.#nodeFactory.isGltfInternalSubmesh(child)) {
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

  #getTransformableSelectedTargets(): GizmoTargetEntry[] {
    const selectedIds = this.#state.selectedIds;
    const gizmoMode = this.#state.gizmoMode;
    const targets: GizmoTargetEntry[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (!mesh || this.#nodeMeta.isLocked(mesh)) continue;
      const meta = this.#nodeMetaMap.get(mesh);
      if (meta?.nodeKind === NODE_KIND.DIRECTIONAL_LIGHT) continue;
      if (meta?.nodeKind === NODE_KIND.POINT_LIGHT && gizmoMode !== 'translate') {
        continue;
      }
      if (
        (meta?.nodeKind === NODE_KIND.CAMERA || meta?.nodeKind === NODE_KIND.SPOT_LIGHT) &&
        gizmoMode === 'scale'
      ) {
        continue;
      }
      if (isGltfSubnodeMetadata(meta)) {
        if (meta.gltfSubnodeRole === GLTF_SUBNODE_ROLE.JOINT) continue;
        const rootNode = this.#idMap.getObject<RedGPU.Display.Mesh>(meta.gltfRootId);
        if (rootNode && this.#nodeMeta.isLocked(rootNode)) continue;
      }
      const billboardState = meta?.spriteState ?? meta?.spriteSheetState ?? meta?.textFieldState;
      if (billboardState) {
        if (gizmoMode === 'rotate' && billboardState.useBillboard) continue;
        if (gizmoMode === 'scale' && billboardState.useBillboard && billboardState.usePixelSize) {
          continue;
        }
      }
      targets.push({ id, mesh });
    }
    return targets;
  }

  #emitViewportConfig(): void {
    this.#eventBus.emit(EDITOR_EVENT.VIEWPORT_CONFIG_CHANGED, {
      shadingMode: this.#shaderShading.shadingMode,
      layout: this.#cameraManager.viewportLayout,
      pipCameraNodeId: this.#cameraManager.pipCameraNodeId,
      showGrid: this.#cameraManager.showGrid,
      showAxis: this.#cameraManager.showAxis,
      showViewCube: this.#cameraManager.showViewCube,
    });
  }
}
