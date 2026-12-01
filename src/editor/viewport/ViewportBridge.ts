import * as RedGPU from 'redgpu';
import { ASSET_KIND, AssetRegistry } from '../core/AssetRegistry';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';
import { isEditorInternal, markEditorInternal } from '../core/EditorInternalTag';
import { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import { EditorState } from '../core/EditorState';
import { EditorCameraController } from './EditorCameraController';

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

          this.#lastFrameTimeMs = performance.now();
          const renderer = new RedGPU.Renderer();
          renderer.start(redGPUContext, (timeMs: number) => {
            const dt = (timeMs - this.#lastFrameTimeMs) * 0.001;
            this.#lastFrameTimeMs = timeMs;
            flyController.update(dt);
          });

          this.#scene = scene;
          this.#controller = controller;
          this.#cameraFlyController = flyController;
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
      this.#state.setSelection([id]);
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

  unmount(): void {
    this.#mountGeneration += 1;
    if (this.#resizeRafId !== 0) {
      cancelAnimationFrame(this.#resizeRafId);
      this.#resizeRafId = 0;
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
