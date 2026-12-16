import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../../core/EditorInternalTag';
import type { CameraSnapshot } from '../../core/RenderDiagnosticsTypes';
import { EditorDebuggerColorMaterial } from '../gizmo/EditorDebuggerColorMaterial';

const FRUSTUM_WIRE_COLOR = '#5b8af0';
const VERTEX_STRIDE = 8; // pos(3) + normal(3) + uv(2)
const MAX_SEGMENTS = 192;
const MAX_VERTICES = MAX_SEGMENTS * 2;
const DEG_TO_HALF_RAD = (0.5 * Math.PI) / 180;
const FRUSTUM_ASPECT = 16 / 9;
const MAX_VISUAL_FAR = 18;
const MIN_VISUAL_FAR = 0.5;

export interface CameraFrustumTarget {
  mesh: RedGPU.Display.Mesh;
  state: CameraSnapshot;
}

/**
 * Zero-GC UE5/Blender-style 3D Camera Frustum visualizer for selected and pinned Camera nodes.
 * Supports both Perspective (FOV) and Orthographic (orthoZoom) projections with an Up-arrow indicator.
 */
export class CameraFrustumVisualizer {
  #ctx: RedGPU.Context.RedGPUContext;
  #scene: RedGPU.Display.Scene;
  #mesh: RedGPU.Display.Mesh | null = null;
  #buffer: RedGPU.Resource.VertexBuffer | null = null;
  #vertexData: Float32Array = new Float32Array(MAX_VERTICES * VERTEX_STRIDE);
  #attached: boolean = false;
  #cursor: number = 0;

  #targets: CameraFrustumTarget[] = [];
  #lastCount: number = -1;
  #lastHash: number = NaN;

  constructor(ctx: RedGPU.Context.RedGPUContext, scene: RedGPU.Display.Scene) {
    this.#ctx = ctx;
    this.#scene = scene;
  }

  setTargets(targets: CameraFrustumTarget[]): void {
    this.#targets.length = 0;
    for (let i = 0; i < targets.length; i += 1) {
      this.#targets.push(targets[i]);
    }
    if (this.#targets.length === 0) {
      this.hide();
      return;
    }
    this.#lastCount = -1;
    this.update();
  }

  hide(): void {
    this.#targets.length = 0;
    this.#lastCount = -1;
    this.#lastHash = NaN;
    if (this.#mesh && this.#attached) {
      this.#scene.removeChild(this.#mesh);
      this.#attached = false;
    }
  }

