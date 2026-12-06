import * as RedGPU from 'redgpu';
import { clonePBRMaterialSnapshot, type PBRMaterialSnapshot } from '../core/LookDevTypes';
import { CoalescingPreviewQueue } from './CoalescingPreviewQueue';
import { applyPBRStateToMaterial } from './ViewportMaterialBridge';

export const PREVIEW_BACKDROP = Object.freeze({
  CHECKER: 'checker',
  BLACK: 'black',
  WHITE: 'white',
} as const);

export type PreviewBackdrop = (typeof PREVIEW_BACKDROP)[keyof typeof PREVIEW_BACKDROP];

const RENDER_SIZE = 512;
const OUTPUT_SIZE = 256;
const BYTES_PER_ROW = RENDER_SIZE * 4;
const READBACK_BYTE_LENGTH = BYTES_PER_ROW * RENDER_SIZE;
const BACKDROP_TILE_SIZE = 256;
const STUDIO_ASSET_WAIT_MAX_MS = 1500;
const STUDIO_NEUTRAL_HDR_URL = `${import.meta.env.BASE_URL}env/studio_neutral.hdr`;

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
  backdrop: PreviewBackdrop;
}

export class OffscreenPreviewRenderer {
  #getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  #getRenderer: () => RedGPU.Renderer | null;
  #queue: CoalescingPreviewQueue<PreviewRenderJob, string>;
  #renderTarget: RedGPU.Resource.RenderTargetTexture | null = null;
  #scene: RedGPU.Display.Scene | null = null;
  #view: RedGPU.Display.View3D | null = null;
  #sphereGeometry: RedGPU.Primitive.Sphere | null = null;
  #material: RedGPU.Material.PBRMaterial | null = null;
  #studioIbl: RedGPU.Resource.IBL | null = null;
  #backdropTexture: RedGPU.Resource.BitmapTexture | null = null;
  #backdropMaterials: Record<PreviewBackdrop, RedGPU.Material.PBRMaterial> | null = null;
  #backdropMeshes: Record<PreviewBackdrop, RedGPU.Display.Mesh> | null = null;
  #activeBackdropMesh: RedGPU.Display.Mesh | null = null;
  #appliedBackdropMode: PreviewBackdrop | null = null;
  #studioAssetsReady: boolean = false;
  #readbackBuffer: GPUBuffer | null = null;
  #sourceCanvas: HTMLCanvasElement | null = null;
  #sourceCtx2d: CanvasRenderingContext2D | null = null;
  #outputCanvas: HTMLCanvasElement | null = null;
  #outputCtx2d: CanvasRenderingContext2D | null = null;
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
    acquireBitmapTexture: (assetId: string | null) => RedGPU.Resource.BitmapTexture | null,
    liveMaterial?: unknown,
    backdrop: PreviewBackdrop = PREVIEW_BACKDROP.CHECKER
  ): Promise<string | null> {
    return this.#queue.enqueue({
      state: clonePBRMaterialSnapshot(state),
      acquireBitmapTexture,
      liveMaterial: liveMaterial ?? null,
      backdrop,
    });
  }

  dispose(): void {
    this.#queue.dispose();
    this.#releaseGpuResources();
    if (this.#sourceCanvas) {
      this.#sourceCanvas.width = 0;
      this.#sourceCanvas.height = 0;
    }
    if (this.#outputCanvas) {
      this.#outputCanvas.width = 0;
      this.#outputCanvas.height = 0;
    }
    this.#sourceCanvas = null;
    this.#sourceCtx2d = null;
    this.#outputCanvas = null;
    this.#outputCtx2d = null;
    this.#imageData = null;
  }

  #releaseGpuResources(): void {
    if (this.#view) {
      this.#view.ibl = null as unknown as RedGPU.Resource.IBL;
    }
    if (this.#backdropMeshes) {
      const meshes = Object.values(this.#backdropMeshes);
      for (let i = 0; i < meshes.length; i += 1) {
        const mesh = meshes[i];
        try {
          if (this.#activeBackdropMesh === mesh) {
            this.#scene?.removeChild(mesh);
          }
          mesh.geometry = null as unknown as RedGPU.Primitive.Plane;
          mesh.material = null as unknown as RedGPU.Material.PBRMaterial;
          mesh.destroy();
        } catch {
          // ignore teardown errors
        }
      }
      this.#backdropMeshes = null;
      this.#activeBackdropMesh = null;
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
    if (this.#backdropMaterials) {
      const mats = Object.values(this.#backdropMaterials);
      for (let i = 0; i < mats.length; i += 1) {
        try {
          mats[i].destroy();
        } catch {
          // ignore teardown errors
        }
      }
      this.#backdropMaterials = null;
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
    this.#backdropTexture = null;
    this.#appliedBackdropMode = null;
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
      width: RENDER_SIZE,
      height: RENDER_SIZE,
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
    camera.setPosition(0, 0.14, 3.0);
    camera.lookAt(0, 0, 0);

    const backdropTexture = new RedGPU.Resource.BitmapTexture(
      ctx,
      createStudioCheckerBackdropUrl()
    );
    const backdropPlane = new RedGPU.Primitive.Plane(ctx, 6.4, 6.4);

    const checkerMat = new RedGPU.Material.PBRMaterial(ctx);
    checkerMat.baseColorTexture = backdropTexture;
    checkerMat.roughnessFactor = 0.95;
    checkerMat.metallicFactor = 0;

    const blackMat = new RedGPU.Material.PBRMaterial(ctx);
    blackMat.baseColorFactor = [0.008, 0.01, 0.014, 1];
    blackMat.emissiveFactor = [0.006, 0.008, 0.012];
    (blackMat as unknown as { emissiveStrength: number }).emissiveStrength = 1;
    blackMat.roughnessFactor = 1;
    blackMat.metallicFactor = 0;

    const whiteMat = new RedGPU.Material.PBRMaterial(ctx);
    whiteMat.baseColorFactor = [0.92, 0.94, 0.96, 1];
    whiteMat.emissiveFactor = [0.88, 0.9, 0.93];
    (whiteMat as unknown as { emissiveStrength: number }).emissiveStrength = 0.95;
    whiteMat.roughnessFactor = 1;
    whiteMat.metallicFactor = 0;

    const checkerMesh = new RedGPU.Display.Mesh(ctx, backdropPlane, checkerMat);
    checkerMesh.setPosition(0, 0, -2.2);
    const blackMesh = new RedGPU.Display.Mesh(ctx, backdropPlane, blackMat);
    blackMesh.setPosition(0, 0, -2.2);
    const whiteMesh = new RedGPU.Display.Mesh(ctx, backdropPlane, whiteMat);
    whiteMesh.setPosition(0, 0, -2.2);

    const backdropMaterials: Record<PreviewBackdrop, RedGPU.Material.PBRMaterial> = {
      [PREVIEW_BACKDROP.CHECKER]: checkerMat,
      [PREVIEW_BACKDROP.BLACK]: blackMat,
      [PREVIEW_BACKDROP.WHITE]: whiteMat,
    };
    const backdropMeshes: Record<PreviewBackdrop, RedGPU.Display.Mesh> = {
      [PREVIEW_BACKDROP.CHECKER]: checkerMesh,
      [PREVIEW_BACKDROP.BLACK]: blackMesh,
      [PREVIEW_BACKDROP.WHITE]: whiteMesh,
    };

    const geometry = new RedGPU.Primitive.Sphere(ctx, 0.86, 64, 48);
    const material = new RedGPU.Material.PBRMaterial(ctx);

    const studioIbl = new RedGPU.Resource.IBL(
      ctx,
      STUDIO_NEUTRAL_HDR_URL,
      25000,
      256,
      128,
      32
    );

    const view = new RedGPU.Display.View3D(ctx, scene, camera);
    view.setPosition(0, 0);
    view.setSize(RENDER_SIZE, RENDER_SIZE);
    view.ibl = studioIbl;
    view.toneMappingManager.mode = RedGPU.ToneMapping.TONE_MAPPING_MODE.ACES_FILMIC_HILL;
    view.toneMappingManager.contrast = 1;
    view.toneMappingManager.brightness = 0;

    const readbackBuffer = ctx.gpuDevice.createBuffer({
      label: 'EditorMaterialPreviewReadback',
      size: READBACK_BYTE_LENGTH,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    if (!this.#sourceCanvas || !this.#outputCanvas) {
      const sourceCanvas = document.createElement('canvas');
      sourceCanvas.width = RENDER_SIZE;
      sourceCanvas.height = RENDER_SIZE;
      const sourceCtx2d = sourceCanvas.getContext('2d');
      const outputCanvas = document.createElement('canvas');
      outputCanvas.width = OUTPUT_SIZE;
      outputCanvas.height = OUTPUT_SIZE;
      const outputCtx2d = outputCanvas.getContext('2d');
      if (!sourceCtx2d || !outputCtx2d) {
        renderTarget.destroy();
        readbackBuffer.destroy();
        material.destroy();
        studioIbl.destroy();
        checkerMat.destroy();
        blackMat.destroy();
        whiteMat.destroy();
        backdropTexture.destroy();
        return false;
      }
      outputCtx2d.imageSmoothingEnabled = true;
      outputCtx2d.imageSmoothingQuality = 'high';
      this.#sourceCanvas = sourceCanvas;
      this.#sourceCtx2d = sourceCtx2d;
      this.#outputCanvas = outputCanvas;
      this.#outputCtx2d = outputCtx2d;
      this.#imageData = sourceCtx2d.createImageData(RENDER_SIZE, RENDER_SIZE);
    }

    this.#boundContext = ctx;
    this.#renderTarget = renderTarget;
    this.#scene = scene;
    this.#view = view;
    this.#sphereGeometry = geometry;
    this.#material = material;
    this.#studioIbl = studioIbl;
    this.#backdropTexture = backdropTexture;
    this.#backdropMaterials = backdropMaterials;
    this.#backdropMeshes = backdropMeshes;
    this.#activeBackdropMesh = null;
    this.#readbackBuffer = readbackBuffer;
    this.#appliedBackdropMode = null;
    this.#syncBackdropMaterial(PREVIEW_BACKDROP.CHECKER);
    return true;
  }

  #syncBackdropMaterial(mode: PreviewBackdrop): void {
    const scene = this.#scene;
    const meshes = this.#backdropMeshes;
    if (!scene || !meshes || this.#appliedBackdropMode === mode) return;
    const nextMesh = meshes[mode] ?? meshes[PREVIEW_BACKDROP.CHECKER];
    if (this.#activeBackdropMesh && this.#activeBackdropMesh !== nextMesh) {
      scene.removeChild(this.#activeBackdropMesh);
    }
    if (this.#activeBackdropMesh !== nextMesh) {
      scene.addChild(nextMesh);
      this.#activeBackdropMesh = nextMesh;
    }
    this.#appliedBackdropMode = mode;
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
    const sourceCanvas = this.#sourceCanvas;
    const sourceCtx2d = this.#sourceCtx2d;
    const outputCanvas = this.#outputCanvas;
    const outputCtx2d = this.#outputCtx2d;
    const imageData = this.#imageData;

    if (
      !renderTarget ||
      !scene ||
      !view ||
      !sphereGeometry ||
      !fallbackMaterial ||
      !readbackBuffer ||
      !sourceCanvas ||
      !sourceCtx2d ||
      !outputCanvas ||
      !outputCtx2d ||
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

    this.#syncBackdropMaterial(job.backdrop);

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
        rowsPerImage: RENDER_SIZE,
      },
      [RENDER_SIZE, RENDER_SIZE, 1]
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
      sourceCtx2d.putImageData(imageData, 0, 0);
      outputCtx2d.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      outputCtx2d.drawImage(
        sourceCanvas,
        0,
        0,
        RENDER_SIZE,
        RENDER_SIZE,
        0,
        0,
        OUTPUT_SIZE,
        OUTPUT_SIZE
      );
      return outputCanvas.toDataURL('image/png');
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
