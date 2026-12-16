import * as RedGPU from 'redgpu';
import { EDITOR_EVENT, type EditorEventBus } from '../../core/EditorEventBus';
import { isEditorInternal } from '../../core/EditorInternalTag';
import type { EditorObjectIdMap } from '../../core/EditorObjectIdMap';
import type { EditorState } from '../../core/EditorState';
import type { EditorNodeMetadata } from '../../core/PrimitiveTypes';
import type { SceneNodeMeta } from '../../core/SceneNodeMeta';
import type { TransformGizmo } from '../gizmo/TransformGizmo';
import type { ViewportCameraManager } from '../camera/ViewportCameraManager';
import type { ViewportMarqueeController } from './ViewportMarqueeController';
import { asGltfSubnodeCandidate, getGpuUncapturedErrorMessage } from '../redgpuInternalTypes';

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
  is2DInteracting?: () => boolean;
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
    let bestDist = Infinity;
    if (candidates.length > 0) {
      const hits = this.#raycaster.intersectObjects(candidates, false);
      if (hits.length > 0 && hits[0].object) {
        hitId = this.#deps.idMap.getId(hits[0].object);
        bestDist = hits[0].distance;
      }

      // Billboard / pixel-size sprites rotate in the vertex shader, so CPU Plane raycast
      // can miss from oblique angles. Check ray-vs-bounding-sphere for those sprites.
      const ox = this.#pickRayOrigin[0];
      const oy = this.#pickRayOrigin[1];
      const oz = this.#pickRayOrigin[2];
      const dx = this.#pickRayDir[0];
      const dy = this.#pickRayDir[1];
      const dz = this.#pickRayDir[2];
      for (let i = 0; i < candidates.length; i += 1) {
        const candidate = candidates[i] as RedGPU.Display.Mesh & {
          useBillboard?: boolean;
          usePixelSize?: boolean;
          renderRatioX?: number;
          renderRatioY?: number;
          isParticleEmitter?: boolean;
        };
        const isParticle = candidate.isParticleEmitter === true;
        if (!isParticle && candidate.useBillboard !== true && candidate.usePixelSize !== true) {
          continue;
        }
        const m = candidate.modelMatrix;
        const cx = m && m.length >= 16 ? m[12] : candidate.x;
        const cy = m && m.length >= 16 ? m[13] : candidate.y;
        const cz = m && m.length >= 16 ? m[14] : candidate.z;
        const sx = m && m.length >= 16 ? Math.hypot(m[0], m[1], m[2]) : Math.abs(candidate.scaleX);
        const sy = m && m.length >= 16 ? Math.hypot(m[4], m[5], m[6]) : Math.abs(candidate.scaleY);
        const rw = (candidate.renderRatioX ?? 1) * (sx > 1e-4 ? sx : 1);
        const rh = (candidate.renderRatioY ?? 1) * (sy > 1e-4 ? sy : 1);
        const radius = isParticle ? 0.55 : Math.max(0.25, 0.55 * Math.max(rw, rh));

        const lx = cx - ox;
        const ly = cy - oy;
        const lz = cz - oz;
        const tca = lx * dx + ly * dy + lz * dz;
        if (tca < 0) continue;
        const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
        const r2 = radius * radius;
        if (d2 > r2) continue;
        const t = Math.max(0, tca - Math.sqrt(r2 - d2));
        if (t < bestDist) {
          const cid = this.#deps.idMap.getId(candidate);
          if (cid) {
            bestDist = t;
            hitId = cid;
          }
        }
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
        const msg = getGpuUncapturedErrorMessage(event) || 'Unknown WebGPU uncaptured error';
        console.error(`[WebGPU] ${msg}`);
      },
      { signal: canvasEvents.signal }
    );
    void redGPUContext.gpuDevice?.lost?.then((info) => {
      if (canvasEvents.signal.aborted) return;
      console.error(
        `[WebGPU] WebGPU device lost (${info.reason}): ${info.message || 'no details'}`
      );
    });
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
        if (gizmo.wasRecentlyDragging() || this.#deps.is2DInteracting?.() || dist >= 4) return;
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
              if (
                !this.#meshClickedSincePointerDown &&
                !gizmo.wasRecentlyDragging() &&
                !this.#deps.is2DInteracting?.()
              ) {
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
      if (
        this.#deps.getTransformGizmo()?.wasRecentlyDragging() ||
        this.#deps.is2DInteracting?.() ||
        this.#lastPointerDragDist >= 4
      ) {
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
