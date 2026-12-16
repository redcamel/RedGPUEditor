import { isEditableElement } from '../../core/KeymapManager';

export interface EditorCameraLike {
  x: number;
  y: number;
  z: number;
  setPosition(x: number, y: number, z: number): void;
  lookAt(x: number, y: number, z: number): void;
}

export interface EditorCameraControllerOptions {
  distance?: number;
  pan?: number;
  tilt?: number;
  centerX?: number;
  centerY?: number;
  centerZ?: number;
  minDistance?: number;
  maxDistance?: number;
  moveSpeed?: number;
  boostMultiplier?: number;
  isInteractionBlocked?: () => boolean;
  canHandlePointer?: (clientX: number, clientY: number) => boolean;
}

export interface CameraPoseTarget {
  centerX?: number;
  centerY?: number;
  centerZ?: number;
  pan?: number;
  tilt?: number;
  distance?: number;
}

const CAMERA_DRAG_MODE = Object.freeze({
  NONE: 'none',
  ORBIT: 'orbit',
  PAN: 'pan',
  FLY: 'fly',
  ZOOM: 'zoom',
} as const);

type CameraDragMode = (typeof CAMERA_DRAG_MODE)[keyof typeof CAMERA_DRAG_MODE];

const DEG_TO_RAD = Math.PI / 180;
const MIN_TILT_DEG = -89.9;
const MAX_TILT_DEG = 89.9;
const ORBIT_SENSITIVITY = 0.35;
const FLY_LOOK_SENSITIVITY = 0.28;
const PAN_SENSITIVITY = 0.0018;
const ALT_ZOOM_SENSITIVITY = 0.006;
const WHEEL_ZOOM_SENSITIVITY = 0.0012;
const TWEEN_RATE = 12;
const TWEEN_EPSILON = 1e-3;

function clampTilt(value: number): number {
  if (value < MIN_TILT_DEG) return MIN_TILT_DEG;
  if (value > MAX_TILT_DEG) return MAX_TILT_DEG;
  return value;
}

