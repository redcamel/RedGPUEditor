import * as RedGPU from 'redgpu';
import { clonePBRMaterialSnapshot, type PBRMaterialSnapshot } from '../core/LookDevTypes';
import { CoalescingPreviewQueue } from './CoalescingPreviewQueue';
import { applyPBRStateToMaterial } from './ViewportMaterialBridge';

const PREVIEW_SIZE = 128;
const BYTES_PER_ROW = PREVIEW_SIZE * 4;
const READBACK_BYTE_LENGTH = BYTES_PER_ROW * PREVIEW_SIZE;

interface PreviewRenderJob {
  state: PBRMaterialSnapshot;
  acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null;
}

export class OffscreenPreviewRenderer {
  #getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  #getRenderer: () => RedGPU.Renderer | null;
  #queue: CoalescingPreviewQueue<PreviewRenderJob, string>;
  #renderTarget: RedGPU.Resource.RenderTargetTexture | null = null;
  #view: RedGPU.Display.View3D | null = null;
  #material: RedGPU.Material.PBRMaterial | null = null;
  #readbackBuffer: GPUBuffer | null = null;
  #canvas: HTMLCanvasElement | null = null;
  #ctx2d: CanvasRenderingContext2D | null = null;
  #imageData: ImageData | null = null;
  #boundContext: RedGPU.Context.RedGPUContext | null = null;

