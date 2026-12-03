import * as RedGPU from 'redgpu';
import { EditorDebuggerColorMaterial } from './EditorDebuggerColorMaterial';
import { EDITOR_EVENT, EditorEventBus } from '../../core/EditorEventBus';
import { markEditorInternal } from '../../core/EditorInternalTag';
import { EditorState, GIZMO_MODE, TRANSFORM_SPACE } from '../../core/EditorState';
import type { BatchTransformItem } from '../../core/commands/BatchTransformCommand';
import {
  captureTransform,
  type TransformSnapshot,
} from '../../core/commands/SetTransformCommand';
import {
  applySnap,
  clampScale,
  closestPointParamOnAxis,
  composeAxisAngleMat3Deg,
  composeRotationMat3FromEulerDeg,
  computeConstantScreenScale,
  computeLocalAxisFromEulerDeg,
  computeSignedRotationAngleDeg,
  distanceRayToPoint,
  distanceRayToSegment,
  extractBasisAxisFromMat4ColMajor,
  extractEulerDegFromMat3ColMajor,
  extractEulerDegFromMat4ColMajor,
  extractOrthonormalMat3FromMat4ColMajor,
  intersectRayPlane,
  invertMat4ColMajor,
  multiplyMat3ColMajor,
  screenToWorldRay,
  transformDirectionByMat4ColMajor,
  transposeMat3ColMajor,
} from './GizmoMath';
import {
  GIZMO_AXIS,
  GIZMO_COLORS,
  GIZMO_SNAP_DEFAULTS,
  type GizmoAxis,
  type GizmoSnapConfig,
} from './GizmoTypes';

const RAD_TO_DEG = 180 / Math.PI;
const ROTATE_RING_THICKNESS = 0.018;
const ROTATE_FULL_RING_THICKNESS = 0.02;
const ROTATE_SILHOUETTE_RADIUS = 1.055;
const ROTATE_SILHOUETTE_THICKNESS = 0.01;
const ROTATE_SILHOUETTE_COLOR = '#cbd5e1';
const ROTATE_ARC_OPACITY = 0.95;
const ROTATE_DIM_OPACITY = 0.16;
const ROTATE_SILHOUETTE_OPACITY = 0.34;
const ROTATE_SILHOUETTE_DRAG_OPACITY = 0.18;
const GUIDE_LINE_RADIUS = 0.0055;
const GUIDE_LINE_LENGTH = 28;
const GUIDE_LINE_OPACITY = 0.72;

export interface GizmoTargetEntry {
  id: string;
  mesh: RedGPU.Display.Mesh;
}

export interface TransformGizmoOptions {
  redGPUContext: RedGPU.Context.RedGPUContext;
  scene: RedGPU.Display.Scene;
  view: RedGPU.Display.View3D;
  controller: RedGPU.Camera.OrbitController;
  canvas: HTMLCanvasElement;
  state: EditorState;
  eventBus: EditorEventBus;
  getSelectedTargets: () => GizmoTargetEntry[];
  onApplyTransforms: (items: BatchTransformItem[], mergeKey: string) => void;
  onDuplicateForDrag?: () => boolean;
  onDragFeedback?: (active: boolean, clientX: number, clientY: number, label: string) => void;
}

interface AxisMaterialBinding {
  axis: GizmoAxis;
  baseHex: string;
  material: EditorDebuggerColorMaterial;
}

interface DragTargetSnapshot {
  id: string;
  mesh: RedGPU.Display.Mesh;
  initial: TransformSnapshot;
  hasInvParentWorld: boolean;
  invParentWorld: Float32Array;
  initialWorldRot: Float32Array;
  hasInvParentRot: boolean;
  invParentRot: Float32Array;
}

export class TransformGizmo {
  #ctx: RedGPU.Context.RedGPUContext;
  #scene: RedGPU.Display.Scene;
  #view: RedGPU.Display.View3D;
  #controller: RedGPU.Camera.OrbitController;
  #canvas: HTMLCanvasElement;
  #state: EditorState;
  #eventBus: EditorEventBus;
  #getSelectedTargets: () => GizmoTargetEntry[];
  #onApplyTransforms: (items: BatchTransformItem[], mergeKey: string) => void;
  #onDuplicateForDrag: (() => boolean) | undefined;
  #onDragFeedback:
    | ((active: boolean, clientX: number, clientY: number, label: string) => void)
    | undefined;
  #dragCloned: boolean = false;

  #rootGroup: RedGPU.Display.Group3D;
  #translateGroup: RedGPU.Display.Group3D;
  #rotateGroup: RedGPU.Display.Group3D;
  #scaleGroup: RedGPU.Display.Group3D;

  #rotateArcX: RedGPU.Display.Mesh | null = null;
  #rotateArcY: RedGPU.Display.Mesh | null = null;
  #rotateArcZ: RedGPU.Display.Mesh | null = null;
  #rotateFullX: RedGPU.Display.Mesh | null = null;
  #rotateFullY: RedGPU.Display.Mesh | null = null;
  #rotateFullZ: RedGPU.Display.Mesh | null = null;
  #rotateSilhouetteYaw: RedGPU.Display.Group3D | null = null;
  #rotateSilhouetteRing: RedGPU.Display.Mesh | null = null;
  #rotateSilhouetteMat: EditorDebuggerColorMaterial | null = null;
  #guideLineX: RedGPU.Display.Mesh | null = null;
  #guideLineY: RedGPU.Display.Mesh | null = null;
  #guideLineZ: RedGPU.Display.Mesh | null = null;

  #axisMaterials: Map<GizmoAxis, AxisMaterialBinding> = new Map();
  #abortController: AbortController = new AbortController();
  #unsubscribers: Array<() => void> = [];

  #snapConfig: GizmoSnapConfig = { ...GIZMO_SNAP_DEFAULTS };
  #hoveredAxis: GizmoAxis = GIZMO_AXIS.NONE;
  #activeAxis: GizmoAxis = GIZMO_AXIS.NONE;
  #isDragging: boolean = false;
  #lastDragEndMs: number = -Infinity;
  #dragMergeKey: string = '';
  #dragTargets: DragTargetSnapshot[] = [];
  #savedSpeedRotation: number = 3;

