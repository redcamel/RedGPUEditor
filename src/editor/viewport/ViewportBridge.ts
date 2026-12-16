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
  is2DNodeKind,
  isGltfSubnodeMetadata,
  type EditorNodeMetadata,
  type MeshRenderStateSnapshot,
  type NodeKind,
} from '../core/PrimitiveTypes';
import type {
  CameraSnapshot,
  PerformanceMetricsSnapshot,
  PostEffectSnapshot,
  ShadingMode,
  ViewGizmoStyle,
  ViewportLayout,
} from '../core/RenderDiagnosticsTypes';
import type {
  CustomShaderSnapshot,
  GltfInspectionInfo,
  GltfSubnodeInspectionInfo,
  GltfSubnodeOverride,
  Sprite3DSnapshot,
  SpriteSheet3DSnapshot,
  TextField3DSnapshot,
  WindSnapshot,
} from '../core/RuntimeSimulationTypes';
import { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { SceneContainerLike } from '../core/commands/AddObjectCommand';
import type { BatchTransformItem } from '../core/commands/BatchTransformCommand';
import type { TransformSnapshot } from '../core/commands/SetTransformCommand';
import type { ParticleEmitterSnapshot } from '../core/ParticleTypes';
import type { Sprite2DSnapshot, Transform2DSnapshot } from '../core/UI2DTypes';
import type { ParticlePlaybackAction } from './ViewportParticleNodeHelper';
import type { BatchTransform2DPatchEntry } from './viewport2d/Viewport2DGizmo';
import { Viewport2DBridge } from './viewport2d/Viewport2DBridge';
import { EditorCameraController } from './camera/EditorCameraController';
import {
  OffscreenPreviewRenderer,
  PREVIEW_BACKDROP,
  type PreviewBackdrop,
} from './material/OffscreenPreviewRenderer';
import {
  ViewportCameraManager,
  type CameraPoseChangeListener,
} from './camera/ViewportCameraManager';
import {
  extractTargetWorldAABB,
  type FocusTargetLike,
} from './camera/cameraFramingMath';
import type { ViewportCameraPoseSnapshot } from '../serialization/ViewportPrefsStore';
import type { AnimationPropertyPath } from '../core/AnimationTypes';
import {
  applyAnimatedPropertyDirect,
  readAnimatedPropertyDirect,
  type AnimatedPropertyContext,
} from './ViewportAnimationApplier';
import { ViewportEnvSimBridge } from './ViewportEnvSimBridge';
import { ViewportInteractionController } from './interaction/ViewportInteractionController';
import { ViewportMarqueeController } from './interaction/ViewportMarqueeController';
import type { MarqueeRectSnapshot } from './interaction/ViewportMarqueeSelector';
import {
  ViewportNodeFactory,
  type CreateSceneNodeOptions,
} from './ViewportNodeFactory';
import { ViewportOverlayManager } from './visualizers/ViewportOverlayManager';
import { ViewportPerfMonitor } from './ViewportPerfMonitor';
import { ViewportShaderShadingBridge } from './ViewportShaderShadingBridge';
import { GIZMO_AXIS_MASK } from './gizmo/GizmoTypes';
import { TransformGizmo, type GizmoTargetEntry } from './gizmo/TransformGizmo';
import { asSceneContainerLike, resetViewCastingLists } from './redgpuInternalTypes';

export type { CreateSceneNodeOptions, MarqueeRectSnapshot };

export interface NodeWorldBoundsSnapshot {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
  center: [number, number, number];
}

function roundBound(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export class ViewportBridge {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #idMap: EditorObjectIdMap;
  #nodeMeta: SceneNodeMeta;
  #nodeMetaMap: WeakMap<object, EditorNodeMetadata> = new WeakMap();

  #perfMonitor: ViewportPerfMonitor;
  #cameraManager: ViewportCameraManager;
  #shaderShading: ViewportShaderShadingBridge;
  #envSim: ViewportEnvSimBridge;
  #interaction: ViewportInteractionController;
  #nodeFactory: ViewportNodeFactory;
  #ui2d: Viewport2DBridge;

  #canvas: HTMLCanvasElement | null = null;
  #redGPUContext: RedGPU.Context.RedGPUContext | null = null;
  #scene: RedGPU.Display.Scene | null = null;
  #view: RedGPU.Display.View3D | null = null;
  #controller: EditorCameraController | null = null;
  #transformGizmo: TransformGizmo | null = null;
  #overlays: ViewportOverlayManager | null = null;
  #marquee: ViewportMarqueeController;
  #onApplyBatchTransform: ((items: BatchTransformItem[], mergeKey: string) => void) | null = null;
  #onGizmoDuplicateForDrag: (() => boolean) | null = null;
  #onCommitTransform2D:
    | ((nodeId: string, patch: Partial<Transform2DSnapshot>, mergeKey: string) => void)
    | null = null;
  #onCommitBatchTransform2D:
    | ((entries: BatchTransform2DPatchEntry[], mergeKey: string) => void)
    | null = null;
  #onCommitResizeSprite2D:
    | ((
        nodeId: string,
        transformPatch: Partial<Transform2DSnapshot>,
        spritePatch: Partial<Sprite2DSnapshot>,
        mergeKey: string
      ) => void)
    | null = null;
  #onDuplicate2DForDrag: (() => boolean) | null = null;
  #onBeforeRender: ((dtSec: number) => void) | null = null;
  #animatedPropertyCtx: AnimatedPropertyContext | null = null;
  #lastFrameTimeMs: number = 0;
  #renderRafId: number = 0;
  #renderPaused: boolean = false;
  #renderTickFn: ((timeMs: number) => void) | null = null;
  #lastRenderErrorAt: number = 0;
  #renderer: RedGPU.Renderer | null = null;
  #offscreenPreview: OffscreenPreviewRenderer | null = null;

  #resizeRafId: number = 0;
  #pendingWidth: number = 0;
  #pendingHeight: number = 0;
  #cachedClientHeight: number = 0;
  #mountGeneration: number = 0;
  #initQueue: Promise<void> = Promise.resolve();
  #initError: string | null = null;
  #readyCallbacks: Array<() => void> = [];
  #backgroundRgb: [number, number, number] = [18, 21, 28];
  #transformableTargetsScratch: GizmoTargetEntry[] = [];
  #transformableTargetPool: GizmoTargetEntry[] = [];
  #pendingScreenshot: {
    maxWidth: number;
    resolve: (dataUrl: string | null) => void;
    timerId: ReturnType<typeof setTimeout> | null;
  } | null = null;
  #screenshotCanvas: HTMLCanvasElement | null = null;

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
      onSyncPipEnvironment: (pipView, isOrthographic) => {
        this.#envSim?.syncPipViewEnvironment(pipView, isOrthographic);
      },
      onDetachPipEnvironment: (pipView) => {
        this.#envSim?.detachPipViewEnvironment(pipView);
      },
      onSyncOrthoViewsEnvironment: (auxViews) => {
        for (let i = 0; i < auxViews.length; i += 1) {
          this.#envSim?.syncOrthoViewEnvironment(auxViews[i]);
        }
      },
      onDetachOrthoViewsEnvironment: (auxViews) => {
        for (let i = 0; i < auxViews.length; i += 1) {
          this.#envSim?.detachOrthoViewEnvironment(auxViews[i]);
        }
      },
    });

    this.#shaderShading = new ViewportShaderShadingBridge({
      eventBus,
      idMap,
      nodeMetaMap: this.#nodeMetaMap,
      getRedGPUContext: () => this.#redGPUContext,
      getScene: () => this.#scene,
      applyPBRMaterialState: (mesh, pbrState) => this.applyPBRMaterialState(mesh, pbrState),
      syncSelectionHighlight: () => {
        this.#overlays?.syncSelectionHighlight();
      },
      emitViewportConfig: () => this.#emitViewportConfig(),
    });

    this.#envSim = new ViewportEnvSimBridge({
      nodeMetaMap: this.#nodeMetaMap,
      getRedGPUContext: () => this.#redGPUContext,
      getScene: () => this.#scene,
      getView: () => this.#view,
      getPipViewState: () => this.#cameraManager.getPipViewState(),
      getOrthoAuxViews: () => this.#cameraManager.getOrthoAuxViews(),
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
      is2DInteracting: () => this.#ui2d.isDraggingGizmo || this.#ui2d.wasRecentlyInteracting(),
    });

    this.#nodeFactory = new ViewportNodeFactory({
      idMap,
      assetRegistry,
      nodeMeta,
      nodeMetaMap: this.#nodeMetaMap,
      getRedGPUContext: () => this.#redGPUContext,
      getScene: () => this.#scene,
      getShadingMode: () => this.#shaderShading.shadingMode,
      getSavedWireCastShadowMap: () => this.#shaderShading.savedWireCastShadowMap,
      getEnvironmentAssetId: () => this.#envSim.environmentAssetId,
      getUserSceneChildren: (container) => this.getUserSceneChildren(container),
      findParentContainer: (target) => this.findParentContainer(target),
      applyShadingToSubtree: (root, mode) => this.#shaderShading.applyShadingToSubtree(root, mode),
      registerLightBinding: (mesh, binding) => this.#envSim.registerLightBinding(mesh, binding),
      applyLightBindingState: (mesh, binding, lState) =>
        this.#envSim.applyLightBindingState(mesh, binding, lState),
      detachLightsForSubtree: (node) => this.#envSim.detachLightsForSubtree(node),
      setMeshShaderActive: (mesh, active) => this.#shaderShading.setMeshShaderActive(mesh, active),
      releaseMeshShaderResources: (mesh) => this.#shaderShading.releaseMeshShaderResources(mesh),
      syncNodeFlags: (node) => this.syncNodeFlags(node),
      bindPickingHandler: (targetMesh, lockTarget, resolveSelectId) =>
        this.#interaction.bindPickingHandler(targetMesh, lockTarget, resolveSelectId),
      isAltPointerDown: () => this.#interaction.isAltPointerDown(),
      isGltfRootOrSubnodeSelected: (rootId) => this.#interaction.isGltfRootOrSubnodeSelected(rootId),
      onSpriteSheetPlaybackChanged: (nodeId) => {
        this.#eventBus.emit(EDITOR_EVENT.PROPERTY_CHANGED, {
          targetId: nodeId,
          property: 'spriteSheet',
        });
      },
    });

    this.#ui2d = new Viewport2DBridge({
      eventBus,
      state,
      idMap,
      nodeMeta,
      nodeMetaMap: this.#nodeMetaMap,
      textureCache: this.#nodeFactory.textureCache,
      getRedGPUContext: () => this.#redGPUContext,
      applyInitialFlags: (node, options) => {
        if (options?.visible !== undefined) this.#nodeMeta.setVisible(node, options.visible);
        if (options?.locked !== undefined) this.#nodeMeta.setLocked(node, options.locked);
        this.syncNodeFlags(node);
      },
      onCommitTransform2D: (nodeId, patch, mergeKey) => {
        this.#onCommitTransform2D?.(nodeId, patch, mergeKey);
      },
      onCommitBatchTransform2D: (entries, mergeKey) => {
        this.#onCommitBatchTransform2D?.(entries, mergeKey);
      },
      onCommitResizeSprite2D: (nodeId, transformPatch, spritePatch, mergeKey) => {
        this.#onCommitResizeSprite2D?.(nodeId, transformPatch, spritePatch, mergeKey);
      },
      onDuplicateForDrag: () => Boolean(this.#onDuplicate2DForDrag?.()),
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
            this.#cameraManager.isAnyOrthoInteracting() ||
            this.#ui2d.isDraggingGizmo
        ),
      getLastPointerDownModifiers: () => this.#interaction.lastPointerDownModifiers,
    });
  }

  get ui2d(): Viewport2DBridge {
    return this.#ui2d;
  }

  setOnCommitTransform2D(
    handler:
      | ((nodeId: string, patch: Partial<Transform2DSnapshot>, mergeKey: string) => void)
      | null
  ): void {
    this.#onCommitTransform2D = handler;
  }

  setOnCommitBatchTransform2D(
    handler: ((entries: BatchTransform2DPatchEntry[], mergeKey: string) => void) | null
  ): void {
    this.#onCommitBatchTransform2D = handler;
  }

  setOnCommitResizeSprite2D(
    handler:
      | ((
          nodeId: string,
          transformPatch: Partial<Transform2DSnapshot>,
          spritePatch: Partial<Sprite2DSnapshot>,
          mergeKey: string
        ) => void)
      | null
  ): void {
    this.#onCommitResizeSprite2D = handler;
  }

  setOnDuplicate2DForDrag(handler: (() => boolean) | null): void {
    this.#onDuplicate2DForDrag = handler;
  }

  setOnBeforeRender(handler: ((dtSec: number) => void) | null): void {
    this.#onBeforeRender = handler;
  }

  #getAnimatedPropertyContext(): AnimatedPropertyContext {
    if (!this.#animatedPropertyCtx) {
      this.#animatedPropertyCtx = {
        getNode: (nodeId) => this.#idMap.getObject<RedGPU.Display.Mesh>(nodeId) ?? null,
        getNodeMetadata: (node) => this.#nodeMetaMap.get(node) ?? null,
        getLightBinding: (node) => this.#envSim.getLightBinding(node),
        cameraManager: this.#cameraManager,
        ui2d: this.#ui2d,
      };
    }
    return this.#animatedPropertyCtx;
  }

  readAnimatedPropertyDirect(nodeId: string, property: AnimationPropertyPath): number | null {
    return readAnimatedPropertyDirect(this.#getAnimatedPropertyContext(), nodeId, property);
  }

  applyAnimatedPropertyDirect(
    nodeId: string,
    property: AnimationPropertyPath,
    value: number
  ): boolean {
    return applyAnimatedPropertyDirect(
      this.#getAnimatedPropertyContext(),
      nodeId,
      property,
      value
    );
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
    if (this.#scene && !this.#envSim.getEnvironmentState().useCustomBackground) {
      this.#scene.backgroundColor = new RedGPU.Color.ColorRGBA(r, g, b, 1);
      this.#scene.useBackgroundColor = true;
    }
  }

  #applyBackgroundColorOverride(hex: string | null): void {
    if (!this.#scene) return;
    if (hex) {
      const rgb = hexToRgb01(hex);
      this.#scene.backgroundColor = new RedGPU.Color.ColorRGBA(
        Math.round(rgb[0] * 255),
        Math.round(rgb[1] * 255),
        Math.round(rgb[2] * 255),
        1
      );
    } else {
      this.#scene.backgroundColor = new RedGPU.Color.ColorRGBA(
        this.#backgroundRgb[0],
        this.#backgroundRgb[1],
        this.#backgroundRgb[2],
        1
      );
    }
    this.#scene.useBackgroundColor = true;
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
    this.#overlays?.setDropPlacementPreview(point, snapped);
  }

  setDropHoverTargets(nodeIds: string[]): void {
    if (!this.#overlays) return;
    if (nodeIds.length === 0) {
      this.#overlays.setDropHoverTargets([]);
      return;
    }
    const meshes: RedGPU.Display.Mesh[] = [];
    for (let i = 0; i < nodeIds.length; i += 1) {
      const obj = this.#idMap.getObject<RedGPU.Display.Mesh>(nodeIds[i]);
      if (obj) {
        meshes.push(obj);
      }
    }
    this.#overlays.setDropHoverTargets(meshes);
  }

  clearDropPreviews(): void {
    this.#overlays?.clearDropPreviews();
  }

  setTextureSourceResolver(
    resolver: (assetId: string) => { rawUrl: string; mimeType: string } | null
  ): void {
    this.#nodeFactory.setTextureSourceResolver(resolver);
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

  get viewGizmoStyle(): ViewGizmoStyle {
    return this.#cameraManager.viewGizmoStyle;
  }

  getPerformanceMetrics(): PerformanceMetricsSnapshot {
    return this.#perfMonitor.getMetrics();
  }

  requestScreenshot(maxWidth: number = 640, timeoutMs: number = 1500): Promise<string | null> {
    if (!this.#canvas || !this.#renderer || !this.#redGPUContext || this.#redGPUContext.destroyed) {
      return Promise.resolve(null);
    }
    const clampedWidth = Math.max(160, Math.min(1280, Math.floor(maxWidth)));
    const clampedTimeout = Math.max(50, Math.min(10000, Math.floor(timeoutMs)));
    this.#cancelPendingScreenshot();
    return new Promise<string | null>((resolve) => {
      const entry: {
        maxWidth: number;
        resolve: (dataUrl: string | null) => void;
        timerId: ReturnType<typeof setTimeout> | null;
      } = { maxWidth: clampedWidth, resolve, timerId: null };
      entry.timerId = setTimeout(() => {
        if (this.#pendingScreenshot !== entry) return;
        entry.timerId = null;
        if (!this.#canvas || !this.#renderer || !this.#redGPUContext || this.#redGPUContext.destroyed) {
          this.#pendingScreenshot = null;
          entry.resolve(null);
          return;
        }
        try {
          const now = performance.now();
          this.#redGPUContext.currentTime = now;
          this.#renderer.renderFrame(this.#redGPUContext, now);
          this.#capturePendingScreenshot(this.#canvas);
        } catch {
          if (this.#pendingScreenshot === entry) {
            this.#pendingScreenshot = null;
            entry.resolve(null);
          }
        }
      }, clampedTimeout);
      this.#pendingScreenshot = entry;
    });
  }

  #cancelPendingScreenshot(): void {
    const pending = this.#pendingScreenshot;
    if (!pending) return;
    this.#pendingScreenshot = null;
    if (pending.timerId !== null) {
      clearTimeout(pending.timerId);
      pending.timerId = null;
    }
    pending.resolve(null);
  }

  getSelectedTargets(): GizmoTargetEntry[] {
    const selectedIds = this.#state.selectedIds;
    const targets: GizmoTargetEntry[] = [];
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (mesh && !is2DNodeKind(this.#nodeMetaMap.get(mesh)?.nodeKind)) {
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
          // Context background stays transparent (alpha=0) so View2D overlays alpha-blend over View3D
          redGPUContext.backgroundColor = new RedGPU.Color.ColorRGBA(0, 0, 0, 0);

          const scene = new RedGPU.Display.Scene();
          scene.backgroundColor = new RedGPU.Color.ColorRGBA(
            this.#backgroundRgb[0],
            this.#backgroundRgb[1],
            this.#backgroundRgb[2],
            1
          );
          scene.useBackgroundColor = true;
          const initialEnv = this.#envSim.getEnvironmentState();
          const ambientLight = new RedGPU.Light.AmbientLight(
            initialEnv.ambientColorHex,
            initialEnv.useAmbientLight ? initialEnv.ambientLux : 0
          );
          ambientLight.intensityMultiplier = initialEnv.useAmbientLight ? 1 : 0;
          scene.lightManager.ambientLight = ambientLight;

          const camera = new RedGPU.Camera.PerspectiveCamera();
          camera.fieldOfView = 60;
          camera.nearClipping = 0.02;
          camera.farClipping = 2500;

          const savedPose = this.#cameraManager.getInitialCameraPose();
          const controller = new EditorCameraController(camera, {
            centerX: savedPose ? savedPose.centerX : 0,
            centerY: savedPose ? savedPose.centerY : 0,
            centerZ: savedPose ? savedPose.centerZ : 0,
            distance: savedPose ? savedPose.distance : 12,
            minDistance: 0.05,
            maxDistance: 5000,
            tilt: savedPose ? savedPose.tilt : -28,
            pan: savedPose ? savedPose.pan : 35,
          });

          const view = new RedGPU.Display.View3D(redGPUContext, scene, camera, 'EditorMainView');
          view.grid = this.#cameraManager.showGrid;
          view.axis = this.#cameraManager.showAxis;
          redGPUContext.addView(view);

          // Attach 2D UI capture listener BEFORE 3D gizmo / camera / 3D selection so 2D overlay takes priority
          this.#ui2d.attachCanvas(canvas);
          const gizmo = this.#createMainGizmo(redGPUContext, scene, view, camera, canvas);
          controller.setInteractionBlockedChecker(
            () => gizmo.isDragging || this.#ui2d.isDraggingGizmo
          );
          controller.setPointerRegionChecker((clientX, clientY) =>
            this.#cameraManager.isPointInMainView(clientX, clientY)
          );
          controller.attach(canvas);

          const overlays = this.#createMainOverlays(redGPUContext, scene);
          this.#interaction.bindCanvasSelectionEvents(canvas, redGPUContext, gizmo);
          const renderer = this.#startRenderLoop(
            redGPUContext,
            controller,
            gizmo,
            overlays,
            camera,
            canvas
          );

          this.#scene = scene;
          this.#controller = controller;
          this.#transformGizmo = gizmo;
          this.#overlays = overlays;
          this.#view = view;
          this.#renderer = renderer;

          this.#envSim.applyEnvironmentState(this.#envSim.getEnvironmentState());
          this.#envSim.applyPostEffectState(this.#envSim.getPostEffectState());
          this.#envSim.applyWindState(this.#envSim.getWindState());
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
          console.error(`[WebGPU] ${this.#initError}`);
          this.#eventBus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: 'init-failed' });
        }
      );
    };

    this.#initQueue = this.#initQueue.then(runInit, runInit);
    await this.#initQueue;
  }

  isRenderPaused(): boolean {
    return this.#renderPaused;
  }

  setRenderPaused(paused: boolean): void {
    if (this.#renderPaused === paused) return;
    this.#renderPaused = paused;
    if (paused) {
      if (this.#renderRafId !== 0) {
        cancelAnimationFrame(this.#renderRafId);
        this.#renderRafId = 0;
      }
      return;
    }
    this.#lastFrameTimeMs = performance.now();
    if (
      this.#renderRafId === 0 &&
      this.#renderTickFn !== null &&
      this.#redGPUContext !== null &&
      !this.#redGPUContext.destroyed
    ) {
      this.#renderRafId = requestAnimationFrame(this.#renderTickFn);
    }
  }

  requestResize(width: number, height: number): void {
    const safeWidth = Math.floor(width);
    const safeHeight = Math.floor(height);
    if (safeWidth <= 0 || safeHeight <= 0) return;

    this.#pendingWidth = safeWidth;
    this.#pendingHeight = safeHeight;
    this.#cachedClientHeight = safeHeight;

    if (this.#resizeRafId !== 0) return;
    const generation = this.#mountGeneration;
    this.#resizeRafId = requestAnimationFrame(() => {
      this.#resizeRafId = 0;
      if (generation !== this.#mountGeneration || !this.#redGPUContext) return;
      if (this.#pendingWidth <= 0 || this.#pendingHeight <= 0) return;
      this.#redGPUContext.setSize(this.#pendingWidth, this.#pendingHeight);
      this.#cameraManager.syncOrthoBoundsOnResize();
      this.#syncUI2DViewportRect(this.#pendingWidth, this.#pendingHeight);
    });
  }

  unmount(): void {
    this.#mountGeneration += 1;
    this.#cachedClientHeight = 0;
    this.#cancelPendingScreenshot();
    this.#screenshotCanvas = null;
    this.#nodeFactory.abortActiveLoads();
    if (this.#resizeRafId !== 0) {
      cancelAnimationFrame(this.#resizeRafId);
      this.#resizeRafId = 0;
    }
    this.#interaction.abortCanvasEvents();
    this.#marquee.cancel();
    this.#ui2d.unmount();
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
    if (this.#overlays) {
      this.#overlays.dispose();
      this.#overlays = null;
    }
    this.#transformableTargetsScratch.length = 0;
    this.#transformableTargetPool.length = 0;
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
    if (this.#renderRafId !== 0) {
      cancelAnimationFrame(this.#renderRafId);
      this.#renderRafId = 0;
    }
    this.#renderTickFn = null;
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
    return this.#nodeFactory.syncLibraryAssetRefCounts(this.#ui2d.root2DChildren);
  }

  findAssetReferenceNodeIds(assetId: string): string[] {
    return this.#nodeFactory.findAssetReferenceNodeIds(assetId, this.#ui2d.root2DChildren);
  }

  clearRenderCastingLists(): void {
    resetViewCastingLists(this.#view, this.#scene);
  }

  releaseMeshAssets(mesh: object): void {
    this.clearRenderCastingLists();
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

  getWindState(): WindSnapshot {
    return this.#envSim.getWindState();
  }

  applyWindState(nextState: WindSnapshot): boolean {
    return this.#envSim.applyWindState(nextState);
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

  setViewGizmoStyle(style: ViewGizmoStyle): void {
    this.#cameraManager.setViewGizmoStyle(style);
  }

  setViewportLayout(layout: ViewportLayout): void {
    this.#cameraManager.setViewportLayout(layout);
    if (this.#canvas) {
      const rect = this.#canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.#syncUI2DViewportRect(rect.width, rect.height);
      }
    }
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

  getNodeWorldBounds(id: string): NodeWorldBoundsSnapshot | null {
    const obj = this.#idMap.getObject<object>(id);
    if (!obj) return null;
    const meta = this.#nodeMetaMap.get(obj);
    if (is2DNodeKind(meta?.nodeKind)) return null;
    const target = obj as FocusTargetLike;
    if (
      typeof target.x !== 'number' ||
      typeof target.y !== 'number' ||
      typeof target.z !== 'number'
    ) {
      return null;
    }
    const aabb = extractTargetWorldAABB(target);
    return {
      min: [roundBound(aabb.minX), roundBound(aabb.minY), roundBound(aabb.minZ)],
      max: [roundBound(aabb.maxX), roundBound(aabb.maxY), roundBound(aabb.maxZ)],
      size: [
        roundBound(aabb.maxX - aabb.minX),
        roundBound(aabb.maxY - aabb.minY),
        roundBound(aabb.maxZ - aabb.minZ),
      ],
      center: [
        roundBound((aabb.minX + aabb.maxX) * 0.5),
        roundBound((aabb.minY + aabb.maxY) * 0.5),
        roundBound((aabb.minZ + aabb.maxZ) * 0.5),
      ],
    };
  }

  onCameraPoseChange(listener: CameraPoseChangeListener): () => void {
    return this.#cameraManager.onCameraPoseChange(listener);
  }

  setPipCameraNode(nodeId: string | null): void {
    this.#cameraManager.setPipCameraNode(nodeId);
  }

  focusOnSelection(): void {
    const selectedIds = this.#state.selectedIds;
    if (selectedIds.length > 0) {
      let has2D = false;
      let has3D = false;
      for (let i = 0; i < selectedIds.length; i += 1) {
        const obj = this.#idMap.getObject(selectedIds[i]);
        if (!obj) continue;
        if (is2DNodeKind(this.#nodeMetaMap.get(obj)?.nodeKind)) {
          has2D = true;
        } else {
          has3D = true;
        }
      }
      if (has2D && !has3D) return;
    }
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

  async validateCustomShaderAsync(
    targetId: string,
    nextState: CustomShaderSnapshot
  ): Promise<{ ok: boolean; error: string | null }> {
    return this.#shaderShading.validateCustomShaderAsync(targetId, nextState);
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
    const is2D = is2DNodeKind(this.#nodeMetaMap.get(targetNode)?.nodeKind);
    const rootScene = is2D ? this.#ui2d.scene2D : this.#scene;
    if (!rootScene) return null;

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

    return search(asSceneContainerLike(rootScene));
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
    const targets = this.#transformableTargetsScratch;
    const pool = this.#transformableTargetPool;
    let count = 0;
    for (let i = 0; i < selectedIds.length; i += 1) {
      const id = selectedIds[i];
      const mesh = this.#idMap.getObject<RedGPU.Display.Mesh>(id);
      if (!mesh || this.#nodeMeta.isLocked(mesh)) continue;
      const meta = this.#nodeMetaMap.get(mesh);
      if (is2DNodeKind(meta?.nodeKind)) continue;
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
      let slot = pool[count];
      if (!slot) {
        slot = { id, mesh };
        pool[count] = slot;
      } else {
        slot.id = id;
        slot.mesh = mesh;
      }
      targets[count] = slot;
      count += 1;
    }
    targets.length = count;
    if (pool.length > count) {
      pool.length = count;
    }
    return targets;
  }

  #createMainGizmo(
    redGPUContext: RedGPU.Context.RedGPUContext,
    scene: RedGPU.Display.Scene,
    view: RedGPU.Display.View3D,
    camera: RedGPU.Camera.PerspectiveCamera,
    canvas: HTMLCanvasElement
  ): TransformGizmo {
    return new TransformGizmo({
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
  }

  #createMainOverlays(
    redGPUContext: RedGPU.Context.RedGPUContext,
    scene: RedGPU.Display.Scene
  ): ViewportOverlayManager {
    return new ViewportOverlayManager({
      redGPUContext,
      scene,
      eventBus: this.#eventBus,
      getSelectedTargets: () => this.getSelectedTargets(),
      syncGizmoIconVisibility: (selectedSet) =>
        this.#nodeFactory.syncGizmoIconVisibility(selectedSet),
      getParticleEmitterState: (mesh) => this.#nodeFactory.getParticleEmitterState(mesh),
      getCameraState: (mesh) => this.#cameraManager.getCameraState(mesh),
      getLightBinding: (mesh) => this.#envSim.getLightBinding(mesh) ?? null,
      collectPinnedLightTargets: (out, excludeMesh) =>
        this.#envSim.collectPinnedLightTargets(out, excludeMesh),
      collectPinnedCameraTargets: (out, excludeMesh) =>
        this.#cameraManager.collectPinnedCameraTargets(out, excludeMesh),
    });
  }

  #startRenderLoop(
    redGPUContext: RedGPU.Context.RedGPUContext,
    controller: EditorCameraController,
    gizmo: TransformGizmo,
    overlays: ViewportOverlayManager,
    camera: RedGPU.Camera.PerspectiveCamera,
    canvas: HTMLCanvasElement
  ): RedGPU.Renderer {
    this.#lastFrameTimeMs = performance.now();
    this.#cachedClientHeight = canvas.clientHeight;
    this.#perfMonitor.setLastEmitTime(this.#lastFrameTimeMs);
    const renderer = new RedGPU.Renderer();
    redGPUContext.targetRenderer = renderer;

    const tick = (timeMs: number) => {
      if (redGPUContext.destroyed || this.#renderer !== renderer || this.#renderPaused) {
        this.#renderRafId = 0;
        return;
      }
      this.#renderRafId = requestAnimationFrame(tick);
      try {
        const dtMs = Math.max(0, timeMs - this.#lastFrameTimeMs);
        const dt = dtMs * 0.001;
        this.#lastFrameTimeMs = timeMs;
        this.#onBeforeRender?.(dt > 0.1 ? 0.1 : dt);
        controller.update(dt);
        this.#envSim.syncLightsFromProxies();
        this.#cameraManager.syncPipCameraFromProxy();
        this.#shaderShading.advanceActiveShaderTime(dt);
        this.#nodeFactory.syncSpriteSheetPlaybackStates();
        gizmo.update();
        overlays.update();
        this.#ui2d.update();
        this.#nodeFactory.syncGizmoIconScales(
          camera.x,
          camera.y,
          camera.z,
          camera.fieldOfView,
          this.#cachedClientHeight
        );
        this.#cameraManager.notifyCameraOrientationIfChanged();
        redGPUContext.currentTime = timeMs;
        renderer.renderFrame(redGPUContext, timeMs);
        if (this.#pendingScreenshot !== null) {
          this.#capturePendingScreenshot(canvas);
        }
        this.#perfMonitor.recordFrameSample(timeMs, dtMs, this.#view, this.#redGPUContext);
      } catch (err) {
        this.clearRenderCastingLists();
        const now = performance.now();
        if (now - this.#lastRenderErrorAt > 2000) {
          this.#lastRenderErrorAt = now;
          const message = err instanceof Error ? err.message : String(err);
          console.error(`[WebGPU] Render frame recovered from error: ${message}`);
        }
      }
    };

    this.#renderTickFn = tick;
    if (!this.#renderPaused) {
      this.#renderRafId = requestAnimationFrame(tick);
    }
    return renderer;
  }

  #capturePendingScreenshot(sourceCanvas: HTMLCanvasElement): void {
    const pending = this.#pendingScreenshot;
    this.#pendingScreenshot = null;
    if (!pending) return;
    if (pending.timerId !== null) {
      clearTimeout(pending.timerId);
      pending.timerId = null;
    }
    try {
      const srcW = sourceCanvas.width;
      const srcH = sourceCanvas.height;
      if (srcW <= 0 || srcH <= 0) {
        pending.resolve(null);
        return;
      }
      const scale = srcW > pending.maxWidth ? pending.maxWidth / srcW : 1;
      const dstW = Math.max(1, Math.round(srcW * scale));
      const dstH = Math.max(1, Math.round(srcH * scale));
      let scratch = this.#screenshotCanvas;
      if (!scratch) {
        scratch = document.createElement('canvas');
        this.#screenshotCanvas = scratch;
      }
      if (scratch.width !== dstW) scratch.width = dstW;
      if (scratch.height !== dstH) scratch.height = dstH;
      const ctx = scratch.getContext('2d');
      if (!ctx) {
        pending.resolve(null);
        return;
      }
      ctx.drawImage(sourceCanvas, 0, 0, srcW, srcH, 0, 0, dstW, dstH);
      pending.resolve(scratch.toDataURL('image/jpeg', 0.82));
    } catch {
      pending.resolve(null);
    }
  }

  #syncUI2DViewportRect(totalWidth: number, totalHeight: number): void {
    if (this.#cameraManager.viewportLayout === 'quad') {
      const split = this.#cameraManager.quadSplit;
      this.#ui2d.syncViewportRect(0, 0, totalWidth * split.x, totalHeight * split.y);
    } else {
      this.#ui2d.syncViewportRect(0, 0, totalWidth, totalHeight);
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
      viewGizmoStyle: this.#cameraManager.viewGizmoStyle,
    });
  }
}
