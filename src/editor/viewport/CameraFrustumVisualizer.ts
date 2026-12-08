import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../core/EditorInternalTag';
import type { CameraSnapshot } from '../core/RenderDiagnosticsTypes';
import { EditorDebuggerColorMaterial } from './gizmo/EditorDebuggerColorMaterial';

const FRUSTUM_WIRE_COLOR = '#5b8af0';
const VERTEX_STRIDE = 8; // pos(3) + normal(3) + uv(2)
const MAX_SEGMENTS = 24;
const MAX_VERTICES = MAX_SEGMENTS * 2;
const DEG_TO_HALF_RAD = (0.5 * Math.PI) / 180;
const FRUSTUM_ASPECT = 16 / 9;
const MAX_VISUAL_FAR = 18;
const MIN_VISUAL_FAR = 0.5;

/**
 * Zero-GC UE5/Blender-style 3D Camera Frustum visualizer for a selected Camera node.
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

  #targetMesh: RedGPU.Display.Mesh | null = null;
  #targetState: CameraSnapshot | null = null;
  #lastHash: number = NaN;

  constructor(ctx: RedGPU.Context.RedGPUContext, scene: RedGPU.Display.Scene) {
    this.#ctx = ctx;
    this.#scene = scene;
  }

  setTarget(mesh: RedGPU.Display.Mesh | null, state: CameraSnapshot | null): void {
    this.#targetMesh = mesh;
    this.#targetState = state;
    if (!mesh || !state) {
      this.hide();
      return;
    }
    this.#lastHash = NaN;
    this.update();
  }

  hide(): void {
    this.#targetMesh = null;
    this.#targetState = null;
    this.#lastHash = NaN;
    if (this.#mesh && this.#attached) {
      this.#scene.removeChild(this.#mesh);
      this.#attached = false;
    }
  }

  update(): void {
    const mesh = this.#targetMesh;
    const state = this.#targetState;
    if (!mesh || !state) return;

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

      // Column 0 = +X (Right)
      const rLen = Math.hypot(mat[0], mat[1], mat[2]) || 1;
      rx = mat[0] / rLen;
      ry = mat[1] / rLen;
      rz = mat[2] / rLen;

      // Column 1 = +Y (Up)
      const uLen = Math.hypot(mat[4], mat[5], mat[6]) || 1;
      ux = mat[4] / uLen;
      uy = mat[5] / uLen;
      uz = mat[6] / uLen;

      // Column 2 = +Z (Back), so Forward = -Z in WebGPU right-handed coordinates
      const zLen = Math.hypot(mat[8], mat[9], mat[10]) || 1;
      fx = -mat[8] / zLen;
      fy = -mat[9] / zLen;
      fz = -mat[10] / zLen;
    }

    const isOrtho = state.projection === 'orthographic';
    const near = Math.max(0.05, Math.min(MAX_VISUAL_FAR * 0.5, state.near));
    const far = Math.max(near + MIN_VISUAL_FAR, Math.min(MAX_VISUAL_FAR, state.far));
    const fov = Math.max(5, Math.min(160, state.fov));
    const orthoHalfH = Math.max(0.2, Math.min(50, state.orthoZoom));

    const hash =
      wx * 3.1 +
      wy * 5.7 +
      wz * 11.3 +
      rx * 13.7 +
      ry * 17.1 +
      rz * 19.3 +
      ux * 23.9 +
      uy * 29.3 +
      uz * 31.7 +
      fx * 37.1 +
      fy * 41.3 +
      fz * 43.9 +
      (isOrtho ? 1000 : 0) +
      near * 47.3 +
      far * 53.1 +
      fov * 59.7 +
      orthoHalfH * 61.3;

    if (this.#attached && Math.abs(hash - this.#lastHash) < 1e-4) {
      return;
    }
    this.#lastHash = hash;

    this.#ensureMesh();
    if (!this.#mesh || !this.#buffer) return;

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

    this.#cursor = 0;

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

    // Up-direction triangle indicator above the top edge (at ~35% frustum depth for crisp readability)
    const upDist = Math.min(far, Math.max(near + 0.6, far * 0.25));
    const upHalfH = isOrtho ? orthoHalfH : upDist * Math.tan(fov * DEG_TO_HALF_RAD);
    const upHalfW = upHalfH * FRUSTUM_ASPECT;
    const triHalfBase = Math.min(upHalfW * 0.35, 0.7);
    const triHeight = triHalfBase * 0.85;
    const triBaseY = upHalfH + triHeight * 0.18;
    const tcx = wx + fx * upDist;
    const tcy = wy + fy * upDist;
    const tcz = wz + fz * upDist;

    const pLx = tcx - rx * triHalfBase + ux * triBaseY;
    const pLy = tcy - ry * triHalfBase + uy * triBaseY;
    const pLz = tcz - rz * triHalfBase + uz * triBaseY;

    const pRx = tcx + rx * triHalfBase + ux * triBaseY;
    const pRy = tcy + ry * triHalfBase + uy * triBaseY;
    const pRz = tcz + rz * triHalfBase + uz * triBaseY;

    const pTx = tcx + ux * (triBaseY + triHeight);
    const pTy = tcy + uy * (triBaseY + triHeight);
    const pTz = tcz + uz * (triBaseY + triHeight);

    this.#pushSeg(pLx, pLy, pLz, pRx, pRy, pRz);
    this.#pushSeg(pLx, pLy, pLz, pTx, pTy, pTz);
    this.#pushSeg(pRx, pRy, pRz, pTx, pTy, pTz);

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