  update(): void {
    const count = this.#targets.length;
    if (count === 0) return;

    let hash = count * 137.0;
    for (let i = 0; i < count; i += 1) {
      const { mesh, state } = this.#targets[i];
      const mat = mesh.modelMatrix;
      const wx = mat && mat.length >= 16 ? mat[12] : mesh.x;
      const wy = mat && mat.length >= 16 ? mat[13] : mesh.y;
      const wz = mat && mat.length >= 16 ? mat[14] : mesh.z;
      const salt = (i + 1) * 19.13;
      const rotSig =
        mat && mat.length >= 16
          ? mat[0] * 13.7 +
            mat[1] * 17.1 +
            mat[2] * 19.3 +
            mat[4] * 23.9 +
            mat[5] * 29.3 +
            mat[6] * 31.7 +
            mat[8] * 37.1 +
            mat[9] * 41.3 +
            mat[10] * 43.9
          : 0;
      hash +=
        (wx * 3.1 +
          wy * 5.7 +
          wz * 11.3 +
          rotSig +
          (state.projection === 'orthographic' ? 1000 : 0) +
          state.near * 47.3 +
          state.far * 53.1 +
          state.fov * 59.7 +
          state.orthoZoom * 61.3) *
        salt;
    }

    if (this.#attached && this.#lastCount === count && Math.abs(hash - this.#lastHash) < 1e-4) {
      return;
    }
    this.#lastCount = count;
    this.#lastHash = hash;

    this.#ensureMesh();
    if (!this.#mesh || !this.#buffer) return;

    this.#cursor = 0;
    for (let i = 0; i < count; i += 1) {
      this.#pushCameraFrustum(this.#targets[i].mesh, this.#targets[i].state);
    }

    const usedFloats = this.#cursor * VERTEX_STRIDE;
    if (usedFloats < this.#vertexData.length) {
      this.#vertexData.fill(0, usedFloats);
    }
    this.#buffer.updateAllData(this.#vertexData);

    if (!this.#attached) {
      this.#scene.addChild(this.#mesh);
      this.#attached = true;
    }
  }

  #pushCameraFrustum(mesh: RedGPU.Display.Mesh, state: CameraSnapshot): void {
    const mat = mesh.modelMatrix;
    let wx = mesh.x;
    let wy = mesh.y;
    let wz = mesh.z;
    let rx = 1;
    let ry = 0;
    let rz = 0;
    let ux = 0;
    let uy = 1;
    let uz = 0;
    let fx = 0;
    let fy = 0;
    let fz = -1;

    if (mat && mat.length >= 16) {
      wx = mat[12];
      wy = mat[13];
      wz = mat[14];

      // Column 2 = +Z (Back), so Forward = -Z in WebGPU right-handed coordinates.
      const zLen = Math.hypot(mat[8], mat[9], mat[10]) || 1;
      fx = -mat[8] / zLen;
      fy = -mat[9] / zLen;
      fz = -mat[10] / zLen;

      // Match RedGPU PerspectiveCamera.lookAt() fixed worldUp = [0, 1, 0] basis exactly.
      let upRefX = 0;
      let upRefY = 1;
      let upRefZ = 0;
      let cx = fy * upRefZ - fz * upRefY;
      let cy = fz * upRefX - fx * upRefZ;
      let cz = fx * upRefY - fy * upRefX;
      if (Math.hypot(cx, cy, cz) < 1e-4) {
        upRefX = 0;
        upRefY = 0;
        upRefZ = fy > 0 ? 1 : -1;
        cx = fy * upRefZ - fz * upRefY;
        cy = fz * upRefX - fx * upRefZ;
        cz = fx * upRefY - fy * upRefX;
      }
      const rLen = Math.hypot(cx, cy, cz) || 1;
      rx = cx / rLen;
      ry = cy / rLen;
      rz = cz / rLen;

      // True camera up = cross(right, forward)
      ux = ry * fz - rz * fy;
      uy = rz * fx - rx * fz;
      uz = rx * fy - ry * fx;
    }

    const isOrtho = state.projection === 'orthographic';
    const near = Math.max(0.05, Math.min(MAX_VISUAL_FAR * 0.5, state.near));
    const far = Math.max(near + MIN_VISUAL_FAR, Math.min(MAX_VISUAL_FAR, state.far));
    const fov = Math.max(5, Math.min(160, state.fov));
    const orthoHalfH = Math.max(0.2, Math.min(50, state.orthoZoom));

    let nearHalfH: number;
    let nearHalfW: number;
    let farHalfH: number;
    let farHalfW: number;

    if (isOrtho) {
      nearHalfH = orthoHalfH;
      nearHalfW = orthoHalfH * FRUSTUM_ASPECT;
      farHalfH = nearHalfH;
      farHalfW = nearHalfW;
    } else {
      const tanHalfFov = Math.tan(fov * DEG_TO_HALF_RAD);
      nearHalfH = near * tanHalfFov;
      nearHalfW = nearHalfH * FRUSTUM_ASPECT;
      farHalfH = far * tanHalfFov;
      farHalfW = farHalfH * FRUSTUM_ASPECT;
    }

    // Near plane center
    const ncx = wx + fx * near;
    const ncy = wy + fy * near;
    const ncz = wz + fz * near;

    // Far plane center
    const fcx = wx + fx * far;
    const fcy = wy + fy * far;
    const fcz = wz + fz * far;

    // Near plane 4 corners (TL, TR, BR, BL)
    const nTLx = ncx - rx * nearHalfW + ux * nearHalfH;
    const nTLy = ncy - ry * nearHalfW + uy * nearHalfH;
    const nTLz = ncz - rz * nearHalfW + uz * nearHalfH;

    const nTRx = ncx + rx * nearHalfW + ux * nearHalfH;
    const nTRy = ncy + ry * nearHalfW + uy * nearHalfH;
    const nTRz = ncz + rz * nearHalfW + uz * nearHalfH;

    const nBRx = ncx + rx * nearHalfW - ux * nearHalfH;
    const nBRy = ncy + ry * nearHalfW - uy * nearHalfH;
    const nBRz = ncz + rz * nearHalfW - uz * nearHalfH;

    const nBLx = ncx - rx * nearHalfW - ux * nearHalfH;
    const nBLy = ncy - ry * nearHalfW - uy * nearHalfH;
    const nBLz = ncz - rz * nearHalfW - uz * nearHalfH;

    // Far plane 4 corners (TL, TR, BR, BL)
    const fTLx = fcx - rx * farHalfW + ux * farHalfH;
    const fTLy = fcy - ry * farHalfW + uy * farHalfH;
    const fTLz = fcz - rz * farHalfW + uz * farHalfH;

    const fTRx = fcx + rx * farHalfW + ux * farHalfH;
    const fTRy = fcy + ry * farHalfW + uy * farHalfH;
    const fTRz = fcz + rz * farHalfW + uz * farHalfH;

    const fBRx = fcx + rx * farHalfW - ux * farHalfH;
    const fBRy = fcy + ry * farHalfW - uy * farHalfH;
    const fBRz = fcz + rz * farHalfW - uz * farHalfH;

    const fBLx = fcx - rx * farHalfW - ux * farHalfH;
    const fBLy = fcy - ry * farHalfW - uy * farHalfH;
    const fBLz = fcz - rz * farHalfW - uz * farHalfH;

    // Near rectangle
    this.#pushSeg(nTLx, nTLy, nTLz, nTRx, nTRy, nTRz);
    this.#pushSeg(nTRx, nTRy, nTRz, nBRx, nBRy, nBRz);
    this.#pushSeg(nBRx, nBRy, nBRz, nBLx, nBLy, nBLz);
    this.#pushSeg(nBLx, nBLy, nBLz, nTLx, nTLy, nTLz);

    // Far rectangle
    this.#pushSeg(fTLx, fTLy, fTLz, fTRx, fTRy, fTRz);
    this.#pushSeg(fTRx, fTRy, fTRz, fBRx, fBRy, fBRz);
    this.#pushSeg(fBRx, fBRy, fBRz, fBLx, fBLy, fBLz);
    this.#pushSeg(fBLx, fBLy, fBLz, fTLx, fTLy, fTLz);

    // 4 frustum edges (from origin in perspective, from near plane in ortho)
    if (isOrtho) {
      this.#pushSeg(nTLx, nTLy, nTLz, fTLx, fTLy, fTLz);
      this.#pushSeg(nTRx, nTRy, nTRz, fTRx, fTRy, fTRz);
      this.#pushSeg(nBRx, nBRy, nBRz, fBRx, fBRy, fBRz);
      this.#pushSeg(nBLx, nBLy, nBLz, fBLx, fBLy, fBLz);
    } else {
      this.#pushSeg(wx, wy, wz, fTLx, fTLy, fTLz);
      this.#pushSeg(wx, wy, wz, fTRx, fTRy, fTRz);
      this.#pushSeg(wx, wy, wz, fBRx, fBRy, fBRz);
      this.#pushSeg(wx, wy, wz, fBLx, fBLy, fBLz);
    }
  }

