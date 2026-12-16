import type * as RedGPU from 'redgpu';
import type { EditorObjectIdMap } from '../../core/EditorObjectIdMap';
import type { EditorState } from '../../core/EditorState';
import { NODE_KIND, type EditorNodeMetadata } from '../../core/PrimitiveTypes';
import type { SceneNodeMeta } from '../../core/SceneNodeMeta';
import { resolveViewProjectionViewMatrix } from '../gizmo/GizmoMath';
import type { ViewportViewRegion } from '../camera/ViewportCameraManager';
import {
  MARQUEE_MODE,
  computeMarqueeSelection,
  doesScreenRectIntersect,
  projectWorldAabbToScreenRect,
  resolveNodeWorldBounds,
  type MarqueeMode,
  type MarqueeRectSnapshot,
} from './ViewportMarqueeSelector';

export interface ViewportMarqueeControllerDeps {
  state: EditorState;
  idMap: EditorObjectIdMap;
  nodeMeta: SceneNodeMeta;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  getCanvas: () => HTMLCanvasElement | null;
  getScene: () => RedGPU.Display.Scene | null;
  getUserSceneChildren: (container?: { children: RedGPU.Display.Mesh[] }) => RedGPU.Display.Mesh[];
  resolveViewAtPoint: (clientX: number, clientY: number, out: ViewportViewRegion) => boolean;
  isInteractionBlocked: () => boolean;
  getLastPointerDownModifiers: () => { ctrlOrMeta: boolean; shift: boolean; alt: boolean };
}