function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 180) % 360 + 360) % 360 - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export class EditorCameraController {
  #camera: EditorCameraLike;
  #canvas: HTMLCanvasElement | null = null;
  #abortController: AbortController | null = null;
  #isInteractionBlocked: (() => boolean) | undefined;
  #canHandlePointer: ((clientX: number, clientY: number) => boolean) | undefined;

  #centerX: number;
  #centerY: number;
  #centerZ: number;
  #pan: number;
  #tilt: number;
  #distance: number;

  #targetCenterX: number;
  #targetCenterY: number;
  #targetCenterZ: number;
  #targetPan: number;
  #targetTilt: number;
  #targetDistance: number;
  #isTweening: boolean = false;

  #minDistance: number;
  #maxDistance: number;
  #moveSpeed: number;
  #boostMultiplier: number;

  // Drag state machine (Zero-GC scalar fields)
  #dragMode: CameraDragMode = CAMERA_DRAG_MODE.NONE;
  #activePointerId: number = -1;
  #lastPointerX: number = 0;
  #lastPointerY: number = 0;

  // Pre-allocated key state flags (Zero-GC hot path)
  #keyW: boolean = false;
  #keyS: boolean = false;
  #keyA: boolean = false;
  #keyD: boolean = false;
  #keyQ: boolean = false;
  #keyE: boolean = false;
  #keyShift: boolean = false;

  constructor(camera: EditorCameraLike, options?: EditorCameraControllerOptions) {
    this.#camera = camera;
    this.#centerX = options?.centerX ?? 0;
    this.#centerY = options?.centerY ?? 0;
    this.#centerZ = options?.centerZ ?? 0;
    this.#pan = options?.pan ?? 35;
    this.#tilt = clampTilt(options?.tilt ?? -28);
    this.#minDistance = options?.minDistance ?? 0.5;
    this.#maxDistance = options?.maxDistance ?? 500;
    this.#distance = this.#clampDistance(options?.distance ?? 12);
    this.#moveSpeed = options?.moveSpeed ?? 8;
    this.#boostMultiplier = options?.boostMultiplier ?? 2.5;
    this.#isInteractionBlocked = options?.isInteractionBlocked;
    this.#canHandlePointer = options?.canHandlePointer;

    this.#targetCenterX = this.#centerX;
    this.#targetCenterY = this.#centerY;
    this.#targetCenterZ = this.#centerZ;
    this.#targetPan = this.#pan;
    this.#targetTilt = this.#tilt;
    this.#targetDistance = this.#distance;

    this.#syncCameraTransform();
  }

  get camera(): EditorCameraLike {
    return this.#camera;
  }

  get centerX(): number {
    return this.#centerX;
  }

  set centerX(value: number) {
    this.#centerX = value;
    this.#targetCenterX = value;
    this.#isTweening = false;
    this.#syncCameraTransform();
  }

  get centerY(): number {
    return this.#centerY;
  }

  set centerY(value: number) {
    this.#centerY = value;
    this.#targetCenterY = value;
    this.#isTweening = false;
    this.#syncCameraTransform();
  }

  get centerZ(): number {
    return this.#centerZ;
  }

  set centerZ(value: number) {
    this.#centerZ = value;
    this.#targetCenterZ = value;
    this.#isTweening = false;
    this.#syncCameraTransform();
  }

  get pan(): number {
    return this.#pan;
  }

  set pan(value: number) {
    this.#pan = value;
    this.#targetPan = value;
    this.#isTweening = false;
    this.#syncCameraTransform();
  }

  get tilt(): number {
    return this.#tilt;
  }

  set tilt(value: number) {
    const clamped = clampTilt(value);
    this.#tilt = clamped;
    this.#targetTilt = clamped;
    this.#isTweening = false;
    this.#syncCameraTransform();
  }

  get distance(): number {
    return this.#distance;
  }

  set distance(value: number) {
    const clamped = this.#clampDistance(value);
    this.#distance = clamped;
    this.#targetDistance = clamped;
    this.#isTweening = false;
    this.#syncCameraTransform();
  }

  get isFlying(): boolean {
    return this.#dragMode === CAMERA_DRAG_MODE.FLY;
  }

  get isInteracting(): boolean {
    return this.#dragMode !== CAMERA_DRAG_MODE.NONE;
  }

  get isTweening(): boolean {
    return this.#isTweening;
  }

  setInteractionBlockedChecker(checker: (() => boolean) | undefined): void {
    this.#isInteractionBlocked = checker;
  }

  setPointerRegionChecker(
    checker: ((clientX: number, clientY: number) => boolean) | undefined
  ): void {
    this.#canHandlePointer = checker;
  }

  animateTo(pose: CameraPoseTarget): void {
    this.#targetCenterX = pose.centerX ?? this.#targetCenterX;
    this.#targetCenterY = pose.centerY ?? this.#targetCenterY;
    this.#targetCenterZ = pose.centerZ ?? this.#targetCenterZ;
    if (pose.pan !== undefined) {
      this.#targetPan = this.#pan + shortestAngleDeltaDeg(this.#pan, pose.pan);
    }
    if (pose.tilt !== undefined) {
      this.#targetTilt = clampTilt(pose.tilt);
    }
    if (pose.distance !== undefined) {
      this.#targetDistance = this.#clampDistance(pose.distance);
    }
    this.#isTweening = true;
  }

  orbitBy(deltaPanDeg: number, deltaTiltDeg: number): void {
    this.#cancelTween();
    this.#pan += deltaPanDeg;
    this.#tilt = clampTilt(this.#tilt + deltaTiltDeg);
    this.#targetPan = this.#pan;
    this.#targetTilt = this.#tilt;
    this.#syncCameraTransform();
  }

  panByScreenDelta(deltaX: number, deltaY: number): void {
    this.#cancelTween();
    const scale = Math.max(0.25, this.#distance) * PAN_SENSITIVITY;
    const panRad = this.#pan * DEG_TO_RAD;
    const tiltRad = this.#tilt * DEG_TO_RAD;
    const sinP = Math.sin(panRad);
    const cosP = Math.cos(panRad);
    const sinT = Math.sin(tiltRad);
    const cosT = Math.cos(tiltRad);

    // Camera right = (cosP, 0, -sinP)
    // Camera up = right x forward = (sinP * sinT, cosT, cosP * sinT)
    const moveRight = -deltaX * scale;
    const moveUp = deltaY * scale;

    this.#centerX += cosP * moveRight + sinP * sinT * moveUp;
    this.#centerY += cosT * moveUp;
    this.#centerZ += -sinP * moveRight + cosP * sinT * moveUp;
    this.#targetCenterX = this.#centerX;
    this.#targetCenterY = this.#centerY;
    this.#targetCenterZ = this.#centerZ;
    this.#syncCameraTransform();
  }

  flyLookBy(deltaPanDeg: number, deltaTiltDeg: number): void {
    this.#cancelTween();
    const prevPanRad = this.#pan * DEG_TO_RAD;
    const prevTiltRad = this.#tilt * DEG_TO_RAD;
    const prevCosT = Math.cos(prevTiltRad);
    const camX = this.#centerX + this.#distance * Math.sin(prevPanRad) * prevCosT;
    const camY = this.#centerY + this.#distance * -Math.sin(prevTiltRad);
    const camZ = this.#centerZ + this.#distance * Math.cos(prevPanRad) * prevCosT;

    this.#pan += deltaPanDeg;
    this.#tilt = clampTilt(this.#tilt + deltaTiltDeg);
    this.#targetPan = this.#pan;
    this.#targetTilt = this.#tilt;

    const panRad = this.#pan * DEG_TO_RAD;
    const tiltRad = this.#tilt * DEG_TO_RAD;
    const cosT = Math.cos(tiltRad);
    const forwardX = -Math.sin(panRad) * cosT;
    const forwardY = Math.sin(tiltRad);
    const forwardZ = -Math.cos(panRad) * cosT;

    this.#centerX = camX + forwardX * this.#distance;
    this.#centerY = camY + forwardY * this.#distance;
    this.#centerZ = camZ + forwardZ * this.#distance;
    this.#targetCenterX = this.#centerX;
    this.#targetCenterY = this.#centerY;
    this.#targetCenterZ = this.#centerZ;
    this.#syncCameraTransform();
  }

  zoomByFactor(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) return;
    this.#cancelTween();
    this.#distance = this.#clampDistance(this.#distance * factor);
    this.#targetDistance = this.#distance;
    this.#syncCameraTransform();
  }

  attach(canvas: HTMLCanvasElement, keyTarget: EventTarget = window): void {
    this.detach();
    this.#canvas = canvas;
    const controller = new AbortController();
    this.#abortController = controller;
    const signal = controller.signal;

    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (this.#isInteractionBlocked?.()) return;
        if (this.#canHandlePointer && !this.#canHandlePointer(event.clientX, event.clientY)) {
          return;
        }

        let nextMode: CameraDragMode = CAMERA_DRAG_MODE.NONE;
        if (event.button === 0 && event.altKey) {
          nextMode = event.shiftKey ? CAMERA_DRAG_MODE.PAN : CAMERA_DRAG_MODE.ORBIT;
        } else if (event.button === 1) {
          nextMode = CAMERA_DRAG_MODE.PAN;
        } else if (event.button === 2) {
          nextMode = event.altKey ? CAMERA_DRAG_MODE.ZOOM : CAMERA_DRAG_MODE.FLY;
        }

        if (nextMode === CAMERA_DRAG_MODE.NONE) return;

        this.#dragMode = nextMode;
        this.#activePointerId = event.pointerId;
        this.#lastPointerX = event.clientX;
        this.#lastPointerY = event.clientY;
        this.#cancelTween();
        canvas.style.cursor = this.#resolveCursorForMode(nextMode);
        event.preventDefault();
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore synthetic pointer events without active capture target.
        }
      },
      { signal }
    );

    canvas.addEventListener(
      'mousedown',
      (event) => {
        if (event.button === 1) {
          event.preventDefault();
        }
      },
      { signal }
    );

    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (this.#dragMode === CAMERA_DRAG_MODE.NONE) return;
        if (this.#activePointerId !== -1 && event.pointerId !== this.#activePointerId) return;
        if (event.buttons === 0) {
          if (this.#dragMode === CAMERA_DRAG_MODE.FLY) {
            this.#resetKeys();
          }
          this.#dragMode = CAMERA_DRAG_MODE.NONE;
          this.#activePointerId = -1;
          canvas.style.cursor = '';
          return;
        }

        const dx = event.clientX - this.#lastPointerX;
        const dy = event.clientY - this.#lastPointerY;
        this.#lastPointerX = event.clientX;
        this.#lastPointerY = event.clientY;

        if (dx === 0 && dy === 0) return;

        if (this.#dragMode === CAMERA_DRAG_MODE.ORBIT) {
          this.orbitBy(-dx * ORBIT_SENSITIVITY, -dy * ORBIT_SENSITIVITY);
        } else if (this.#dragMode === CAMERA_DRAG_MODE.PAN) {
          this.panByScreenDelta(dx, dy);
        } else if (this.#dragMode === CAMERA_DRAG_MODE.FLY) {
          this.flyLookBy(-dx * FLY_LOOK_SENSITIVITY, -dy * FLY_LOOK_SENSITIVITY);
        } else if (this.#dragMode === CAMERA_DRAG_MODE.ZOOM) {
          const factor = Math.exp((dy - dx * 0.25) * ALT_ZOOM_SENSITIVITY);
          this.zoomByFactor(factor);
        }
      },
      { signal }
    );

    const endDrag = (event?: Event) => {
      if (this.#dragMode === CAMERA_DRAG_MODE.NONE) return;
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
      if (this.#dragMode === CAMERA_DRAG_MODE.FLY) {
        this.#resetKeys();
      }
      this.#dragMode = CAMERA_DRAG_MODE.NONE;
      this.#activePointerId = -1;
      canvas.style.cursor = '';
    };

    canvas.addEventListener('pointerup', endDrag, { signal });
    canvas.addEventListener('pointercancel', endDrag, { signal });
    keyTarget.addEventListener('pointerup', endDrag, { signal });

    canvas.addEventListener(
      'wheel',
      (event) => {
        if (this.#isInteractionBlocked?.()) return;
        if (this.#canHandlePointer && !this.#canHandlePointer(event.clientX, event.clientY)) {
          return;
        }
        event.preventDefault();
        const factor = Math.exp(event.deltaY * WHEEL_ZOOM_SENSITIVITY);
        this.zoomByFactor(factor);
      },
      { passive: false, signal }
    );

    canvas.addEventListener(
      'contextmenu',
      (event) => {
        event.preventDefault();
      },
      { signal }
    );

    keyTarget.addEventListener(
      'blur',
      () => {
        if (this.#dragMode !== CAMERA_DRAG_MODE.NONE) {
          canvas.style.cursor = '';
        }
        this.#dragMode = CAMERA_DRAG_MODE.NONE;
        this.#activePointerId = -1;
        this.#resetKeys();
      },
      { signal }
    );

    keyTarget.addEventListener(
      'keydown',
      (event) => {
        const keyEvent = event as KeyboardEvent;
        if (
          isEditableElement(keyEvent.target) ||
          (typeof document !== 'undefined' && isEditableElement(document.activeElement))
        ) {
          return;
        }
        this.setKeyState(keyEvent.key, true);
      },
      { signal }
    );

    keyTarget.addEventListener(
      'keyup',
      (event) => {
        const keyEvent = event as KeyboardEvent;
        this.setKeyState(keyEvent.key, false);
      },
      { signal }
    );
  }

  setFlying(active: boolean): void {
    this.#dragMode = active ? CAMERA_DRAG_MODE.FLY : CAMERA_DRAG_MODE.NONE;
    if (this.#canvas) {
      this.#canvas.style.cursor = active ? this.#resolveCursorForMode(CAMERA_DRAG_MODE.FLY) : '';
    }
    if (!active) {
      this.#resetKeys();
    }
  }

  setKeyState(key: string, pressed: boolean): void {
    const lower = key.toLowerCase();
    if (lower === 'w') this.#keyW = pressed;
    else if (lower === 's') this.#keyS = pressed;
    else if (lower === 'a') this.#keyA = pressed;
    else if (lower === 'd') this.#keyD = pressed;
    else if (lower === 'q') this.#keyQ = pressed;
    else if (lower === 'e') this.#keyE = pressed;
    else if (lower === 'shift') this.#keyShift = pressed;
  }

  update(deltaSeconds: number): void {
    if (deltaSeconds <= 0) return;
    const clampedDt = deltaSeconds > 0.1 ? 0.1 : deltaSeconds;

    if (this.#isTweening) {
      const alpha = 1 - Math.exp(-TWEEN_RATE * clampedDt);
      this.#centerX += (this.#targetCenterX - this.#centerX) * alpha;
      this.#centerY += (this.#targetCenterY - this.#centerY) * alpha;
      this.#centerZ += (this.#targetCenterZ - this.#centerZ) * alpha;
      this.#pan += (this.#targetPan - this.#pan) * alpha;
      this.#tilt = clampTilt(this.#tilt + (this.#targetTilt - this.#tilt) * alpha);
      this.#distance = this.#clampDistance(
        this.#distance + (this.#targetDistance - this.#distance) * alpha
      );

      if (
        Math.abs(this.#targetCenterX - this.#centerX) < TWEEN_EPSILON &&
        Math.abs(this.#targetCenterY - this.#centerY) < TWEEN_EPSILON &&
        Math.abs(this.#targetCenterZ - this.#centerZ) < TWEEN_EPSILON &&
        Math.abs(this.#targetPan - this.#pan) < TWEEN_EPSILON &&
        Math.abs(this.#targetTilt - this.#tilt) < TWEEN_EPSILON &&
        Math.abs(this.#targetDistance - this.#distance) < TWEEN_EPSILON
      ) {
        this.#centerX = this.#targetCenterX;
        this.#centerY = this.#targetCenterY;
        this.#centerZ = this.#targetCenterZ;
        this.#pan = this.#targetPan;
        this.#tilt = this.#targetTilt;
        this.#distance = this.#targetDistance;
        this.#isTweening = false;
      }

      this.#syncCameraTransform();
      return;
    }

    if (this.#dragMode !== CAMERA_DRAG_MODE.FLY) return;

    const forwardInput = (this.#keyW ? 1 : 0) - (this.#keyS ? 1 : 0);
    const rightInput = (this.#keyD ? 1 : 0) - (this.#keyA ? 1 : 0);
    const upInput = (this.#keyE ? 1 : 0) - (this.#keyQ ? 1 : 0);

    if (forwardInput === 0 && rightInput === 0 && upInput === 0) return;

    const speed = this.#moveSpeed * (this.#keyShift ? this.#boostMultiplier : 1) * clampedDt;

    const panRad = this.#pan * DEG_TO_RAD;
    const tiltRad = this.#tilt * DEG_TO_RAD;
    const cosTilt = Math.cos(tiltRad);

    // Right-handed WebGPU camera basis from pan/tilt
    const forwardX = -Math.sin(panRad) * cosTilt;
    const forwardY = Math.sin(tiltRad);
    const forwardZ = -Math.cos(panRad) * cosTilt;

    const rightX = Math.cos(panRad);
    const rightZ = -Math.sin(panRad);

    this.#centerX += (forwardX * forwardInput + rightX * rightInput) * speed;
    this.#centerY += (forwardY * forwardInput + upInput) * speed;
    this.#centerZ += (forwardZ * forwardInput + rightZ * rightInput) * speed;
    this.#targetCenterX = this.#centerX;
    this.#targetCenterY = this.#centerY;
    this.#targetCenterZ = this.#centerZ;
    this.#syncCameraTransform();
  }

  detach(): void {
    if (this.#abortController) {
      this.#abortController.abort();
      this.#abortController = null;
    }
    if (this.#canvas && this.#dragMode !== CAMERA_DRAG_MODE.NONE) {
      this.#canvas.style.cursor = '';
    }
    this.#canvas = null;
    this.#dragMode = CAMERA_DRAG_MODE.NONE;
    this.#activePointerId = -1;
    this.#resetKeys();
  }

  #resolveCursorForMode(mode: CameraDragMode): string {
    if (mode === CAMERA_DRAG_MODE.ZOOM) return 'ns-resize';
    if (mode === CAMERA_DRAG_MODE.FLY) return 'crosshair';
    if (mode === CAMERA_DRAG_MODE.ORBIT || mode === CAMERA_DRAG_MODE.PAN) return 'grabbing';
    return '';
  }

  #cancelTween(): void {
    if (!this.#isTweening) return;
    this.#isTweening = false;
    this.#targetCenterX = this.#centerX;
    this.#targetCenterY = this.#centerY;
    this.#targetCenterZ = this.#centerZ;
    this.#targetPan = this.#pan;
    this.#targetTilt = this.#tilt;
    this.#targetDistance = this.#distance;
  }

  #clampDistance(value: number): number {
    if (value < this.#minDistance) return this.#minDistance;
    if (value > this.#maxDistance) return this.#maxDistance;
    return value;
  }

  #syncCameraTransform(): void {
    const panRad = this.#pan * DEG_TO_RAD;
    const tiltRad = this.#tilt * DEG_TO_RAD;
    const cosTilt = Math.cos(tiltRad);
    const camX = this.#centerX + this.#distance * Math.sin(panRad) * cosTilt;
    const camY = this.#centerY + this.#distance * -Math.sin(tiltRad);
    const camZ = this.#centerZ + this.#distance * Math.cos(panRad) * cosTilt;

    this.#camera.setPosition(camX, camY, camZ);
    this.#camera.lookAt(this.#centerX, this.#centerY, this.#centerZ);
  }

  #resetKeys(): void {
    this.#keyW = false;
    this.#keyS = false;
    this.#keyA = false;
    this.#keyD = false;
    this.#keyQ = false;
    this.#keyE = false;
    this.#keyShift = false;
  }
}
