import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../../core/EditorInternalTag';
import type { LightBinding } from '../ViewportEnvSimBridge';
import { EditorDebuggerColorMaterial } from '../gizmo/EditorDebuggerColorMaterial';

const LIGHT_WIRE_COLOR = '#fde68a';
const VERTEX_STRIDE = 8; // pos(3) + normal(3) + uv(2)
const CIRCLE_SEGMENTS = 32;
const DIR_RING_SEGMENTS = 16;
const MAX_SEGMENTS = 512;
const MAX_VERTICES = MAX_SEGMENTS * 2;
const DEG_TO_RAD = Math.PI / 180;

const DIR_RING_RADIUS = 0.42;
const DIR_CENTER_RAY_LENGTH = 3.2;
const DIR_SIDE_RAY_LENGTH = 2.0;

export interface LightVisualizerTarget {
  mesh: RedGPU.Display.Mesh;
  binding: LightBinding;
}

/**
 * Zero-GC UE5/Unity-style 3D wireframe visualizer for selected and pinned Directional, Point, and Spot lights.
 */
export class LightVisualizer {
  #ctx: RedGPU.Context.RedGPUContext;
  #scene: RedGPU.Display.Scene;
  #mesh: RedGPU.Display.Mesh | null = null;
  #buffer: RedGPU.Resource.VertexBuffer | null = null;
  #vertexData: Float32Array = new Float32Array(MAX_VERTICES * VERTEX_STRIDE);
  #attached: boolean = false;
  #cursor: number = 0;

  #targets: LightVisualizerTarget[] = [];
  #lastHash: number = NaN;
  #lastCount: number = -1;

  constructor(ctx: RedGPU.Context.RedGPUContext, scene: RedGPU.Display.Scene) {
    this.#ctx = ctx;
    this.#scene = scene;
  }

