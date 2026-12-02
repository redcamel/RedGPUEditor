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
      if ('enableDebugger' in nextMesh) {
        nextMesh.enableDebugger = true;
        if (nextMesh.drawDebugger) {
          nextMesh.drawDebugger.debugMode = 'OBB';
        }
      }
    }

    this.#activeMeshes = nextSelected;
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
