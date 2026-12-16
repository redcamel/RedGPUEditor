import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../../core/EditorInternalTag';
import { EditorDebuggerColorMaterial } from '../gizmo/EditorDebuggerColorMaterial';

const MARKER_COLOR_DEFAULT = '#60a5fa';
const MARKER_COLOR_SNAPPED = '#38bdf8';
const RING_SEGMENTS = 24;
const RING_RADIUS = 0.55;
const CROSS_EXTENT = 0.85;
const PIN_HEIGHT = 0.85;
const VERTEX_STRIDE = 8; // pos(3) + normal(3) + uv(2)

function writeLineVertex(
  out: Float32Array,
  vertexIndex: number,
  x: number,
  y: number,
  z: number
): void {
  const base = vertexIndex * VERTEX_STRIDE;
  out[base] = x;
  out[base + 1] = y;
  out[base + 2] = z;
  out[base + 3] = 0;
  out[base + 4] = 1;
  out[base + 5] = 0;
  out[base + 6] = 0;
  out[base + 7] = 0;
}

function buildReticleVertexData(): Float32Array {
  // RING_SEGMENTS ring edges + 2 crosshair lines + 1 vertical drop pin
  const totalVertices = (RING_SEGMENTS + 3) * 2;
  const data = new Float32Array(totalVertices * VERTEX_STRIDE);
  let cursor = 0;

  for (let i = 0; i < RING_SEGMENTS; i += 1) {
    const a0 = (i / RING_SEGMENTS) * Math.PI * 2;
    const a1 = ((i + 1) / RING_SEGMENTS) * Math.PI * 2;
    writeLineVertex(data, cursor++, Math.cos(a0) * RING_RADIUS, 0.01, Math.sin(a0) * RING_RADIUS);
    writeLineVertex(data, cursor++, Math.cos(a1) * RING_RADIUS, 0.01, Math.sin(a1) * RING_RADIUS);
  }

  // X crosshair
  writeLineVertex(data, cursor++, -CROSS_EXTENT, 0.01, 0);
  writeLineVertex(data, cursor++, CROSS_EXTENT, 0.01, 0);
  // Z crosshair
  writeLineVertex(data, cursor++, 0, 0.01, -CROSS_EXTENT);
  writeLineVertex(data, cursor++, 0, 0.01, CROSS_EXTENT);
  // Vertical drop pin
  writeLineVertex(data, cursor++, 0, 0.01, 0);
  writeLineVertex(data, cursor++, 0, PIN_HEIGHT, 0);

  return data;
}

export class DropPlacementMarker {
  #ctx: RedGPU.Context.RedGPUContext;
  #scene: RedGPU.Display.Scene;
  #mesh: RedGPU.Display.Mesh | null = null;
  #material: EditorDebuggerColorMaterial | null = null;
  #vertexBuffer: RedGPU.Resource.VertexBuffer | null = null;
  #attached: boolean = false;
  #lastSnapped: boolean = false;

  constructor(ctx: RedGPU.Context.RedGPUContext, scene: RedGPU.Display.Scene) {
    this.#ctx = ctx;
    this.#scene = scene;
  }

  show(x: number, y: number, z: number, snapped: boolean): void {
    this.#ensureMesh();
    if (!this.#mesh || !this.#material) return;

    this.#mesh.x = x;
    this.#mesh.y = y;
    this.#mesh.z = z;

    if (this.#lastSnapped !== snapped) {
      this.#lastSnapped = snapped;
      this.#material.color.setColorByHEX(snapped ? MARKER_COLOR_SNAPPED : MARKER_COLOR_DEFAULT);
    }

    if (!this.#attached) {
      this.#scene.addChild(this.#mesh);
      this.#attached = true;
    }
  }

  hide(): void {
    if (this.#attached && this.#mesh) {
      this.#scene.removeChild(this.#mesh);
      this.#attached = false;
    }
  }

  dispose(): void {
    this.hide();
    if (this.#vertexBuffer) {
      this.#vertexBuffer.destroy();
      this.#vertexBuffer = null;
    }
    if (this.#material) {
      this.#material.destroy();
      this.#material = null;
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
      'DropPlacementMarkerStruct'
    );
    const data = buildReticleVertexData();
    this.#vertexBuffer = new RedGPU.Resource.VertexBuffer(this.#ctx, data, struct);
    const geometry = new RedGPU.Geometry(this.#ctx, this.#vertexBuffer);
    this.#material = new EditorDebuggerColorMaterial(this.#ctx, MARKER_COLOR_DEFAULT);

    const mesh = markEditorInternal(new RedGPU.Display.Mesh(this.#ctx, geometry, this.#material));
    mesh.name = 'EditorDropPlacementMarker';
    mesh.primitiveState.topology = 'line-list';
    mesh.primitiveState.cullMode = 'none';
    mesh.depthStencilState.depthCompare = 'always';
    mesh.depthStencilState.depthWriteEnabled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.ignoreFrustumCulling = true;
    this.#mesh = mesh;
  }
}
