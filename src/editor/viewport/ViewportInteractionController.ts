import * as RedGPU from 'redgpu';
import { EDITOR_EVENT, type EditorEventBus } from '../core/EditorEventBus';
import { isEditorInternal } from '../core/EditorInternalTag';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import type { EditorState } from '../core/EditorState';
import type { EditorNodeMetadata } from '../core/PrimitiveTypes';
import { CONSOLE_LEVEL } from '../core/RenderDiagnosticsTypes';
import type { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { ConsoleLogStore } from '../diagnostics/ConsoleLogStore';
import type { TransformGizmo } from './gizmo/TransformGizmo';
import type { ViewportCameraManager } from './ViewportCameraManager';
import type { ViewportMarqueeController } from './ViewportMarqueeController';
import { asGltfSubnodeCandidate } from './redgpuInternalTypes';

export interface ViewportInteractionControllerDeps {
  eventBus: EditorEventBus;
  state: EditorState;
  idMap: EditorObjectIdMap;
  nodeMeta: SceneNodeMeta;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  cameraManager: ViewportCameraManager;
  getScene: () => RedGPU.Display.Scene | null;
  getTransformGizmo: () => TransformGizmo | null;
  getMarquee: () => ViewportMarqueeController;
  getConsoleStore: () => ConsoleLogStore | null;
}

export class ViewportInteractionController {
  #deps: ViewportInteractionControllerDeps;
  #canvasAbortController: AbortController | null = null;
  #lastPointerDownModifiers: { ctrlOrMeta: boolean; shift: boolean; alt: boolean } = {
    ctrlOrMeta: false,
    shift: false,
    alt: false,
  };
  #pointerDownPos: { x: number; y: number } = { x: 0, y: 0 };
  #lastPointerDragDist: number = 0;
  #meshClickedSincePointerDown: boolean = false;
  #pointerDownSeq: number = 0;
  #lastPickedId: string | null = null;
  #lastPickedAtMs: number = 0;
  #selectedIdsAtPointerDown: Set<string> = new Set();
  #gizmoDragFeedbackListeners: Set<
    (active: boolean, clientX: number, clientY: number, label: string) => void
  > = new Set();

  #pickRayOrigin: Float32Array = new Float32Array(3);
  #pickRayDir: Float32Array = new Float32Array(3);
  #pickStack: RedGPU.Display.Mesh[] = [];
  #pickCandidates: RedGPU.Display.Mesh[] = [];
  #raycaster: RedGPU.Picking.Raycaster3D = new RedGPU.Picking.Raycaster3D();

  constructor(deps: ViewportInteractionControllerDeps) {
    this.#deps = deps;
  }

  get lastPointerDownModifiers(): { ctrlOrMeta: boolean; shift: boolean; alt: boolean } {
    return this.#lastPointerDownModifiers;
  }

  isAltPointerDown(): boolean {
    return this.#lastPointerDownModifiers.alt;
  }

  onGizmoDragFeedback(
    listener: (active: boolean, clientX: number, clientY: number, label: string) => void
  ): () => void {
    this.#gizmoDragFeedbackListeners.add(listener);
    return () => {
      this.#gizmoDragFeedbackListeners.delete(listener);
    };
  }

  emitGizmoDragFeedback(active: boolean, clientX: number, clientY: number, label: string): void {
    for (const listener of this.#gizmoDragFeedbackListeners) {
      listener(active, clientX, clientY, label);
    }
  }

  abortCanvasEvents(): void {
    if (this.#canvasAbortController) {
      this.#canvasAbortController.abort();
      this.#canvasAbortController = null;
    }
  }

  pickNodeAtScreenPoint(clientX: number, clientY: number): string | null {
    const scene = this.#deps.getScene();
    if (!scene) return null;
    if (
      !this.#deps.cameraManager.computeWorldRay(
        clientX,
        clientY,
        this.#pickRayOrigin,
        this.#pickRayDir
      )
    ) {
      return null;
    }

    const ray = this.#raycaster.ray;
    ray.origin[0] = this.#pickRayOrigin[0];
    ray.origin[1] = this.#pickRayOrigin[1];
    ray.origin[2] = this.#pickRayOrigin[2];
    ray.direction[0] = this.#pickRayDir[0];
    ray.direction[1] = this.#pickRayDir[1];
    ray.direction[2] = this.#pickRayDir[2];

    const stack = this.#pickStack;
    const candidates = this.#pickCandidates;
    stack.length = 0;
    candidates.length = 0;

    const rootChildren = scene.children;
    for (let i = rootChildren.length - 1; i >= 0; i -= 1) {
      stack.push(rootChildren[i] as RedGPU.Display.Mesh);
    }

    while (stack.length > 0) {
      const node = stack.pop();
      if (!node || isEditorInternal(node) || !this.#deps.nodeMeta.isVisible(node)) {
        continue;
      }

      if (Boolean(asGltfSubnodeCandidate(node).geometry)) {
        candidates.push(node);
      }

      const children = node.children;
      if (Array.isArray(children) && children.length > 0) {
        for (let i = children.length - 1; i >= 0; i -= 1) {
          stack.push(children[i] as RedGPU.Display.Mesh);
        }
      }
    }

    let hitId: string | null = null;
    if (candidates.length > 0) {
      const hits = this.#raycaster.intersectObjects(candidates, false);
      if (hits.length > 0 && hits[0].object) {
        hitId = this.#deps.idMap.getId(hits[0].object);
      }
    }

    stack.length = 0;
    candidates.length = 0;
    return hitId;
  }

  isGltfRootOrSubnodeSelected(rootId: string): boolean {
    const selectedIds = this.#deps.state.selectedIds;
    for (let i = 0; i < selectedIds.length; i += 1) {
      if (this.#isIdMatchingGltfRoot(selectedIds[i], rootId)) return true;
    }
    for (const prevSelectedId of this.#selectedIdsAtPointerDown) {
      if (this.#isIdMatchingGltfRoot(prevSelectedId, rootId)) return true;
    }
    return false;
  }

  bindCanvasSelectionEvents(
    canvas: HTMLCanvasElement,
    redGPUContext: RedGPU.Context.RedGPUContext,
    gizmo: TransformGizmo
  ): void {
    const canvasEvents = new AbortController();
    this.#canvasAbortController = canvasEvents;
    redGPUContext.gpuDevice?.addEventListener?.(
      'uncapturederror',
      (event) => {
        const errEvent = event as unknown as { error?: { message?: string } };
        const msg = errEvent.error?.message || 'Unknown WebGPU uncaptured error';
        this.#deps.getConsoleStore()?.push(CONSOLE_LEVEL.ERROR, 'WebGPU', msg);
      },
      { signal: canvasEvents.signal }
    );
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        this.#pointerDownSeq += 1;
        this.#selectedIdsAtPointerDown.clear();
        const currentSelected = this.#deps.state.selectedIds;
        for (let i = 0; i < currentSelected.length; i += 1) {
          this.#selectedIdsAtPointerDown.add(currentSelected[i]);
        }
        this.#lastPointerDownModifiers.ctrlOrMeta = event.ctrlKey || event.metaKey;
        this.#lastPointerDownModifiers.shift = event.shiftKey;
        this.#lastPointerDownModifiers.alt = event.altKey;
        this.#pointerDownPos.x = event.clientX;
        this.#pointerDownPos.y = event.clientY;
        this.#lastPointerDragDist = 0;
        this.#meshClickedSincePointerDown = false;
      },
      { capture: true, signal: canvasEvents.signal }
    );
    canvas.addEventListener(
      'pointerup',
      (event) => {
        if (event.button !== 0) return;
        const dist = Math.hypot(
          event.clientX - this.#pointerDownPos.x,
          event.clientY - this.#pointerDownPos.y
        );
        this.#lastPointerDragDist = dist;
        if (!this.#deps.cameraManager.isPointInMainView(event.clientX, event.clientY)) return;
        if (gizmo.wasRecentlyDragging() || dist >= 4) return;
        if (
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey ||
          this.#lastPointerDownModifiers.ctrlOrMeta ||
          this.#lastPointerDownModifiers.shift ||
          this.#lastPointerDownModifiers.alt
        ) {
          return;
        }
        const seq = this.#pointerDownSeq;
        const waitGpu = () =>
          redGPUContext.gpuDevice?.queue?.onSubmittedWorkDone?.().catch(() => {}) ??
          Promise.resolve();
        requestAnimationFrame(() => {
          if (canvasEvents.signal.aborted || seq !== this.#pointerDownSeq) return;
          void waitGpu().then(() => {
            requestAnimationFrame(() => {
              if (canvasEvents.signal.aborted || seq !== this.#pointerDownSeq) return;
              if (!this.#meshClickedSincePointerDown && !gizmo.wasRecentlyDragging()) {
                this.#deps.state.clearSelection();
              }
            });
          });
        });
      },
      { capture: true, signal: canvasEvents.signal }
    );
    // Marquee Box Selection (bubble phase so TransformGizmo capture takes priority)
    this.#deps.getMarquee().bindEvents(canvas, canvasEvents.signal);
  }

  bindPickingHandler(
    node: RedGPU.Display.Mesh,
    lockTarget: object,
    resolveSelectId: () => string
  ): void {
    node.addListener?.(RedGPU.Picking.PICKING_EVENT_TYPE.CLICK, () => {
      if (isEditorInternal(lockTarget) || this.#deps.nodeMeta.isLocked(lockTarget)) return;
      if (this.#deps.getTransformGizmo()?.wasRecentlyDragging() || this.#lastPointerDragDist >= 4) {
        return;
      }
      this.#meshClickedSincePointerDown = true;
      const selectId = resolveSelectId();
      if (this.#lastPointerDownModifiers.ctrlOrMeta || this.#lastPointerDownModifiers.shift) {
        this.#lastPickedId = null;
        this.#lastPickedAtMs = 0;
        this.#deps.state.toggleSelection(selectId);
      } else {
        const now = performance.now();
        const isDoublePick =
          this.#lastPickedId === selectId && now - this.#lastPickedAtMs <= 350;
        this.#deps.state.setSelection([selectId]);
        if (isDoublePick) {
          this.#lastPickedId = null;
          this.#lastPickedAtMs = 0;
          this.#deps.eventBus.emit(EDITOR_EVENT.PANEL_FOCUS_REQUESTED, { panelId: 'inspector' });
        } else {
          this.#lastPickedId = selectId;
          this.#lastPickedAtMs = now;
        }
      }
    });
  }

  #isIdMatchingGltfRoot(selectedId: string, rootId: string): boolean {
    if (selectedId === rootId) return true;
    const selectedObj = this.#deps.idMap.getObject(selectedId);
    if (selectedObj) {
      const meta = this.#deps.nodeMetaMap.get(selectedObj);
      if (meta?.gltfRootId === rootId) return true;
    }
    return false;
  }
}