  // Reusable Zero-GC scratch buffers
  #invViewProj: Float32Array = new Float32Array(16);
  #rayOrigin: Float32Array = new Float32Array(3);
  #rayDir: Float32Array = new Float32Array(3);
  #pivotPos: Float32Array = new Float32Array(3);
  #dragPivotPos: Float32Array = new Float32Array(3);
  #cameraPos: Float32Array = new Float32Array(3);
  #axisDir: Float32Array = new Float32Array(3);
  #planeNormal: Float32Array = new Float32Array(3);
  #startHit: Float32Array = new Float32Array(3);
  #currentHit: Float32Array = new Float32Array(3);
  #startVec: Float32Array = new Float32Array(3);
  #currentVec: Float32Array = new Float32Array(3);
  #hitSegA: Float32Array = new Float32Array(3);
  #hitSegB: Float32Array = new Float32Array(3);
  #hitAxisX: Float32Array = new Float32Array(3);
  #hitAxisY: Float32Array = new Float32Array(3);
  #hitAxisZ: Float32Array = new Float32Array(3);
  #hitPlanes: Array<{
    axis: GizmoAxis;
    normal: Float32Array;
    u: Float32Array;
    v: Float32Array;
  }>;
  #hitRings: Array<{ axis: GizmoAxis; normal: Float32Array }>;
  #hitLinearAxes: Array<{ axis: GizmoAxis; dir: Float32Array }>;
  #dragAxisX: Float32Array = new Float32Array(3);
  #dragAxisY: Float32Array = new Float32Array(3);
  #dragAxisZ: Float32Array = new Float32Array(3);
  #hitPlanePoint: Float32Array = new Float32Array(3);
  #worldPosScratch: Float32Array = new Float32Array(3);
  #worldEulerScratch: Float32Array = new Float32Array(3);
  #localDeltaScratch: Float32Array = new Float32Array(3);
  #rotDeltaMat3: Float32Array = new Float32Array(9);
  #rotWorldMat3: Float32Array = new Float32Array(9);
  #rotLocalMat3: Float32Array = new Float32Array(9);
  #rotEulerScratch: Float32Array = new Float32Array(3);
  #currentScreenScale: number = 1;
  #startAxisParam: number = 0;

  constructor(options: TransformGizmoOptions) {
    this.#ctx = options.redGPUContext;
    this.#scene = options.scene;
    this.#view = options.view;
    this.#controller = options.controller;
    this.#canvas = options.canvas;
    this.#state = options.state;
    this.#eventBus = options.eventBus;
    this.#getSelectedTargets = options.getSelectedTargets;
    this.#onApplyTransforms = options.onApplyTransforms;
    this.#onDuplicateForDrag = options.onDuplicateForDrag;
    this.#onDragFeedback = options.onDragFeedback;

    this.#hitPlanes = [
      { axis: GIZMO_AXIS.XY, normal: this.#hitAxisZ, u: this.#hitAxisX, v: this.#hitAxisY },
      { axis: GIZMO_AXIS.YZ, normal: this.#hitAxisX, u: this.#hitAxisY, v: this.#hitAxisZ },
      { axis: GIZMO_AXIS.XZ, normal: this.#hitAxisY, u: this.#hitAxisX, v: this.#hitAxisZ },
    ];
    this.#hitRings = [
      { axis: GIZMO_AXIS.X, normal: this.#hitAxisX },
      { axis: GIZMO_AXIS.Y, normal: this.#hitAxisY },
      { axis: GIZMO_AXIS.Z, normal: this.#hitAxisZ },
    ];
    this.#hitLinearAxes = [
      { axis: GIZMO_AXIS.X, dir: this.#hitAxisX },
      { axis: GIZMO_AXIS.Y, dir: this.#hitAxisY },
      { axis: GIZMO_AXIS.Z, dir: this.#hitAxisZ },
    ];

    this.#rootGroup = markEditorInternal(new RedGPU.Display.Group3D('EditorTransformGizmo'));
    this.#translateGroup = markEditorInternal(new RedGPU.Display.Group3D('GizmoTranslate'));
    this.#rotateGroup = markEditorInternal(new RedGPU.Display.Group3D('GizmoRotate'));
    this.#scaleGroup = markEditorInternal(new RedGPU.Display.Group3D('GizmoScale'));

    this.#rootGroup.addChild(this.#translateGroup as unknown as RedGPU.Display.Mesh);
    this.#rootGroup.addChild(this.#rotateGroup as unknown as RedGPU.Display.Mesh);
    this.#rootGroup.addChild(this.#scaleGroup as unknown as RedGPU.Display.Mesh);

    this.#buildTranslateHandles();
    this.#buildRotateHandles();
    this.#buildScaleHandles();
    this.#buildDragGuideLines();

    this.#scene.addChild(this.#rootGroup as unknown as RedGPU.Display.Mesh);
    this.#syncModeVisibility();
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
    if (targets.length === 0) {
      this.#setGroupVisible(this.#rootGroup, false);
      return;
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

    this.#rootGroup.x = this.#pivotPos[0];
    this.#rootGroup.y = this.#pivotPos[1];
    this.#rootGroup.z = this.#pivotPos[2];

    if (this.#state.transformSpace === TRANSFORM_SPACE.LOCAL) {
      const primary = targets[0].mesh;
      const worldMat = this.#getValidModelMatrix(primary);
      if (worldMat && extractEulerDegFromMat4ColMajor(worldMat, this.#worldEulerScratch)) {
        this.#rootGroup.rotationX = this.#worldEulerScratch[0];
        this.#rootGroup.rotationY = this.#worldEulerScratch[1];
        this.#rootGroup.rotationZ = this.#worldEulerScratch[2];
      } else {
        this.#rootGroup.rotationX = primary.rotationX;
        this.#rootGroup.rotationY = primary.rotationY;
        this.#rootGroup.rotationZ = primary.rotationZ;
      }
    } else {
      this.#rootGroup.rotationX = 0;
      this.#rootGroup.rotationY = 0;
      this.#rootGroup.rotationZ = 0;
    }

    const cam = this.#controller.camera;
    this.#cameraPos[0] = cam.x;
    this.#cameraPos[1] = cam.y;
    this.#cameraPos[2] = cam.z;

    const screenScale = computeConstantScreenScale(this.#cameraPos, this.#pivotPos, 60, 0.16);
    this.#currentScreenScale = screenScale;
    this.#rootGroup.scaleX = screenScale;
    this.#rootGroup.scaleY = screenScale;
    this.#rootGroup.scaleZ = screenScale;

    if (this.#state.gizmoMode === GIZMO_MODE.ROTATE) {
      this.#updateRotateFacing(targets);
    }
  }

  dispose(): void {
    this.#endDrag();
    this.#abortController.abort();
    for (let i = 0; i < this.#unsubscribers.length; i += 1) {
      this.#unsubscribers[i]();
    }
    this.#unsubscribers.length = 0;
    this.#scene.removeChild(this.#rootGroup as unknown as RedGPU.Display.Mesh);
    this.#axisMaterials.clear();
  }

  #getOrCreateMaterial(axis: GizmoAxis, hex: string): EditorDebuggerColorMaterial {
    const existing = this.#axisMaterials.get(axis);
    if (existing) return existing.material;
    const material = new EditorDebuggerColorMaterial(this.#ctx, hex);
    this.#axisMaterials.set(axis, { axis, baseHex: hex, material });
    return material;
  }

  #configureHandleMesh(mesh: RedGPU.Display.Mesh): RedGPU.Display.Mesh {
    markEditorInternal(mesh);
    mesh.depthStencilState.depthCompare = 'always';
    mesh.depthStencilState.depthWriteEnabled = false;
    mesh.primitiveState.cullMode = 'none';
    return mesh;
  }

  #buildTranslateHandles(): void {
    const shaftGeo = new RedGPU.Primitive.Cylinder(this.#ctx, 0.032, 0.032, 1.0, 12, 1);
    const tipGeo = new RedGPU.Primitive.Cylinder(this.#ctx, 0.0, 0.095, 0.28, 12, 1);
    const planeGeo = new RedGPU.Primitive.Plane(this.#ctx, 0.28, 0.28);

    // X Axis (+X)
    const matX = this.#getOrCreateMaterial(GIZMO_AXIS.X, GIZMO_COLORS.X);
    const shaftX = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, shaftGeo, matX));
    shaftX.rotationZ = -90;
    shaftX.x = 0.5;
    const tipX = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, tipGeo, matX));
    tipX.rotationZ = -90;
    tipX.x = 1.1;
    this.#translateGroup.addChild(shaftX);
    this.#translateGroup.addChild(tipX);

    // Y Axis (+Y)
    const matY = this.#getOrCreateMaterial(GIZMO_AXIS.Y, GIZMO_COLORS.Y);
    const shaftY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, shaftGeo, matY));
    shaftY.y = 0.5;
    const tipY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, tipGeo, matY));
    tipY.y = 1.1;
    this.#translateGroup.addChild(shaftY);
    this.#translateGroup.addChild(tipY);

    // Z Axis (+Z)
    const matZ = this.#getOrCreateMaterial(GIZMO_AXIS.Z, GIZMO_COLORS.Z);
    const shaftZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, shaftGeo, matZ));
    shaftZ.rotationX = 90;
    shaftZ.z = 0.5;
    const tipZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, tipGeo, matZ));
    tipZ.rotationX = 90;
    tipZ.z = 1.1;
    this.#translateGroup.addChild(shaftZ);
    this.#translateGroup.addChild(tipZ);

    // Planar handles (XY, YZ, XZ)
    const matXY = this.#getOrCreateMaterial(GIZMO_AXIS.XY, GIZMO_COLORS.Z);
    const planeXY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, planeGeo, matXY));
    planeXY.x = 0.35;
    planeXY.y = 0.35;
    this.#translateGroup.addChild(planeXY);

    const matYZ = this.#getOrCreateMaterial(GIZMO_AXIS.YZ, GIZMO_COLORS.X);
    const planeYZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, planeGeo, matYZ));
    planeYZ.rotationY = 90;
    planeYZ.y = 0.35;
    planeYZ.z = 0.35;
    this.#translateGroup.addChild(planeYZ);

    const matXZ = this.#getOrCreateMaterial(GIZMO_AXIS.XZ, GIZMO_COLORS.Y);
    const planeXZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, planeGeo, matXZ));
    planeXZ.rotationX = 90;
    planeXZ.x = 0.35;
    planeXZ.z = 0.35;
    this.#translateGroup.addChild(planeXZ);
  }

  #buildRotateHandles(): void {
    // RedGPU.Primitive.Torus lies on the XZ plane (normal = +Y) with position (-r*sin(theta), 0, -r*cos(theta)).
    // Creating a 180-degree arc from +PI/2 to +3*PI/2 centers the front apex (theta = PI) along +Z.
    const arcGeoX = new RedGPU.Primitive.Torus(
      this.#ctx,
      0.995,
      ROTATE_RING_THICKNESS,
      32,
      10,
      Math.PI * 0.5,
      Math.PI,
      true,
      true
    );
    const arcGeoY = new RedGPU.Primitive.Torus(
      this.#ctx,
      1.0,
      ROTATE_RING_THICKNESS,
      32,
      10,
      Math.PI * 0.5,
      Math.PI,
      true,
      true
    );
    const arcGeoZ = new RedGPU.Primitive.Torus(
      this.#ctx,
      1.005,
      ROTATE_RING_THICKNESS,
      32,
      10,
      Math.PI * 0.5,
      Math.PI,
      true,
      true
    );

    const fullGeoX = new RedGPU.Primitive.Torus(this.#ctx, 0.995, ROTATE_FULL_RING_THICKNESS, 56, 10);
    const fullGeoY = new RedGPU.Primitive.Torus(this.#ctx, 1.0, ROTATE_FULL_RING_THICKNESS, 56, 10);
    const fullGeoZ = new RedGPU.Primitive.Torus(this.#ctx, 1.005, ROTATE_FULL_RING_THICKNESS, 56, 10);

    // X-axis rotation ring (YZ plane, normal = +X): holder rotationZ = -90 maps local +Y->+X, +X->-Y, +Z->+Z
    const matX = this.#getOrCreateMaterial(GIZMO_AXIS.X, GIZMO_COLORS.X);
    const holderX = markEditorInternal(new RedGPU.Display.Group3D('GizmoRotateHolderX'));
    holderX.rotationZ = -90;
    this.#rotateArcX = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, arcGeoX, matX));
    this.#rotateFullX = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, fullGeoX, matX));
    holderX.addChild(this.#rotateArcX);
    holderX.addChild(this.#rotateFullX);
    this.#rotateGroup.addChild(holderX as unknown as RedGPU.Display.Mesh);

    // Y-axis rotation ring (XZ plane, normal = +Y)
    const matY = this.#getOrCreateMaterial(GIZMO_AXIS.Y, GIZMO_COLORS.Y);
    const holderY = markEditorInternal(new RedGPU.Display.Group3D('GizmoRotateHolderY'));
    this.#rotateArcY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, arcGeoY, matY));
    this.#rotateFullY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, fullGeoY, matY));
    holderY.addChild(this.#rotateArcY);
    holderY.addChild(this.#rotateFullY);
    this.#rotateGroup.addChild(holderY as unknown as RedGPU.Display.Mesh);

    // Z-axis rotation ring (XY plane, normal = +Z): holder rotationX = 90 maps local +Y->+Z, +X->+X, +Z->-Y
    const matZ = this.#getOrCreateMaterial(GIZMO_AXIS.Z, GIZMO_COLORS.Z);
    const holderZ = markEditorInternal(new RedGPU.Display.Group3D('GizmoRotateHolderZ'));
    holderZ.rotationX = 90;
    this.#rotateArcZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, arcGeoZ, matZ));
    this.#rotateFullZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, fullGeoZ, matZ));
    holderZ.addChild(this.#rotateArcZ);
    holderZ.addChild(this.#rotateFullZ);
    this.#rotateGroup.addChild(holderZ as unknown as RedGPU.Display.Mesh);

    // Camera-facing outer silhouette ring for clear spherical depth perception
    const silhouetteMat = new EditorDebuggerColorMaterial(this.#ctx, ROTATE_SILHOUETTE_COLOR);
    silhouetteMat.opacity = ROTATE_SILHOUETTE_OPACITY;
    this.#rotateSilhouetteMat = silhouetteMat;

    const silhouetteGeo = new RedGPU.Primitive.Torus(
      this.#ctx,
      ROTATE_SILHOUETTE_RADIUS,
      ROTATE_SILHOUETTE_THICKNESS,
      64,
      8
    );
    const silhouetteYaw = markEditorInternal(new RedGPU.Display.Group3D('GizmoRotateSilhouette'));
    const silhouetteRing = this.#configureHandleMesh(
      new RedGPU.Display.Mesh(this.#ctx, silhouetteGeo, silhouetteMat)
    );
    silhouetteRing.rotationX = 90;
    silhouetteYaw.addChild(silhouetteRing);
    this.#rotateGroup.addChild(silhouetteYaw as unknown as RedGPU.Display.Mesh);
    this.#rotateSilhouetteYaw = silhouetteYaw;
    this.#rotateSilhouetteRing = silhouetteRing;

    this.#syncRotateVisualState();
  }

  #setMeshVisible(mesh: RedGPU.Display.Mesh | null, visible: boolean): void {
    if (!mesh) return;
    const s = visible ? 1 : 0;
    mesh.scaleX = s;
    mesh.scaleY = s;
    mesh.scaleZ = s;
  }

  #syncRotateVisualState(): void {
    const draggingRotate = this.#isDragging && this.#state.gizmoMode === GIZMO_MODE.ROTATE;
    const active = draggingRotate ? this.#activeAxis : GIZMO_AXIS.NONE;

    const applyAxis = (
      axis: GizmoAxis,
      arc: RedGPU.Display.Mesh | null,
      full: RedGPU.Display.Mesh | null
    ) => {
      if (!draggingRotate) {
        this.#setMeshVisible(arc, true);
        this.#setMeshVisible(full, false);
        if (arc) arc.opacity = ROTATE_ARC_OPACITY;
        if (full) full.opacity = 1;
        return;
      }

      const isActive = active === axis;
      this.#setMeshVisible(arc, !isActive);
      this.#setMeshVisible(full, isActive);
      if (arc) arc.opacity = ROTATE_DIM_OPACITY;
      if (full) full.opacity = 1;
    };

    applyAxis(GIZMO_AXIS.X, this.#rotateArcX, this.#rotateFullX);
    applyAxis(GIZMO_AXIS.Y, this.#rotateArcY, this.#rotateFullY);
    applyAxis(GIZMO_AXIS.Z, this.#rotateArcZ, this.#rotateFullZ);

    if (this.#rotateSilhouetteMat) {
      this.#rotateSilhouetteMat.opacity = draggingRotate
        ? ROTATE_SILHOUETTE_DRAG_OPACITY
        : ROTATE_SILHOUETTE_OPACITY;
    }
  }

  #updateRotateFacing(targets: GizmoTargetEntry[]): void {
    const dx = this.#cameraPos[0] - this.#pivotPos[0];
    const dy = this.#cameraPos[1] - this.#pivotPos[1];
    const dz = this.#cameraPos[2] - this.#pivotPos[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;

    const invLen = 1 / len;
    const tx = dx * invLen;
    const ty = dy * invLen;
    const tz = dz * invLen;

    this.#resolveCurrentBasis(targets);
    const cx = tx * this.#hitAxisX[0] + ty * this.#hitAxisX[1] + tz * this.#hitAxisX[2];
    const cy = tx * this.#hitAxisY[0] + ty * this.#hitAxisY[1] + tz * this.#hitAxisY[2];
    const cz = tx * this.#hitAxisZ[0] + ty * this.#hitAxisZ[1] + tz * this.#hitAxisZ[2];

    if (this.#rotateArcY && cx * cx + cz * cz > 1e-6) {
      this.#rotateArcY.rotationY = Math.atan2(cx, cz) * RAD_TO_DEG;
    }
    if (this.#rotateArcX && cy * cy + cz * cz > 1e-6) {
      this.#rotateArcX.rotationY = Math.atan2(-cy, cz) * RAD_TO_DEG;
    }
    if (this.#rotateArcZ && cx * cx + cy * cy > 1e-6) {
      this.#rotateArcZ.rotationY = Math.atan2(cx, -cy) * RAD_TO_DEG;
    }

    if (this.#rotateSilhouetteYaw && this.#rotateSilhouetteRing) {
      const clampedY = cy < -1 ? -1 : cy > 1 ? 1 : cy;
      this.#rotateSilhouetteYaw.rotationY = Math.atan2(cx, cz) * RAD_TO_DEG;
      this.#rotateSilhouetteRing.rotationX = 90 - Math.asin(clampedY) * RAD_TO_DEG;
    }
  }

  #buildScaleHandles(): void {
    const shaftGeo = new RedGPU.Primitive.Cylinder(this.#ctx, 0.032, 0.032, 1.0, 12, 1);
    const cubeGeo = new RedGPU.Primitive.Box(this.#ctx, 0.16, 0.16, 0.16);
    const centerGeo = new RedGPU.Primitive.Box(this.#ctx, 0.22, 0.22, 0.22);

    const matX = this.#getOrCreateMaterial(GIZMO_AXIS.X, GIZMO_COLORS.X);
    const shaftX = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, shaftGeo, matX));
    shaftX.rotationZ = -90;
    shaftX.x = 0.5;
    const tipX = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, cubeGeo, matX));
    tipX.x = 1.05;
    this.#scaleGroup.addChild(shaftX);
    this.#scaleGroup.addChild(tipX);

    const matY = this.#getOrCreateMaterial(GIZMO_AXIS.Y, GIZMO_COLORS.Y);
    const shaftY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, shaftGeo, matY));
    shaftY.y = 0.5;
    const tipY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, cubeGeo, matY));
    tipY.y = 1.05;
    this.#scaleGroup.addChild(shaftY);
    this.#scaleGroup.addChild(tipY);

    const matZ = this.#getOrCreateMaterial(GIZMO_AXIS.Z, GIZMO_COLORS.Z);
    const shaftZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, shaftGeo, matZ));
    shaftZ.rotationX = 90;
    shaftZ.z = 0.5;
    const tipZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, cubeGeo, matZ));
    tipZ.z = 1.05;
    this.#scaleGroup.addChild(shaftZ);
    this.#scaleGroup.addChild(tipZ);

    const matXYZ = this.#getOrCreateMaterial(GIZMO_AXIS.XYZ, GIZMO_COLORS.XYZ);
    const centerCube = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, centerGeo, matXYZ));
    this.#scaleGroup.addChild(centerCube);
  }

  #buildDragGuideLines(): void {
    const lineGeo = new RedGPU.Primitive.Cylinder(
      this.#ctx,
      GUIDE_LINE_RADIUS,
      GUIDE_LINE_RADIUS,
      GUIDE_LINE_LENGTH,
      6,
      1
    );

    const matX = new EditorDebuggerColorMaterial(this.#ctx, GIZMO_COLORS.X);
    matX.opacity = GUIDE_LINE_OPACITY;
    const lineX = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, lineGeo, matX));
    lineX.rotationZ = -90;
    this.#rootGroup.addChild(lineX);
    this.#guideLineX = lineX;

    const matY = new EditorDebuggerColorMaterial(this.#ctx, GIZMO_COLORS.Y);
    matY.opacity = GUIDE_LINE_OPACITY;
    const lineY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, lineGeo, matY));
    this.#rootGroup.addChild(lineY);
    this.#guideLineY = lineY;

    const matZ = new EditorDebuggerColorMaterial(this.#ctx, GIZMO_COLORS.Z);
    matZ.opacity = GUIDE_LINE_OPACITY;
    const lineZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, lineGeo, matZ));
    lineZ.rotationX = 90;
    this.#rootGroup.addChild(lineZ);
    this.#guideLineZ = lineZ;

    this.#syncDragGuideLines();
  }

  #syncDragGuideLines(): void {
    if (!this.#isDragging) {
      this.#setMeshVisible(this.#guideLineX, false);
      this.#setMeshVisible(this.#guideLineY, false);
      this.#setMeshVisible(this.#guideLineZ, false);
      return;
    }

    const active = this.#activeAxis;
    const showX =
      active === GIZMO_AXIS.X ||
      active === GIZMO_AXIS.XY ||
      active === GIZMO_AXIS.XZ ||
      active === GIZMO_AXIS.XYZ;
    const showY =
      active === GIZMO_AXIS.Y ||
      active === GIZMO_AXIS.XY ||
      active === GIZMO_AXIS.YZ ||
      active === GIZMO_AXIS.XYZ;
    const showZ =
      active === GIZMO_AXIS.Z ||
      active === GIZMO_AXIS.YZ ||
      active === GIZMO_AXIS.XZ ||
      active === GIZMO_AXIS.XYZ;

    this.#setMeshVisible(this.#guideLineX, showX);
    this.#setMeshVisible(this.#guideLineY, showY);
    this.#setMeshVisible(this.#guideLineZ, showZ);
  }

  #bindEvents(): void {
    const signal = this.#abortController.signal;

    this.#unsubscribers.push(
      this.#eventBus.on(EDITOR_EVENT.GIZMO_MODE_CHANGED, () => {
        this.#syncModeVisibility();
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
        if (this.#isDragging) return;
        const hitAxis = this.#hitTestAxis(event.clientX, event.clientY);
        this.#setHoveredAxis(hitAxis);
        this.#canvas.style.cursor = hitAxis !== GIZMO_AXIS.NONE ? 'grab' : '';
      },
      { signal }
    );

    this.#canvas.addEventListener(
      'pointerleave',
      () => {
        if (!this.#isDragging) {
          this.#setHoveredAxis(GIZMO_AXIS.NONE);
          this.#canvas.style.cursor = '';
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

  #syncModeVisibility(): void {
    const mode = this.#state.gizmoMode;
    this.#setGroupVisible(this.#translateGroup, mode === GIZMO_MODE.TRANSLATE);
    this.#setGroupVisible(this.#rotateGroup, mode === GIZMO_MODE.ROTATE);
    this.#setGroupVisible(this.#scaleGroup, mode === GIZMO_MODE.SCALE);
    this.#syncRotateVisualState();
    this.#syncDragGuideLines();
  }

  #setGroupVisible(group: RedGPU.Display.Group3D, visible: boolean): void {
    const s = visible ? 1 : 0;
    group.scaleX = s;
    group.scaleY = s;
    group.scaleZ = s;
  }

  #setHoveredAxis(axis: GizmoAxis): void {
    if (this.#hoveredAxis === axis) return;
    const prev = this.#axisMaterials.get(this.#hoveredAxis);
    if (prev) {
      prev.material.color.setColorByHEX(prev.baseHex);
    }
    this.#hoveredAxis = axis;
    const next = this.#axisMaterials.get(axis);
    if (next) {
      next.material.color.setColorByHEX(GIZMO_COLORS.HOVER);
    }
  }

  #computeMouseRay(clientX: number, clientY: number): boolean {
    const rect = this.#canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;

    const projView = this.#view.noneJitterProjectionViewMatrix as Float32Array;
    if (!invertMat4ColMajor(projView, this.#invViewProj)) return false;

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
    const parent = (mesh as unknown as { parent?: unknown }).parent;
    const parentMat = parent && parent !== (this.#scene as unknown)
      ? this.#getValidModelMatrix(parent)
      : null;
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

  #resolveCurrentBasis(targets: GizmoTargetEntry[]): void {
    if (this.#state.transformSpace === TRANSFORM_SPACE.LOCAL && targets.length > 0) {
      const m = targets[0].mesh;
      const worldMat = this.#getValidModelMatrix(m);
      if (
        worldMat &&
        extractBasisAxisFromMat4ColMajor(worldMat, 0, this.#hitAxisX) &&
        extractBasisAxisFromMat4ColMajor(worldMat, 1, this.#hitAxisY) &&
        extractBasisAxisFromMat4ColMajor(worldMat, 2, this.#hitAxisZ)
      ) {
        return;
      }
      computeLocalAxisFromEulerDeg(m.rotationX, m.rotationY, m.rotationZ, 0, this.#hitAxisX);
      computeLocalAxisFromEulerDeg(m.rotationX, m.rotationY, m.rotationZ, 1, this.#hitAxisY);
      computeLocalAxisFromEulerDeg(m.rotationX, m.rotationY, m.rotationZ, 2, this.#hitAxisZ);
    } else {
      this.#hitAxisX[0] = 1; this.#hitAxisX[1] = 0; this.#hitAxisX[2] = 0;
      this.#hitAxisY[0] = 0; this.#hitAxisY[1] = 1; this.#hitAxisY[2] = 0;
      this.#hitAxisZ[0] = 0; this.#hitAxisZ[1] = 0; this.#hitAxisZ[2] = 1;
    }
  }

  #hitTestAxis(clientX: number, clientY: number): GizmoAxis {
    const targets = this.#getSelectedTargets();
    if (targets.length === 0) return GIZMO_AXIS.NONE;
    if (!this.#computeMouseRay(clientX, clientY)) return GIZMO_AXIS.NONE;

    this.#resolveCurrentBasis(targets);
    const s = this.#currentScreenScale;
    const px = this.#pivotPos[0];
    const py = this.#pivotPos[1];
    const pz = this.#pivotPos[2];
    const mode = this.#state.gizmoMode;

    if (mode === GIZMO_MODE.TRANSLATE) {
      // 1. Planar handles (XY, YZ, XZ)
      const planeMin = 0.16 * s;
      const planeMax = 0.54 * s;
      for (let i = 0; i < this.#hitPlanes.length; i += 1) {
        const p = this.#hitPlanes[i];
        if (intersectRayPlane(this.#rayOrigin, this.#rayDir, this.#pivotPos, p.normal, this.#hitPlanePoint)) {
          const dx = this.#hitPlanePoint[0] - px;
          const dy = this.#hitPlanePoint[1] - py;
          const dz = this.#hitPlanePoint[2] - pz;
          const uCoord = dx * p.u[0] + dy * p.u[1] + dz * p.u[2];
          const vCoord = dx * p.v[0] + dy * p.v[1] + dz * p.v[2];
          if (uCoord >= planeMin && uCoord <= planeMax && vCoord >= planeMin && vCoord <= planeMax) {
            return p.axis;
          }
        }
      }

      // 2. Axis arrows (X, Y, Z)
      return this.#hitTestLinearAxes(0.08 * s, 1.28 * s, 0.16 * s);
    }

    if (mode === GIZMO_MODE.ROTATE) {
      const ringRadius = 1.0 * s;
      const ringThreshold = 0.18 * s;
      const camDx = this.#cameraPos[0] - px;
      const camDy = this.#cameraPos[1] - py;
      const camDz = this.#cameraPos[2] - pz;
      const camLen = Math.hypot(camDx, camDy, camDz);
      const invCamLen = camLen > 1e-6 ? 1 / camLen : 0;
      const toCamX = camDx * invCamLen;
      const toCamY = camDy * invCamLen;
      const toCamZ = camDz * invCamLen;
      const frontMargin = -0.22 * s;

      // Closest point on ray to pivot (fallback projection for grazing/edge-on ring views)
      const toPivotX = px - this.#rayOrigin[0];
      const toPivotY = py - this.#rayOrigin[1];
      const toPivotZ = pz - this.#rayOrigin[2];
      const tPivot = Math.max(
        0,
        toPivotX * this.#rayDir[0] + toPivotY * this.#rayDir[1] + toPivotZ * this.#rayDir[2]
      );
      const nearX = this.#rayOrigin[0] + this.#rayDir[0] * tPivot - px;
      const nearY = this.#rayOrigin[1] + this.#rayDir[1] * tPivot - py;
      const nearZ = this.#rayOrigin[2] + this.#rayDir[2] * tPivot - pz;

      let bestAxis: GizmoAxis = GIZMO_AXIS.NONE;
      let bestDist = ringThreshold;

      for (let i = 0; i < this.#hitRings.length; i += 1) {
        const r = this.#hitRings[i];
        const nx = r.normal[0];
        const ny = r.normal[1];
        const nz = r.normal[2];
        const rayDotN = Math.abs(
          this.#rayDir[0] * nx + this.#rayDir[1] * ny + this.#rayDir[2] * nz
        );

        let hx = 0;
        let hy = 0;
        let hz = 0;
        let hasCandidate = false;

        if (
          rayDotN > 0.15 &&
          intersectRayPlane(this.#rayOrigin, this.#rayDir, this.#pivotPos, r.normal, this.#hitPlanePoint)
        ) {
          hx = this.#hitPlanePoint[0] - px;
          hy = this.#hitPlanePoint[1] - py;
          hz = this.#hitPlanePoint[2] - pz;
          hasCandidate = true;
        } else {
          // Grazing angle: project ray's closest point to pivot onto the ring plane
          const projDot = nearX * nx + nearY * ny + nearZ * nz;
          hx = nearX - projDot * nx;
          hy = nearY - projDot * ny;
          hz = nearZ - projDot * nz;
          hasCandidate = true;
        }

        if (!hasCandidate) continue;
        const hLen = Math.hypot(hx, hy, hz);
        if (hLen < 1e-5) continue;

        const scaleToRing = ringRadius / hLen;
        const rx = hx * scaleToRing;
        const ry = hy * scaleToRing;
        const rz = hz * scaleToRing;

        // Ignore clicks on the hidden back hemisphere of the rotate rings
        if (invCamLen > 0 && rx * toCamX + ry * toCamY + rz * toCamZ < frontMargin) {
          continue;
        }

        this.#hitPlanePoint[0] = px + rx;
        this.#hitPlanePoint[1] = py + ry;
        this.#hitPlanePoint[2] = pz + rz;
        const rayDist = distanceRayToPoint(this.#rayOrigin, this.#rayDir, this.#hitPlanePoint);
        if (rayDist < bestDist) {
          bestDist = rayDist;
          bestAxis = r.axis;
        }
      }
      return bestAxis;
    }

    // Scale mode: center uniform cube first, then X/Y/Z handles
    if (distanceRayToPoint(this.#rayOrigin, this.#rayDir, this.#pivotPos) <= 0.24 * s) {
      return GIZMO_AXIS.XYZ;
    }
    return this.#hitTestLinearAxes(0.12 * s, 1.18 * s, 0.16 * s);
  }

  #hitTestLinearAxes(
    startOffset: number,
    endOffset: number,
    threshold: number
  ): GizmoAxis {
    const px = this.#pivotPos[0];
    const py = this.#pivotPos[1];
    const pz = this.#pivotPos[2];
    let bestAxis: GizmoAxis = GIZMO_AXIS.NONE;
    let bestDist = threshold;

    for (let i = 0; i < this.#hitLinearAxes.length; i += 1) {
      const a = this.#hitLinearAxes[i];
      this.#hitSegA[0] = px + a.dir[0] * startOffset;
      this.#hitSegA[1] = py + a.dir[1] * startOffset;
      this.#hitSegA[2] = pz + a.dir[2] * startOffset;
      this.#hitSegB[0] = px + a.dir[0] * endOffset;
      this.#hitSegB[1] = py + a.dir[1] * endOffset;
      this.#hitSegB[2] = pz + a.dir[2] * endOffset;

      const dist = distanceRayToSegment(this.#rayOrigin, this.#rayDir, this.#hitSegA, this.#hitSegB);
      if (dist < bestDist) {
        bestDist = dist;
        bestAxis = a.axis;
      }
    }
    return bestAxis;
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

    this.#dragTargets = targets.map((t) => {
      const parent = (t.mesh as unknown as { parent?: unknown }).parent;
      const parentMat = parent && parent !== (this.#scene as unknown)
        ? this.#getValidModelMatrix(parent)
        : null;
      const invParentWorld = new Float32Array(16);
      const hasInvParentWorld = parentMat ? invertMat4ColMajor(parentMat, invParentWorld) : false;

      const initial = captureTransform(t.mesh as unknown as TransformSnapshot);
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
        initialWorldRot,
        hasInvParentRot,
        invParentRot,
      };
    });

    if (!this.#computeMouseRay(clientX, clientY)) {
      this.#dragTargets = [];
      return;
    }

    // Freeze drag pivot at drag start so moving the target never causes feedback jitter
    this.#dragPivotPos[0] = this.#pivotPos[0];
    this.#dragPivotPos[1] = this.#pivotPos[1];
    this.#dragPivotPos[2] = this.#pivotPos[2];

    const mode = this.#state.gizmoMode;
    if (mode === GIZMO_MODE.ROTATE) {
      this.#resolvePlaneNormal(axis, this.#planeNormal);
      if (!intersectRayPlane(this.#rayOrigin, this.#rayDir, this.#dragPivotPos, this.#planeNormal, this.#startHit)) {
        this.#dragTargets = [];
        return;
      }
      this.#startVec[0] = this.#startHit[0] - this.#dragPivotPos[0];
      this.#startVec[1] = this.#startHit[1] - this.#dragPivotPos[1];
      this.#startVec[2] = this.#startHit[2] - this.#dragPivotPos[2];
    } else if (
      axis === GIZMO_AXIS.XY ||
      axis === GIZMO_AXIS.YZ ||
      axis === GIZMO_AXIS.XZ
    ) {
      this.#resolvePlaneNormal(axis, this.#planeNormal);
      if (!intersectRayPlane(this.#rayOrigin, this.#rayDir, this.#dragPivotPos, this.#planeNormal, this.#startHit)) {
        this.#dragTargets = [];
        return;
      }
    } else if (axis === GIZMO_AXIS.XYZ) {
      this.#axisDir[0] = 0;
      this.#axisDir[1] = 1;
      this.#axisDir[2] = 0;
      const t = closestPointParamOnAxis(this.#rayOrigin, this.#rayDir, this.#dragPivotPos, this.#axisDir);
      if (t === null) {
        this.#dragTargets = [];
        return;
      }
      this.#startAxisParam = t;
    } else {
      this.#resolveAxisVector(axis, this.#axisDir);
      const t = closestPointParamOnAxis(this.#rayOrigin, this.#rayDir, this.#dragPivotPos, this.#axisDir);
      if (t === null) {
        this.#dragTargets = [];
        return;
      }
      this.#startAxisParam = t;
    }

    this.#isDragging = true;
    this.#activeAxis = axis;
    this.#dragMergeKey = `gizmo-drag-${Date.now()}`;
    this.#setHoveredAxis(axis);
    this.#syncRotateVisualState();
    this.#syncDragGuideLines();

    this.#savedSpeedRotation = this.#controller.speedRotation;
    this.#controller.speedRotation = 0.01;
    this.#canvas.style.cursor = 'grabbing';
  }

  #updateDrag(clientX: number, clientY: number, ctrlSnap: boolean): void {
    if (!this.#computeMouseRay(clientX, clientY)) return;

    const useSnap = this.#state.snapEnabled || this.#snapConfig.enabled || ctrlSnap;
    const mode = this.#state.gizmoMode;
    const axis = this.#activeAxis;
    const batchItems: BatchTransformItem[] = [];
    let feedbackLabel = '';
    const fmtSigned = (v: number, digits: number = 2): string =>
      `${v >= 0 ? '+' : ''}${v.toFixed(digits)}`;

    if (mode === GIZMO_MODE.TRANSLATE) {
      let dx = 0;
      let dy = 0;
      let dz = 0;

      if (axis === GIZMO_AXIS.XY || axis === GIZMO_AXIS.YZ || axis === GIZMO_AXIS.XZ) {
        if (!intersectRayPlane(this.#rayOrigin, this.#rayDir, this.#dragPivotPos, this.#planeNormal, this.#currentHit)) {
          return;
        }
        dx = applySnap(this.#currentHit[0] - this.#startHit[0], this.#snapConfig.translateStep, useSnap);
        dy = applySnap(this.#currentHit[1] - this.#startHit[1], this.#snapConfig.translateStep, useSnap);
        dz = applySnap(this.#currentHit[2] - this.#startHit[2], this.#snapConfig.translateStep, useSnap);
        if (axis === GIZMO_AXIS.XY) {
          feedbackLabel = `X ${fmtSigned(dx)}  Y ${fmtSigned(dy)}`;
        } else if (axis === GIZMO_AXIS.YZ) {
          feedbackLabel = `Y ${fmtSigned(dy)}  Z ${fmtSigned(dz)}`;
        } else {
          feedbackLabel = `X ${fmtSigned(dx)}  Z ${fmtSigned(dz)}`;
        }
      } else {
        const t = closestPointParamOnAxis(this.#rayOrigin, this.#rayDir, this.#dragPivotPos, this.#axisDir);
        if (t === null) return;
        const delta = applySnap(t - this.#startAxisParam, this.#snapConfig.translateStep, useSnap);
        dx = this.#axisDir[0] * delta;
        dy = this.#axisDir[1] * delta;
        dz = this.#axisDir[2] * delta;
        feedbackLabel = `${axis.toUpperCase()} ${fmtSigned(delta)}`;
      }

      for (let i = 0; i < this.#dragTargets.length; i += 1) {
        const entry = this.#dragTargets[i];
        const prev = captureTransform(entry.mesh as unknown as TransformSnapshot);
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
          target: entry.mesh as unknown as TransformSnapshot,
          targetId: entry.id,
          prev,
          next,
        });
      }
    } else if (mode === GIZMO_MODE.ROTATE) {
      if (!intersectRayPlane(this.#rayOrigin, this.#rayDir, this.#dragPivotPos, this.#planeNormal, this.#currentHit)) {
        return;
      }
      this.#currentVec[0] = this.#currentHit[0] - this.#dragPivotPos[0];
      this.#currentVec[1] = this.#currentHit[1] - this.#dragPivotPos[1];
      this.#currentVec[2] = this.#currentHit[2] - this.#dragPivotPos[2];

      const rawAngle = computeSignedRotationAngleDeg(this.#planeNormal, this.#startVec, this.#currentVec);
      const angle = applySnap(rawAngle, this.#snapConfig.rotateStepDeg, useSnap);
      feedbackLabel = `${axis.toUpperCase()} ${fmtSigned(angle, 1)}°`;
      composeAxisAngleMat3Deg(this.#planeNormal, angle, this.#rotDeltaMat3);

      for (let i = 0; i < this.#dragTargets.length; i += 1) {
        const entry = this.#dragTargets[i];
        const prev = captureTransform(entry.mesh as unknown as TransformSnapshot);

        multiplyMat3ColMajor(this.#rotDeltaMat3, entry.initialWorldRot, this.#rotWorldMat3);
        if (entry.hasInvParentRot) {
          multiplyMat3ColMajor(entry.invParentRot, this.#rotWorldMat3, this.#rotLocalMat3);
          extractEulerDegFromMat3ColMajor(this.#rotLocalMat3, this.#rotEulerScratch);
        } else {
          extractEulerDegFromMat3ColMajor(this.#rotWorldMat3, this.#rotEulerScratch);
        }

        const next: TransformSnapshot = {
          ...entry.initial,
          rotationX: this.#rotEulerScratch[0],
          rotationY: this.#rotEulerScratch[1],
          rotationZ: this.#rotEulerScratch[2],
        };
        batchItems.push({
          target: entry.mesh as unknown as TransformSnapshot,
          targetId: entry.id,
          prev,
          next,
        });
      }
    } else if (mode === GIZMO_MODE.SCALE) {
      const t = closestPointParamOnAxis(this.#rayOrigin, this.#rayDir, this.#dragPivotPos, this.#axisDir);
      if (t === null) return;
      const delta = applySnap(t - this.#startAxisParam, this.#snapConfig.scaleStep, useSnap);
      feedbackLabel = `${axis.toUpperCase()} ${fmtSigned(delta)}`;

      for (let i = 0; i < this.#dragTargets.length; i += 1) {
        const entry = this.#dragTargets[i];
        const prev = captureTransform(entry.mesh as unknown as TransformSnapshot);
        const next: TransformSnapshot = {
          ...entry.initial,
          scaleX:
            axis === GIZMO_AXIS.X || axis === GIZMO_AXIS.XYZ
              ? clampScale(entry.initial.scaleX + delta)
              : entry.initial.scaleX,
          scaleY:
            axis === GIZMO_AXIS.Y || axis === GIZMO_AXIS.XYZ
              ? clampScale(entry.initial.scaleY + delta)
              : entry.initial.scaleY,
          scaleZ:
            axis === GIZMO_AXIS.Z || axis === GIZMO_AXIS.XYZ
              ? clampScale(entry.initial.scaleZ + delta)
              : entry.initial.scaleZ,
        };
        batchItems.push({
          target: entry.mesh as unknown as TransformSnapshot,
          targetId: entry.id,
          prev,
          next,
        });
      }
    }

    if (batchItems.length > 0) {
      this.#onApplyTransforms(batchItems, this.#dragMergeKey);
    }

    if (feedbackLabel && this.#onDragFeedback) {
      const prefix = this.#dragCloned ? 'Clone · ' : '';
      this.#onDragFeedback(true, clientX, clientY, `${prefix}${feedbackLabel}`);
    }
  }

  #endDrag(): void {
    if (!this.#isDragging) return;
    this.#isDragging = false;
    this.#dragCloned = false;
    this.#lastDragEndMs = performance.now();
    this.#activeAxis = GIZMO_AXIS.NONE;
    this.#dragTargets = [];
    this.#controller.speedRotation = this.#savedSpeedRotation;
    this.#canvas.style.cursor = '';
    this.#setHoveredAxis(GIZMO_AXIS.NONE);
    this.#syncRotateVisualState();
    this.#syncDragGuideLines();
    this.#onDragFeedback?.(false, 0, 0, '');
  }
}
