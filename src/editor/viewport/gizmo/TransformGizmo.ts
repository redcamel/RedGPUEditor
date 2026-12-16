import type * as RedGPU from 'redgpu';
import { EDITOR_EVENT, EditorEventBus, type GizmoMode } from '../../core/EditorEventBus';
import { EditorState, GIZMO_MODE, TRANSFORM_SPACE } from '../../core/EditorState';
import type { BatchTransformItem } from '../../core/commands/BatchTransformCommand';
import {
  captureTransform,
  type TransformSnapshot,
} from '../../core/commands/SetTransformCommand';
import { asTransformTarget } from '../../core/redgpuTypeAdapters';
import { getNodeParent } from '../redgpuInternalTypes';
import { GizmoHitTester } from './GizmoHitTester';
import {
  applySnap,
  clampScale,
  closestPointParamOnAxis,
  composeAxisAngleMat3Deg,
  composeLiveWorldMat4ColMajor,
  composeRotationMat3FromEulerDeg,
  computeConstantScreenScale,
  computeLocalAxisFromEulerDeg,
  computeOrbitWorldDelta,
  computeSignedRotationAngleDeg,
  extractBasisAxisFromMat4ColMajor,
  extractEulerDegFromMat3ColMajor,
  extractEulerDegFromMat4ColMajor,
  extractOrthonormalMat3FromMat4ColMajor,
  intersectRayPlane,
  invertMat4ColMajor,
  multiplyMat3ColMajor,
  resolveViewProjectionViewMatrix,
  screenToWorldRay,
  transformDirectionByMat4ColMajor,
  transposeMat3ColMajor,
  type GizmoTargetEntry,
} from './GizmoMath';

export type { GizmoTargetEntry } from './GizmoMath';
import {
  GIZMO_AXIS,
  GIZMO_AXIS_MASK,
  GIZMO_SNAP_DEFAULTS,
  type GizmoAxis,
  type GizmoSnapConfig,
} from './GizmoTypes';
import { GizmoVisuals } from './GizmoVisuals';
import type { ViewportViewRegion } from '../camera/ViewportCameraManager';

export interface TransformGizmoOptions {
  redGPUContext: RedGPU.Context.RedGPUContext;
  scene: RedGPU.Display.Scene;
  view: RedGPU.Display.View3D;
  camera: RedGPU.Camera.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  state: EditorState;
  eventBus: EditorEventBus;
  getSelectedTargets: () => GizmoTargetEntry[];
  onApplyTransforms: (items: BatchTransformItem[], mergeKey: string) => void;
  onDuplicateForDrag?: () => boolean;
  onDragFeedback?: (active: boolean, clientX: number, clientY: number, label: string) => void;
  isScaleLocked?: (mesh: RedGPU.Display.Mesh) => boolean;
  getAllowedAxisMask?: (targets: GizmoTargetEntry[], mode: GizmoMode) => number;
  resolveViewAtPoint?: (clientX: number, clientY: number, out: ViewportViewRegion) => boolean;
}

interface DragTargetSnapshot {
  id: string;
  mesh: RedGPU.Display.Mesh;
  initial: TransformSnapshot;
  hasInvParentWorld: boolean;
  invParentWorld: Float32Array;
  initialWorldPos: Float32Array;
  initialWorldRot: Float32Array;
  hasInvParentRot: boolean;
  invParentRot: Float32Array;
}

