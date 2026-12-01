import { isEditableElement } from '../core/KeymapManager';

export interface OrbitCameraTargetLike {
  centerX: number;
  centerY: number;
  centerZ: number;
  pan: number;
  tilt: number;
}

const DEG_TO_RAD = Math.PI / 180;

export class EditorCameraController {
  #target: OrbitCameraTargetLike;
  #abortController: AbortController | null = null;
  #isRightMouseDown: boolean = false;
  #moveSpeed: number = 8;
  #boostMultiplier: number = 2.5;

  // Pre-allocated key state flags (Zero-GC hot path)
  #keyW: boolean = false;
  #keyS: boolean = false;
  #keyA: boolean = false;
  #keyD: boolean = false;
  #keyQ: boolean = false;
  #keyE: boolean = false;
  #keyShift: boolean = false;

  constructor(target: OrbitCameraTargetLike) {
    this.#target = target;
  }

  get isFlying(): boolean {
    return this.#isRightMouseDown;
  }

  attach(canvas: HTMLCanvasElement, keyTarget: EventTarget = window): void {
    this.detach();
    const controller = new AbortController();
    this.#abortController = controller;
    const signal = controller.signal;

    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button === 2) {
          this.#isRightMouseDown = true;
        }
      },
      { signal }
    );

    canvas.addEventListener(
      'contextmenu',
      (event) => {
        event.preventDefault();
      },
      { signal }
    );

    keyTarget.addEventListener(
      'pointerup',
      (event) => {
        const pointerEvent = event as PointerEvent;
        if (pointerEvent.button === 2) {
          this.#isRightMouseDown = false;
          this.#resetKeys();
        }
      },
      { signal }
    );

    keyTarget.addEventListener(
      'blur',
      () => {
        this.#isRightMouseDown = false;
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
    this.#isRightMouseDown = active;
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
    if (!this.#isRightMouseDown || deltaSeconds <= 0) return;

    const forwardInput = (this.#keyW ? 1 : 0) - (this.#keyS ? 1 : 0);
    const rightInput = (this.#keyD ? 1 : 0) - (this.#keyA ? 1 : 0);
    const upInput = (this.#keyE ? 1 : 0) - (this.#keyQ ? 1 : 0);

    if (forwardInput === 0 && rightInput === 0 && upInput === 0) return;

    const clampedDt = deltaSeconds > 0.1 ? 0.1 : deltaSeconds;
    const speed = this.#moveSpeed * (this.#keyShift ? this.#boostMultiplier : 1) * clampedDt;

    const panRad = this.#target.pan * DEG_TO_RAD;
    const tiltRad = this.#target.tilt * DEG_TO_RAD;
    const cosTilt = Math.cos(tiltRad);

    // Right-handed WebGPU camera basis from OrbitController pan/tilt
    const forwardX = -Math.sin(panRad) * cosTilt;
    const forwardY = Math.sin(tiltRad);
    const forwardZ = -Math.cos(panRad) * cosTilt;

    const rightX = Math.cos(panRad);
    const rightZ = -Math.sin(panRad);

    this.#target.centerX += (forwardX * forwardInput + rightX * rightInput) * speed;
    this.#target.centerY += (forwardY * forwardInput + upInput) * speed;
    this.#target.centerZ += (forwardZ * forwardInput + rightZ * rightInput) * speed;
  }

  detach(): void {
    if (this.#abortController) {
      this.#abortController.abort();
      this.#abortController = null;
    }
    this.#isRightMouseDown = false;
    this.#resetKeys();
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
