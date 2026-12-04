import * as RedGPU from 'redgpu';
import { AssetRegistry } from '../core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { isEditorInternal } from '../core/EditorInternalTag';
import { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { EditorState } from '../core/EditorState';
import type {
  EnvironmentSnapshot,
  LightSnapshot,
  PBRMaterialSnapshot,
} from '../core/LookDevTypes';
import {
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
  LandscapeSnapshot,
  ParticleEmitterSnapshot,
  WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import type { BatchTransformItem } from '../core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { ConsoleLogStore } from '../diagnostics/ConsoleLogStore';
import { EditorCameraController } from './EditorCameraController';
import { SelectionHighlighter } from './SelectionHighlighter';
import { ViewportCameraManager, type ViewportViewRegion } from './ViewportCameraManager';
import { ViewportEnvSimBridge } from './ViewportEnvSimBridge';
import {
  MARQUEE_MODE,
  computeMarqueeSelection,
  doesScreenRectIntersect,
  projectWorldAabbToScreenRect,
  resolveNodeWorldBounds,
  type MarqueeMode,
  type MarqueeRectSnapshot,
} from './ViewportMarqueeSelector';
import {
  ViewportNodeFactory,
  type CreateSceneNodeOptions,
} from './ViewportNodeFactory';
import { ViewportPerfMonitor } from './ViewportPerfMonitor';
import { ViewportShaderShadingBridge } from './ViewportShaderShadingBridge';
import { multiplyMat4ColMajor } from './gizmo/GizmoMath';
import { TransformGizmo, type GizmoTargetEntry } from './gizmo/TransformGizmo';

export type { CreateSceneNodeOptions, MarqueeRectSnapshot };

export class ViewportBridge {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #idMap: EditorObjectIdMap;
  #nodeMeta: SceneNodeMeta;
  #nodeMetaMap: WeakMap<object, EditorNodeMetadata> = new WeakMap();
  #consoleStore: ConsoleLogStore | null = null;
  #onRuntimeFrame: ((dtSec: number) => void) | null = null;
  #gizmoInteractionLocked: boolean = false;

  #perfMonitor: ViewportPerfMonitor;
  #cameraManager: ViewportCameraManager;
  #shaderShading: ViewportShaderShadingBridge;
  #envSim: ViewportEnvSimBridge;
  #nodeFactory: ViewportNodeFactory;

  #canvas: HTMLCanvasElement | null = null;
  #redGPUContext: RedGPU.Context.RedGPUContext | null = null;
  #scene: RedGPU.Display.Scene | null = null;
  #view: RedGPU.Display.View3D | null = null;
  #controller: EditorCameraController | null = null;
  #transformGizmo: TransformGizmo | null = null;
  #selectionHighlighter: SelectionHighlighter | null = null;
  #canvasAbortController: AbortController | null = null;
  #lastPointerDownModifiers: { ctrlOrMeta: boolean; shift: boolean; alt: boolean } = {
    ctrlOrMeta: false,
    shift: false,
    alt: false,
  };
  #pointerDownPos: { x: number; y: number } = { x: 0, y: 0 };
  #lastPointerDragDist: number = 0;
  #meshClickedSincePointerDown: boolean = false;
  #gizmoDragFeedbackListeners: Set<
    (active: boolean, clientX: number, clientY: number, label: string) => void
  > = new Set();
  #marqueeListeners: Set<(rect: MarqueeRectSnapshot) => void> = new Set();
  #marqueePending: boolean = false;
  #marqueeActive: boolean = false;
  #marqueePointerId: number = -1;
  #marqueeStartX: number = 0;
  #marqueeStartY: number = 0;
  #marqueeRectSnapshot: MarqueeRectSnapshot = {
    active: false,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  #marqueeProjViewScratch: Float32Array = new Float32Array(16);
  #marqueeBoundsScratch: Float32Array = new Float32Array(6);
  #marqueeScreenRectScratch: Float32Array = new Float32Array(4);
  #marqueeViewRegion: ViewportViewRegion = {
    view: null,
    paneLeft: 0,
    paneTop: 0,
    paneWidth: 0,
    paneHeight: 0,
    cameraX: 0,
    cameraY: 0,
    cameraZ: 0,
  };
  #onApplyBatchTransform: ((items: BatchTransformItem[], mergeKey: string) => void) | null = null;
  #onGizmoDuplicateForDrag: (() => boolean) | null = null;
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
      applyParticleState: (mesh, pState) => this.#envSim.applyParticleState(mesh, pState),
      applyLakeState: (mesh, lState) => this.#envSim.applyLakeState(mesh, lState),
      registerLightBinding: (mesh, binding) => this.#envSim.registerLightBinding(mesh, binding),
      applyLightBindingState: (mesh, binding, lState) =>
        this.#envSim.applyLightBindingState(mesh, binding, lState),
      detachLightsForSubtree: (node) => this.#envSim.detachLightsForSubtree(node),
      syncWaterRegistration: (node, attached) => this.#envSim.syncWaterRegistration(node, attached),
      releaseMeshShaderResources: (mesh) => this.#shaderShading.releaseMeshShaderResources(mesh),
      syncNodeFlags: (node) => this.syncNodeFlags(node),
      bindPickingHandler: (targetMesh, lockTarget, resolveSelectId) =>
        this.#bindPickingHandler(targetMesh, lockTarget, resolveSelectId),
      isAltPointerDown: () => this.#lastPointerDownModifiers.alt,
      isGltfRootOrSubnodeSelected: (rootId) => this.#isGltfRootOrSubnodeSelected(rootId),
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

  setGizmoDuplicateHandler(handler: () => boolean): void {
    this.#onGizmoDuplicateForDrag = handler;
  }

  onGizmoDragFeedback(
    listener: (active: boolean, clientX: number, clientY: number, label: string) => void
  ): () => void {
    this.#gizmoDragFeedbackListeners.add(listener);
    return () => {
      this.#gizmoDragFeedbackListeners.delete(listener);
    };
  }

  onMarqueeChange(listener: (rect: MarqueeRectSnapshot) => void): () => void {
    this.#marqueeListeners.add(listener);
    return () => {
      this.#marqueeListeners.delete(listener);
    };
  }

  screenToGroundPoint(
    clientX: number,
    clientY: number
  ): { x: number; y: number; z: number } | null {
    return this.#cameraManager.screenToGroundPoint(clientX, clientY);
  }

  setTextureSourceResolver(
    resolver: (assetId: string) => { rawUrl: string; mimeType: string } | null
  ): void {
    this.#nodeFactory.setTextureSourceResolver(resolver);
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
    this.#shaderShading.setShaderPaused(paused);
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

          const controller = new EditorCameraController(camera, {
            distance: 12,
            tilt: -28,
            pan: 35,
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
              for (const listener of this.#gizmoDragFeedbackListeners) {
                listener(active, clientX, clientY, label);
              }
            },
            isScaleLocked: (mesh) => this.#nodeMeta.isScaleLocked(mesh),
            resolveViewAtPoint: (clientX, clientY, out) =>
              this.#cameraManager.resolveViewAtPoint(clientX, clientY, out),
          });
          controller.setInteractionBlockedChecker(() => gizmo.isDragging);
          controller.setPointerRegionChecker((clientX, clientY) =>
            this.#cameraManager.isPointInMainView(clientX, clientY)
          );
          controller.attach(canvas);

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
              this.#lastPointerDragDist = 0;
              this.#meshClickedSincePointerDown = false;
            },
            { capture: true, signal: canvasEvents.signal }
          );
          canvas.addEventListener(
            'pointerup',
            (event) => {
              if (event.button !== 0) return;
              const dist = Math.hypot(
                event.clientX - this.#pointerDownPos.x,
                event.clientY - this.#pointerDownPos.y
              );
              this.#lastPointerDragDist = dist;
              if (!this.#cameraManager.isPointInMainView(event.clientX, event.clientY)) return;
              if (gizmo.wasRecentlyDragging() || dist >= 4) return;
              if (
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.altKey ||
                this.#lastPointerDownModifiers.ctrlOrMeta ||
                this.#lastPointerDownModifiers.shift ||
                this.#lastPointerDownModifiers.alt
              ) {
                return;
              }
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  if (!this.#meshClickedSincePointerDown && !gizmo.wasRecentlyDragging()) {
                    this.#state.clearSelection();
                  }
                });
              });
            },
            { capture: true, signal: canvasEvents.signal }
          );

          // Marquee Box Selection (bubble phase so TransformGizmo capture takes priority)
          canvas.addEventListener(
            'pointerdown',
            (event) => {
              if (event.button !== 0 || event.altKey) return;
              if (
                gizmo.isDragging ||
                controller.isInteracting ||
                this.#cameraManager.isAnyOrthoInteracting()
              ) {
                return;
              }
              if (!this.#cameraManager.resolveViewAtPoint(event.clientX, event.clientY, this.#marqueeViewRegion)) {
                return;
              }
              this.#marqueePending = true;
              this.#marqueeActive = false;
              this.#marqueePointerId = event.pointerId;
              this.#marqueeStartX = event.clientX;
              this.#marqueeStartY = event.clientY;
            },
            { signal: canvasEvents.signal }
          );

          window.addEventListener(
            'pointermove',
            (event) => {
              if (!this.#marqueePending && !this.#marqueeActive) return;
              if (this.#marqueePointerId !== -1 && event.pointerId !== this.#marqueePointerId) {
                return;
              }
              if (event.buttons === 0) {
                this.#cancelMarquee();
                return;
              }
              if (
                gizmo.isDragging ||
                controller.isInteracting ||
                this.#cameraManager.isAnyOrthoInteracting()
              ) {
                this.#cancelMarquee();
                return;
              }
              if (!this.#marqueeActive) {
                const dragDist = Math.hypot(
                  event.clientX - this.#marqueeStartX,
                  event.clientY - this.#marqueeStartY
                );
                if (dragDist < 4) return;
                this.#marqueeActive = true;
                this.#marqueePending = false;
              }
              this.#updateMarqueeRectFromClient(event.clientX, event.clientY);
            },
            { signal: canvasEvents.signal }
          );

          const finishMarquee = (event: PointerEvent) => {
            if (!this.#marqueePending && !this.#marqueeActive) return;
            if (this.#marqueePointerId !== -1 && event.pointerId !== this.#marqueePointerId) {
              return;
            }
            const wasActive = this.#marqueeActive;
            if (wasActive) {
              this.#updateMarqueeRectFromClient(event.clientX, event.clientY);
              const mode: MarqueeMode =
                event.ctrlKey || event.metaKey || this.#lastPointerDownModifiers.ctrlOrMeta
                  ? MARQUEE_MODE.TOGGLE
                  : event.shiftKey || this.#lastPointerDownModifiers.shift
                    ? MARQUEE_MODE.ADD
                    : MARQUEE_MODE.REPLACE;
              this.#commitMarqueeSelection(mode);
            }
            this.#cancelMarquee();
          };

          window.addEventListener('pointerup', finishMarquee, { signal: canvasEvents.signal });
          window.addEventListener(
            'pointercancel',
            () => {
              this.#cancelMarquee();
            },
            { signal: canvasEvents.signal }
          );
          window.addEventListener(
            'blur',
            () => {
              this.#cancelMarquee();
            },
            { signal: canvasEvents.signal }
          );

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
            this.#onRuntimeFrame?.(dt);
            this.#shaderShading.advanceActiveShaderTime(dt);
            gizmo.update();
            this.#cameraManager.notifyCameraOrientationIfChanged();
            this.#perfMonitor.recordFrameSample(timeMs, dtMs, this.#view, this.#redGPUContext);
          });

          this.#scene = scene;
          this.#controller = controller;
          this.#transformGizmo = gizmo;
          this.#selectionHighlighter = highlighter;
          this.#view = view;
          this.#renderer = renderer;

          this.#envSim.applyEnvironmentState(this.#envSim.getEnvironmentState());
          this.#envSim.applyPostEffectState(this.#envSim.getPostEffectState());
          this.#envSim.applyWindState(this.#envSim.getWindState());
          this.#envSim.applyLandscapeState(this.#envSim.getLandscapeState());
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
    if (this.#canvasAbortController) {
      this.#canvasAbortController.abort();
      this.#canvasAbortController = null;
    }
    this.#cancelMarquee();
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
    this.#gizmoInteractionLocked = false;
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

  getInitialGltfSubnodeTransform(node: object): TransformSnapshot | null {
    return this.#nodeFactory.getInitialGltfSubnodeTransform(node);
  }

  getGltfSubnodeOverrides(rootNode: object): Record<string, GltfSubnodeOverride> | undefined {
    return this.#nodeFactory.getGltfSubnodeOverrides(rootNode);
  }

  applyGltfSubnodeOverrides(
    rootNode: object,
    overrides?: Record<string, GltfSubnodeOverride>
  ): void {
    this.#nodeFactory.applyGltfSubnodeOverrides(rootNode, overrides);
  }

  applyGltfVariant(mesh: RedGPU.Display.Mesh, variant: string | null): boolean {
    return this.#nodeFactory.applyGltfVariant(mesh, variant);
  }

  playGltfAnimation(mesh: RedGPU.Display.Mesh, clipIndex: number | null): boolean {
    return this.#nodeFactory.playGltfAnimation(mesh, clipIndex);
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

  getLandscapeState(): LandscapeSnapshot {
    return this.#envSim.getLandscapeState();
  }

  applyLandscapeState(nextState: LandscapeSnapshot): boolean {
    return this.#envSim.applyLandscapeState(nextState);
  }

  getParticleState(mesh: RedGPU.Display.Mesh): ParticleEmitterSnapshot | null {
    return this.#envSim.getParticleState(mesh);
  }

  applyParticleState(mesh: RedGPU.Display.Mesh, nextState: ParticleEmitterSnapshot): boolean {
    return this.#envSim.applyParticleState(mesh, nextState);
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
      if (this.#transformGizmo?.wasRecentlyDragging() || this.#lastPointerDragDist >= 4) return;
      this.#meshClickedSincePointerDown = true;
      const selectId = resolveSelectId();
      if (this.#lastPointerDownModifiers.ctrlOrMeta || this.#lastPointerDownModifiers.shift) {
        this.#state.toggleSelection(selectId);
      } else {
        this.#state.setSelection([selectId]);
      }
    });
  }

  #updateMarqueeRectFromClient(clientX: number, clientY: number): void {
    const region = this.#marqueeViewRegion;
    const canvas = this.#canvas;
    if (!canvas || region.paneWidth <= 0 || region.paneHeight <= 0) return;

    const canvasRect = canvas.getBoundingClientRect();
    const paneMinX = region.paneLeft;
    const paneMaxX = region.paneLeft + region.paneWidth;
    const paneMinY = region.paneTop;
    const paneMaxY = region.paneTop + region.paneHeight;

    const clampedStartX = Math.max(paneMinX, Math.min(paneMaxX, this.#marqueeStartX));
    const clampedStartY = Math.max(paneMinY, Math.min(paneMaxY, this.#marqueeStartY));
    const clampedEndX = Math.max(paneMinX, Math.min(paneMaxX, clientX));
    const clampedEndY = Math.max(paneMinY, Math.min(paneMaxY, clientY));

    const left = Math.min(clampedStartX, clampedEndX);
    const top = Math.min(clampedStartY, clampedEndY);
    const width = Math.abs(clampedEndX - clampedStartX);
    const height = Math.abs(clampedEndY - clampedStartY);

    this.#emitMarqueeRect(true, left - canvasRect.left, top - canvasRect.top, width, height);
  }

  #commitMarqueeSelection(mode: MarqueeMode): void {
    const region = this.#marqueeViewRegion;
    const canvas = this.#canvas;
    if (!canvas || !region.view || region.paneWidth <= 0 || region.paneHeight <= 0) return;

    const candidate = region.view as unknown as {
      noneJitterProjectionMatrix?: Float32Array;
      rawCamera?: { viewMatrix?: Float32Array };
      camera?: { viewMatrix?: Float32Array };
      noneJitterProjectionViewMatrix?: Float32Array;
    };
    const proj = candidate.noneJitterProjectionMatrix;
    const viewMat = candidate.rawCamera?.viewMatrix ?? candidate.camera?.viewMatrix;
    let projView: Float32Array | null = null;
    if (proj && viewMat && proj.length >= 16 && viewMat.length >= 16) {
      multiplyMat4ColMajor(proj, viewMat, this.#marqueeProjViewScratch);
      projView = this.#marqueeProjViewScratch;
    } else {
      projView = candidate.noneJitterProjectionViewMatrix ?? null;
    }
    if (!projView) return;

    const canvasRect = canvas.getBoundingClientRect();
    const paneOffsetX = region.paneLeft - canvasRect.left;
    const paneOffsetY = region.paneTop - canvasRect.top;
    const localLeft = this.#marqueeRectSnapshot.x - paneOffsetX;
    const localTop = this.#marqueeRectSnapshot.y - paneOffsetY;
    const localRight = localLeft + this.#marqueeRectSnapshot.width;
    const localBottom = localTop + this.#marqueeRectSnapshot.height;

    const hitIds: string[] = [];
    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const children = this.getUserSceneChildren(container);
      for (let i = 0; i < children.length; i += 1) {
        const node = children[i];
        if (!this.#nodeMeta.isVisible(node) || this.#nodeMeta.isLocked(node)) continue;

        const meta = this.#nodeMetaMap.get(node);
        if (meta?.nodeKind !== NODE_KIND.GROUP) {
          const id = this.#idMap.getId(node);
          if (
            id &&
            resolveNodeWorldBounds(node, this.#marqueeBoundsScratch) &&
            projectWorldAabbToScreenRect(
              this.#marqueeBoundsScratch[0],
              this.#marqueeBoundsScratch[1],
              this.#marqueeBoundsScratch[2],
              this.#marqueeBoundsScratch[3],
              this.#marqueeBoundsScratch[4],
              this.#marqueeBoundsScratch[5],
              projView,
              region.paneWidth,
              region.paneHeight,
              this.#marqueeScreenRectScratch
            ) &&
            doesScreenRectIntersect(
              this.#marqueeScreenRectScratch,
              localLeft,
              localTop,
              localRight,
              localBottom
            )
          ) {
            hitIds.push(id);
          }
        }
        walk(node);
      }
    };

    if (this.#scene) {
      walk();
    }

    const nextIds = computeMarqueeSelection(this.#state.selectedIds, hitIds, mode);
    this.#state.setSelection(nextIds);
  }

  #cancelMarquee(): void {
    const wasActive = this.#marqueeActive;
    this.#marqueePending = false;
    this.#marqueeActive = false;
    this.#marqueePointerId = -1;
    if (wasActive || this.#marqueeRectSnapshot.active) {
      this.#emitMarqueeRect(false, 0, 0, 0, 0);
    }
  }

  #emitMarqueeRect(active: boolean, x: number, y: number, width: number, height: number): void {
    this.#marqueeRectSnapshot.active = active;
    this.#marqueeRectSnapshot.x = x;
    this.#marqueeRectSnapshot.y = y;
    this.#marqueeRectSnapshot.width = width;
    this.#marqueeRectSnapshot.height = height;
    for (const listener of this.#marqueeListeners) {
      listener(this.#marqueeRectSnapshot);
    }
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
