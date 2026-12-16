import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT, EditorEventBus } from '../../core/EditorEventBus';

export const OUTLINE_VERTEX_STRIDE = 8; // pos(3) + normal(3) + uv(2)
export const OUTLINE_VERTEX_COUNT = 8; // 4 line-list edges

export interface SpriteOutlineSlot {
  mesh: RedGPU.Display.Sprite3D;
  vertexBuffer: RedGPU.Resource.VertexBuffer;
  vertexData: Float32Array;
  lastAspect: number;
  attached: boolean;
}

export interface SpriteOutlineHost {
  scene: {
    addChild: (child: RedGPU.Display.Mesh) => void;
    removeChild: (child: RedGPU.Display.Mesh) => void;
  };
  createSlot: () => SpriteOutlineSlot;
  disposeFactory?: () => void;
}

export interface SpriteTargetLike extends RedGPU.Display.Mesh {
  useBillboard: boolean;
  usePixelSize: boolean;
  worldSize: number;
  pixelSize: number;
  renderRatioX: number;
  renderRatioY: number;
}

function writeOutlineVertex(out: Float32Array, idx: number, x: number, y: number): void {
  const base = idx * OUTLINE_VERTEX_STRIDE;
  out[base] = x;
  out[base + 1] = y;
  out[base + 2] = 0;
  out[base + 3] = 0;
  out[base + 4] = 0;
  out[base + 5] = 1;
  out[base + 6] = 0;
  out[base + 7] = 0;
}

export function writeQuadBorderVertices(out: Float32Array, aspect: number): void {
  const halfExtent = 0.5;
  const hx = halfExtent * (Number.isFinite(aspect) && aspect > 1e-4 ? aspect : 1);
  const hy = halfExtent;
  // 4 edges (8 vertices): Top, Right, Bottom, Left
  writeOutlineVertex(out, 0, -hx, hy);
  writeOutlineVertex(out, 1, hx, hy);
  writeOutlineVertex(out, 2, hx, hy);
  writeOutlineVertex(out, 3, hx, -hy);
  writeOutlineVertex(out, 4, hx, -hy);
  writeOutlineVertex(out, 5, -hx, -hy);
  writeOutlineVertex(out, 6, -hx, -hy);
  writeOutlineVertex(out, 7, -hx, hy);
}

export function syncSpriteOutlineSlot(
  slot: SpriteOutlineSlot,
  target: SpriteTargetLike,
  rootScene: unknown
): void {
  const isRootChild = (target as { parent?: unknown }).parent === rootScene;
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

  const outline = slot.mesh;
  outline.x = px;
  outline.y = py;
  outline.z = pz;
  outline.scaleX = sx;
  outline.scaleY = sy;
  outline.scaleZ = sz;
  if (!target.useBillboard) {
    outline.rotationX = target.rotationX;
    outline.rotationY = target.rotationY;
    outline.rotationZ = target.rotationZ;
  } else {
    outline.rotationX = 0;
    outline.rotationY = 0;
    outline.rotationZ = 0;
  }

  if (outline.useBillboard !== target.useBillboard) {
    outline.useBillboard = target.useBillboard;
  }
  if (outline.usePixelSize !== target.usePixelSize) {
    outline.usePixelSize = target.usePixelSize;
  }
  if (outline.worldSize !== target.worldSize) {
    outline.worldSize = target.worldSize;
  }
  if (outline.pixelSize !== target.pixelSize) {
    outline.pixelSize = target.pixelSize;
  }

  const ratioY = target.renderRatioY;
  const aspect = ratioY > 1e-6 ? target.renderRatioX / ratioY : 1;
  if (Math.abs(aspect - slot.lastAspect) > 1e-4) {
    writeQuadBorderVertices(slot.vertexData, aspect);
    slot.vertexBuffer.updateAllData(slot.vertexData);
    slot.lastAspect = aspect;
  }
}

export class SelectionHighlighter {
  #eventBus: EditorEventBus;
  #getSelectedMeshes: () => RedGPU.Display.Mesh[];
  #host: SpriteOutlineHost | null;
  #activeMeshes: Set<RedGPU.Display.Mesh> = new Set();
  #spriteTargets: SpriteTargetLike[] = [];
  #spriteOutlines: SpriteOutlineSlot[] = [];
  #unsubscribeSelection: (() => void) | null = null;
  #unsubscribeProperty: (() => void) | null = null;