  dispose(): void {
    this.hide();
    if (this.#buffer) {
      this.#buffer.destroy();
      this.#buffer = null;
    }
    this.#mesh = null;
  }

  #ensureMesh(): void {
    if (this.#mesh) return;
    const struct = new RedGPU.Resource.VertexInterleavedStruct(
      {
        position: RedGPU.Resource.VertexInterleaveType.float32x3,
        normal: RedGPU.Resource.VertexInterleaveType.float32x3,
        uv: RedGPU.Resource.VertexInterleaveType.float32x2,
      },
      'EditorCameraFrustumVisualizerStruct'
    );
    const buffer = new RedGPU.Resource.VertexBuffer(this.#ctx, this.#vertexData, struct);
    const geometry = new RedGPU.Geometry(this.#ctx, buffer);
    const material = new EditorDebuggerColorMaterial(this.#ctx, FRUSTUM_WIRE_COLOR);
    const mesh = markEditorInternal(new RedGPU.Display.Mesh(this.#ctx, geometry, material));
    mesh.name = 'EditorCameraFrustumVisualizer';
    mesh.primitiveState.topology = 'line-list';
    mesh.primitiveState.cullMode = 'none';
    mesh.depthStencilState.depthCompare = 'less-equal';
    mesh.depthStencilState.depthWriteEnabled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.ignoreFrustumCulling = true;

    this.#buffer = buffer;
    this.#mesh = mesh;
  }

  #pushSeg(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number
  ): void {
    if (this.#cursor + 2 > MAX_VERTICES) return;
    const o0 = this.#cursor * VERTEX_STRIDE;
    this.#vertexData[o0] = x0;
    this.#vertexData[o0 + 1] = y0;
    this.#vertexData[o0 + 2] = z0;
    this.#vertexData[o0 + 3] = 0;
    this.#vertexData[o0 + 4] = 1;
    this.#vertexData[o0 + 5] = 0;
    this.#vertexData[o0 + 6] = 0;
    this.#vertexData[o0 + 7] = 0;

    const o1 = (this.#cursor + 1) * VERTEX_STRIDE;
    this.#vertexData[o1] = x1;
    this.#vertexData[o1 + 1] = y1;
    this.#vertexData[o1 + 2] = z1;
    this.#vertexData[o1 + 3] = 0;
    this.#vertexData[o1 + 4] = 1;
    this.#vertexData[o1 + 5] = 0;
    this.#vertexData[o1 + 6] = 0;
    this.#vertexData[o1 + 7] = 0;
    this.#cursor += 2;
  }
}
