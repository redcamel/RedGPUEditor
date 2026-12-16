import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../../core/EditorInternalTag';
import { EditorDebuggerColorMaterial } from '../gizmo/EditorDebuggerColorMaterial';
import {
  syncSpriteOutlineSlot,
  type SpriteOutlineSlot,
  type SpriteTargetLike,
} from './SelectionHighlighter';
import { SpriteSelectionOutlineFactory } from './SpriteSelectionOutlineFactory';

const HOVER_COLOR_HEX = '#38bdf8';
const BOX_VERTEX_STRIDE = 8; // pos(3) + normal(3) + uv(2)
const BOX_VERTEX_COUNT = 24; // 12 edges

interface AabbBoxSlot {
  mesh: RedGPU.Display.Mesh;
  vertexBuffer: RedGPU.Resource.VertexBuffer;
  vertexData: Float32Array;
  attached: boolean;
}

function writeBoxVertex(
  out: Float32Array,
  idx: number,
  x: number,
  y: number,
  z: number
): void {
  const base = idx * BOX_VERTEX_STRIDE;
  out[base] = x;
  out[base + 1] = y;
  out[base + 2] = z;
  out[base + 3] = 0;
  out[base + 4] = 1;
  out[base + 5] = 0;
  out[base + 6] = 0;
  out[base + 7] = 0;
}

function writeAabbEdges(
  out: Float32Array,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
): void {
  // Bottom rectangle (4 edges)
  writeBoxVertex(out, 0, minX, minY, minZ);
  writeBoxVertex(out, 1, maxX, minY, minZ);
  writeBoxVertex(out, 2, maxX, minY, minZ);
  writeBoxVertex(out, 3, maxX, minY, maxZ);
  writeBoxVertex(out, 4, maxX, minY, maxZ);
  writeBoxVertex(out, 5, minX, minY, maxZ);
  writeBoxVertex(out, 6, minX, minY, maxZ);
  writeBoxVertex(out, 7, minX, minY, minZ);
  // Top rectangle (4 edges)
  writeBoxVertex(out, 8, minX, maxY, minZ);
  writeBoxVertex(out, 9, maxX, maxY, minZ);
  writeBoxVertex(out, 10, maxX, maxY, minZ);
  writeBoxVertex(out, 11, maxX, maxY, maxZ);
  writeBoxVertex(out, 12, maxX, maxY, maxZ);
  writeBoxVertex(out, 13, minX, maxY, maxZ);
  writeBoxVertex(out, 14, minX, maxY, maxZ);
  writeBoxVertex(out, 15, minX, maxY, minZ);
  // Vertical pillars (4 edges)
  writeBoxVertex(out, 16, minX, minY, minZ);
  writeBoxVertex(out, 17, minX, maxY, minZ);
  writeBoxVertex(out, 18, maxX, minY, minZ);
  writeBoxVertex(out, 19, maxX, maxY, minZ);
  writeBoxVertex(out, 20, maxX, minY, maxZ);
  writeBoxVertex(out, 21, maxX, maxY, maxZ);
  writeBoxVertex(out, 22, minX, minY, maxZ);
  writeBoxVertex(out, 23, minX, maxY, maxZ);
}

export class DropTargetHighlighter {
  #ctx: RedGPU.Context.RedGPUContext;
  #scene: RedGPU.Display.Scene;
  #boxMaterial: EditorDebuggerColorMaterial | null = null;
  #boxStruct: RedGPU.Resource.VertexInterleavedStruct | null = null;
  #boxSlots: AabbBoxSlot[] = [];
  #boxTargets: RedGPU.Display.Mesh[] = [];
  #spriteFactory: SpriteSelectionOutlineFactory;
  #spriteSlots: SpriteOutlineSlot[] = [];
  #spriteTargets: SpriteTargetLike[] = [];

  constructor(ctx: RedGPU.Context.RedGPUContext, scene: RedGPU.Display.Scene) {
    this.#ctx = ctx;
    this.#scene = scene;
    this.#spriteFactory = new SpriteSelectionOutlineFactory(ctx, HOVER_COLOR_HEX);
  }

  setTargets(meshes: RedGPU.Display.Mesh[]): void {
    this.#boxTargets.length = 0;
    this.#spriteTargets.length = 0;

    for (let i = 0; i < meshes.length; i += 1) {
      const mesh = meshes[i];
      if (this.#isBillboardLike(mesh)) {
        this.#spriteTargets.push(mesh as SpriteTargetLike);
      } else {
        this.#boxTargets.push(mesh);
      }
    }

    this.#syncAttachments();
    this.update();
  }

