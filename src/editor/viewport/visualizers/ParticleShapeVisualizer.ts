import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../../core/EditorInternalTag';
import {
  PARTICLE_COLLISION_MODE,
  PARTICLE_SHAPE_TYPE,
  type ParticleEmitterSnapshot,
} from '../../core/ParticleTypes';
import { EditorDebuggerColorMaterial } from '../gizmo/EditorDebuggerColorMaterial';

const SHAPE_WIRE_COLOR = '#38bdf8';
const COLLISION_WIRE_COLOR = '#fbbf24';
const VERTEX_STRIDE = 8; // pos(3) + normal(3) + uv(2)
const MAX_SHAPE_SEGMENTS = 160;
const MAX_SHAPE_VERTICES = MAX_SHAPE_SEGMENTS * 2;
const CIRCLE_SEGMENTS = 24;
const DEG_TO_RAD = Math.PI / 180;

function writeLineVertex(
  out: Float32Array,
  idx: number,
  x: number,
  y: number,
  z: number
): void {
  const base = idx * VERTEX_STRIDE;
  out[base] = x;
  out[base + 1] = y;
  out[base + 2] = z;
  out[base + 3] = 0;
  out[base + 4] = 1;
  out[base + 5] = 0;
  out[base + 6] = 0;
  out[base + 7] = 0;
}

function buildCollisionPlaneVertexData(): Float32Array {
  const segs = CIRCLE_SEGMENTS + 2; // 1 ring + 2 cross lines
  const data = new Float32Array(segs * 2 * VERTEX_STRIDE);
  const r = 1.6;
  let cursor = 0;
  for (let i = 0; i < CIRCLE_SEGMENTS; i += 1) {
    const a0 = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
    const a1 = ((i + 1) / CIRCLE_SEGMENTS) * Math.PI * 2;
    writeLineVertex(data, cursor++, Math.cos(a0) * r, 0.008, Math.sin(a0) * r);
    writeLineVertex(data, cursor++, Math.cos(a1) * r, 0.008, Math.sin(a1) * r);
  }
  writeLineVertex(data, cursor++, -r, 0.008, 0);
  writeLineVertex(data, cursor++, r, 0.008, 0);
  writeLineVertex(data, cursor++, 0, 0.008, -r);
  writeLineVertex(data, cursor++, 0, 0.008, r);
  return data;
}

export class ParticleShapeVisualizer {
  #ctx: RedGPU.Context.RedGPUContext;
  #scene: RedGPU.Display.Scene;
  #shapeMesh: RedGPU.Display.Mesh | null = null;
  #shapeMaterial: EditorDebuggerColorMaterial | null = null;
  #shapeBuffer: RedGPU.Resource.VertexBuffer | null = null;
  #shapeVertexData: Float32Array = new Float32Array(MAX_SHAPE_VERTICES * VERTEX_STRIDE);
  #shapeAttached: boolean = false;

  #collisionMesh: RedGPU.Display.Mesh | null = null;
  #collisionMaterial: EditorDebuggerColorMaterial | null = null;
  #collisionBuffer: RedGPU.Resource.VertexBuffer | null = null;
  #collisionAttached: boolean = false;

  #targetMesh: RedGPU.Display.Mesh | null = null;
  #targetState: ParticleEmitterSnapshot | null = null;
  #cursor: number = 0;

  constructor(ctx: RedGPU.Context.RedGPUContext, scene: RedGPU.Display.Scene) {
    this.#ctx = ctx;
    this.#scene = scene;
  }

  setTarget(mesh: RedGPU.Display.Mesh | null, state: ParticleEmitterSnapshot | null): void {
    this.#targetMesh = mesh;
    this.#targetState = state;
    if (!mesh || !state) {
      this.hide();
      return;
    }

    this.#ensureShapeMesh();
    this.#rebuildShapeGeometry(state);
    if (this.#shapeMesh && !this.#shapeAttached) {
      this.#scene.addChild(this.#shapeMesh);
      this.#shapeAttached = true;
    }

    if (state.collisionMode === PARTICLE_COLLISION_MODE.PLANE) {
      this.#ensureCollisionMesh();
      if (this.#collisionMesh && !this.#collisionAttached) {
        this.#scene.addChild(this.#collisionMesh);
        this.#collisionAttached = true;
      }
    } else if (this.#collisionAttached && this.#collisionMesh) {
      this.#scene.removeChild(this.#collisionMesh);
      this.#collisionAttached = false;
    }

    this.update();
  }