  setTargets(targets: LightVisualizerTarget[]): void {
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

    // Fast Zero-GC scalar signature across all active light targets to skip redundant GPU uploads.
    let hash = count * 131.0;
    for (let i = 0; i < count; i += 1) {
      const { mesh, binding } = this.#targets[i];
      const mat = mesh.modelMatrix;
      const wx = mat && mat.length >= 16 ? mat[12] : mesh.x;
      const wy = mat && mat.length >= 16 ? mat[13] : mesh.y;
      const wz = mat && mat.length >= 16 ? mat[14] : mesh.z;
      const salt = (i + 1) * 17.31;
      hash += (wx * 3.1 + wy * 5.7 + wz * 11.3) * salt;
      if (binding.kind === 'directionalLight') {
        const l = binding.light as RedGPU.Light.DirectionalLight;
        hash += (1 + l.directionX * 19.1 + l.directionY * 23.3 + l.directionZ * 29.7) * salt;
      } else if (binding.kind === 'pointLight') {
        const l = binding.light as RedGPU.Light.PointLight;
        hash += (2 + l.radius * 37.9) * salt;
      } else {
        const l = binding.light as RedGPU.Light.SpotLight;
        hash +=
          (3 +
            l.directionX * 19.1 +
            l.directionY * 23.3 +
            l.directionZ * 29.7 +
            l.radius * 37.9 +
            l.innerCutoff * 41.3 +
            l.outerCutoff * 43.7) *
          salt;
      }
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
      const { mesh, binding } = this.#targets[i];
      const mat = mesh.modelMatrix;
      const wx = mat && mat.length >= 16 ? mat[12] : mesh.x;
      const wy = mat && mat.length >= 16 ? mat[13] : mesh.y;
      const wz = mat && mat.length >= 16 ? mat[14] : mesh.z;

      if (binding.kind === 'directionalLight') {
        const light = binding.light as RedGPU.Light.DirectionalLight;
        let dx = light.directionX;
        let dy = light.directionY;
        let dz = light.directionZ;
        const dirLen = Math.hypot(dx, dy, dz);
        if (dirLen > 1e-6) {
          dx /= dirLen;
          dy /= dirLen;
          dz /= dirLen;
        } else {
          dx = 0;
          dy = -1;
          dz = 0;
        }
        this.#buildDirectionalGeometry(wx, wy, wz, dx, dy, dz);
      } else if (binding.kind === 'pointLight') {
        const light = binding.light as RedGPU.Light.PointLight;
        const radius = Math.max(0.1, Number.isFinite(light.radius) ? light.radius : 1);
        this.#buildPointGeometry(wx, wy, wz, radius);
      } else {
        const light = binding.light as RedGPU.Light.SpotLight;
        let dx = light.directionX;
        let dy = light.directionY;
        let dz = light.directionZ;
        const dirLen = Math.hypot(dx, dy, dz);
        if (dirLen > 1e-6) {
          dx /= dirLen;
          dy /= dirLen;
          dz /= dirLen;
        } else {
          dx = 0;
          dy = -1;
          dz = 0;
        }
        const radius = Math.max(0.1, Number.isFinite(light.radius) ? light.radius : 1);
        const innerCutoff = Math.max(
          1,
          Math.min(84, Number.isFinite(light.innerCutoff) ? light.innerCutoff : 15)
        );
        const outerCutoff = Math.max(
          innerCutoff,
          Math.min(85, Number.isFinite(light.outerCutoff) ? light.outerCutoff : 30)
        );
        this.#buildSpotGeometry(wx, wy, wz, dx, dy, dz, radius, innerCutoff, outerCutoff);
      }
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

  dispose(): void {
    this.hide();
    if (this.#buffer) {
      this.#buffer.destroy();
      this.#buffer = null;
    }
    this.#mesh = null;
  }

  #buildDirectionalGeometry(
    wx: number,
    wy: number,
    wz: number,
    dx: number,
    dy: number,
    dz: number
  ): void {
    let refX = 0;
    let refY = 1;
    let refZ = 0;
    if (Math.abs(dy) > 0.92) {
      refX = 1;
      refY = 0;
      refZ = 0;
    }
    let rx = refY * dz - refZ * dy;
    let ry = refZ * dx - refX * dz;
    let rz = refX * dy - refY * dx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;
    const ux = dy * rz - dz * ry;
    const uy = dz * rx - dx * rz;
    const uz = dx * ry - dy * rx;

    this.#pushRing(wx, wy, wz, rx, ry, rz, ux, uy, uz, DIR_RING_RADIUS, DIR_RING_SEGMENTS);

    // Central long arrow
    const tipX = wx + dx * DIR_CENTER_RAY_LENGTH;
    const tipY = wy + dy * DIR_CENTER_RAY_LENGTH;
    const tipZ = wz + dz * DIR_CENTER_RAY_LENGTH;
    this.#pushSeg(wx, wy, wz, tipX, tipY, tipZ);

    const headLen = 0.34;
    const headRad = 0.14;
    const baseX = tipX - dx * headLen;
    const baseY = tipY - dy * headLen;
    const baseZ = tipZ - dz * headLen;
    this.#pushSeg(tipX, tipY, tipZ, baseX + rx * headRad, baseY + ry * headRad, baseZ + rz * headRad);
    this.#pushSeg(tipX, tipY, tipZ, baseX - rx * headRad, baseY - ry * headRad, baseZ - rz * headRad);
    this.#pushSeg(tipX, tipY, tipZ, baseX + ux * headRad, baseY + uy * headRad, baseZ + uz * headRad);
    this.#pushSeg(tipX, tipY, tipZ, baseX - ux * headRad, baseY - uy * headRad, baseZ - uz * headRad);

    // 4 parallel side sun rays
    const sideHeadLen = 0.2;
    const sideHeadRad = 0.08;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const ox = (rx * cosA + ux * sinA) * DIR_RING_RADIUS;
      const oy = (ry * cosA + uy * sinA) * DIR_RING_RADIUS;
      const oz = (rz * cosA + uz * sinA) * DIR_RING_RADIUS;
      const sx = wx + ox;
      const sy = wy + oy;
      const sz = wz + oz;
      const ex = sx + dx * DIR_SIDE_RAY_LENGTH;
      const ey = sy + dy * DIR_SIDE_RAY_LENGTH;
      const ez = sz + dz * DIR_SIDE_RAY_LENGTH;
      this.#pushSeg(sx, sy, sz, ex, ey, ez);

      const bx = ex - dx * sideHeadLen;
      const by = ey - dy * sideHeadLen;
      const bz = ez - dz * sideHeadLen;
      const hx = (rx * cosA + ux * sinA) * sideHeadRad;
      const hy = (ry * cosA + uy * sinA) * sideHeadRad;
      const hz = (rz * cosA + uz * sinA) * sideHeadRad;
      this.#pushSeg(ex, ey, ez, bx + hx, by + hy, bz + hz);
      this.#pushSeg(ex, ey, ez, bx - hx, by - hy, bz - hz);
    }
  }