  clear(): void {
    if (this.#boxTargets.length === 0 && this.#spriteTargets.length === 0) return;
    this.#boxTargets.length = 0;
    this.#spriteTargets.length = 0;
    this.#syncAttachments();
  }

  update(): void {
    const boxCount = this.#boxTargets.length;
    for (let i = 0; i < boxCount; i += 1) {
      const target = this.#boxTargets[i];
      const slot = this.#boxSlots[i];
      if (!slot || !slot.attached) continue;
      const aabb = target.geometry ? target.boundingAABB : target.combinedBoundingAABB;
      if (!aabb) continue;
      const pad = 0.012;
      writeAabbEdges(
        slot.vertexData,
        aabb.minX - pad,
        aabb.minY - pad,
        aabb.minZ - pad,
        aabb.maxX + pad,
        aabb.maxY + pad,
        aabb.maxZ + pad
      );
      slot.vertexBuffer.updateAllData(slot.vertexData);
    }

    const spriteCount = this.#spriteTargets.length;
    for (let i = 0; i < spriteCount; i += 1) {
      const target = this.#spriteTargets[i];
      const slot = this.#spriteSlots[i];
      if (!slot || !slot.attached) continue;
      syncSpriteOutlineSlot(slot, target, this.#scene);
    }
  }

  dispose(): void {
    this.clear();
    for (let i = 0; i < this.#boxSlots.length; i += 1) {
      this.#boxSlots[i].vertexBuffer.destroy();
    }
    this.#boxSlots.length = 0;
    if (this.#boxMaterial) {
      this.#boxMaterial.destroy();
      this.#boxMaterial = null;
    }
    this.#boxStruct = null;

    for (let i = 0; i < this.#spriteSlots.length; i += 1) {
      this.#spriteSlots[i].vertexBuffer.destroy();
    }
    this.#spriteSlots.length = 0;
    this.#spriteFactory.dispose();
  }

  #syncAttachments(): void {
    const neededBoxes = this.#boxTargets.length;
    while (this.#boxSlots.length < neededBoxes) {
      this.#boxSlots.push(this.#createBoxSlot());
    }
    for (let i = 0; i < this.#boxSlots.length; i += 1) {
      const slot = this.#boxSlots[i];
      const shouldAttach = i < neededBoxes;
      if (shouldAttach && !slot.attached) {
        this.#scene.addChild(slot.mesh);
        slot.attached = true;
      } else if (!shouldAttach && slot.attached) {
        this.#scene.removeChild(slot.mesh);
        slot.attached = false;
      }
    }

    const neededSprites = this.#spriteTargets.length;
    while (this.#spriteSlots.length < neededSprites) {
      this.#spriteSlots.push(this.#spriteFactory.createSlot());
    }
    for (let i = 0; i < this.#spriteSlots.length; i += 1) {
      const slot = this.#spriteSlots[i];
      const shouldAttach = i < neededSprites;
      if (shouldAttach && !slot.attached) {
        this.#scene.addChild(slot.mesh);
        slot.attached = true;
      } else if (!shouldAttach && slot.attached) {
        this.#scene.removeChild(slot.mesh);
        slot.attached = false;
      }
    }
  }

  #createBoxSlot(): AabbBoxSlot {
    if (!this.#boxMaterial) {
      this.#boxMaterial = new EditorDebuggerColorMaterial(this.#ctx, HOVER_COLOR_HEX);
    }
    if (!this.#boxStruct) {
      this.#boxStruct = new RedGPU.Resource.VertexInterleavedStruct(
        {
          position: RedGPU.Resource.VertexInterleaveType.float32x3,
          normal: RedGPU.Resource.VertexInterleaveType.float32x3,
          uv: RedGPU.Resource.VertexInterleaveType.float32x2,
        },
        'DropTargetAabbStruct'
      );
    }
    const vertexData = new Float32Array(BOX_VERTEX_COUNT * BOX_VERTEX_STRIDE);
    writeAabbEdges(vertexData, -0.5, -0.5, -0.5, 0.5, 0.5, 0.5);
    const vertexBuffer = new RedGPU.Resource.VertexBuffer(this.#ctx, vertexData, this.#boxStruct);
    const geometry = new RedGPU.Geometry(this.#ctx, vertexBuffer);
    const mesh = markEditorInternal(
      new RedGPU.Display.Mesh(this.#ctx, geometry, this.#boxMaterial)
    );
    mesh.name = 'EditorDropHoverOutline';
    mesh.primitiveState.topology = 'line-list';
    mesh.primitiveState.cullMode = 'none';
    mesh.depthStencilState.depthCompare = 'always';
    mesh.depthStencilState.depthWriteEnabled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.ignoreFrustumCulling = true;

    return {
      mesh,
      vertexBuffer,
      vertexData,
      attached: false,
    };
  }

  #isBillboardLike(mesh: object): boolean {
    const candidate = mesh as { useBillboard?: unknown };
    return typeof candidate.useBillboard === 'boolean';
  }
}