  update(): void {
    if (!this.#targetMesh || !this.#targetState) return;

    const target = this.#targetMesh;
    const isRootChild = (target as { parent?: unknown }).parent === this.#scene;
    const m = isRootChild ? null : target.modelMatrix;
    let px = target.x;
    let py = target.y;
    let pz = target.z;
    let sx = target.scaleX;
    let sy = target.scaleY;
    let sz = target.scaleZ;
    if (m && m.length >= 16) {
      px = m[12];
      py = m[13];
      pz = m[14];
      const col0 = Math.hypot(m[0], m[1], m[2]);
      const col1 = Math.hypot(m[4], m[5], m[6]);
      const col2 = Math.hypot(m[8], m[9], m[10]);
      if (col0 > 1e-6 || col1 > 1e-6 || col2 > 1e-6) {
        sx = col0;
        sy = col1;
        sz = col2;
      }
    }

    if (this.#shapeMesh && this.#shapeAttached) {
      this.#shapeMesh.x = px;
      this.#shapeMesh.y = py;
      this.#shapeMesh.z = pz;
      this.#shapeMesh.rotationX = target.rotationX;
      this.#shapeMesh.rotationY = target.rotationY;
      this.#shapeMesh.rotationZ = target.rotationZ;
      this.#shapeMesh.scaleX = sx;
      this.#shapeMesh.scaleY = sy;
      this.#shapeMesh.scaleZ = sz;
    }

    if (this.#collisionMesh && this.#collisionAttached) {
      this.#collisionMesh.x = px;
      this.#collisionMesh.y = this.#targetState.collisionPlaneY;
      this.#collisionMesh.z = pz;
    }
  }

  hide(): void {
    this.#targetMesh = null;
    this.#targetState = null;
    if (this.#shapeAttached && this.#shapeMesh) {
      this.#scene.removeChild(this.#shapeMesh);
      this.#shapeAttached = false;
    }
    if (this.#collisionAttached && this.#collisionMesh) {
      this.#scene.removeChild(this.#collisionMesh);
      this.#collisionAttached = false;
    }
  }

  dispose(): void {
    this.hide();
    if (this.#shapeBuffer) {
      this.#shapeBuffer.destroy();
      this.#shapeBuffer = null;
    }
    if (this.#shapeMaterial) {
      this.#shapeMaterial.destroy();
      this.#shapeMaterial = null;
    }
    this.#shapeMesh = null;

    if (this.#collisionBuffer) {
      this.#collisionBuffer.destroy();
      this.#collisionBuffer = null;
    }
    if (this.#collisionMaterial) {
      this.#collisionMaterial.destroy();
      this.#collisionMaterial = null;
    }
    this.#collisionMesh = null;
  }

  #pushSegment(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    if (this.#cursor + 2 > MAX_SHAPE_VERTICES) return;
    writeLineVertex(this.#shapeVertexData, this.#cursor++, x0, y0, z0);
    writeLineVertex(this.#shapeVertexData, this.#cursor++, x1, y1, z1);
  }

  #pushRingXZ(radius: number, y: number, segments: number = CIRCLE_SEGMENTS): void {
    if (radius <= 1e-4) return;
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      this.#pushSegment(
        Math.cos(a0) * radius,
        y,
        Math.sin(a0) * radius,
        Math.cos(a1) * radius,
        y,
        Math.sin(a1) * radius
      );
    }
  }

  #pushArcXY(radius: number, halfOnly: boolean, segments: number = CIRCLE_SEGMENTS): void {
    if (radius <= 1e-4) return;
    const total = halfOnly ? Math.floor(segments / 2) : segments;
    const span = halfOnly ? Math.PI : Math.PI * 2;
    for (let i = 0; i < total; i += 1) {
      const a0 = (i / total) * span;
      const a1 = ((i + 1) / total) * span;
      this.#pushSegment(
        Math.cos(a0) * radius,
        Math.sin(a0) * radius,
        0,
        Math.cos(a1) * radius,
        Math.sin(a1) * radius,
        0
      );
    }
  }

  #pushArcYZ(radius: number, halfOnly: boolean, segments: number = CIRCLE_SEGMENTS): void {
    if (radius <= 1e-4) return;
    const total = halfOnly ? Math.floor(segments / 2) : segments;
    const span = halfOnly ? Math.PI : Math.PI * 2;
    for (let i = 0; i < total; i += 1) {
      const a0 = (i / total) * span;
      const a1 = ((i + 1) / total) * span;
      this.#pushSegment(
        0,
        Math.sin(a0) * radius,
        Math.cos(a0) * radius,
        0,
        Math.sin(a1) * radius,
        Math.cos(a1) * radius
      );
    }
  }

  #pushOriginCross(extent: number): void {
    this.#pushSegment(-extent, 0, 0, extent, 0, 0);
    this.#pushSegment(0, -extent, 0, 0, extent, 0);
    this.#pushSegment(0, 0, -extent, 0, 0, extent);
  }

  #rebuildShapeGeometry(state: ParticleEmitterSnapshot): void {
    this.#cursor = 0;
    const type = state.shapeType;

    if (type === PARTICLE_SHAPE_TYPE.BOX) {
      const hx = state.boxWidth * 0.5;
      const hy = state.boxHeight * 0.5;
      const hz = state.boxDepth * 0.5;
      // Bottom
      this.#pushSegment(-hx, -hy, -hz, hx, -hy, -hz);
      this.#pushSegment(hx, -hy, -hz, hx, -hy, hz);
      this.#pushSegment(hx, -hy, hz, -hx, -hy, hz);
      this.#pushSegment(-hx, -hy, hz, -hx, -hy, -hz);
      // Top
      this.#pushSegment(-hx, hy, -hz, hx, hy, -hz);
      this.#pushSegment(hx, hy, -hz, hx, hy, hz);
      this.#pushSegment(hx, hy, hz, -hx, hy, hz);
      this.#pushSegment(-hx, hy, hz, -hx, hy, -hz);
      // Pillars
      this.#pushSegment(-hx, -hy, -hz, -hx, hy, -hz);
      this.#pushSegment(hx, -hy, -hz, hx, hy, -hz);
      this.#pushSegment(hx, -hy, hz, hx, hy, hz);
      this.#pushSegment(-hx, -hy, hz, -hx, hy, hz);
    } else if (type === PARTICLE_SHAPE_TYPE.SPHERE) {
      this.#pushRingXZ(state.radius, 0);
      this.#pushArcXY(state.radius, false);
      this.#pushArcYZ(state.radius, false);
    } else if (type === PARTICLE_SHAPE_TYPE.HEMISPHERE) {
      this.#pushRingXZ(state.radius, 0);
      this.#pushArcXY(state.radius, true);
      this.#pushArcYZ(state.radius, true);
    } else if (type === PARTICLE_SHAPE_TYPE.CONE) {
      const r0 = state.radius;
      const h = Math.max(0.25, state.height);
      const r1 = r0 + Math.tan(state.angle * DEG_TO_RAD) * h;
      this.#pushRingXZ(r0, 0);
      this.#pushRingXZ(r1, h);
      this.#pushSegment(r0, 0, 0, r1, h, 0);
      this.#pushSegment(-r0, 0, 0, -r1, h, 0);
      this.#pushSegment(0, 0, r0, 0, h, r1);
      this.#pushSegment(0, 0, -r0, 0, h, -r1);
    } else if (type === PARTICLE_SHAPE_TYPE.CIRCLE) {
      this.#pushRingXZ(state.radius, 0);
      if (state.innerRadius > 1e-4) {
        this.#pushRingXZ(Math.min(state.innerRadius, state.radius), 0);
      }
      this.#pushOriginCross(0.25);
    } else if (type === PARTICLE_SHAPE_TYPE.CYLINDER) {
      const hy = state.height * 0.5;
      const r = state.radius;
      this.#pushRingXZ(r, -hy);
      this.#pushRingXZ(r, hy);
      this.#pushSegment(r, -hy, 0, r, hy, 0);
      this.#pushSegment(-r, -hy, 0, -r, hy, 0);
      this.#pushSegment(0, -hy, r, 0, hy, r);
      this.#pushSegment(0, -hy, -r, 0, hy, -r);
    } else {
      // POINT or MESH
      this.#pushOriginCross(0.45);
      if (type === PARTICLE_SHAPE_TYPE.MESH) {
        this.#pushRingXZ(0.6, 0);
      }
    }

    // Pad remaining slots with degenerate zero-length segments (Zero-GC fixed buffer)
    while (this.#cursor < MAX_SHAPE_VERTICES) {
      writeLineVertex(this.#shapeVertexData, this.#cursor++, 0, 0, 0);
    }
    this.#shapeBuffer?.updateAllData(this.#shapeVertexData);
  }

  #ensureShapeMesh(): void {
    if (this.#shapeMesh) return;
    const struct = new RedGPU.Resource.VertexInterleavedStruct(
      {
        position: RedGPU.Resource.VertexInterleaveType.float32x3,
        normal: RedGPU.Resource.VertexInterleaveType.float32x3,
        uv: RedGPU.Resource.VertexInterleaveType.float32x2,
      },
      'ParticleShapeVisualizerStruct'
    );
    this.#shapeBuffer = new RedGPU.Resource.VertexBuffer(this.#ctx, this.#shapeVertexData, struct);
    const geometry = new RedGPU.Geometry(this.#ctx, this.#shapeBuffer);
    this.#shapeMaterial = new EditorDebuggerColorMaterial(this.#ctx, SHAPE_WIRE_COLOR);

    const mesh = markEditorInternal(
      new RedGPU.Display.Mesh(this.#ctx, geometry, this.#shapeMaterial)
    );
    mesh.name = 'EditorParticleShapeVisualizer';
    mesh.primitiveState.topology = 'line-list';
    mesh.primitiveState.cullMode = 'none';
    mesh.depthStencilState.depthCompare = 'less-equal';
    mesh.depthStencilState.depthWriteEnabled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.ignoreFrustumCulling = true;
    this.#shapeMesh = mesh;
  }

  #ensureCollisionMesh(): void {
    if (this.#collisionMesh) return;
    const struct = new RedGPU.Resource.VertexInterleavedStruct(
      {
        position: RedGPU.Resource.VertexInterleaveType.float32x3,
        normal: RedGPU.Resource.VertexInterleaveType.float32x3,
        uv: RedGPU.Resource.VertexInterleaveType.float32x2,
      },
      'ParticleCollisionPlaneStruct'
    );
    const data = buildCollisionPlaneVertexData();
    this.#collisionBuffer = new RedGPU.Resource.VertexBuffer(this.#ctx, data, struct);
    const geometry = new RedGPU.Geometry(this.#ctx, this.#collisionBuffer);
    this.#collisionMaterial = new EditorDebuggerColorMaterial(this.#ctx, COLLISION_WIRE_COLOR);

    const mesh = markEditorInternal(
      new RedGPU.Display.Mesh(this.#ctx, geometry, this.#collisionMaterial)
    );
    mesh.name = 'EditorParticleCollisionPlane';
    mesh.primitiveState.topology = 'line-list';
    mesh.primitiveState.cullMode = 'none';
    mesh.depthStencilState.depthCompare = 'less-equal';
    mesh.depthStencilState.depthWriteEnabled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.ignoreFrustumCulling = true;
    this.#collisionMesh = mesh;
  }
}
