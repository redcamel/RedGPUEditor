import * as RedGPU from 'redgpu';
import type { EditorObjectIdMap } from '../../core/EditorObjectIdMap';
import { NODE_KIND, type EditorNodeMetadata } from '../../core/PrimitiveTypes';
import {
  VIEW_GIZMO_STYLE,
  VIEWPORT_LAYOUT,
  cloneCameraSnapshot,
  createDefaultCameraSnapshot,
  type CameraSnapshot,
  type ViewGizmoStyle,
  type ViewportLayout,
} from '../../core/RenderDiagnosticsTypes';
import type { ViewportCameraPoseSnapshot } from '../../serialization/ViewportPrefsStore';
import {
  intersectRayPlane,
  invertMat4ColMajor,
  resolveViewProjectionViewMatrix,
  screenToWorldRay,
} from '../gizmo/GizmoMath';
import type { EditorCameraController } from './EditorCameraController';
import {
  EditorOrthoCameraController,
  ORTHO_VIEW_AXIS,
  type OrthoViewAxis,
} from './EditorOrthoCameraController';
import type { GizmoTargetEntry } from '../gizmo/GizmoMath';
import {
  computeCameraFocusPose,
  mergeWorldAABBs,
  type FocusTargetLike,
} from './cameraFramingMath';
import { asPositionLike } from '../redgpuInternalTypes';

export type CameraPoseChangeListener = (
  centerX: number,
  centerY: number,
  centerZ: number,
  pan: number,
  tilt: number,
  distance: number
) => void;

export interface ViewportViewRegion {
  view: RedGPU.Display.View3D | null;
  paneLeft: number;
  paneTop: number;
  paneWidth: number;
  paneHeight: number;
  cameraX: number;
  cameraY: number;
  cameraZ: number;
}

export interface ViewportCameraManagerDeps {
  idMap: EditorObjectIdMap;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  getScene: () => RedGPU.Display.Scene | null;
  getView: () => RedGPU.Display.View3D | null;
  getCanvas: () => HTMLCanvasElement | null;
  getController: () => EditorCameraController | null;
  getSelectedTargets: () => GizmoTargetEntry[];
  isGizmoDragging?: () => boolean;
  emitViewportConfig: () => void;
  onSyncPipEnvironment?: (pipView: RedGPU.Display.View3D, isOrthographic: boolean) => void;
  onDetachPipEnvironment?: (pipView: RedGPU.Display.View3D) => void;
  onSyncOrthoViewsEnvironment?: (auxViews: RedGPU.Display.View3D[]) => void;
  onDetachOrthoViewsEnvironment?: (auxViews: RedGPU.Display.View3D[]) => void;
}

export class ViewportCameraManager {
  #deps: ViewportCameraManagerDeps;
  #viewportLayout: ViewportLayout = VIEWPORT_LAYOUT.SINGLE;
  #showGrid: boolean = true;
  #showAxis: boolean = true;
  #showViewCube: boolean = true;
  #viewGizmoStyle: ViewGizmoStyle = VIEW_GIZMO_STYLE.AXIS;
  #quadAuxViews: RedGPU.Display.View3D[] = [];
  #quadOrthoControllers: EditorOrthoCameraController[] = [];
  #quadSplitX: number = 0.5;
  #quadSplitY: number = 0.5;
  #pipCameraNodeId: string | null = null;
  #pipView: RedGPU.Display.View3D | null = null;
  #pipPerspCamera: RedGPU.Camera.PerspectiveCamera | null = null;
  #pipOrthoCamera: RedGPU.Camera.OrthographicCamera | null = null;

  #lastNotifiedPan: number = NaN;
  #lastNotifiedTilt: number = NaN;
  #cameraOrientationListeners: Set<(pan: number, tilt: number) => void> = new Set();

  #initialCameraPose: ViewportCameraPoseSnapshot | null = null;
  #lastPoseCX: number = NaN;
  #lastPoseCY: number = NaN;
  #lastPoseCZ: number = NaN;
  #lastPosePan: number = NaN;
  #lastPoseTilt: number = NaN;
  #lastPoseDistance: number = NaN;
  #cameraPoseListeners: Set<CameraPoseChangeListener> = new Set();