  constructor(
    eventBus: EditorEventBus,
    getSelectedMeshes: () => RedGPU.Display.Mesh[],
    host?: SpriteOutlineHost
  ) {
    this.#eventBus = eventBus;
    this.#getSelectedMeshes = getSelectedMeshes;
    this.#host = host ?? null;
    this.#unsubscribeSelection = this.#eventBus.on(EDITOR_EVENT.SELECTION_CHANGED, () => {
      this.sync();
    });
    this.#unsubscribeProperty = this.#eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => {
      if (
        payload.property === 'sprite' ||
        payload.property === 'spriteSheet' ||
        payload.property === 'textField'
      ) {
        this.sync();
      }
    });
    this.sync();
  }

  sync(): void {
    const nextSelected = new Set(this.#getSelectedMeshes());
    this.#spriteTargets.length = 0;

    for (const prevMesh of this.#activeMeshes) {
      if (!nextSelected.has(prevMesh) && 'enableDebugger' in prevMesh) {
        prevMesh.enableDebugger = false;
      }
    }

    for (const nextMesh of nextSelected) {
      if (!('enableDebugger' in nextMesh)) continue;

      if ((nextMesh as { isParticleEmitter?: boolean }).isParticleEmitter === true) {
        nextMesh.enableDebugger = false;
      } else if (this.#isShaderTransformedSprite(nextMesh)) {
        nextMesh.enableDebugger = false;
        this.#spriteTargets.push(nextMesh as SpriteTargetLike);
      } else if (nextMesh.geometry) {
        nextMesh.enableDebugger = true;
        if (nextMesh.drawDebugger) {
          nextMesh.drawDebugger.debugMode = 'OBB';
        }
      } else if (this.#hasDescendantGeometry(nextMesh)) {
        nextMesh.enableDebugger = true;
        if (nextMesh.drawDebugger) {
          nextMesh.drawDebugger.debugMode = 'COMBINED_AABB';
        }
      } else {
        nextMesh.enableDebugger = false;
      }
    }

    this.#activeMeshes = nextSelected;
    this.#syncSpriteOutlineAttachments();
    this.update();
  }

  update(): void {
    const count = this.#spriteTargets.length;
    if (count === 0 || !this.#host) return;

    for (let i = 0; i < count; i += 1) {
      const target = this.#spriteTargets[i];
      const slot = this.#spriteOutlines[i];
      if (!slot || !slot.attached) continue;
      syncSpriteOutlineSlot(slot, target, this.#host.scene);
    }
  }

  #syncSpriteOutlineAttachments(): void {
    if (!this.#host) return;
    const needed = this.#spriteTargets.length;
    while (this.#spriteOutlines.length < needed) {
      this.#spriteOutlines.push(this.#host.createSlot());
    }
    const scene = this.#host.scene;
    for (let i = 0; i < this.#spriteOutlines.length; i += 1) {
      const slot = this.#spriteOutlines[i];
      const shouldAttach = i < needed;
      if (shouldAttach && !slot.attached) {
        scene.addChild(slot.mesh);
        slot.attached = true;
      } else if (!shouldAttach && slot.attached) {
        scene.removeChild(slot.mesh);
        slot.attached = false;
      }
    }
  }

  #isShaderTransformedSprite(mesh: object): boolean {
    const candidate = mesh as { useBillboard?: unknown; usePixelSize?: unknown };
    return candidate.useBillboard === true || candidate.usePixelSize === true;
  }

  #hasDescendantGeometry(node: RedGPU.Display.Mesh): boolean {
    const children = (node as { children?: unknown[] }).children;
    if (!Array.isArray(children)) return false;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i] as { geometry?: unknown; children?: unknown[] } | null;
      if (!child || typeof child !== 'object') continue;
      if (child.geometry) return true;
      if (this.#hasDescendantGeometry(child as RedGPU.Display.Mesh)) return true;
    }
    return false;
  }

  dispose(): void {
    if (this.#unsubscribeSelection) {
      this.#unsubscribeSelection();
      this.#unsubscribeSelection = null;
    }
    if (this.#unsubscribeProperty) {
      this.#unsubscribeProperty();
      this.#unsubscribeProperty = null;
    }
    for (const mesh of this.#activeMeshes) {
      if ('enableDebugger' in mesh) {
        mesh.enableDebugger = false;
      }
    }
    this.#activeMeshes.clear();
    this.#spriteTargets.length = 0;

    if (this.#host) {
      for (let i = 0; i < this.#spriteOutlines.length; i += 1) {
        const slot = this.#spriteOutlines[i];
        if (slot.attached) {
          this.#host.scene.removeChild(slot.mesh);
          slot.attached = false;
        }
        slot.vertexBuffer.destroy();
      }
      this.#host.disposeFactory?.();
    }
    this.#spriteOutlines.length = 0;
  }
}