  constructor(
    getRedGPUContext: () => RedGPU.Context.RedGPUContext | null,
    getRenderer: () => RedGPU.Renderer | null
  ) {
    this.#getRedGPUContext = getRedGPUContext;
    this.#getRenderer = getRenderer;
    this.#queue = new CoalescingPreviewQueue<PreviewRenderJob, string>((job) =>
      this.#executeRender(job)
    );
  }

  renderMaterialPreview(
    state: PBRMaterialSnapshot,
    acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null
  ): Promise<string | null> {
    return this.#queue.enqueue({
      state: clonePBRMaterialSnapshot(state),
      acquireBitmapTexture,
    });
  }

  dispose(): void {
    this.#queue.dispose();
    this.#releaseGpuResources();
    this.#canvas = null;
    this.#ctx2d = null;
    this.#imageData = null;
  }

  #releaseGpuResources(): void {
    try {
      this.#renderTarget?.destroy();
    } catch {
      // ignore teardown errors
    }
    try {
      this.#readbackBuffer?.destroy();
    } catch {
      // ignore teardown errors
    }
    try {
      this.#material?.destroy();
    } catch {
      // ignore teardown errors
    }
    this.#renderTarget = null;
    this.#readbackBuffer = null;
    this.#material = null;
    this.#view = null;
    this.#boundContext = null;
  }

  #ensureInitialized(ctx: RedGPU.Context.RedGPUContext): boolean {
    if (typeof document === 'undefined' || !ctx.gpuDevice || ctx.destroyed) {
      return false;
    }

    if (this.#boundContext && this.#boundContext !== ctx) {
      this.#releaseGpuResources();
    }

    if (this.#renderTarget && this.#view && this.#material && this.#readbackBuffer) {
      return true;
    }

    const renderTarget = new RedGPU.Resource.RenderTargetTexture(ctx, {
      width: PREVIEW_SIZE,
      height: PREVIEW_SIZE,
      useMipmap: false,
      label: 'EditorMaterialPreviewRT',
    });

    const scene = new RedGPU.Display.Scene();
    const keyLight = new RedGPU.Light.DirectionalLight([1.8, 2.2, 2.0], '#fffaf4', 3.2);
    const rimLight = new RedGPU.Light.DirectionalLight([-2.0, 1.0, -1.6], '#96b9ff', 1.4);
    scene.lightManager.addDirectionalLight(keyLight);
    scene.lightManager.addDirectionalLight(rimLight);
    scene.lightManager.ambientLight = new RedGPU.Light.AmbientLight('#b9c6dc', 0.55);

    const camera = new RedGPU.Camera.PerspectiveCamera();
    camera.fieldOfView = 42;
    camera.nearClipping = 0.1;
    camera.farClipping = 20;
    camera.setPosition(0, 0.12, 2.45);
    camera.lookAt(0, 0, 0);

    const geometry = new RedGPU.Primitive.Sphere(ctx, 0.86, 32, 24);
    const material = new RedGPU.Material.PBRMaterial(ctx);
    const sphereMesh = new RedGPU.Display.Mesh(ctx, geometry, material);
    scene.addChild(sphereMesh);

    const view = new RedGPU.Display.View3D(ctx, scene, camera);
    view.setPosition(0, 0);
    view.setSize(PREVIEW_SIZE, PREVIEW_SIZE);

    const readbackBuffer = ctx.gpuDevice.createBuffer({
      label: 'EditorMaterialPreviewReadback',
      size: READBACK_BYTE_LENGTH,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    if (!this.#canvas) {
      const canvas = document.createElement('canvas');
      canvas.width = PREVIEW_SIZE;
      canvas.height = PREVIEW_SIZE;
      const ctx2d = canvas.getContext('2d');
      if (!ctx2d) {
        renderTarget.destroy();
        readbackBuffer.destroy();
        material.destroy();
        return false;
      }
      this.#canvas = canvas;
      this.#ctx2d = ctx2d;
      this.#imageData = ctx2d.createImageData(PREVIEW_SIZE, PREVIEW_SIZE);
    }

    this.#boundContext = ctx;
    this.#renderTarget = renderTarget;
    this.#view = view;
    this.#material = material;
    this.#readbackBuffer = readbackBuffer;
    return true;
  }

  async #executeRender(job: PreviewRenderJob): Promise<string | null> {
    const ctx = this.#getRedGPUContext();
    const renderer = this.#getRenderer();
    if (!ctx || !renderer || ctx.destroyed || !ctx.gpuDevice) {
      return null;
    }
    if (!this.#ensureInitialized(ctx)) {
      return null;
    }

    const renderTarget = this.#renderTarget;
    const view = this.#view;
    const material = this.#material;
    const readbackBuffer = this.#readbackBuffer;
    const canvas = this.#canvas;
    const ctx2d = this.#ctx2d;
    const imageData = this.#imageData;

    if (!renderTarget || !view || !material || !readbackBuffer || !canvas || !ctx2d || !imageData) {
      return null;
    }

    applyPBRStateToMaterial(material, job.state, job.acquireBitmapTexture);
    renderer.renderToTarget(view, renderTarget);

    const gpuTexture = renderTarget.gpuTexture;
    if (!gpuTexture || this.#queue.isDisposed || ctx.destroyed) {
      return null;
    }

    const device = ctx.gpuDevice;
    const encoder = device.createCommandEncoder({ label: 'EditorMaterialPreviewCopy' });
    encoder.copyTextureToBuffer(
      { texture: gpuTexture },
      {
        buffer: readbackBuffer,
        bytesPerRow: BYTES_PER_ROW,
        rowsPerImage: PREVIEW_SIZE,
      },
      [PREVIEW_SIZE, PREVIEW_SIZE, 1]
    );
    device.queue.submit([encoder.finish()]);

    let mapped = false;
    try {
      await readbackBuffer.mapAsync(GPUMapMode.READ);
      mapped = true;
      if (this.#queue.isDisposed || ctx.destroyed) {
        return null;
      }
      const range = readbackBuffer.getMappedRange(0, READBACK_BYTE_LENGTH);
      const src = new Uint8Array(range);
      const dst = imageData.data;
      const format = renderTarget.textureDescriptor?.format ?? renderTarget.format;
      const isBgra = typeof format === 'string' && format.startsWith('bgra');
      if (isBgra) {
        for (let i = 0; i < READBACK_BYTE_LENGTH; i += 4) {
          dst[i] = src[i + 2];
          dst[i + 1] = src[i + 1];
          dst[i + 2] = src[i];
          dst[i + 3] = src[i + 3];
        }
      } else {
        dst.set(src);
      }
      ctx2d.putImageData(imageData, 0, 0);
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    } finally {
      if (mapped) {
        try {
          readbackBuffer.unmap();
        } catch {
          // ignore unmap on destroyed buffer
        }
      }
    }
  }
}