function formatSignedDelta(value: number, digits: number = 2): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}`;
}

export class TransformGizmo {
  #scene: RedGPU.Display.Scene;
  #view: RedGPU.Display.View3D;
  #camera: RedGPU.Camera.PerspectiveCamera;
  #canvas: HTMLCanvasElement;
  #state: EditorState;
  #eventBus: EditorEventBus;
  #getSelectedTargets: () => GizmoTargetEntry[];
  #onApplyTransforms: (items: BatchTransformItem[], mergeKey: string) => void;
  #onDuplicateForDrag: (() => boolean) | undefined;
  #onDragFeedback:
    | ((active: boolean, clientX: number, clientY: number, label: string) => void)
    | undefined;
  #isScaleLocked: ((mesh: RedGPU.Display.Mesh) => boolean) | undefined;
  #getAllowedAxisMask: ((targets: GizmoTargetEntry[], mode: GizmoMode) => number) | undefined;
  #resolveViewAtPoint:
    | ((clientX: number, clientY: number, out: ViewportViewRegion) => boolean)
    | undefined;
  #dragCloned: boolean = false;

  #visuals: GizmoVisuals;
  #hitTester: GizmoHitTester;
  #abortController: AbortController = new AbortController();
  #unsubscribers: Array<() => void> = [];

  #snapConfig: GizmoSnapConfig = { ...GIZMO_SNAP_DEFAULTS };
  #activeAxis: GizmoAxis = GIZMO_AXIS.NONE;
  #currentAxisMask: number = GIZMO_AXIS_MASK.ALL;
  #isDragging: boolean = false;
  #lastDragEndMs: number = -Infinity;
  #dragMergeKey: string = '';
  #dragTargets: DragTargetSnapshot[] = [];

  // Reusable Zero-GC scratch buffers
  #projViewScratch: Float32Array = new Float32Array(16);
  #invViewProj: Float32Array = new Float32Array(16);
  #rayOrigin: Float32Array = new Float32Array(3);
  #rayDir: Float32Array = new Float32Array(3);
  #pivotPos: Float32Array = new Float32Array(3);
  #dragPivotPos: Float32Array = new Float32Array(3);
  #orbitDeltaScratch: Float32Array = new Float32Array(3);
  #cameraPos: Float32Array = new Float32Array(3);
  #rayCameraPos: Float32Array = new Float32Array(3);
  #hoverViewRegion: ViewportViewRegion = {
    view: null,
    paneLeft: 0,
    paneTop: 0,
    paneWidth: 0,
    paneHeight: 0,
    cameraX: 0,
    cameraY: 0,
    cameraZ: 0,
  };
  #dragViewRegion: ViewportViewRegion = {
    view: null,
    paneLeft: 0,
    paneTop: 0,
    paneWidth: 0,
    paneHeight: 0,
    cameraX: 0,
    cameraY: 0,
    cameraZ: 0,
  };
  #hasDragViewRegion: boolean = false;
  #axisDir: Float32Array = new Float32Array(3);
  #planeNormal: Float32Array = new Float32Array(3);
  #startHit: Float32Array = new Float32Array(3);
  #liveWorldMatScratch: Float32Array = new Float32Array(16);
  #currentHit: Float32Array = new Float32Array(3);
  #startVec: Float32Array = new Float32Array(3);
  #currentVec: Float32Array = new Float32Array(3);
  #hitAxisX: Float32Array = new Float32Array(3);
  #hitAxisY: Float32Array = new Float32Array(3);
  #hitAxisZ: Float32Array = new Float32Array(3);
  #dragAxisX: Float32Array = new Float32Array(3);
  #dragAxisY: Float32Array = new Float32Array(3);
  #dragAxisZ: Float32Array = new Float32Array(3);
  #worldPosScratch: Float32Array = new Float32Array(3);
  #worldEulerScratch: Float32Array = new Float32Array(3);
  #localDeltaScratch: Float32Array = new Float32Array(3);
  #rotDeltaMat3: Float32Array = new Float32Array(9);
  #rotWorldMat3: Float32Array = new Float32Array(9);
  #rotLocalMat3: Float32Array = new Float32Array(9);
  #rotEulerScratch: Float32Array = new Float32Array(3);
  #currentScreenScale: number = 1;
  #startAxisParam: number = 0;
  #hoverCursorApplied: boolean = false;

  constructor(options: TransformGizmoOptions) {
    this.#scene = options.scene;
    this.#view = options.view;
    this.#camera = options.camera;
    this.#canvas = options.canvas;
    this.#state = options.state;
    this.#eventBus = options.eventBus;
    this.#getSelectedTargets = options.getSelectedTargets;
    this.#onApplyTransforms = options.onApplyTransforms;
    this.#onDuplicateForDrag = options.onDuplicateForDrag;
    this.#onDragFeedback = options.onDragFeedback;
    this.#isScaleLocked = options.isScaleLocked;
    this.#getAllowedAxisMask = options.getAllowedAxisMask;
    this.#resolveViewAtPoint = options.resolveViewAtPoint;

    this.#visuals = new GizmoVisuals(options.redGPUContext, options.scene);
    this.#hitTester = new GizmoHitTester(this.#hitAxisX, this.#hitAxisY, this.#hitAxisZ);

    this.#visuals.syncModeVisibility(
      this.#state.gizmoMode,
      this.#isDragging,
      this.#activeAxis,
      this.#currentAxisMask
    );
    this.#bindEvents();
  }

  get isDragging(): boolean {
    return this.#isDragging;
  }

  wasRecentlyDragging(windowMs: number = 250): boolean {
    return this.#isDragging || performance.now() - this.#lastDragEndMs < windowMs;
  }

  get snapEnabled(): boolean {
    return this.#snapConfig.enabled;
  }

  setSnapEnabled(enabled: boolean): void {
    this.#snapConfig.enabled = enabled;
  }

  update(): void {
    const targets = this.#getSelectedTargets();
    if (targets.length === 0 || this.#state.gizmoMode === GIZMO_MODE.SELECT) {
      this.#visuals.setRootVisible(false);
      return;
    }

    const axisMask = this.#resolveAxisMask(targets, this.#state.gizmoMode);
    if (axisMask !== this.#currentAxisMask) {
      this.#currentAxisMask = axisMask;
      this.#visuals.syncModeVisibility(
        this.#state.gizmoMode,
        this.#isDragging,
        this.#activeAxis,
        axisMask
      );
    }

    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    for (let i = 0; i < targets.length; i += 1) {
      this.#readMeshWorldPosition(targets[i].mesh, this.#worldPosScratch);
      sumX += this.#worldPosScratch[0];
      sumY += this.#worldPosScratch[1];
      sumZ += this.#worldPosScratch[2];
    }
    const invCount = 1 / targets.length;
    this.#pivotPos[0] = sumX * invCount;
    this.#pivotPos[1] = sumY * invCount;
    this.#pivotPos[2] = sumZ * invCount;

    let rx = 0;
    let ry = 0;
    let rz = 0;
    if (this.#usesLocalBasis()) {
      const primary = targets[0].mesh;
      const parent = getNodeParent(primary);
      const hasParent = Boolean(parent && parent !== (this.#scene as unknown));
      if (!hasParent) {
        rx = primary.rotationX;
        ry = primary.rotationY;
        rz = primary.rotationZ;
      } else {
        const worldMat = this.#resolveLiveWorldMat4(primary, this.#liveWorldMatScratch);
        if (extractEulerDegFromMat4ColMajor(worldMat, this.#worldEulerScratch)) {
          rx = this.#worldEulerScratch[0];
          ry = this.#worldEulerScratch[1];
          rz = this.#worldEulerScratch[2];
        } else {
          rx = primary.rotationX;
          ry = primary.rotationY;
          rz = primary.rotationZ;
        }
      }
    }

    const cam = this.#camera;
    this.#cameraPos[0] = cam.x;
    this.#cameraPos[1] = cam.y;
    this.#cameraPos[2] = cam.z;

    const screenScale = computeConstantScreenScale(this.#cameraPos, this.#pivotPos, 60, 0.16);
    this.#currentScreenScale = screenScale;
    this.#visuals.setRootTransform(
      this.#pivotPos[0],
      this.#pivotPos[1],
      this.#pivotPos[2],
      rx,
      ry,
      rz,
      screenScale
    );

    if (this.#state.gizmoMode === GIZMO_MODE.ROTATE) {
      this.#resolveCurrentBasis(targets);
      this.#visuals.updateRotateFacing(
        this.#cameraPos,
        this.#pivotPos,
        this.#hitAxisX,
        this.#hitAxisY,
        this.#hitAxisZ
      );
    }
  }

  dispose(): void {
    this.#endDrag();
    this.#abortController.abort();
    for (let i = 0; i < this.#unsubscribers.length; i += 1) {
      this.#unsubscribers[i]();
    }
    this.#unsubscribers.length = 0;
    this.#visuals.dispose();
  }

  #bindEvents(): void {
    const signal = this.#abortController.signal;

    this.#unsubscribers.push(
      this.#eventBus.on(EDITOR_EVENT.GIZMO_MODE_CHANGED, () => {
        if (this.#state.gizmoMode === GIZMO_MODE.SELECT) {
          this.#endDrag();
          this.#visuals.setHoveredAxis(GIZMO_AXIS.NONE);
          this.#visuals.setRootVisible(false);
          this.#canvas.style.cursor = '';
        }
        const targets = this.#getSelectedTargets();
        this.#currentAxisMask = this.#resolveAxisMask(targets, this.#state.gizmoMode);
        this.#visuals.syncModeVisibility(
          this.#state.gizmoMode,
          this.#isDragging,
          this.#activeAxis,
          this.#currentAxisMask
        );
      })
    );

    // Always test gizmo via CPU ray-math first (depth-independent even when embedded inside a mesh)
    this.#canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0 || this.#isDragging) return;
        const hitAxis = this.#hitTestAxis(event.clientX, event.clientY);
        if (hitAxis !== GIZMO_AXIS.NONE) {
          event.stopImmediatePropagation();
          event.preventDefault();
          const cloned = event.altKey ? Boolean(this.#onDuplicateForDrag?.()) : false;
          this.#dragCloned = cloned;
          this.#beginDrag(hitAxis, event.clientX, event.clientY);
        }
      },
      { capture: true, signal }
    );

    this.#canvas.addEventListener(
      'mousedown',
      (event) => {
        if (event.button !== 0) return;
        if (this.#isDragging || this.#hitTestAxis(event.clientX, event.clientY) !== GIZMO_AXIS.NONE) {
          event.stopImmediatePropagation();
        }
      },
      { capture: true, signal }
    );

    this.#canvas.addEventListener(
      'pointermove',
      (event) => {
        if (this.#isDragging || event.buttons !== 0) return;
        const hitAxis = this.#hitTestAxis(event.clientX, event.clientY);
        this.#visuals.setHoveredAxis(hitAxis);
        if (hitAxis !== GIZMO_AXIS.NONE) {
          this.#canvas.style.cursor = 'grab';
          this.#hoverCursorApplied = true;
        } else if (this.#hoverCursorApplied) {
          this.#canvas.style.cursor = '';
          this.#hoverCursorApplied = false;
        }
      },
      { signal }
    );

    this.#canvas.addEventListener(
      'pointerleave',
      () => {
        if (!this.#isDragging) {
          this.#visuals.setHoveredAxis(GIZMO_AXIS.NONE);
          if (this.#hoverCursorApplied) {
            this.#canvas.style.cursor = '';
            this.#hoverCursorApplied = false;
          }
        }
      },
      { signal }
    );

    window.addEventListener(
      'pointermove',
      (event) => {
        if (!this.#isDragging) return;
        this.#updateDrag(event.clientX, event.clientY, event.ctrlKey || event.metaKey);
      },
      { signal }
    );

    window.addEventListener(
      'pointerup',
      () => {
        if (this.#isDragging) {
          this.#endDrag();
        }
      },
      { signal }
    );

    window.addEventListener(
      'pointercancel',
      () => {
        if (this.#isDragging) {
          this.#endDrag();
        }
      },
      { signal }
    );
  }

  #resolveProjectionViewMatrix(view: RedGPU.Display.View3D): Float32Array | null {
    return resolveViewProjectionViewMatrix(view, this.#projViewScratch);
  }

  #computeMouseRay(clientX: number, clientY: number): boolean {
    let region: ViewportViewRegion | null = null;
    if (this.#isDragging && this.#hasDragViewRegion && this.#dragViewRegion.view) {
      region = this.#dragViewRegion;
    } else if (this.#resolveViewAtPoint?.(clientX, clientY, this.#hoverViewRegion)) {
      if (this.#hoverViewRegion.view) {
        region = this.#hoverViewRegion;
      }
    }

    if (region && region.view && region.paneWidth > 0 && region.paneHeight > 0) {
      const ndcX = ((clientX - region.paneLeft) / region.paneWidth) * 2 - 1;
      const ndcY = 1 - ((clientY - region.paneTop) / region.paneHeight) * 2;
      const projView = this.#resolveProjectionViewMatrix(region.view);
      if (!projView || !invertMat4ColMajor(projView, this.#invViewProj)) return false;
      this.#rayCameraPos[0] = region.cameraX;
      this.#rayCameraPos[1] = region.cameraY;
      this.#rayCameraPos[2] = region.cameraZ;
      return screenToWorldRay(ndcX, ndcY, this.#invViewProj, this.#rayOrigin, this.#rayDir);
    }

    const rect = this.#canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;

    const projView = this.#resolveProjectionViewMatrix(this.#view);
    if (!projView || !invertMat4ColMajor(projView, this.#invViewProj)) return false;

    this.#rayCameraPos[0] = this.#cameraPos[0];
    this.#rayCameraPos[1] = this.#cameraPos[1];
    this.#rayCameraPos[2] = this.#cameraPos[2];
    return screenToWorldRay(ndcX, ndcY, this.#invViewProj, this.#rayOrigin, this.#rayDir);
  }

  #getValidModelMatrix(node: unknown): Float32Array | null {
    const mat = (node as { modelMatrix?: Float32Array } | null | undefined)?.modelMatrix;
    if (!mat || mat.length < 16) return null;
    if (
      !Number.isFinite(mat[0]) ||
      !Number.isFinite(mat[5]) ||
      !Number.isFinite(mat[10]) ||
      !Number.isFinite(mat[12]) ||
      !Number.isFinite(mat[13]) ||
      !Number.isFinite(mat[14]) ||
      mat[15] === 0
    ) {
      return null;
    }
    return mat;
  }

  #readMeshWorldPosition(mesh: RedGPU.Display.Mesh, out: Float32Array): void {
    const parent = getNodeParent(mesh);
    const parentMat =
      parent && parent !== (this.#scene as unknown) ? this.#getValidModelMatrix(parent) : null;
    if (parentMat) {
      const x = mesh.x;
      const y = mesh.y;
      const z = mesh.z;
      out[0] = parentMat[0] * x + parentMat[4] * y + parentMat[8] * z + parentMat[12];
      out[1] = parentMat[1] * x + parentMat[5] * y + parentMat[9] * z + parentMat[13];
      out[2] = parentMat[2] * x + parentMat[6] * y + parentMat[10] * z + parentMat[14];
      return;
    }
    out[0] = mesh.x;
    out[1] = mesh.y;
    out[2] = mesh.z;
  }

  #usesLocalBasis(): boolean {
    return (
      this.#state.transformSpace === TRANSFORM_SPACE.LOCAL ||
      this.#state.gizmoMode === GIZMO_MODE.SCALE
    );
  }

  #resolveLiveWorldMat4(mesh: RedGPU.Display.Mesh, outMat4: Float32Array): Float32Array {
    const parent = getNodeParent(mesh);
    const parentMat =
      parent && parent !== (this.#scene as unknown) ? this.#getValidModelMatrix(parent) : null;
    composeLiveWorldMat4ColMajor(
      parentMat,
      mesh.x,
      mesh.y,
      mesh.z,
      mesh.rotationX,
      mesh.rotationY,
      mesh.rotationZ,
      mesh.scaleX,
      mesh.scaleY,
      mesh.scaleZ,
      outMat4
    );
    return outMat4;
  }

  #resolveCurrentBasis(targets: GizmoTargetEntry[]): void {
    if (this.#usesLocalBasis() && targets.length > 0) {
      const m = targets[0].mesh;
      const parent = getNodeParent(m);
      const hasParent = Boolean(parent && parent !== (this.#scene as unknown));
      if (hasParent) {
        const worldMat = this.#resolveLiveWorldMat4(m, this.#liveWorldMatScratch);
        if (
          extractBasisAxisFromMat4ColMajor(worldMat, 0, this.#hitAxisX) &&
          extractBasisAxisFromMat4ColMajor(worldMat, 1, this.#hitAxisY) &&
          extractBasisAxisFromMat4ColMajor(worldMat, 2, this.#hitAxisZ)
        ) {
          return;
        }
      }
      computeLocalAxisFromEulerDeg(m.rotationX, m.rotationY, m.rotationZ, 0, this.#hitAxisX);
      computeLocalAxisFromEulerDeg(m.rotationX, m.rotationY, m.rotationZ, 1, this.#hitAxisY);
      computeLocalAxisFromEulerDeg(m.rotationX, m.rotationY, m.rotationZ, 2, this.#hitAxisZ);
    } else {
      this.#hitAxisX[0] = 1;
      this.#hitAxisX[1] = 0;
      this.#hitAxisX[2] = 0;
      this.#hitAxisY[0] = 0;
      this.#hitAxisY[1] = 1;
      this.#hitAxisY[2] = 0;
      this.#hitAxisZ[0] = 0;
      this.#hitAxisZ[1] = 0;
      this.#hitAxisZ[2] = 1;
    }
  }

  #resolveAxisMask(targets: GizmoTargetEntry[], mode: GizmoMode): number {
    if (!this.#getAllowedAxisMask || targets.length === 0) {
      return GIZMO_AXIS_MASK.ALL;
    }
    return this.#getAllowedAxisMask(targets, mode);
  }

  #hitTestAxis(clientX: number, clientY: number): GizmoAxis {
    if (this.#state.gizmoMode === GIZMO_MODE.SELECT) return GIZMO_AXIS.NONE;
    const targets = this.#getSelectedTargets();
    if (targets.length === 0) return GIZMO_AXIS.NONE;
    if (!this.#computeMouseRay(clientX, clientY)) return GIZMO_AXIS.NONE;

    const axisMask = this.#resolveAxisMask(targets, this.#state.gizmoMode);
    this.#currentAxisMask = axisMask;
    this.#resolveCurrentBasis(targets);
    return this.#hitTester.hitTest(
      this.#state.gizmoMode,
      this.#rayOrigin,
      this.#rayDir,
      this.#pivotPos,
      this.#rayCameraPos,
      this.#currentScreenScale,
      axisMask
    );
  }

  #resolveAxisVector(axis: GizmoAxis, out: Float32Array): void {
    const src =
      axis === GIZMO_AXIS.X
        ? this.#dragAxisX
        : axis === GIZMO_AXIS.Y
          ? this.#dragAxisY
          : this.#dragAxisZ;
    out[0] = src[0];
    out[1] = src[1];
    out[2] = src[2];
  }

  #resolvePlaneNormal(axis: GizmoAxis, out: Float32Array): void {
    if (axis === GIZMO_AXIS.XY) {
      this.#resolveAxisVector(GIZMO_AXIS.Z, out);
    } else if (axis === GIZMO_AXIS.YZ) {
      this.#resolveAxisVector(GIZMO_AXIS.X, out);
    } else if (axis === GIZMO_AXIS.XZ) {
      this.#resolveAxisVector(GIZMO_AXIS.Y, out);
    } else {
      this.#resolveAxisVector(axis, out);
    }
  }

  #beginDrag(axis: GizmoAxis, clientX: number, clientY: number): void {
    const targets = this.#getSelectedTargets();
    if (targets.length === 0) return;

    this.#resolveCurrentBasis(targets);
    this.#dragAxisX.set(this.#hitAxisX);
    this.#dragAxisY.set(this.#hitAxisY);
    this.#dragAxisZ.set(this.#hitAxisZ);
    this.#dragTargets = this.#captureDragTargets(targets);

    if (!this.#computeMouseRay(clientX, clientY)) {
      this.#dragTargets = [];
      return;
    }

    // Freeze drag pivot at drag start so moving the target never causes feedback jitter
    this.#dragPivotPos[0] = this.#pivotPos[0];
    this.#dragPivotPos[1] = this.#pivotPos[1];
    this.#dragPivotPos[2] = this.#pivotPos[2];

    const mode = this.#state.gizmoMode;
    if (!this.#initDragAnchor(mode, axis)) {
      this.#dragTargets = [];
      return;
    }

    this.#isDragging = true;
    this.#lockDragViewRegion();
    this.#activeAxis = axis;
    this.#dragMergeKey = `gizmo-drag-${Date.now()}`;
    this.#visuals.setHoveredAxis(axis);
    this.#visuals.syncRotateVisualState(mode, true, axis, this.#currentAxisMask);
    this.#visuals.syncDragGuideLines(true, axis);

    this.#canvas.style.cursor = 'grabbing';
  }

  #captureDragTargets(targets: GizmoTargetEntry[]): DragTargetSnapshot[] {
    return targets.map((t) => {
      const parent = getNodeParent(t.mesh);
      const parentMat =
        parent && parent !== (this.#scene as unknown) ? this.#getValidModelMatrix(parent) : null;
      const invParentWorld = new Float32Array(16);
      const hasInvParentWorld = parentMat ? invertMat4ColMajor(parentMat, invParentWorld) : false;

      const initial = captureTransform(asTransformTarget(t.mesh));
      const initialWorldPos = new Float32Array(3);
      this.#readMeshWorldPosition(t.mesh, initialWorldPos);
      const initialWorldRot = new Float32Array(9);
      const invParentRot = new Float32Array(9);
      let hasInvParentRot = false;

      const targetWorldMat = this.#getValidModelMatrix(t.mesh);
      if (targetWorldMat && extractOrthonormalMat3FromMat4ColMajor(targetWorldMat, initialWorldRot)) {
        if (parentMat && extractOrthonormalMat3FromMat4ColMajor(parentMat, this.#rotLocalMat3)) {
          transposeMat3ColMajor(this.#rotLocalMat3, invParentRot);
          hasInvParentRot = true;
        }
      } else {
        composeRotationMat3FromEulerDeg(
          initial.rotationX,
          initial.rotationY,
          initial.rotationZ,
          initialWorldRot
        );
      }

      return {
        id: t.id,
        mesh: t.mesh,
        initial,
        hasInvParentWorld,
        invParentWorld,
        initialWorldPos,
        initialWorldRot,
        hasInvParentRot,
        invParentRot,
      };
    });
  }

  #initDragAnchor(mode: GizmoMode, axis: GizmoAxis): boolean {
    if (mode === GIZMO_MODE.ROTATE) {
      this.#resolvePlaneNormal(axis, this.#planeNormal);
      if (
        !intersectRayPlane(
          this.#rayOrigin,
          this.#rayDir,
          this.#dragPivotPos,
          this.#planeNormal,
          this.#startHit
        )
      ) {
        return false;
      }
      this.#startVec[0] = this.#startHit[0] - this.#dragPivotPos[0];
      this.#startVec[1] = this.#startHit[1] - this.#dragPivotPos[1];
      this.#startVec[2] = this.#startHit[2] - this.#dragPivotPos[2];
      return true;
    }

    if (axis === GIZMO_AXIS.XY || axis === GIZMO_AXIS.YZ || axis === GIZMO_AXIS.XZ) {
      this.#resolvePlaneNormal(axis, this.#planeNormal);
      return intersectRayPlane(
        this.#rayOrigin,
        this.#rayDir,
        this.#dragPivotPos,
        this.#planeNormal,
        this.#startHit
      );
    }

    if (axis === GIZMO_AXIS.XYZ) {
      this.#axisDir[0] = 0;
      this.#axisDir[1] = 1;
      this.#axisDir[2] = 0;
    } else {
      this.#resolveAxisVector(axis, this.#axisDir);
    }
    const t = closestPointParamOnAxis(
      this.#rayOrigin,
      this.#rayDir,
      this.#dragPivotPos,
      this.#axisDir
    );
    if (t === null) return false;
    this.#startAxisParam = t;
    return true;
  }

  #lockDragViewRegion(): void {
    if (this.#hoverViewRegion.view) {
      this.#dragViewRegion.view = this.#hoverViewRegion.view;
      this.#dragViewRegion.paneLeft = this.#hoverViewRegion.paneLeft;
      this.#dragViewRegion.paneTop = this.#hoverViewRegion.paneTop;
      this.#dragViewRegion.paneWidth = this.#hoverViewRegion.paneWidth;
      this.#dragViewRegion.paneHeight = this.#hoverViewRegion.paneHeight;
      this.#dragViewRegion.cameraX = this.#hoverViewRegion.cameraX;
      this.#dragViewRegion.cameraY = this.#hoverViewRegion.cameraY;
      this.#dragViewRegion.cameraZ = this.#hoverViewRegion.cameraZ;
      this.#hasDragViewRegion = true;
    } else {
      this.#hasDragViewRegion = false;
    }
  }

  #updateDrag(clientX: number, clientY: number, ctrlSnap: boolean): void {
    if (!this.#computeMouseRay(clientX, clientY)) return;

    const useSnap = this.#state.snapEnabled || this.#snapConfig.enabled || ctrlSnap;
    const mode = this.#state.gizmoMode;
    const axis = this.#activeAxis;
    const batchItems: BatchTransformItem[] = [];
    let feedbackLabel: string | null = '';

    if (mode === GIZMO_MODE.TRANSLATE) {
      feedbackLabel = this.#updateTranslateDrag(axis, useSnap, batchItems);
    } else if (mode === GIZMO_MODE.ROTATE) {
      feedbackLabel = this.#updateRotateDrag(axis, useSnap, batchItems);
    } else if (mode === GIZMO_MODE.SCALE) {
      feedbackLabel = this.#updateScaleDrag(axis, useSnap, batchItems);
    }

    if (feedbackLabel === null) return;

    if (batchItems.length > 0) {
      this.#onApplyTransforms(batchItems, this.#dragMergeKey);
    }

    if (feedbackLabel && this.#onDragFeedback) {
      const prefix = this.#dragCloned ? 'Clone · ' : '';
      this.#onDragFeedback(true, clientX, clientY, `${prefix}${feedbackLabel}`);
    }
  }

  #updateTranslateDrag(
    axis: GizmoAxis,
    useSnap: boolean,
    batchItems: BatchTransformItem[]
  ): string | null {
    let dx = 0;
    let dy = 0;
    let dz = 0;
    let feedbackLabel = '';

    if (axis === GIZMO_AXIS.XY || axis === GIZMO_AXIS.YZ || axis === GIZMO_AXIS.XZ) {
      if (
        !intersectRayPlane(
          this.#rayOrigin,
          this.#rayDir,
          this.#dragPivotPos,
          this.#planeNormal,
          this.#currentHit
        )
      ) {
        return null;
      }
      dx = applySnap(
        this.#currentHit[0] - this.#startHit[0],
        this.#snapConfig.translateStep,
        useSnap
      );
      dy = applySnap(
        this.#currentHit[1] - this.#startHit[1],
        this.#snapConfig.translateStep,
        useSnap
      );
      dz = applySnap(
        this.#currentHit[2] - this.#startHit[2],
        this.#snapConfig.translateStep,
        useSnap
      );
      if (axis === GIZMO_AXIS.XY) {
        feedbackLabel = `X ${formatSignedDelta(dx)}  Y ${formatSignedDelta(dy)}`;
      } else if (axis === GIZMO_AXIS.YZ) {
        feedbackLabel = `Y ${formatSignedDelta(dy)}  Z ${formatSignedDelta(dz)}`;
      } else {
        feedbackLabel = `X ${formatSignedDelta(dx)}  Z ${formatSignedDelta(dz)}`;
      }
    } else {
      const t = closestPointParamOnAxis(
        this.#rayOrigin,
        this.#rayDir,
        this.#dragPivotPos,
        this.#axisDir
      );
      if (t === null) return null;
      const delta = applySnap(t - this.#startAxisParam, this.#snapConfig.translateStep, useSnap);
      dx = this.#axisDir[0] * delta;
      dy = this.#axisDir[1] * delta;
      dz = this.#axisDir[2] * delta;
      feedbackLabel = `${axis.toUpperCase()} ${formatSignedDelta(delta)}`;
    }

    for (let i = 0; i < this.#dragTargets.length; i += 1) {
      const entry = this.#dragTargets[i];
      const prev = captureTransform(asTransformTarget(entry.mesh));
      let localDx = dx;
      let localDy = dy;
      let localDz = dz;
      if (entry.hasInvParentWorld) {
        transformDirectionByMat4ColMajor(
          entry.invParentWorld,
          dx,
          dy,
          dz,
          this.#localDeltaScratch
        );
        localDx = this.#localDeltaScratch[0];
        localDy = this.#localDeltaScratch[1];
        localDz = this.#localDeltaScratch[2];
      }
      const next: TransformSnapshot = {
        ...entry.initial,
        x: entry.initial.x + localDx,
        y: entry.initial.y + localDy,
        z: entry.initial.z + localDz,
      };
      batchItems.push({
        target: asTransformTarget(entry.mesh),
        targetId: entry.id,
        prev,
        next,
      });
    }

    return feedbackLabel;
  }

  #updateRotateDrag(
    axis: GizmoAxis,
    useSnap: boolean,
    batchItems: BatchTransformItem[]
  ): string | null {
    if (
      !intersectRayPlane(
        this.#rayOrigin,
        this.#rayDir,
        this.#dragPivotPos,
        this.#planeNormal,
        this.#currentHit
      )
    ) {
      return null;
    }
    this.#currentVec[0] = this.#currentHit[0] - this.#dragPivotPos[0];
    this.#currentVec[1] = this.#currentHit[1] - this.#dragPivotPos[1];
    this.#currentVec[2] = this.#currentHit[2] - this.#dragPivotPos[2];

    const rawAngle = computeSignedRotationAngleDeg(
      this.#planeNormal,
      this.#startVec,
      this.#currentVec
    );
    const angle = applySnap(rawAngle, this.#snapConfig.rotateStepDeg, useSnap);
    const feedbackLabel = `${axis.toUpperCase()} ${formatSignedDelta(angle, 1)}°`;
    composeAxisAngleMat3Deg(this.#planeNormal, angle, this.#rotDeltaMat3);

    const shouldOrbit = this.#dragTargets.length > 1;
    for (let i = 0; i < this.#dragTargets.length; i += 1) {
      const entry = this.#dragTargets[i];
      const prev = captureTransform(asTransformTarget(entry.mesh));

      multiplyMat3ColMajor(this.#rotDeltaMat3, entry.initialWorldRot, this.#rotWorldMat3);
      if (entry.hasInvParentRot) {
        multiplyMat3ColMajor(entry.invParentRot, this.#rotWorldMat3, this.#rotLocalMat3);
        extractEulerDegFromMat3ColMajor(this.#rotLocalMat3, this.#rotEulerScratch);
      } else {
        extractEulerDegFromMat3ColMajor(this.#rotWorldMat3, this.#rotEulerScratch);
      }

      let nextX = entry.initial.x;
      let nextY = entry.initial.y;
      let nextZ = entry.initial.z;
      if (shouldOrbit) {
        computeOrbitWorldDelta(
          this.#rotDeltaMat3,
          entry.initialWorldPos,
          this.#dragPivotPos,
          this.#orbitDeltaScratch
        );
        let localDx = this.#orbitDeltaScratch[0];
        let localDy = this.#orbitDeltaScratch[1];
        let localDz = this.#orbitDeltaScratch[2];
        if (entry.hasInvParentWorld) {
          transformDirectionByMat4ColMajor(
            entry.invParentWorld,
            localDx,
            localDy,
            localDz,
            this.#localDeltaScratch
          );
          localDx = this.#localDeltaScratch[0];
          localDy = this.#localDeltaScratch[1];
          localDz = this.#localDeltaScratch[2];
        }
        nextX = entry.initial.x + localDx;
        nextY = entry.initial.y + localDy;
        nextZ = entry.initial.z + localDz;
      }

      const next: TransformSnapshot = {
        ...entry.initial,
        x: nextX,
        y: nextY,
        z: nextZ,
        rotationX: this.#rotEulerScratch[0],
        rotationY: this.#rotEulerScratch[1],
        rotationZ: this.#rotEulerScratch[2],
      };
      batchItems.push({
        target: asTransformTarget(entry.mesh),
        targetId: entry.id,
        prev,
        next,
      });
    }

    return feedbackLabel;
  }

  #updateScaleDrag(
    axis: GizmoAxis,
    useSnap: boolean,
    batchItems: BatchTransformItem[]
  ): string | null {
    const t = closestPointParamOnAxis(
      this.#rayOrigin,
      this.#rayDir,
      this.#dragPivotPos,
      this.#axisDir
    );
    if (t === null) return null;
    const delta = applySnap(t - this.#startAxisParam, this.#snapConfig.scaleStep, useSnap);
    const feedbackLabel = `${axis.toUpperCase()} ${formatSignedDelta(delta)}`;

    for (let i = 0; i < this.#dragTargets.length; i += 1) {
      const entry = this.#dragTargets[i];
      const prev = captureTransform(asTransformTarget(entry.mesh));
      const uniformLock = axis !== GIZMO_AXIS.XYZ && Boolean(this.#isScaleLocked?.(entry.mesh));
      let scaleX = entry.initial.scaleX;
      let scaleY = entry.initial.scaleY;
      let scaleZ = entry.initial.scaleZ;

      if (uniformLock) {
        const initAxis =
          axis === GIZMO_AXIS.X
            ? entry.initial.scaleX
            : axis === GIZMO_AXIS.Y
              ? entry.initial.scaleY
              : entry.initial.scaleZ;
        const nextAxis = clampScale(initAxis + delta);
        if (Math.abs(initAxis) > 1e-5) {
          const ratio = nextAxis / initAxis;
          scaleX = axis === GIZMO_AXIS.X ? nextAxis : clampScale(entry.initial.scaleX * ratio);
          scaleY = axis === GIZMO_AXIS.Y ? nextAxis : clampScale(entry.initial.scaleY * ratio);
          scaleZ = axis === GIZMO_AXIS.Z ? nextAxis : clampScale(entry.initial.scaleZ * ratio);
        } else {
          scaleX = clampScale(entry.initial.scaleX + delta);
          scaleY = clampScale(entry.initial.scaleY + delta);
          scaleZ = clampScale(entry.initial.scaleZ + delta);
        }
      } else {
        scaleX =
          axis === GIZMO_AXIS.X || axis === GIZMO_AXIS.XYZ
            ? clampScale(entry.initial.scaleX + delta)
            : entry.initial.scaleX;
        scaleY =
          axis === GIZMO_AXIS.Y || axis === GIZMO_AXIS.XYZ
            ? clampScale(entry.initial.scaleY + delta)
            : entry.initial.scaleY;
        scaleZ =
          axis === GIZMO_AXIS.Z || axis === GIZMO_AXIS.XYZ
            ? clampScale(entry.initial.scaleZ + delta)
            : entry.initial.scaleZ;
      }

      const next: TransformSnapshot = {
        ...entry.initial,
        scaleX,
        scaleY,
        scaleZ,
      };
      batchItems.push({
        target: asTransformTarget(entry.mesh),
        targetId: entry.id,
        prev,
        next,
      });
    }

    return feedbackLabel;
  }

  #endDrag(): void {
    if (!this.#isDragging) return;
    this.#isDragging = false;
    this.#hasDragViewRegion = false;
    this.#dragViewRegion.view = null;
    this.#dragCloned = false;
    this.#lastDragEndMs = performance.now();
    this.#activeAxis = GIZMO_AXIS.NONE;
    this.#dragTargets = [];
    this.#canvas.style.cursor = '';
    this.#visuals.setHoveredAxis(GIZMO_AXIS.NONE);
    this.#visuals.syncRotateVisualState(
      this.#state.gizmoMode,
      false,
      GIZMO_AXIS.NONE,
      this.#currentAxisMask
    );
    this.#visuals.syncDragGuideLines(false, GIZMO_AXIS.NONE);
    this.#onDragFeedback?.(false, 0, 0, '');
  }
}
