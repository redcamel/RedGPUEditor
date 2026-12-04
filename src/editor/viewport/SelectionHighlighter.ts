import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT, EditorEventBus } from '../core/EditorEventBus';

export class SelectionHighlighter {
  #eventBus: EditorEventBus;
  #getSelectedMeshes: () => RedGPU.Display.Mesh[];
  #activeMeshes: Set<RedGPU.Display.Mesh> = new Set();
  #unsubscribe: (() => void) | null = null;

  constructor(
    eventBus: EditorEventBus,
    getSelectedMeshes: () => RedGPU.Display.Mesh[]
  ) {
    this.#eventBus = eventBus;
    this.#getSelectedMeshes = getSelectedMeshes;
    this.#unsubscribe = this.#eventBus.on(EDITOR_EVENT.SELECTION_CHANGED, () => {
      this.sync();
    });
    this.sync();
  }

  sync(): void {
    const nextSelected = new Set(this.#getSelectedMeshes());

    for (const prevMesh of this.#activeMeshes) {
      if (!nextSelected.has(prevMesh) && 'enableDebugger' in prevMesh) {
        prevMesh.enableDebugger = false;
      }
    }

    for (const nextMesh of nextSelected) {
      if (!('enableDebugger' in nextMesh)) continue;

      if (nextMesh.geometry) {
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
    if (this.#unsubscribe) {
      this.#unsubscribe();
      this.#unsubscribe = null;
    }
    for (const mesh of this.#activeMeshes) {
      if ('enableDebugger' in mesh) {
        mesh.enableDebugger = false;
      }
    }
    this.#activeMeshes.clear();
  }
}