  #buildPointGeometry(wx: number, wy: number, wz: number, radius: number): void {
    // 3 orthogonal attenuation-range circles (XY, XZ, YZ)
    this.#pushRing(wx, wy, wz, 1, 0, 0, 0, 1, 0, radius, CIRCLE_SEGMENTS);
    this.#pushRing(wx, wy, wz, 1, 0, 0, 0, 0, 1, radius, CIRCLE_SEGMENTS);
    this.#pushRing(wx, wy, wz, 0, 1, 0, 0, 0, 1, radius, CIRCLE_SEGMENTS);
  }

  #buildSpotGeometry(
    wx: number,
    wy: number,
    wz: number,
    dx: number,
    dy: number,
    dz: number,
    radius: number,
    innerCutoffDeg: number,
    outerCutoffDeg: number
  ): void {
    let refX = 0;
    let refY = 1;
    let refZ = 0;
    if (Math.abs(dy) > 0.92) {
      refX = 1;
      refY = 0;
      refZ = 0;
    }
    let rx = refY * dz - refZ * dy;
    let ry = refZ * dx - refX * dz;
    let rz = refX * dy - refY * dx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;
    const ux = dy * rz - dz * ry;
    const uy = dz * rx - dx * rz;
    const uz = dx * ry - dy * rx;

    // Outer cone (exact spherical-cap cutoff at distance = radius)
    const outerRad = outerCutoffDeg * DEG_TO_RAD;
    const outerDist = radius * Math.cos(outerRad);
    const outerRingR = radius * Math.sin(outerRad);
    const ocx = wx + dx * outerDist;
    const ocy = wy + dy * outerDist;
    const ocz = wz + dz * outerDist;

    this.#pushRing(ocx, ocy, ocz, rx, ry, rz, ux, uy, uz, outerRingR, CIRCLE_SEGMENTS);
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      const cosA = Math.cos(a) * outerRingR;
      const sinA = Math.sin(a) * outerRingR;
      this.#pushSeg(
        wx,
        wy,
        wz,
        ocx + rx * cosA + ux * sinA,
        ocy + ry * cosA + uy * sinA,
        ocz + rz * cosA + uz * sinA
      );
    }

    // Center beam axis
    this.#pushSeg(wx, wy, wz, wx + dx * radius, wy + dy * radius, wz + dz * radius);

    // Inner cone (penumbra core) when distinctly narrower than outer cutoff
    if (outerCutoffDeg - innerCutoffDeg >= 1) {
      const innerRad = innerCutoffDeg * DEG_TO_RAD;
      const innerDist = radius * Math.cos(innerRad);
      const innerRingR = radius * Math.sin(innerRad);
      const icx = wx + dx * innerDist;
      const icy = wy + dy * innerDist;
      const icz = wz + dz * innerDist;

      this.#pushRing(icx, icy, icz, rx, ry, rz, ux, uy, uz, innerRingR, 24);
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const cosA = Math.cos(a) * innerRingR;
        const sinA = Math.sin(a) * innerRingR;
        this.#pushSeg(
          wx,
          wy,
          wz,
          icx + rx * cosA + ux * sinA,
          icy + ry * cosA + uy * sinA,
          icz + rz * cosA + uz * sinA
        );
      }
    }
  }

  #pushRing(
    cx: number,
    cy: number,
    cz: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    radius: number,
    segments: number
  ): void {
    const step = (Math.PI * 2) / segments;
    for (let i = 0; i < segments; i += 1) {
      const a0 = i * step;
      const a1 = (i + 1) * step;
      const c0 = Math.cos(a0) * radius;
      const s0 = Math.sin(a0) * radius;
      const c1 = Math.cos(a1) * radius;
      const s1 = Math.sin(a1) * radius;
      this.#pushSeg(
        cx + ax * c0 + bx * s0,
        cy + ay * c0 + by * s0,
        cz + az * c0 + bz * s0,
        cx + ax * c1 + bx * s1,
        cy + ay * c1 + by * s1,
        cz + az * c1 + bz * s1
      );
    }
  }

  #ensureMesh(): void {
    if (this.#mesh) return;
    const struct = new RedGPU.Resource.VertexInterleavedStruct(
      {
        position: RedGPU.Resource.VertexInterleaveType.float32x3,
        normal: RedGPU.Resource.VertexInterleaveType.float32x3,
        uv: RedGPU.Resource.VertexInterleaveType.float32x2,
      },
      'EditorLightVisualizerStruct'
    );
    const buffer = new RedGPU.Resource.VertexBuffer(this.#ctx, this.#vertexData, struct);
    const geometry = new RedGPU.Geometry(this.#ctx, buffer);
    const material = new EditorDebuggerColorMaterial(this.#ctx, LIGHT_WIRE_COLOR);
    const mesh = markEditorInternal(new RedGPU.Display.Mesh(this.#ctx, geometry, material));
    mesh.name = 'EditorLightVisualizer';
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