export class ViewportMarqueeController {
  #deps: ViewportMarqueeControllerDeps;
  #listeners: Set<(rect: MarqueeRectSnapshot) => void> = new Set();
  #pending: boolean = false;
  #active: boolean = false;
  #pointerId: number = -1;
  #startX: number = 0;
  #startY: number = 0;
  #rectSnapshot: MarqueeRectSnapshot = {
    active: false,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  #projViewScratch: Float32Array = new Float32Array(16);
  #boundsScratch: Float32Array = new Float32Array(6);
  #screenRectScratch: Float32Array = new Float32Array(4);
  #viewRegion: ViewportViewRegion = {
    view: null,
    paneLeft: 0,
    paneTop: 0,
    paneWidth: 0,
    paneHeight: 0,
    cameraX: 0,
    cameraY: 0,
    cameraZ: 0,
  };

  constructor(deps: ViewportMarqueeControllerDeps) {
    this.#deps = deps;
  }

  onChange(listener: (rect: MarqueeRectSnapshot) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  bindEvents(canvas: HTMLCanvasElement, signal: AbortSignal): void {
    // Bubble phase so TransformGizmo capture takes priority
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0 || event.altKey) return;
        if (this.#deps.isInteractionBlocked()) return;
        if (!this.#deps.resolveViewAtPoint(event.clientX, event.clientY, this.#viewRegion)) {
          return;
        }
        this.#pending = true;
        this.#active = false;
        this.#pointerId = event.pointerId;
        this.#startX = event.clientX;
        this.#startY = event.clientY;
      },
      { signal }
    );

    window.addEventListener(
      'pointermove',
      (event) => {
        if (!this.#pending && !this.#active) return;
        if (this.#pointerId !== -1 && event.pointerId !== this.#pointerId) return;
        if (event.buttons === 0 || this.#deps.isInteractionBlocked()) {
          this.cancel();
          return;
        }
        if (!this.#active) {
          const dragDist = Math.hypot(
            event.clientX - this.#startX,
            event.clientY - this.#startY
          );
          if (dragDist < 4) return;
          this.#active = true;
          this.#pending = false;
        }
        this.#updateRectFromClient(event.clientX, event.clientY);
      },
      { signal }
    );

    const finishMarquee = (event: PointerEvent) => {
      if (!this.#pending && !this.#active) return;
      if (this.#pointerId !== -1 && event.pointerId !== this.#pointerId) return;
      if (this.#active) {
        this.#updateRectFromClient(event.clientX, event.clientY);
        const lastMods = this.#deps.getLastPointerDownModifiers();
        const mode: MarqueeMode =
          event.ctrlKey || event.metaKey || lastMods.ctrlOrMeta
            ? MARQUEE_MODE.TOGGLE
            : event.shiftKey || lastMods.shift
              ? MARQUEE_MODE.ADD
              : MARQUEE_MODE.REPLACE;
        this.#commitSelection(mode);
      }
      this.cancel();
    };

    window.addEventListener('pointerup', finishMarquee, { signal });
    window.addEventListener('pointercancel', () => this.cancel(), { signal });
    window.addEventListener('blur', () => this.cancel(), { signal });
  }

  cancel(): void {
    const wasActive = this.#active;
    this.#pending = false;
    this.#active = false;
    this.#pointerId = -1;
    if (wasActive || this.#rectSnapshot.active) {
      this.#emitRect(false, 0, 0, 0, 0);
    }
  }

  #updateRectFromClient(clientX: number, clientY: number): void {
    const region = this.#viewRegion;
    const canvas = this.#deps.getCanvas();
    if (!canvas || region.paneWidth <= 0 || region.paneHeight <= 0) return;

    const canvasRect = canvas.getBoundingClientRect();
    const paneMinX = region.paneLeft;
    const paneMaxX = region.paneLeft + region.paneWidth;
    const paneMinY = region.paneTop;
    const paneMaxY = region.paneTop + region.paneHeight;

    const clampedStartX = Math.max(paneMinX, Math.min(paneMaxX, this.#startX));
    const clampedStartY = Math.max(paneMinY, Math.min(paneMaxY, this.#startY));
    const clampedEndX = Math.max(paneMinX, Math.min(paneMaxX, clientX));
    const clampedEndY = Math.max(paneMinY, Math.min(paneMaxY, clientY));

    const left = Math.min(clampedStartX, clampedEndX);
    const top = Math.min(clampedStartY, clampedEndY);
    const width = Math.abs(clampedEndX - clampedStartX);
    const height = Math.abs(clampedEndY - clampedStartY);

    this.#emitRect(true, left - canvasRect.left, top - canvasRect.top, width, height);
  }

  #commitSelection(mode: MarqueeMode): void {
    const region = this.#viewRegion;
    const canvas = this.#deps.getCanvas();
    if (!canvas || !region.view || region.paneWidth <= 0 || region.paneHeight <= 0) return;

    const projView = resolveViewProjectionViewMatrix(region.view, this.#projViewScratch);
    if (!projView) return;

    const canvasRect = canvas.getBoundingClientRect();
    const paneOffsetX = region.paneLeft - canvasRect.left;
    const paneOffsetY = region.paneTop - canvasRect.top;
    const localLeft = this.#rectSnapshot.x - paneOffsetX;
    const localTop = this.#rectSnapshot.y - paneOffsetY;
    const localRight = localLeft + this.#rectSnapshot.width;
    const localBottom = localTop + this.#rectSnapshot.height;

    const hitIds: string[] = [];
    const walk = (container?: { children: RedGPU.Display.Mesh[] }) => {
      const children = this.#deps.getUserSceneChildren(container);
      for (let i = 0; i < children.length; i += 1) {
        const node = children[i];
        if (!this.#deps.nodeMeta.isVisible(node) || this.#deps.nodeMeta.isLocked(node)) continue;

        const meta = this.#deps.nodeMetaMap.get(node);
        if (meta?.nodeKind !== NODE_KIND.GROUP) {
          const id = this.#deps.idMap.getId(node);
          if (
            id &&
            resolveNodeWorldBounds(node, this.#boundsScratch) &&
            projectWorldAabbToScreenRect(
              this.#boundsScratch[0],
              this.#boundsScratch[1],
              this.#boundsScratch[2],
              this.#boundsScratch[3],
              this.#boundsScratch[4],
              this.#boundsScratch[5],
              projView,
              region.paneWidth,
              region.paneHeight,
              this.#screenRectScratch
            ) &&
            doesScreenRectIntersect(
              this.#screenRectScratch,
              localLeft,
              localTop,
              localRight,
              localBottom
            )
          ) {
            hitIds.push(id);
          }
        }
        walk(node);
      }
    };

    if (this.#deps.getScene()) {
      walk();
    }

    const nextIds = computeMarqueeSelection(this.#deps.state.selectedIds, hitIds, mode);
    this.#deps.state.setSelection(nextIds);
  }

  #emitRect(active: boolean, x: number, y: number, width: number, height: number): void {
    this.#rectSnapshot.active = active;
    this.#rectSnapshot.x = x;
    this.#rectSnapshot.y = y;
    this.#rectSnapshot.width = width;
    this.#rectSnapshot.height = height;
    for (const listener of this.#listeners) {
      listener(this.#rectSnapshot);
    }
  }
}
