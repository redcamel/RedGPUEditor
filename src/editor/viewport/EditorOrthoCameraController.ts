export const ORTHO_VIEW_AXIS = Object.freeze({
  TOP: 'top',
  FRONT: 'front',
  RIGHT: 'right',
} as const);

export type OrthoViewAxis = (typeof ORTHO_VIEW_AXIS)[keyof typeof ORTHO_VIEW_AXIS];

export interface EditorOrthoCameraLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  setPosition(x: number, y: number, z: number): void;
  lookAt(x: number, y: number, z: number): void;
}

export interface EditorOrthoCameraControllerOptions {
  axis: OrthoViewAxis;
  halfHeight?: number;
  minHalfHeight?: number;
  maxHalfHeight?: number;
  cameraOffset?: number;
  getAspect?: () => number;
  getPaneHeightPx?: () => number;
  getPaneNormalizedPoint?: (clientX: number, clientY: number, out: Float32Array) => boolean;
  canHandlePointer?: (clientX: number, clientY: number) => boolean;
  isInteractionBlocked?: () => boolean;
}

const ORTHO_DRAG_MODE = Object.freeze({
  NONE: 'none',
  PENDING_PAN: 'pending-pan',
  PAN: 'pan',
  ZOOM: 'zoom',
} as const);

type OrthoDragMode = (typeof ORTHO_DRAG_MODE)[keyof typeof ORTHO_DRAG_MODE];

const ALT_ZOOM_SENSITIVITY = 0.006;
const WHEEL_ZOOM_SENSITIVITY = 0.0012;
const DEFAULT_CAMERA_OFFSET = 100;
const TOP_LOOK_EPSILON = 0.001;
const PAN_DRAG_THRESHOLD_PX = 4;

export class EditorOrthoCameraController {
  #camera: EditorOrthoCameraLike;
  #axis: OrthoViewAxis;
  #centerX: number = 0;
  #centerY: number = 0;
  #centerZ: number = 0;
  #halfHeight: number;
  #initialHalfHeight: number;
  #minHalfHeight: number;
  #maxHalfHeight: number;
  #cameraOffset: number;
  #getAspect: () => number;
  #getPaneHeightPx: () => number;
  #getPaneNormalizedPoint:
    | ((clientX: number, clientY: number, out: Float32Array) => boolean)
    | undefined;
  #canHandlePointer: ((clientX: number, clientY: number) => boolean) | undefined;
  #isInteractionBlocked: (() => boolean) | undefined;

  #canvas: HTMLCanvasElement | null = null;
  #abortController: AbortController | null = null;
  #dragMode: OrthoDragMode = ORTHO_DRAG_MODE.NONE;
  #activePointerId: number = -1;
  #downPointerX: number = 0;
  #downPointerY: number = 0;
  #lastPointerX: number = 0;
  #lastPointerY: number = 0;
  #zoomAnchorNorm: Float32Array = new Float32Array(2);
  #hasZoomAnchor: boolean = false;
  #normScratch: Float32Array = new Float32Array(2);

  constructor(camera: EditorOrthoCameraLike, options: EditorOrthoCameraControllerOptions) {
    this.#camera = camera;
    this.#axis = options.axis;
    this.#minHalfHeight = options.minHalfHeight ?? 1;
    this.#maxHalfHeight = options.maxHalfHeight ?? 200;
    this.#initialHalfHeight = this.#clampHalfHeight(options.halfHeight ?? 10);
    this.#halfHeight = this.#initialHalfHeight;
    this.#cameraOffset = options.cameraOffset ?? DEFAULT_CAMERA_OFFSET;
    this.#getAspect = options.getAspect ?? (() => 1);
    this.#getPaneHeightPx = options.getPaneHeightPx ?? (() => 400);
    this.#getPaneNormalizedPoint = options.getPaneNormalizedPoint;
    this.#canHandlePointer = options.canHandlePointer;
    this.#isInteractionBlocked = options.isInteractionBlocked;

    this.syncCamera();
  }

  get axis(): OrthoViewAxis {
    return this.#axis;
  }

  get centerX(): number {
    return this.#centerX;
  }

  get centerY(): number {
    return this.#centerY;
  }

  get centerZ(): number {
    return this.#centerZ;
  }

  get halfHeight(): number {
    return this.#halfHeight;
  }

  get isInteracting(): boolean {
    return (
      this.#dragMode === ORTHO_DRAG_MODE.PAN || this.#dragMode === ORTHO_DRAG_MODE.ZOOM
    );
  }

