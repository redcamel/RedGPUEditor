import * as RedGPU from 'redgpu';
import { EditorDebuggerColorMaterial } from './EditorDebuggerColorMaterial';
import { markEditorInternal } from '../../core/EditorInternalTag';
import type { GizmoMode } from '../../core/EditorEventBus';
import { GIZMO_MODE } from '../../core/EditorState';
import { asRedGPUMesh } from '../redgpuInternalTypes';
import { GIZMO_AXIS, GIZMO_AXIS_MASK, GIZMO_COLORS, type GizmoAxis } from './GizmoTypes';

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

interface AxisMaterialBinding {
  axis: GizmoAxis;
  baseHex: string;
  material: EditorDebuggerColorMaterial;
}

export class GizmoVisuals {
  #ctx: RedGPU.Context.RedGPUContext;
  #scene: RedGPU.Display.Scene;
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
  #hoveredAxis: GizmoAxis = GIZMO_AXIS.NONE;

  constructor(ctx: RedGPU.Context.RedGPUContext, scene: RedGPU.Display.Scene) {
    this.#ctx = ctx;
    this.#scene = scene;

    this.#rootGroup = markEditorInternal(new RedGPU.Display.Group3D('EditorTransformGizmo'));
    this.#translateGroup = markEditorInternal(new RedGPU.Display.Group3D('GizmoTranslate'));
    this.#rotateGroup = markEditorInternal(new RedGPU.Display.Group3D('GizmoRotate'));
    this.#scaleGroup = markEditorInternal(new RedGPU.Display.Group3D('GizmoScale'));

    this.#rootGroup.addChild(asRedGPUMesh(this.#translateGroup));
    this.#rootGroup.addChild(asRedGPUMesh(this.#rotateGroup));
    this.#rootGroup.addChild(asRedGPUMesh(this.#scaleGroup));

    this.#buildTranslateHandles();
    this.#buildRotateHandles();
    this.#buildScaleHandles();
    this.#buildDragGuideLines();

    this.#scene.addChild(asRedGPUMesh(this.#rootGroup));
  }

  setRootVisible(visible: boolean): void {
    this.#setGroupVisible(this.#rootGroup, visible);
  }

  setRootTransform(
    px: number,
    py: number,
    pz: number,
    rx: number,
    ry: number,
    rz: number,
    scale: number
  ): void {
    this.#rootGroup.x = px;
    this.#rootGroup.y = py;
    this.#rootGroup.z = pz;
    this.#rootGroup.rotationX = rx;
    this.#rootGroup.rotationY = ry;
    this.#rootGroup.rotationZ = rz;
    this.#rootGroup.scaleX = scale;
    this.#rootGroup.scaleY = scale;
    this.#rootGroup.scaleZ = scale;
  }

  syncModeVisibility(
    mode: GizmoMode,
    isDragging: boolean,
    activeAxis: GizmoAxis,
    axisMask: number = GIZMO_AXIS_MASK.ALL
  ): void {
    this.#setGroupVisible(this.#translateGroup, mode === GIZMO_MODE.TRANSLATE);
    this.#setGroupVisible(this.#rotateGroup, mode === GIZMO_MODE.ROTATE);
    this.#setGroupVisible(this.#scaleGroup, mode === GIZMO_MODE.SCALE);
    this.syncRotateVisualState(mode, isDragging, activeAxis, axisMask);
    this.syncDragGuideLines(isDragging, activeAxis);
  }

