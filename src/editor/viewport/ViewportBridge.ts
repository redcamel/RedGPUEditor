import * as RedGPU from 'redgpu';
import { ASSET_KIND, AssetRegistry } from '../core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { isEditorInternal, markEditorInternal } from '../core/EditorInternalTag';
import { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { EditorState } from '../core/EditorState';
import type { BatchTransformItem } from '../core/commands/BatchTransformCommand';
import { EditorCameraController } from './EditorCameraController';
import { SelectionHighlighter } from './SelectionHighlighter';
import { TransformGizmo, type GizmoTargetEntry } from './gizmo/TransformGizmo';

import {
  PRIMITIVE_KIND,
  type EditorPrimitiveMetadata,
  type PrimitiveKind,
} from '../core/PrimitiveTypes';

export { PRIMITIVE_KIND, type EditorPrimitiveMetadata, type PrimitiveKind };

export class ViewportBridge {
  #eventBus: EditorEventBus;
  #state: EditorState;
  #idMap: EditorObjectIdMap;
  #assetRegistry: AssetRegistry;
  #primitiveMetaMap: WeakMap<object, EditorPrimitiveMetadata> = new WeakMap();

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
  #lastFrameTimeMs: number = 0;
  #renderer: RedGPU.Renderer | null = null;

  #resizeRafId: number = 0;
  #pendingWidth: number = 0;
  #pendingHeight: number = 0;
  #mountGeneration: number = 0;
  #initQueue: Promise<void> = Promise.resolve();
  #initError: string | null = null;
  #readyCallbacks: Array<() => void> = [];

  constructor(
    eventBus: EditorEventBus,
    state: EditorState,
    idMap: EditorObjectIdMap,
    assetRegistry: AssetRegistry
  ) {
    this.#eventBus = eventBus;
    this.#state = state;
    this.#idMap = idMap;
    this.#assetRegistry = assetRegistry;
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

  get initError(): string | null {
    return this.#initError;
  }

  onReady(callback: () => void): void {
    if (this.isReady) {
      callback();
      return;
    }
    this.#readyCallbacks.push(callback);
  }

  setBatchTransformHandler(
    handler: (items: BatchTransformItem[], mergeKey: string) => void
  ): void {
    this.#onApplyBatchTransform = handler;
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

  getPrimitiveMetadata(mesh: object): EditorPrimitiveMetadata | null {
    return this.#primitiveMetaMap.get(mesh) ?? null;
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
          redGPUContext.backgroundColor = new RedGPU.Color.ColorRGBA(18, 21, 28, 1);

          const scene = new RedGPU.Display.Scene();
          const directionalLight = new RedGPU.Light.DirectionalLight();
          directionalLight.direction = [-1, -2, -1];
          markEditorInternal(directionalLight);
          scene.lightManager.addDirectionalLight(directionalLight);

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
            getSelectedTargets: () => this.getSelectedTargets(),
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
              // Never clear existing selection when holding Ctrl/Meta/Shift for multi-select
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
              // Wait 2 animation frames so async WebGPU picking readback completes first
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
            gizmo.update();
          });

          this.#scene = scene;
          this.#controller = controller;
          this.#cameraFlyController = flyController;
          this.#transformGizmo = gizmo;
          this.#selectionHighlighter = highlighter;
          this.#view = view;
          this.#renderer = renderer;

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

  createPrimitiveMesh(
    kind: PrimitiveKind,
    options?: { id?: string; name?: string; colorHex?: string }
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

    const colorHex = options?.colorHex ?? defaultColor;
    const material = new RedGPU.Material.PhongMaterial(ctx, colorHex);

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

    const mesh = new RedGPU.Display.Mesh(ctx, geometry, material);
    mesh.name = options?.name ?? `${defaultName}_${this.#idMap.size + 1}`;
    const id = this.#idMap.register(mesh, options?.id);

    const metadata: EditorPrimitiveMetadata = {
      primitiveKind: kind,
      geometryAssetId,
      materialAssetId,
      colorHex,
    };
    this.#primitiveMetaMap.set(mesh, metadata);

    mesh.addListener(RedGPU.Picking.PICKING_EVENT_TYPE.CLICK, () => {
      if (isEditorInternal(mesh)) return;
      if (this.#transformGizmo?.isDragging) return;
      this.#meshClickedSincePointerDown = true;
      if (this.#lastPointerDownModifiers.ctrlOrMeta || this.#lastPointerDownModifiers.shift) {
        this.#state.toggleSelection(id);
      } else {
        this.#state.setSelection([id]);
      }
    });

    return { mesh, id, metadata };
  }

  releaseMeshAssets(mesh: object): void {
    const meta = this.#primitiveMetaMap.get(mesh);
    if (!meta) return;
    this.#assetRegistry.release(meta.geometryAssetId);
    this.#assetRegistry.release(meta.materialAssetId);
    this.#primitiveMetaMap.delete(mesh);
  }

  getUserSceneChildren(): RedGPU.Display.Mesh[] {
    if (!this.#scene) return [];
    const result: RedGPU.Display.Mesh[] = [];
    const children = this.#scene.children;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (!isEditorInternal(child)) {
        result.push(child as RedGPU.Display.Mesh);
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
    if (this.#resizeRafId !== 0) {
      cancelAnimationFrame(this.#resizeRafId);
      this.#resizeRafId = 0;
    }
    if (this.#canvasAbortController) {
      this.#canvasAbortController.abort();
      this.#canvasAbortController = null;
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
    this.#renderer = null;
    this.#view = null;
    this.#controller = null;
    this.#scene = null;
    this.#redGPUContext = null;
    this.#canvas = null;
    this.#readyCallbacks.length = 0;
  }

  get controller(): RedGPU.Camera.OrbitController | null {
    return this.#controller;
  }
}
