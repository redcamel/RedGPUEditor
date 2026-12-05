import * as RedGPU from 'redgpu';
import { clonePBRMaterialSnapshot, type PBRMaterialSnapshot } from '../core/LookDevTypes';
import { CoalescingPreviewQueue } from './CoalescingPreviewQueue';
import { applyPBRStateToMaterial } from './ViewportMaterialBridge';

const PREVIEW_SIZE = 128;
const BYTES_PER_ROW = PREVIEW_SIZE * 4;
const READBACK_BYTE_LENGTH = BYTES_PER_ROW * PREVIEW_SIZE;
const STUDIO_ENV_FACE_SIZE = 64;
const BACKDROP_TILE_SIZE = 128;
const STUDIO_ASSET_WAIT_MAX_MS = 450;

function createStudioSoftboxFaceUrls(): [string, string, string, string, string, string] {
  const canvas = document.createElement('canvas');
  canvas.width = STUDIO_ENV_FACE_SIZE;
  canvas.height = STUDIO_ENV_FACE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
    return [fallback, fallback, fallback, fallback, fallback, fallback];
  }
  const s = STUDIO_ENV_FACE_SIZE;

  const paintVerticalGradient = (top: string, mid: string, bottom: string): void => {
    const grad = ctx.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, top);
    grad.addColorStop(0.52, mid);
    grad.addColorStop(1, bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  };

  const paintSoftbox = (
    x: number,
    y: number,
    w: number,
    h: number,
    color: string
  ): void => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  };

  // +X (right wall): warm studio fill strip
  paintVerticalGradient('#566072', '#444c5c', '#262b35');
  paintSoftbox(14, 10, 36, 18, '#fff4e0');
  const px = canvas.toDataURL('image/png');

  // -X (left wall): cool studio rim strip
  paintVerticalGradient('#505a6c', '#3e4656', '#242933');
  paintSoftbox(12, 12, 34, 16, '#dcebff');
  const nx = canvas.toDataURL('image/png');

  // +Y (ceiling): overhead studio softbox
  ctx.fillStyle = '#5c6678';
  ctx.fillRect(0, 0, s, s);
  paintSoftbox(10, 10, 44, 44, '#ffffff');
  const py = canvas.toDataURL('image/png');

  // -Y (floor): dark neutral studio floor for strong metallic contrast
  const floorGrad = ctx.createRadialGradient(s * 0.5, s * 0.5, 4, s * 0.5, s * 0.5, s * 0.65);
  floorGrad.addColorStop(0, '#363c48');
  floorGrad.addColorStop(1, '#1d2129');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 0, s, s);
  const ny = canvas.toDataURL('image/png');

  // +Z (front wall facing sphere): primary studio key softbox
  paintVerticalGradient('#5c6678', '#495264', '#282d37');
  paintSoftbox(10, 8, 26, 22, '#ffffff');
  paintSoftbox(42, 18, 12, 22, '#e4eeff');
  const pz = canvas.toDataURL('image/png');

  // -Z (back wall behind sphere): balanced horizon bounce
  paintVerticalGradient('#525b6d', '#434b5b', '#262b35');
  paintSoftbox(18, 12, 28, 12, '#eef4ff');
  const nz = canvas.toDataURL('image/png');

  canvas.width = 0;
  canvas.height = 0;
  return [px, nx, py, ny, pz, nz];
}

function createStudioCheckerBackdropUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = BACKDROP_TILE_SIZE;
  canvas.height = BACKDROP_TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
  }
  const cells = 8;
  const step = BACKDROP_TILE_SIZE / cells;
  for (let y = 0; y < cells; y += 1) {
    for (let x = 0; x < cells; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#4d5668' : '#a8b3c4';
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  const url = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return url;
}

interface PreviewRenderJob {
  state: PBRMaterialSnapshot;
  acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null;
  liveMaterial?: unknown;
}

export class OffscreenPreviewRenderer {
  #getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  #getRenderer: () => RedGPU.Renderer | null;
  #getMainView: () => RedGPU.Display.View3D | null;
  #queue: CoalescingPreviewQueue<PreviewRenderJob, string>;
  #renderTarget: RedGPU.Resource.RenderTargetTexture | null = null;
  #scene: RedGPU.Display.Scene | null = null;
  #view: RedGPU.Display.View3D | null = null;
  #sphereGeometry: RedGPU.Primitive.Sphere | null = null;
  #material: RedGPU.Material.PBRMaterial | null = null;
  #studioIbl: RedGPU.Resource.IBL | null = null;
  #backdropTexture: RedGPU.Resource.BitmapTexture | null = null;
  #backdropMaterial: RedGPU.Material.PBRMaterial | null = null;
  #backdropMesh: RedGPU.Display.Mesh | null = null;
  #studioAssetsReady: boolean = false;
  #readbackBuffer: GPUBuffer | null = null;
  #canvas: HTMLCanvasElement | null = null;
  #ctx2d: CanvasRenderingContext2D | null = null;
  #imageData: ImageData | null = null;
  #boundContext: RedGPU.Context.RedGPUContext | null = null;

  constructor(
    getRedGPUContext: () => RedGPU.Context.RedGPUContext | null,
    getRenderer: () => RedGPU.Renderer | null,
    getMainView: () => RedGPU.Display.View3D | null = () => null
  ) {
    this.#getRedGPUContext = getRedGPUContext;
    this.#getRenderer = getRenderer;
    this.#getMainView = getMainView;
    this.#queue = new CoalescingPreviewQueue<PreviewRenderJob, string>((job) =>
      this.#executeRender(job)
    );
  }

  renderMaterialPreview(
    state: PBRMaterialSnapshot,
    acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null,
    liveMaterial?: unknown
  ): Promise<string | null> {
    return this.#queue.enqueue({
      state: clonePBRMaterialSnapshot(state),
      acquireBitmapTexture,
      liveMaterial: liveMaterial ?? null,
    });
  }

  dispose(): void {
    this.#queue.dispose();
    this.#releaseGpuResources();
    if (this.#canvas) {
      this.#canvas.width = 0;
      this.#canvas.height = 0;
    }
    this.#canvas = null;
    this.#ctx2d = null;
    this.#imageData = null;
  }

  #releaseGpuResources(): void {
    if (this.#view) {
      this.#view.ibl = null as unknown as RedGPU.Resource.IBL;
    }
    if (this.#backdropMesh) {
      try {
        this.#scene?.removeChild(this.#backdropMesh);
        this.#backdropMesh.geometry = null as unknown as RedGPU.Primitive.Plane;
        this.#backdropMesh.material = null as unknown as RedGPU.Material.PBRMaterial;
        this.#backdropMesh.destroy();
      } catch {
        // ignore teardown errors
      }
      this.#backdropMesh = null;
    }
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
    try {
      this.#studioIbl?.destroy();
    } catch {
      // ignore teardown errors
    }
    try {
      this.#backdropMaterial?.destroy();
    } catch {
      // ignore teardown errors
    }
    try {
      this.#backdropTexture?.destroy();
    } catch {
      // ignore teardown errors
    }
    this.#renderTarget = null;
    this.#readbackBuffer = null;
    this.#scene = null;
    this.#sphereGeometry = null;
    this.#material = null;
    this.#studioIbl = null;
    this.#backdropMaterial = null;
    this.#backdropTexture = null;
    this.#studioAssetsReady = false;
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

    if (
      this.#renderTarget &&
      this.#scene &&
      this.#view &&
      this.#sphereGeometry &&
      this.#material &&
      this.#readbackBuffer
    ) {
      return true;
    }

    const renderTarget = new RedGPU.Resource.RenderTargetTexture(ctx, {
      width: PREVIEW_SIZE,
      height: PREVIEW_SIZE,
      useMipmap: false,
      label: 'EditorMaterialPreviewRT',
    });

    const scene = new RedGPU.Display.Scene();
    const keyLight = new RedGPU.Light.DirectionalLight([-1.2, -1.6, -2.0], '#fffaf4', 85000);
    const rimLight = new RedGPU.Light.DirectionalLight([1.6, -0.5, 1.4], '#cfe0ff', 22000);
    scene.lightManager.addDirectionalLight(keyLight);
    scene.lightManager.addDirectionalLight(rimLight);
    scene.lightManager.ambientLight = new RedGPU.Light.AmbientLight('#d4dff0', 120);

    const camera = new RedGPU.Camera.PerspectiveCamera();
    camera.fieldOfView = 42;
    camera.nearClipping = 0.1;
    camera.farClipping = 20;
    camera.setPosition(0, 0.12, 2.45);
    camera.lookAt(0, 0, 0);

    const backdropTexture = new RedGPU.Resource.BitmapTexture(
      ctx,
      createStudioCheckerBackdropUrl()
    );
    const backdropMaterial = new RedGPU.Material.PBRMaterial(ctx);
    backdropMaterial.baseColorTexture = backdropTexture;
    backdropMaterial.roughnessFactor = 0.92;
    backdropMaterial.metallicFactor = 0;
    const backdropMesh = new RedGPU.Display.Mesh(
      ctx,
      new RedGPU.Primitive.Plane(ctx, 6.4, 6.4),
      backdropMaterial
    );
    backdropMesh.setPosition(0, 0, -2.2);
    scene.addChild(backdropMesh);

    const geometry = new RedGPU.Primitive.Sphere(ctx, 0.86, 32, 24);
    const material = new RedGPU.Material.PBRMaterial(ctx);

    const studioIbl = new RedGPU.Resource.IBL(
      ctx,
      createStudioSoftboxFaceUrls(),
      25000,
      128,
      128,
      32
    );

    const view = new RedGPU.Display.View3D(ctx, scene, camera);
    view.setPosition(0, 0);
    view.setSize(PREVIEW_SIZE, PREVIEW_SIZE);
    view.ibl = studioIbl;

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
        studioIbl.destroy();
        backdropMaterial.destroy();
        backdropTexture.destroy();
        return false;
      }
      this.#canvas = canvas;
      this.#ctx2d = ctx2d;
      this.#imageData = ctx2d.createImageData(PREVIEW_SIZE, PREVIEW_SIZE);
    }

    this.#boundContext = ctx;
    this.#renderTarget = renderTarget;
    this.#scene = scene;
    this.#view = view;
    this.#sphereGeometry = geometry;
    this.#material = material;
    this.#studioIbl = studioIbl;
    this.#backdropTexture = backdropTexture;
    this.#backdropMaterial = backdropMaterial;
    this.#backdropMesh = backdropMesh;
    this.#readbackBuffer = readbackBuffer;
    return true;
  }

  async #waitForStudioAssetsReady(): Promise<void> {
    if (this.#studioAssetsReady) return;
    const start = performance.now();
    while (!this.#queue.isDisposed) {
      const iblReady = Boolean(
        this.#studioIbl?.prefilterTexture?.gpuTexture &&
          this.#studioIbl?.irradianceTexture?.gpuTexture
      );
      const backdropReady = Boolean(this.#backdropTexture?.gpuTexture);
      if (iblReady && backdropReady) {
        this.#studioAssetsReady = true;
        return;
      }
      if (performance.now() - start >= STUDIO_ASSET_WAIT_MAX_MS) {
        return;
      }
      await new Promise<void>((resolve) => {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => resolve());
        } else {
          setTimeout(resolve, 16);
        }
      });
    }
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
    const scene = this.#scene;
    const view = this.#view;
    const sphereGeometry = this.#sphereGeometry;
    const fallbackMaterial = this.#material;
    const readbackBuffer = this.#readbackBuffer;
    const canvas = this.#canvas;
    const ctx2d = this.#ctx2d;
    const imageData = this.#imageData;

    if (
      !renderTarget ||
      !scene ||
      !view ||
      !sphereGeometry ||
      !fallbackMaterial ||
      !readbackBuffer ||
      !canvas ||
      !ctx2d ||
      !imageData
    ) {
      return null;
    }

    if (!this.#studioAssetsReady) {
      await this.#waitForStudioAssetsReady();
    }
    if (this.#queue.isDisposed || ctx.destroyed) {
      return null;
    }

    const mainView = this.#getMainView();
    const activeIbl = mainView?.ibl ?? this.#studioIbl;
    view.ibl = activeIbl as unknown as RedGPU.Resource.IBL;
    if (mainView) {
      view.toneMappingManager.mode = mainView.toneMappingManager.mode;
      view.toneMappingManager.contrast = mainView.toneMappingManager.contrast;
      view.toneMappingManager.brightness = mainView.toneMappingManager.brightness;
    }

    const liveMat =
      job.liveMaterial && !(job.liveMaterial as { destroyed?: boolean }).destroyed
        ? job.liveMaterial
        : null;
    let activeMaterial: RedGPU.Material.PBRMaterial;
    if (liveMat) {
      activeMaterial = liveMat as RedGPU.Material.PBRMaterial;
    } else {
      applyPBRStateToMaterial(fallbackMaterial, job.state, job.acquireBitmapTexture);
      activeMaterial = fallbackMaterial;
    }

    // Create a fresh Mesh per render so RedGPU binds activeMaterial's globalFragmentSlotIndex
    // in globalVertexSSBO cleanly, then detach shared geometry/material before destroying the mesh.
    // Preserve live material's dirtyPipeline flag because previewMesh consumes and clears it
    // before the main viewport mesh has a chance to rebuild its RenderPipeline for the new
    // fragment BindGroupLayout (e.g. toggling KHR_materials_iridescence / sheen / anisotropy).
    const wasLiveMaterialDirty = Boolean(liveMat && activeMaterial.dirtyPipeline);
    const previewMesh = new RedGPU.Display.Mesh(ctx, sphereGeometry, activeMaterial);
    scene.addChild(previewMesh);

    // RedGPU FinalRender.renderToTarget executes in MAIN phase while ToneMapping/PostEffect writes
    // postEffectView in POST_PROCESS phase; two consecutive passes flush postEffectView -> renderTarget
    // synchronously without a 1-frame lag.
    try {
      renderer.renderToTarget(view, renderTarget);
      renderer.renderToTarget(view, renderTarget);
    } finally {
      scene.removeChild(previewMesh);
      previewMesh.geometry = null as unknown as RedGPU.Primitive.Sphere;
      previewMesh.material = null as unknown as RedGPU.Material.PBRMaterial;
      previewMesh.destroy();
      if (wasLiveMaterialDirty) {
        activeMaterial.dirtyPipeline = true;
      }
    }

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
      const url = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return url;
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