  syncRotateVisualState(
    mode: GizmoMode,
    isDragging: boolean,
    activeAxis: GizmoAxis,
    axisMask: number = GIZMO_AXIS_MASK.ALL
  ): void {
    const draggingRotate = isDragging && mode === GIZMO_MODE.ROTATE;
    const active = draggingRotate ? activeAxis : GIZMO_AXIS.NONE;

    this.#applyRotateAxisState(
      (axisMask & GIZMO_AXIS_MASK.X) !== 0,
      draggingRotate,
      active === GIZMO_AXIS.X,
      this.#rotateArcX,
      this.#rotateFullX
    );
    this.#applyRotateAxisState(
      (axisMask & GIZMO_AXIS_MASK.Y) !== 0,
      draggingRotate,
      active === GIZMO_AXIS.Y,
      this.#rotateArcY,
      this.#rotateFullY
    );
    this.#applyRotateAxisState(
      (axisMask & GIZMO_AXIS_MASK.Z) !== 0,
      draggingRotate,
      active === GIZMO_AXIS.Z,
      this.#rotateArcZ,
      this.#rotateFullZ
    );

    if (this.#rotateSilhouetteMat) {
      this.#rotateSilhouetteMat.opacity = draggingRotate
        ? ROTATE_SILHOUETTE_DRAG_OPACITY
        : ROTATE_SILHOUETTE_OPACITY;
    }
  }

  syncDragGuideLines(isDragging: boolean, activeAxis: GizmoAxis): void {
    if (!isDragging) {
      this.#setMeshVisible(this.#guideLineX, false);
      this.#setMeshVisible(this.#guideLineY, false);
      this.#setMeshVisible(this.#guideLineZ, false);
      return;
    }

    const showX =
      activeAxis === GIZMO_AXIS.X ||
      activeAxis === GIZMO_AXIS.XY ||
      activeAxis === GIZMO_AXIS.XZ ||
      activeAxis === GIZMO_AXIS.XYZ;
    const showY =
      activeAxis === GIZMO_AXIS.Y ||
      activeAxis === GIZMO_AXIS.XY ||
      activeAxis === GIZMO_AXIS.YZ ||
      activeAxis === GIZMO_AXIS.XYZ;
    const showZ =
      activeAxis === GIZMO_AXIS.Z ||
      activeAxis === GIZMO_AXIS.YZ ||
      activeAxis === GIZMO_AXIS.XZ ||
      activeAxis === GIZMO_AXIS.XYZ;

    this.#setMeshVisible(this.#guideLineX, showX);
    this.#setMeshVisible(this.#guideLineY, showY);
    this.#setMeshVisible(this.#guideLineZ, showZ);
  }

  updateRotateFacing(
    cameraPos: Float32Array,
    pivotPos: Float32Array,
    axisX: Float32Array,
    axisY: Float32Array,
    axisZ: Float32Array
  ): void {
    const dx = cameraPos[0] - pivotPos[0];
    const dy = cameraPos[1] - pivotPos[1];
    const dz = cameraPos[2] - pivotPos[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;

    const invLen = 1 / len;
    const tx = dx * invLen;
    const ty = dy * invLen;
    const tz = dz * invLen;

    const cx = tx * axisX[0] + ty * axisX[1] + tz * axisX[2];
    const cy = tx * axisY[0] + ty * axisY[1] + tz * axisY[2];
    const cz = tx * axisZ[0] + ty * axisZ[1] + tz * axisZ[2];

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

  setHoveredAxis(axis: GizmoAxis): void {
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

  dispose(): void {
    this.#scene.removeChild(asRedGPUMesh(this.#rootGroup));
    this.#axisMaterials.clear();
  }

  #applyRotateAxisState(
    enabled: boolean,
    draggingRotate: boolean,
    isActive: boolean,
    arc: RedGPU.Display.Mesh | null,
    full: RedGPU.Display.Mesh | null
  ): void {
    if (!enabled) {
      this.#setMeshVisible(arc, false);
      this.#setMeshVisible(full, false);
      return;
    }
    if (!draggingRotate) {
      this.#setMeshVisible(arc, true);
      this.#setMeshVisible(full, false);
      if (arc) arc.opacity = ROTATE_ARC_OPACITY;
      if (full) full.opacity = 1;
      return;
    }

    this.#setMeshVisible(arc, !isActive);
    this.#setMeshVisible(full, isActive);
    if (arc) arc.opacity = ROTATE_DIM_OPACITY;
    if (full) full.opacity = 1;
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

  #setMeshVisible(mesh: RedGPU.Display.Mesh | null, visible: boolean): void {
    if (!mesh) return;
    const s = visible ? 1 : 0;
    mesh.scaleX = s;
    mesh.scaleY = s;
    mesh.scaleZ = s;
  }

  #setGroupVisible(group: RedGPU.Display.Group3D, visible: boolean): void {
    const s = visible ? 1 : 0;
    group.scaleX = s;
    group.scaleY = s;
    group.scaleZ = s;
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
    this.#rotateGroup.addChild(asRedGPUMesh(holderX));

    // Y-axis rotation ring (XZ plane, normal = +Y)
    const matY = this.#getOrCreateMaterial(GIZMO_AXIS.Y, GIZMO_COLORS.Y);
    const holderY = markEditorInternal(new RedGPU.Display.Group3D('GizmoRotateHolderY'));
    this.#rotateArcY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, arcGeoY, matY));
    this.#rotateFullY = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, fullGeoY, matY));
    holderY.addChild(this.#rotateArcY);
    holderY.addChild(this.#rotateFullY);
    this.#rotateGroup.addChild(asRedGPUMesh(holderY));

    // Z-axis rotation ring (XY plane, normal = +Z): holder rotationX = 90 maps local +Y->+Z, +X->+X, +Z->-Y
    const matZ = this.#getOrCreateMaterial(GIZMO_AXIS.Z, GIZMO_COLORS.Z);
    const holderZ = markEditorInternal(new RedGPU.Display.Group3D('GizmoRotateHolderZ'));
    holderZ.rotationX = 90;
    this.#rotateArcZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, arcGeoZ, matZ));
    this.#rotateFullZ = this.#configureHandleMesh(new RedGPU.Display.Mesh(this.#ctx, fullGeoZ, matZ));
    holderZ.addChild(this.#rotateArcZ);
    holderZ.addChild(this.#rotateFullZ);
    this.#rotateGroup.addChild(asRedGPUMesh(holderZ));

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
    this.#rotateGroup.addChild(asRedGPUMesh(silhouetteYaw));
    this.#rotateSilhouetteYaw = silhouetteYaw;
    this.#rotateSilhouetteRing = silhouetteRing;

    this.syncRotateVisualState(GIZMO_MODE.TRANSLATE, false, GIZMO_AXIS.NONE);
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
    const centerCube = this.#configureHandleMesh(
      new RedGPU.Display.Mesh(this.#ctx, centerGeo, matXYZ)
    );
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

    this.syncDragGuideLines(false, GIZMO_AXIS.NONE);
  }
}