  panByScreenDelta(deltaX: number, deltaY: number, paneHeightPx?: number): void {
    const resolvedHeight = Math.max(1, paneHeightPx ?? this.#getPaneHeightPx());
    const worldPerPx = (this.#halfHeight * 2) / resolvedHeight;

    if (this.#axis === ORTHO_VIEW_AXIS.TOP) {
      // Top (Ortho): looking down -Y, screen right = +X, screen down = +Z
      this.#centerX -= deltaX * worldPerPx;
      this.#centerZ -= deltaY * worldPerPx;
    } else if (this.#axis === ORTHO_VIEW_AXIS.FRONT) {
      // Front (Ortho): looking -Z, screen right = +X, screen up = +Y
      this.#centerX -= deltaX * worldPerPx;
      this.#centerY += deltaY * worldPerPx;
    } else {
      // Right (Ortho): looking -X from +X, screen right = -Z, screen up = +Y
      this.#centerZ += deltaX * worldPerPx;
      this.#centerY += deltaY * worldPerPx;
    }

    this.syncCamera();
  }

  zoomByFactor(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) return;
    this.#halfHeight = this.#clampHalfHeight(this.#halfHeight * factor);
    this.syncCamera();
  }

  zoomAtNormalizedPoint(factor: number, normX: number, normY: number): void {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const prevHalfH = this.#halfHeight;
    const nextHalfH = this.#clampHalfHeight(prevHalfH * factor);
    const deltaHalfH = prevHalfH - nextHalfH;
    this.#halfHeight = nextHalfH;

    if (deltaHalfH !== 0) {
      const aspect = Math.max(0.1, this.#getAspect() || 1);
      const shiftRight = normX * aspect * deltaHalfH;
      const shiftUp = normY * deltaHalfH;

      if (this.#axis === ORTHO_VIEW_AXIS.TOP) {
        this.#centerX += shiftRight;
        this.#centerZ -= shiftUp;
      } else if (this.#axis === ORTHO_VIEW_AXIS.FRONT) {
        this.#centerX += shiftRight;
        this.#centerY += shiftUp;
      } else {
        this.#centerZ -= shiftRight;
        this.#centerY += shiftUp;
      }
    }

    this.syncCamera();
  }

  focusOn(centerX: number, centerY: number, centerZ: number, halfHeight?: number): void {
    this.#centerX = centerX;
    this.#centerY = centerY;
    this.#centerZ = centerZ;
    if (halfHeight !== undefined) {
      this.#halfHeight = this.#clampHalfHeight(halfHeight);
    }
    this.syncCamera();
  }

  reset(): void {
    this.#centerX = 0;
    this.#centerY = 0;
    this.#centerZ = 0;
    this.#halfHeight = this.#initialHalfHeight;
    this.syncCamera();
  }

  syncCamera(): void {
    const aspect = Math.max(0.1, this.#getAspect() || 1);
    const halfH = this.#halfHeight;
    this.#camera.top = halfH;
    this.#camera.bottom = -halfH;
    this.#camera.left = -halfH * aspect;
    this.#camera.right = halfH * aspect;

    if (this.#axis === ORTHO_VIEW_AXIS.TOP) {
      this.#camera.setPosition(
        this.#centerX,
        this.#cameraOffset,
        this.#centerZ + TOP_LOOK_EPSILON
      );
      this.#camera.lookAt(this.#centerX, 0, this.#centerZ);
    } else if (this.#axis === ORTHO_VIEW_AXIS.FRONT) {
      this.#camera.setPosition(this.#centerX, this.#centerY, this.#cameraOffset);
      this.#camera.lookAt(this.#centerX, this.#centerY, 0);
    } else {
      this.#camera.setPosition(this.#cameraOffset, this.#centerY, this.#centerZ);
      this.#camera.lookAt(0, this.#centerY, this.#centerZ);
    }
  }

  attach(canvas: HTMLCanvasElement, keyTarget: EventTarget = window): void {
    this.detach();
    this.#canvas = canvas;
    const abort = new AbortController();
    this.#abortController = abort;
    const signal = abort.signal;

    canvas.addEventListener(
      'mousedown',
      (event) => {
        if (event.button !== 1) return;
        if (this.#canHandlePointer && !this.#canHandlePointer(event.clientX, event.clientY)) {
          return;
        }
        event.preventDefault();
      },
      { signal }
    );

    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (this.#isInteractionBlocked?.()) return;
        if (this.#canHandlePointer && !this.#canHandlePointer(event.clientX, event.clientY)) {
          return;
        }

        let nextMode: OrthoDragMode = ORTHO_DRAG_MODE.NONE;
        if (event.button === 0) {
          nextMode = event.altKey ? ORTHO_DRAG_MODE.PAN : ORTHO_DRAG_MODE.PENDING_PAN;
        } else if (event.button === 1) {
          nextMode = ORTHO_DRAG_MODE.PAN;
        } else if (event.button === 2) {
          nextMode = event.altKey ? ORTHO_DRAG_MODE.ZOOM : ORTHO_DRAG_MODE.PAN;
        }
        if (nextMode === ORTHO_DRAG_MODE.NONE) return;

        this.#dragMode = nextMode;
        this.#activePointerId = event.pointerId;
        this.#downPointerX = event.clientX;
        this.#downPointerY = event.clientY;
        this.#lastPointerX = event.clientX;
        this.#lastPointerY = event.clientY;

        // Defer preventDefault & pointer capture for plain left-click so short clicks pass through to RedGPU Picking
        if (nextMode === ORTHO_DRAG_MODE.PENDING_PAN) {
          return;
        }

        this.#hasZoomAnchor =
          nextMode === ORTHO_DRAG_MODE.ZOOM &&
          Boolean(this.#getPaneNormalizedPoint?.(event.clientX, event.clientY, this.#zoomAnchorNorm));
        canvas.style.cursor = nextMode === ORTHO_DRAG_MODE.ZOOM ? 'ns-resize' : 'grabbing';
        event.preventDefault();
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore synthetic pointer events without capture target.
        }
      },
      { signal }
    );

    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (this.#dragMode === ORTHO_DRAG_MODE.NONE) return;
        if (this.#activePointerId !== -1 && event.pointerId !== this.#activePointerId) return;
        if (event.buttons === 0) {
          this.#clearDragState(canvas);
          return;
        }

        if (this.#dragMode === ORTHO_DRAG_MODE.PENDING_PAN) {
          const totalDist = Math.hypot(
            event.clientX - this.#downPointerX,
            event.clientY - this.#downPointerY
          );
          if (totalDist < PAN_DRAG_THRESHOLD_PX) return;
          this.#dragMode = ORTHO_DRAG_MODE.PAN;
          canvas.style.cursor = 'grabbing';
          try {
            canvas.setPointerCapture(event.pointerId);
          } catch {
            // Ignore synthetic pointer events without capture target.
          }
        }

        const dx = event.clientX - this.#lastPointerX;
        const dy = event.clientY - this.#lastPointerY;
        this.#lastPointerX = event.clientX;
        this.#lastPointerY = event.clientY;
        if (dx === 0 && dy === 0) return;

        if (this.#dragMode === ORTHO_DRAG_MODE.ZOOM) {
          const factor = Math.exp((dy - dx * 0.25) * ALT_ZOOM_SENSITIVITY);
          if (this.#hasZoomAnchor) {
            this.zoomAtNormalizedPoint(factor, this.#zoomAnchorNorm[0], this.#zoomAnchorNorm[1]);
          } else {
            this.zoomByFactor(factor);
          }
        } else {
          this.panByScreenDelta(dx, dy);
        }
      },
      { signal }
    );

    const endDrag = (event?: Event) => {
      if (this.#dragMode === ORTHO_DRAG_MODE.NONE) return;
      const pointerEvent = event as PointerEvent | undefined;
      if (
        pointerEvent &&
        this.#activePointerId !== -1 &&
        typeof pointerEvent.pointerId === 'number' &&
        pointerEvent.pointerId !== this.#activePointerId
      ) {
        return;
      }
      if (this.#activePointerId !== -1) {
        try {
          if (canvas.hasPointerCapture(this.#activePointerId)) {
            canvas.releasePointerCapture(this.#activePointerId);
          }
        } catch {
          // Ignore release errors when canvas is unmounted.
        }
      }
      this.#clearDragState(canvas);
    };

    canvas.addEventListener('pointerup', endDrag, { signal });
    canvas.addEventListener('pointercancel', endDrag, { signal });
    keyTarget.addEventListener('pointerup', endDrag, { signal });
    keyTarget.addEventListener('blur', () => endDrag(), { signal });

    canvas.addEventListener(
      'wheel',
      (event) => {
        if (this.#isInteractionBlocked?.()) return;
        if (this.#canHandlePointer && !this.#canHandlePointer(event.clientX, event.clientY)) {
          return;
        }
        event.preventDefault();
        const factor = Math.exp(event.deltaY * WHEEL_ZOOM_SENSITIVITY);
        if (this.#getPaneNormalizedPoint?.(event.clientX, event.clientY, this.#normScratch)) {
          this.zoomAtNormalizedPoint(factor, this.#normScratch[0], this.#normScratch[1]);
        } else {
          this.zoomByFactor(factor);
        }
      },
      { passive: false, signal }
    );
  }

  detach(): void {
    if (this.#abortController) {
      this.#abortController.abort();
      this.#abortController = null;
    }
    if (this.#canvas && this.#dragMode !== ORTHO_DRAG_MODE.NONE) {
      this.#canvas.style.cursor = '';
    }
    this.#canvas = null;
    this.#dragMode = ORTHO_DRAG_MODE.NONE;
    this.#activePointerId = -1;
    this.#hasZoomAnchor = false;
  }

  #clearDragState(canvas: HTMLCanvasElement): void {
    this.#dragMode = ORTHO_DRAG_MODE.NONE;
    this.#activePointerId = -1;
    this.#hasZoomAnchor = false;
    canvas.style.cursor = '';
  }

  #clampHalfHeight(value: number): number {
    if (value < this.#minHalfHeight) return this.#minHalfHeight;
    if (value > this.#maxHalfHeight) return this.#maxHalfHeight;
    return value;
  }
}
