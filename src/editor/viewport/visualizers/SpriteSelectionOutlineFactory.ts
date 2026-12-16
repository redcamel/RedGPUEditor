import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../../core/EditorInternalTag';
import { EditorDebuggerColorMaterial } from '../gizmo/EditorDebuggerColorMaterial';
import {
  OUTLINE_VERTEX_COUNT,
  OUTLINE_VERTEX_STRIDE,
  writeQuadBorderVertices,
  type SpriteOutlineSlot,
} from './SelectionHighlighter';

const DEFAULT_OUTLINE_COLOR_HEX = '#ff0000';

export class SpriteSelectionOutlineFactory {
  #ctx: RedGPU.Context.RedGPUContext;
  #colorHex: string;
  #material: EditorDebuggerColorMaterial | null = null;
  #struct: RedGPU.Resource.VertexInterleavedStruct | null = null;

  constructor(ctx: RedGPU.Context.RedGPUContext, colorHex: string = DEFAULT_OUTLINE_COLOR_HEX) {
    this.#ctx = ctx;
    this.#colorHex = colorHex;
  }

  createSlot(): SpriteOutlineSlot {
    if (!this.#material) {
      this.#material = new EditorDebuggerColorMaterial(this.#ctx, this.#colorHex);
    }
    if (!this.#struct) {
      this.#struct = new RedGPU.Resource.VertexInterleavedStruct(
        {
          position: RedGPU.Resource.VertexInterleaveType.float32x3,
          normal: RedGPU.Resource.VertexInterleaveType.float32x3,
          uv: RedGPU.Resource.VertexInterleaveType.float32x2,
        },
        'SpriteSelectionOutlineStruct'
      );
    }

    const vertexData = new Float32Array(OUTLINE_VERTEX_COUNT * OUTLINE_VERTEX_STRIDE);
    writeQuadBorderVertices(vertexData, 1);
    const vertexBuffer = new RedGPU.Resource.VertexBuffer(
      this.#ctx,
      vertexData,
      this.#struct
    );
    const geometry = new RedGPU.Geometry(this.#ctx, vertexBuffer);
    const mesh = markEditorInternal(
      new RedGPU.Display.Sprite3D(this.#ctx, this.#material, geometry)
    );
    mesh.name = 'EditorSpriteSelectionOutline';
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
      lastAspect: 1,
      attached: false,
    };
  }

  dispose(): void {
    if (this.#material) {
      this.#material.destroy();
      this.#material = null;
    }
    this.#struct = null;
  }
}