  // Reusable Zero-GC ground raycast scratch buffers
  #dropProjView: Float32Array = new Float32Array(16);
  #dropInvViewProj: Float32Array = new Float32Array(16);
  #dropRayOrigin: Float32Array = new Float32Array(3);
  #dropRayDir: Float32Array = new Float32Array(3);
  #dropHitPoint: Float32Array = new Float32Array(3);
  #dropGroundOrigin: Float32Array = new Float32Array([0, 0, 0]);
  #dropGroundNormal: Float32Array = new Float32Array([0, 1, 0]);
  #dropViewRegion: ViewportViewRegion = {
    view: null,
    paneLeft: 0,
    paneTop: 0,
    paneWidth: 0,
    paneHeight: 0,
    cameraX: 0,
    cameraY: 0,
    cameraZ: 0,
  };

  constructor(deps: ViewportCameraManagerDeps) {
    this.#deps = deps;
  }

  get viewportLayout(): ViewportLayout {
    return this.#viewportLayout;
  }

  get quadSplit(): { x: number; y: number } {
    return { x: this.#quadSplitX, y: this.#quadSplitY };
  }

  setQuadSplit(x: number, y: number): void {
    const nextX = Math.max(0.2, Math.min(0.8, Number.isFinite(x) ? x : 0.5));
    const nextY = Math.max(0.2, Math.min(0.8, Number.isFinite(y) ? y : 0.5));
    if (
      Math.abs(nextX - this.#quadSplitX) < 1e-4 &&
      Math.abs(nextY - this.#quadSplitY) < 1e-4
    ) {
      return;
    }
    this.#quadSplitX = nextX;
    this.#quadSplitY = nextY;
    if (this.#viewportLayout === VIEWPORT_LAYOUT.QUAD) {
      this.#applyQuadViewGeometry();
    }
  }

  get pipCameraNodeId(): string | null {
    return this.#pipCameraNodeId;
  }

  getPipViewState(): { view: RedGPU.Display.View3D; isOrthographic: boolean } | null {
    if (!this.#pipView || !this.#pipCameraNodeId) return null;
    return {
      view: this.#pipView,
      isOrthographic: this.#pipView.camera === this.#pipOrthoCamera,
    };
  }

  getOrthoAuxViews(): RedGPU.Display.View3D[] {
    return this.#viewportLayout === VIEWPORT_LAYOUT.QUAD ? this.#quadAuxViews : [];
  }

  get showGrid(): boolean {
    return this.#showGrid;
  }

  get showAxis(): boolean {
    return this.#showAxis;
  }

  get showViewCube(): boolean {
    return this.#showViewCube;
  }

  get viewGizmoStyle(): ViewGizmoStyle {
    return this.#viewGizmoStyle;
  }

  computeWorldRay(
    clientX: number,
    clientY: number,
    outOrigin: Float32Array,
    outDir: Float32Array
  ): boolean {
    if (!this.resolveViewAtPoint(clientX, clientY, this.#dropViewRegion)) return false;
    const region = this.#dropViewRegion;
    if (!region.view || region.paneWidth <= 0 || region.paneHeight <= 0) return false;

    const ndcX = ((clientX - region.paneLeft) / region.paneWidth) * 2 - 1;
    const ndcY = 1 - ((clientY - region.paneTop) / region.paneHeight) * 2;
    const projView = resolveViewProjectionViewMatrix(region.view, this.#dropProjView);
    if (!projView || !invertMat4ColMajor(projView, this.#dropInvViewProj)) return false;
    return screenToWorldRay(ndcX, ndcY, this.#dropInvViewProj, outOrigin, outDir);
  }

  screenToGroundPoint(
    clientX: number,
    clientY: number
  ): { x: number; y: number; z: number } | null {
    if (!this.computeWorldRay(clientX, clientY, this.#dropRayOrigin, this.#dropRayDir)) {
      return null;
    }
    if (
      !intersectRayPlane(
        this.#dropRayOrigin,
        this.#dropRayDir,
        this.#dropGroundOrigin,
        this.#dropGroundNormal,
        this.#dropHitPoint
      )
    ) {
      return null;
    }

    const hx = this.#dropHitPoint[0];
    const hz = this.#dropHitPoint[2];
    if (!Number.isFinite(hx) || !Number.isFinite(hz) || Math.hypot(hx, hz) > 100) {
      return null;
    }
    return {
      x: Math.round(hx * 100) / 100,
      y: 0,
      z: Math.round(hz * 100) / 100,
    };
  }

  getCameraState(mesh: RedGPU.Display.Mesh): CameraSnapshot | null {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.CAMERA) return null;
    return meta.cameraState ? cloneCameraSnapshot(meta.cameraState) : createDefaultCameraSnapshot();
  }

  collectPinnedCameraTargets(
    out: Array<{ mesh: RedGPU.Display.Mesh; state: CameraSnapshot }>,
    excludeMesh?: RedGPU.Display.Mesh | null
  ): void {
    for (const obj of this.#deps.idMap.values()) {
      if (obj === excludeMesh) continue;
      const meta = this.#deps.nodeMetaMap.get(obj);
      if (meta?.nodeKind !== NODE_KIND.CAMERA || !meta.cameraState?.enableDebugger) continue;
      out.push({ mesh: obj as RedGPU.Display.Mesh, state: meta.cameraState });
    }
  }

  applyCameraState(mesh: RedGPU.Display.Mesh, nextState: CameraSnapshot): boolean {
    const meta = this.#deps.nodeMetaMap.get(mesh);
    if (!meta || meta.nodeKind !== NODE_KIND.CAMERA) return false;
    const normalized = cloneCameraSnapshot(nextState);
    meta.cameraState = normalized;

    const nodeId = this.#deps.idMap.getId(mesh);
    if (nodeId && nodeId === this.#pipCameraNodeId && this.#pipView) {
      const wantsOrtho = normalized.projection === 'orthographic';
      const cam = wantsOrtho ? this.#pipOrthoCamera : this.#pipPerspCamera;
      if (cam && this.#pipView.camera !== cam) {
        this.#pipView.camera = cam;
        this.#deps.onSyncPipEnvironment?.(this.#pipView, wantsOrtho);
      }
      this.#syncPipCameraProperties(normalized);
      this.syncPipCameraFromProxy();
    }
    return true;
  }

  setShowGrid(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.#showGrid === next) return;
    this.#showGrid = next;
    const view = this.#deps.getView();
    if (view) {
      view.grid = next;
    }
    for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
      this.#quadAuxViews[i].grid = next;
    }
    this.#deps.emitViewportConfig();
  }

  setShowAxis(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.#showAxis === next) return;
    this.#showAxis = next;
    const view = this.#deps.getView();
    if (view) {
      view.axis = next;
    }
    for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
      this.#quadAuxViews[i].axis = next;
    }
    this.#deps.emitViewportConfig();
  }

  setShowViewCube(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.#showViewCube === next) return;
    this.#showViewCube = next;
    this.#deps.emitViewportConfig();
  }

  setViewGizmoStyle(style: ViewGizmoStyle): void {
    if (this.#viewGizmoStyle === style) return;
    this.#viewGizmoStyle = style;
    this.#deps.emitViewportConfig();
  }

  setViewportLayout(layout: ViewportLayout): void {
    this.#viewportLayout = layout;
    const ctx = this.#deps.getRedGPUContext();
    const view = this.#deps.getView();
    const scene = this.#deps.getScene();
    if (!ctx || !view || !scene) {
      this.#deps.emitViewportConfig();
      return;
    }

    if (layout === VIEWPORT_LAYOUT.QUAD) {
      if (this.#quadAuxViews.length === 0) {
        const defs: Array<{
          name: string;
          axis: OrthoViewAxis;
        }> = [
          { name: 'EditorTopView', axis: ORTHO_VIEW_AXIS.TOP },
          { name: 'EditorFrontView', axis: ORTHO_VIEW_AXIS.FRONT },
          { name: 'EditorRightView', axis: ORTHO_VIEW_AXIS.RIGHT },
        ];

        for (let i = 0; i < defs.length; i += 1) {
          const def = defs[i];
          const auxIndex = i;
          const ortho = new RedGPU.Camera.OrthographicCamera();
          ortho.nearClipping = 0.1;
          ortho.farClipping = 2500;

          const auxView = new RedGPU.Display.View3D(ctx, scene, ortho, def.name);
          auxView.grid = this.#showGrid;
          auxView.axis = this.#showAxis;

          const orthoController = new EditorOrthoCameraController(ortho, {
            axis: def.axis,
            halfHeight: 10,
            minHalfHeight: 0.05,
            maxHalfHeight: 2500,
            cameraOffset: 100,
            getAspect: () => auxView.aspect || 1,
            getPaneHeightPx: () => {
              const canvas = this.#deps.getCanvas();
              if (!canvas) return 400;
              const h = canvas.getBoundingClientRect().height;
              const ratio = auxIndex === 0 ? this.#quadSplitY : 1 - this.#quadSplitY;
              return Math.max(1, h * ratio);
            },
            getPaneNormalizedPoint: (clientX, clientY, out) =>
              this.#computeQuadPaneNormalizedPoint(auxIndex, clientX, clientY, out),
            canHandlePointer: (clientX, clientY) =>
              this.#viewportLayout === VIEWPORT_LAYOUT.QUAD &&
              this.#resolveQuadAuxIndex(clientX, clientY) === auxIndex,
            isInteractionBlocked: () => Boolean(this.#deps.isGizmoDragging?.()),
          });

          this.#quadAuxViews.push(auxView);
          this.#quadOrthoControllers.push(orthoController);
        }
      }

      const canvas = this.#deps.getCanvas();
      for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
        const auxView = this.#quadAuxViews[i];
        auxView.grid = this.#showGrid;
        auxView.axis = this.#showAxis;
        if (!ctx.viewList.includes(auxView)) {
          ctx.addView(auxView);
        }
        if (canvas && this.#quadOrthoControllers[i]) {
          this.#quadOrthoControllers[i].attach(canvas);
        }
      }
      this.#applyQuadViewGeometry();
      this.#deps.onSyncOrthoViewsEnvironment?.(this.#quadAuxViews);

      // Keep PIP overlay above aux views when active
      if (this.#pipCameraNodeId && this.#pipView && ctx.viewList.includes(this.#pipView)) {
        ctx.removeView(this.#pipView);
        ctx.addView(this.#pipView);
      }
    } else {
      this.#detachQuadAuxViews();
      view.setPosition(0, 0);
      view.setSize('100%', '100%');
    }

    this.#deps.emitViewportConfig();
  }

  getCameraOrientation(out: Float32Array): boolean {
    const controller = this.#deps.getController();
    if (!controller || out.length < 2) return false;
    out[0] = controller.pan;
    out[1] = controller.tilt;
    return true;
  }

  setCameraOrientation(panDeg: number, tiltDeg: number): void {
    const controller = this.#deps.getController();
    if (!controller) return;
    controller.animateTo({
      pan: panDeg,
      tilt: Math.max(-89.9, Math.min(89.9, tiltDeg)),
    });
  }

  orbitCameraByDelta(deltaPanDeg: number, deltaTiltDeg: number): void {
    const controller = this.#deps.getController();
    if (!controller) return;
    controller.orbitBy(deltaPanDeg, deltaTiltDeg);
  }

  setCameraPose(pose: ViewportCameraPoseSnapshot): void {
    this.#initialCameraPose = {
      centerX: pose.centerX,
      centerY: pose.centerY,
      centerZ: pose.centerZ,
      pan: pose.pan,
      tilt: pose.tilt,
      distance: pose.distance,
    };
    const controller = this.#deps.getController();
    if (!controller) return;
    controller.centerX = pose.centerX;
    controller.centerY = pose.centerY;
    controller.centerZ = pose.centerZ;
    controller.pan = pose.pan;
    controller.tilt = pose.tilt;
    controller.distance = pose.distance;
    this.#lastPoseCX = controller.centerX;
    this.#lastPoseCY = controller.centerY;
    this.#lastPoseCZ = controller.centerZ;
    this.#lastPosePan = controller.pan;
    this.#lastPoseTilt = controller.tilt;
    this.#lastPoseDistance = controller.distance;
  }

  getInitialCameraPose(): ViewportCameraPoseSnapshot | null {
    return this.#initialCameraPose;
  }

  getCameraPose(): ViewportCameraPoseSnapshot | null {
    const controller = this.#deps.getController();
    if (!controller) return this.#initialCameraPose ? { ...this.#initialCameraPose } : null;
    return {
      centerX: controller.centerX,
      centerY: controller.centerY,
      centerZ: controller.centerZ,
      pan: controller.pan,
      tilt: controller.tilt,
      distance: controller.distance,
    };
  }

  onCameraPoseChange(listener: CameraPoseChangeListener): () => void {
    this.#cameraPoseListeners.add(listener);
    return () => {
      this.#cameraPoseListeners.delete(listener);
    };
  }

  onCameraOrientationChange(listener: (pan: number, tilt: number) => void): () => void {
    this.#cameraOrientationListeners.add(listener);
    const controller = this.#deps.getController();
    if (controller) {
      listener(controller.pan, controller.tilt);
    }
    return () => {
      this.#cameraOrientationListeners.delete(listener);
    };
  }

  notifyCameraOrientationIfChanged(): void {
    const controller = this.#deps.getController();
    if (!controller) return;

    const pan = controller.pan;
    const tilt = controller.tilt;

    if (
      this.#cameraOrientationListeners.size > 0 &&
      (Math.abs(pan - this.#lastNotifiedPan) >= 1e-3 ||
        Math.abs(tilt - this.#lastNotifiedTilt) >= 1e-3 ||
        Number.isNaN(this.#lastNotifiedPan) ||
        Number.isNaN(this.#lastNotifiedTilt))
    ) {
      this.#lastNotifiedPan = pan;
      this.#lastNotifiedTilt = tilt;
      for (const listener of this.#cameraOrientationListeners) {
        listener(pan, tilt);
      }
    }

    if (this.#cameraPoseListeners.size > 0) {
      const cx = controller.centerX;
      const cy = controller.centerY;
      const cz = controller.centerZ;
      const distance = controller.distance;
      if (
        Number.isNaN(this.#lastPosePan) ||
        Math.abs(cx - this.#lastPoseCX) >= 1e-4 ||
        Math.abs(cy - this.#lastPoseCY) >= 1e-4 ||
        Math.abs(cz - this.#lastPoseCZ) >= 1e-4 ||
        Math.abs(pan - this.#lastPosePan) >= 1e-4 ||
        Math.abs(tilt - this.#lastPoseTilt) >= 1e-4 ||
        Math.abs(distance - this.#lastPoseDistance) >= 1e-4
      ) {
        this.#lastPoseCX = cx;
        this.#lastPoseCY = cy;
        this.#lastPoseCZ = cz;
        this.#lastPosePan = pan;
        this.#lastPoseTilt = tilt;
        this.#lastPoseDistance = distance;
        for (const listener of this.#cameraPoseListeners) {
          listener(cx, cy, cz, pan, tilt, distance);
        }
      }
    }
  }

  setPipCameraNode(nodeId: string | null): void {
    const ctx = this.#deps.getRedGPUContext();
    const scene = this.#deps.getScene();
    if (!nodeId || !ctx || !scene) {
      this.#pipCameraNodeId = null;
      this.#detachPipView();
      this.#deps.emitViewportConfig();
      return;
    }

    const mesh = this.#deps.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    const meta = mesh ? this.#deps.nodeMetaMap.get(mesh) : null;
    if (!mesh || !meta || meta.nodeKind !== NODE_KIND.CAMERA) {
      this.#pipCameraNodeId = null;
      this.#detachPipView();
      this.#deps.emitViewportConfig();
      return;
    }

    this.#pipCameraNodeId = nodeId;
    const state = this.getCameraState(mesh) ?? createDefaultCameraSnapshot();

    if (!this.#pipPerspCamera) {
      this.#pipPerspCamera = new RedGPU.Camera.PerspectiveCamera();
    }
    if (!this.#pipOrthoCamera) {
      this.#pipOrthoCamera = new RedGPU.Camera.OrthographicCamera();
    }

    const cam =
      state.projection === 'orthographic' ? this.#pipOrthoCamera : this.#pipPerspCamera;

    if (!this.#pipView) {
      const pipView = new RedGPU.Display.View3D(ctx, scene, cam, 'EditorCameraPIP');
      pipView.grid = false;
      pipView.axis = false;
      pipView.setPosition('72%', '72%');
      pipView.setSize('26%', '26%');
      this.#pipView = pipView;
    } else {
      this.#pipView.camera = cam;
    }

    if (ctx.viewList.includes(this.#pipView)) {
      ctx.removeView(this.#pipView);
    }
    ctx.addView(this.#pipView);

    this.#syncPipCameraProperties(state);
    this.syncPipCameraFromProxy();
    this.#deps.onSyncPipEnvironment?.(this.#pipView, state.projection === 'orthographic');
    this.#deps.emitViewportConfig();
  }

  syncPipCameraFromProxy(): void {
    const pipView = this.#pipView;
    const nodeId = this.#pipCameraNodeId;
    const ctx = this.#deps.getRedGPUContext();
    if (!pipView || !nodeId || !ctx || !ctx.viewList.includes(pipView)) return;

    const mesh = this.#deps.idMap.getObject<RedGPU.Display.Mesh>(nodeId);
    if (!mesh) return;

    const cam = pipView.camera as RedGPU.Camera.PerspectiveCamera;
    const mat = mesh.modelMatrix;
    let wx = mesh.x;
    let wy = mesh.y;
    let wz = mesh.z;
    let fx = 0;
    let fy = 0;
    let fz = -1;
    if (mat && mat.length >= 16) {
      wx = mat[12];
      wy = mat[13];
      wz = mat[14];
      const zLen = Math.hypot(mat[8], mat[9], mat[10]) || 1;
      fx = -mat[8] / zLen;
      fy = -mat[9] / zLen;
      fz = -mat[10] / zLen;
    }
    cam.setPosition(wx, wy, wz);
    cam.lookAt(wx + fx, wy + fy, wz + fz);
  }

  syncOrthoBoundsOnResize(): void {
    this.#syncQuadOrthoBounds();
    this.#syncPipOrthoBounds();
  }

  focusOnSelection(): void {
    const controller = this.#deps.getController();
    if (!controller) return;

    const targets = this.#deps.getSelectedTargets();
    if (targets.length === 0) {
      controller.animateTo({
        centerX: 0,
        centerY: 0,
        centerZ: 0,
        distance: 12,
      });
      if (this.#viewportLayout === VIEWPORT_LAYOUT.QUAD) {
        for (let i = 0; i < this.#quadOrthoControllers.length; i += 1) {
          this.#quadOrthoControllers[i].reset();
        }
      }
      return;
    }

    const focusTargets: FocusTargetLike[] = [];
    for (let i = 0; i < targets.length; i += 1) {
      focusTargets.push(targets[i].mesh as FocusTargetLike);
    }
    const mergedBounds = mergeWorldAABBs(focusTargets);
    if (!mergedBounds) return;

    const mainView = this.#deps.getView();
    const rawFov = (mainView?.camera as { fieldOfView?: number } | undefined)?.fieldOfView;
    const rawAspect = mainView?.aspect;
    const pose = computeCameraFocusPose(mergedBounds, {
      fovDeg: rawFov,
      aspect: rawAspect,
    });

    controller.animateTo({
      centerX: pose.centerX,
      centerY: pose.centerY,
      centerZ: pose.centerZ,
      distance: pose.distance,
    });
    if (this.#viewportLayout === VIEWPORT_LAYOUT.QUAD) {
      for (let i = 0; i < this.#quadOrthoControllers.length; i += 1) {
        this.#quadOrthoControllers[i].focusOn(
          pose.centerX,
          pose.centerY,
          pose.centerZ,
          pose.orthoHalfHeight
        );
      }
    }
  }

  isAnyOrthoInteracting(): boolean {
    for (let i = 0; i < this.#quadOrthoControllers.length; i += 1) {
      if (this.#quadOrthoControllers[i].isInteracting) return true;
    }
    return false;
  }

  isPointInMainView(clientX: number, clientY: number): boolean {
    if (this.#viewportLayout !== VIEWPORT_LAYOUT.QUAD) return true;
    return this.#resolveQuadAuxIndex(clientX, clientY) === -1;
  }

  resolveViewAtPoint(clientX: number, clientY: number, out: ViewportViewRegion): boolean {
    const canvas = this.#deps.getCanvas();
    const mainView = this.#deps.getView();
    if (!canvas || !mainView) return false;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    if (this.#viewportLayout !== VIEWPORT_LAYOUT.QUAD) {
      const mainCam = asPositionLike(mainView.camera);
      out.view = mainView;
      out.paneLeft = rect.left;
      out.paneTop = rect.top;
      out.paneWidth = rect.width;
      out.paneHeight = rect.height;
      out.cameraX = mainCam?.x ?? 0;
      out.cameraY = mainCam?.y ?? 0;
      out.cameraZ = mainCam?.z ?? 0;
      return true;
    }

    const leftW = rect.width * this.#quadSplitX;
    const rightW = rect.width - leftW;
    const topH = rect.height * this.#quadSplitY;
    const bottomH = rect.height - topH;
    const auxIdx = this.#resolveQuadAuxIndex(clientX, clientY);
    if (auxIdx === -1) {
      const mainCam = asPositionLike(mainView.camera);
      out.view = mainView;
      out.paneLeft = rect.left;
      out.paneTop = rect.top;
      out.paneWidth = leftW;
      out.paneHeight = topH;
      out.cameraX = mainCam?.x ?? 0;
      out.cameraY = mainCam?.y ?? 0;
      out.cameraZ = mainCam?.z ?? 0;
      return true;
    }

    const auxView = this.#quadAuxViews[auxIdx];
    if (!auxView) return false;
    const auxCam = asPositionLike(auxView.camera);
    out.view = auxView;
    out.paneLeft = auxIdx === 1 ? rect.left : rect.left + leftW;
    out.paneTop = auxIdx === 0 ? rect.top : rect.top + topH;
    out.paneWidth = auxIdx === 1 ? leftW : rightW;
    out.paneHeight = auxIdx === 0 ? topH : bottomH;
    out.cameraX = auxCam?.x ?? 0;
    out.cameraY = auxCam?.y ?? 0;
    out.cameraZ = auxCam?.z ?? 0;
    return true;
  }

  resetOnUnmount(): void {
    this.#detachQuadAuxViews();
    this.#detachPipView();
    this.#quadAuxViews.length = 0;
    this.#quadOrthoControllers.length = 0;
    this.#pipView = null;
    this.#pipPerspCamera = null;
    this.#pipOrthoCamera = null;
    this.#pipCameraNodeId = null;
    this.#lastNotifiedPan = NaN;
    this.#lastNotifiedTilt = NaN;
    this.#lastPoseCX = NaN;
    this.#lastPoseCY = NaN;
    this.#lastPoseCZ = NaN;
    this.#lastPosePan = NaN;
    this.#lastPoseTilt = NaN;
    this.#lastPoseDistance = NaN;
  }

  #syncPipCameraProperties(state: CameraSnapshot): void {
    const pipView = this.#pipView;
    if (!pipView) return;
    const cam = pipView.camera;
    if (cam instanceof RedGPU.Camera.OrthographicCamera) {
      cam.nearClipping = state.near;
      cam.farClipping = Math.max(state.near + 0.1, state.far);
      this.#syncPipOrthoBounds(state.orthoZoom);
    } else if (cam instanceof RedGPU.Camera.PerspectiveCamera) {
      cam.fieldOfView = state.fov;
      cam.nearClipping = state.near;
      cam.farClipping = Math.max(state.near + 0.1, state.far);
    }
  }

  #syncPipOrthoBounds(zoomOverride?: number): void {
    const pipView = this.#pipView;
    if (!pipView) return;
    const cam = pipView.camera;
    if (!(cam instanceof RedGPU.Camera.OrthographicCamera)) return;

    let orthoZoom = zoomOverride ?? 1;
    if (zoomOverride === undefined && this.#pipCameraNodeId) {
      const mesh = this.#deps.idMap.getObject<RedGPU.Display.Mesh>(this.#pipCameraNodeId);
      const state = mesh ? this.getCameraState(mesh) : null;
      if (state) {
        orthoZoom = state.orthoZoom;
      }
    }

    const aspect = Math.max(0.1, pipView.aspect || 1);
    const halfH = 10 / Math.max(0.1, orthoZoom);
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.left = -halfH * aspect;
    cam.right = halfH * aspect;
  }

  #resolveQuadAuxIndex(clientX: number, clientY: number): number {
    const canvas = this.#deps.getCanvas();
    if (!canvas) return -1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -1;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return -1;
    const sx = this.#quadSplitX;
    const sy = this.#quadSplitY;
    if (nx < sx && ny < sy) return -1; // Top-left: Perspective (main view)
    if (nx >= sx && ny < sy) return 0; // Top-right: Top (Ortho)
    if (nx < sx && ny >= sy) return 1; // Bottom-left: Front (Ortho)
    return 2; // Bottom-right: Right (Ortho)
  }

  #computeQuadPaneNormalizedPoint(
    auxIdx: number,
    clientX: number,
    clientY: number,
    out: Float32Array
  ): boolean {
    const canvas = this.#deps.getCanvas();
    if (!canvas || out.length < 2) return false;
    const rect = canvas.getBoundingClientRect();
    const leftW = rect.width * this.#quadSplitX;
    const rightW = rect.width - leftW;
    const topH = rect.height * this.#quadSplitY;
    const bottomH = rect.height - topH;

    const paneLeft = auxIdx === 1 ? rect.left : rect.left + leftW;
    const paneTop = auxIdx === 0 ? rect.top : rect.top + topH;
    const paneW = auxIdx === 1 ? leftW : rightW;
    const paneH = auxIdx === 0 ? topH : bottomH;
    if (paneW <= 0 || paneH <= 0) return false;

    out[0] = ((clientX - paneLeft) / paneW) * 2 - 1;
    out[1] = 1 - ((clientY - paneTop) / paneH) * 2;
    return true;
  }

  #applyQuadViewGeometry(): void {
    const mainView = this.#deps.getView();
    if (!mainView) return;

    const leftPct = `${(this.#quadSplitX * 100).toFixed(3)}%`;
    const rightPct = `${((1 - this.#quadSplitX) * 100).toFixed(3)}%`;
    const topPct = `${(this.#quadSplitY * 100).toFixed(3)}%`;
    const bottomPct = `${((1 - this.#quadSplitY) * 100).toFixed(3)}%`;

    mainView.setPosition(0, 0);
    mainView.setSize(leftPct, topPct);

    if (this.#quadAuxViews[0]) {
      this.#quadAuxViews[0].setPosition(leftPct, 0);
      this.#quadAuxViews[0].setSize(rightPct, topPct);
    }
    if (this.#quadAuxViews[1]) {
      this.#quadAuxViews[1].setPosition(0, topPct);
      this.#quadAuxViews[1].setSize(leftPct, bottomPct);
    }
    if (this.#quadAuxViews[2]) {
      this.#quadAuxViews[2].setPosition(leftPct, topPct);
      this.#quadAuxViews[2].setSize(rightPct, bottomPct);
    }
    this.#syncQuadOrthoBounds();
  }

  #syncQuadOrthoBounds(): void {
    for (let i = 0; i < this.#quadOrthoControllers.length; i += 1) {
      this.#quadOrthoControllers[i].syncCamera();
    }
  }

  #detachQuadAuxViews(): void {
    for (let i = 0; i < this.#quadOrthoControllers.length; i += 1) {
      this.#quadOrthoControllers[i].detach();
    }
    this.#deps.onDetachOrthoViewsEnvironment?.(this.#quadAuxViews);
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return;
    for (let i = 0; i < this.#quadAuxViews.length; i += 1) {
      const auxView = this.#quadAuxViews[i];
      if (ctx.viewList.includes(auxView)) {
        ctx.removeView(auxView);
      }
    }
  }

  #detachPipView(): void {
    const ctx = this.#deps.getRedGPUContext();
    if (!this.#pipView) return;
    this.#deps.onDetachPipEnvironment?.(this.#pipView);
    if (ctx && ctx.viewList.includes(this.#pipView)) {
      ctx.removeView(this.#pipView);
    }
  }
}
