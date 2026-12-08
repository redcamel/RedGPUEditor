import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../core/EditorInternalTag';
import { NODE_KIND } from '../core/PrimitiveTypes';
import type { Sprite2DSnapshot, Transform2DSnapshot } from '../core/UI2DTypes';
import {
  GIZMO_2D_HANDLE,
  HANDLE_KEYS,
  HANDLE_SIGNS_X,
  HANDLE_SIGNS_Y,
  computeHandleResize2D,
  computeTargetsScreenBounds2D,
  computeWorld2DMatrix,
  hitTestGizmo2D,
  resolveGizmo2DCursor,
  type Gizmo2DHandle,
} from './Viewport2DGizmoMath';
import type { UI2DNodeObject } from './Viewport2DNodeHelper';
import { asSceneContainerLike } from './redgpuInternalTypes';

const FRAME_COLOR = '#38bdf8';
const GROUP_FRAME_COLOR = '#a855f7';
const MULTI_FRAME_COLOR = '#34d399';
const HANDLE_COLOR = '#f8fafc';
const ROTATE_COLOR = '#fbbf24';
const BORDER_THICKNESS = 1.5;
const HANDLE_SIZE = 8;
const HANDLE_HIT_RADIUS = 10;
const ROTATE_OFFSET_Y = 26;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export interface BatchTransform2DPatchEntry {
  nodeId: string;
  patch: Partial<Transform2DSnapshot>;
}

export interface Viewport2DGizmoDeps {
  getTransform2D: (node: object) => Transform2DSnapshot | null;
  getSprite2D: (node: object) => Sprite2DSnapshot | null;
  getNodeKind: (node: object) => string | null;
  isLocked: (node: object) => boolean;
  onCommitTransform2D: (
    nodeId: string,
    patch: Partial<Transform2DSnapshot>,
    mergeKey: string
  ) => void;
  onCommitBatchTransform2D: (
    entries: BatchTransform2DPatchEntry[],
    mergeKey: string
  ) => void;
  onCommitResizeSprite2D: (
    nodeId: string,
    transformPatch: Partial<Transform2DSnapshot>,
    spritePatch: Partial<Sprite2DSnapshot>,
    mergeKey: string
  ) => void;
}

export interface Gizmo2DTargetEntry {
  id: string;
  node: UI2DNodeObject;
}

interface MultiDragSnapshot {
  id: string;
  offsetX: number;
  offsetY: number;
  worldX: number;
  worldY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export class Viewport2DGizmo {
  #deps: Viewport2DGizmoDeps;
  #scene2D: RedGPU.Display.Scene | null = null;
  #root: RedGPU.Display.Group2D | null = null;
  #edges: RedGPU.Display.Sprite2D[] = [];
  #handles: RedGPU.Display.Sprite2D[] = [];
  #edgeMat: RedGPU.Material.ColorMaterial | null = null;
  #appliedFrameColor: string = FRAME_COLOR;
  #rotateStem: RedGPU.Display.Sprite2D | null = null;
  #rotateKnob: RedGPU.Display.Sprite2D | null = null;
  #attached: boolean = false;

  #targets: Gizmo2DTargetEntry[] = [];
  #targetId: string | null = null;
  #targetNode: UI2DNodeObject | null = null;
  #multiDragSnapshots: MultiDragSnapshot[] = [];

  // Active drag state (primitive fields, Zero-GC)
  #draggingHandle: Gizmo2DHandle = GIZMO_2D_HANDLE.NONE;
  #dragSessionId: number = 0;
  #dragStartCssX: number = 0;
  #dragStartCssY: number = 0;
  #dragStartOffsetX: number = 0;
  #dragStartOffsetY: number = 0;
  #dragStartRotDeg: number = 0;
  #dragStartScaleX: number = 1;
  #dragStartScaleY: number = 1;
  #dragStartWidth: number = 100;
  #dragStartHeight: number = 100;
  #dragStartAngleRad: number = 0;
  #dragPivotCssX: number = 0;
  #dragPivotCssY: number = 0;
  #dragStartWorldX: number = 0;
  #dragStartWorldY: number = 0;

  // Cached screen-space bounds of target (updated in update())
  #cx: number = 0;
  #cy: number = 0;
  #hw: number = 40;
  #hh: number = 40;
  #rotRad: number = 0;
  #boundsStack: object[] = [];
  #ancestorChainScratch: object[] = [];
  #worldMatScratch: Float32Array = new Float32Array(6);
  #groupBoundsScratch: Float32Array = new Float32Array(4);
  #resizeScratch: Float32Array = new Float32Array(4);

  constructor(deps: Viewport2DGizmoDeps) {
    this.#deps = deps;
  }

  get isDragging(): boolean {
    return this.#draggingHandle !== GIZMO_2D_HANDLE.NONE;
  }

  attachToScene(ctx: RedGPU.Context.RedGPUContext, scene2D: RedGPU.Display.Scene): void {
    this.#scene2D = scene2D;
    if (this.#root) return;

    const root = markEditorInternal(new RedGPU.Display.Group2D('EditorGizmo2DRoot'));
    const edgeMat = new RedGPU.Material.ColorMaterial(ctx, FRAME_COLOR);
    edgeMat.transparent = true;
    this.#edgeMat = edgeMat;
    this.#appliedFrameColor = FRAME_COLOR;
    const handleMat = new RedGPU.Material.ColorMaterial(ctx, HANDLE_COLOR);
    handleMat.transparent = true;
    const rotMat = new RedGPU.Material.ColorMaterial(ctx, ROTATE_COLOR);
    rotMat.transparent = true;

    const configureGizmoSprite = (sprite: RedGPU.Display.Sprite2D) => {
      sprite.depthStencilState.depthWriteEnabled = false;
      sprite.depthStencilState.depthCompare = RedGPU.GPU_COMPARE_FUNCTION.ALWAYS;
    };

    for (let i = 0; i < 4; i += 1) {
      const edge = markEditorInternal(new RedGPU.Display.Sprite2D(ctx, edgeMat));
      edge.name = `EditorGizmo2DEdge_${i}`;
      configureGizmoSprite(edge);
      root.addChild(edge);
      this.#edges.push(edge);
    }

    for (let i = 0; i < 8; i += 1) {
      const handle = markEditorInternal(new RedGPU.Display.Sprite2D(ctx, handleMat));
      handle.name = `EditorGizmo2DHandle_${i}`;
      handle.setSize(HANDLE_SIZE, HANDLE_SIZE);
      configureGizmoSprite(handle);
      root.addChild(handle);
      this.#handles.push(handle);
    }

    const stem = markEditorInternal(new RedGPU.Display.Sprite2D(ctx, edgeMat));
    stem.name = 'EditorGizmo2DRotateStem';
    stem.setSize(BORDER_THICKNESS, ROTATE_OFFSET_Y);
    configureGizmoSprite(stem);
    root.addChild(stem);
    this.#rotateStem = stem;

    const knob = markEditorInternal(new RedGPU.Display.Sprite2D(ctx, rotMat));
    knob.name = 'EditorGizmo2DRotateKnob';
    knob.setSize(HANDLE_SIZE + 2, HANDLE_SIZE + 2);
    configureGizmoSprite(knob);
    root.addChild(knob);
    this.#rotateKnob = knob;

    this.#root = root;
    this.update();
  }

  setTargets(entries: Gizmo2DTargetEntry[]): void {
    this.#targets = entries;
    if (entries.length === 0) {
      this.#targetId = null;
      this.#targetNode = null;
      this.#draggingHandle = GIZMO_2D_HANDLE.NONE;
      this.#multiDragSnapshots.length = 0;
      this.#detachRoot();
      return;
    }
    this.#targetId = entries[0].id;
    this.#targetNode = entries[0].node;
    this.update();
  }

  update(): void {
    if (!this.#root || !this.#scene2D || this.#targets.length === 0) {
      this.#detachRoot();
      return;
    }

    const isMulti = this.#targets.length > 1;
    const node = this.#targets[0].node;
    const isGroup = !isMulti && this.#deps.getNodeKind(node) === NODE_KIND.GROUP_2D;

    const frameColor = isGroup
      ? GROUP_FRAME_COLOR
      : isMulti
        ? MULTI_FRAME_COLOR
        : FRAME_COLOR;
    if (this.#edgeMat && this.#appliedFrameColor !== frameColor) {
      this.#edgeMat.color.setColorByHEX(frameColor);
      this.#appliedFrameColor = frameColor;
    }
    let cx = node.x;
    let cy = node.y;
    let w = 80;
    let h = 80;
    let rotDeg = node.rotation;

    if (
      (isMulti || isGroup) &&
      computeTargetsScreenBounds2D(
        this.#targets,
        this.#scene2D,
        this.#boundsStack,
        this.#ancestorChainScratch,
        this.#worldMatScratch,
        this.#groupBoundsScratch
      )
    ) {
      const minX = this.#groupBoundsScratch[0];
      const minY = this.#groupBoundsScratch[1];
      const maxX = this.#groupBoundsScratch[2];
      const maxY = this.#groupBoundsScratch[3];
      cx = (minX + maxX) * 0.5;
      cy = (minY + maxY) * 0.5;
      w = Math.max(16, maxX - minX);
      h = Math.max(16, maxY - minY);
      rotDeg = 0;
    } else {
      const rawW = 'width' in node && typeof node.width === 'number' ? Math.max(16, node.width) : 80;
      const rawH = 'height' in node && typeof node.height === 'number' ? Math.max(16, node.height) : 80;
      computeWorld2DMatrix(
        node,
        this.#scene2D,
        this.#ancestorChainScratch,
        this.#worldMatScratch
      );
      const a = this.#worldMatScratch[0];
      const b = this.#worldMatScratch[1];
      const c = this.#worldMatScratch[2];
      const d = this.#worldMatScratch[3];
      cx = this.#worldMatScratch[4];
      cy = this.#worldMatScratch[5];
      const worldSx = Math.hypot(a, b);
      const worldSy = Math.hypot(c, d);
      const absScaleX = worldSx > 1e-4 ? Math.max(0.05, worldSx) : Math.max(0.05, Math.abs(node.scaleX));
      const absScaleY = worldSy > 1e-4 ? Math.max(0.05, worldSy) : Math.max(0.05, Math.abs(node.scaleY));
      if (worldSx > 1e-4) {
        rotDeg = Math.atan2(b, a) * RAD_TO_DEG;
      }
      w = rawW * absScaleX;
      h = rawH * absScaleY;
    }

    const hw = w * 0.5;
    const hh = h * 0.5;

    this.#cx = cx;
    this.#cy = cy;
    this.#hw = hw;
    this.#hh = hh;
    this.#rotRad = rotDeg * DEG_TO_RAD;

    this.#root.x = cx;
    this.#root.y = cy;
    this.#root.rotation = rotDeg;

    // 4 frame edges: top, bottom, left, right
    const eTop = this.#edges[0];
    eTop.setSize(w + BORDER_THICKNESS, BORDER_THICKNESS);
    eTop.x = 0;
    eTop.y = -hh;

    const eBot = this.#edges[1];
    eBot.setSize(w + BORDER_THICKNESS, BORDER_THICKNESS);
    eBot.x = 0;
    eBot.y = hh;

    const eLeft = this.#edges[2];
    eLeft.setSize(BORDER_THICKNESS, h + BORDER_THICKNESS);
    eLeft.x = -hw;
    eLeft.y = 0;

    const eRight = this.#edges[3];
    eRight.setSize(BORDER_THICKNESS, h + BORDER_THICKNESS);
    eRight.x = hw;
    eRight.y = 0;

    for (let i = 0; i < 8; i += 1) {
      const handle = this.#handles[i];
      handle.x = HANDLE_SIGNS_X[i] * hw;
      handle.y = HANDLE_SIGNS_Y[i] * hh;
    }

    if (this.#rotateStem && this.#rotateKnob) {
      this.#rotateStem.x = 0;
      this.#rotateStem.y = -hh - ROTATE_OFFSET_Y * 0.5;
      this.#rotateKnob.x = 0;
      this.#rotateKnob.y = -hh - ROTATE_OFFSET_Y;
    }

    const sceneContainer = asSceneContainerLike<object>(this.#scene2D);
    if (!this.#attached) {
      sceneContainer.addChild(this.#root);
      this.#attached = true;
    } else {
      // Keep 2D gizmo always as the last child of scene2D so it renders on top of all 2D nodes
      const children = sceneContainer.children;
      if (children.length > 0 && children[children.length - 1] !== this.#root) {
        sceneContainer.removeChild(this.#root);
        sceneContainer.addChild(this.#root);
      }
    }
  }

  hitTest(cssX: number, cssY: number): Gizmo2DHandle {
    if (!this.#attached || this.#targets.length === 0) return GIZMO_2D_HANDLE.NONE;
    return hitTestGizmo2D(
      cssX,
      cssY,
      this.#cx,
      this.#cy,
      this.#hw,
      this.#hh,
      this.#rotRad,
      HANDLE_HIT_RADIUS,
      ROTATE_OFFSET_Y
    );
  }

  getCursorAt(cssX: number, cssY: number): string {
    if (!this.#attached || this.#targets.length === 0) return '';
    const activeHandle = this.isDragging ? this.#draggingHandle : this.hitTest(cssX, cssY);
    return resolveGizmo2DCursor(activeHandle, this.#rotRad * RAD_TO_DEG, this.isDragging);
  }

  beginDrag(handle: Gizmo2DHandle, cssX: number, cssY: number): boolean {
    if (handle === GIZMO_2D_HANDLE.NONE || this.#targets.length === 0) return false;

    if (this.#targets.length > 1) {
      const selectedNodeSet = new Set<object>();
      for (let i = 0; i < this.#targets.length; i += 1) {
        selectedNodeSet.add(this.#targets[i].node);
      }
      this.#multiDragSnapshots.length = 0;
      for (let i = 0; i < this.#targets.length; i += 1) {
        const entry = this.#targets[i];
        if (this.#deps.isLocked(entry.node)) continue;
        // Skip descendants whose ancestor is also in the selection to prevent double-transform
        let anc = (entry.node as { parent?: object | null }).parent ?? null;
        let hasSelectedAncestor = false;
        while (anc) {
          if (selectedNodeSet.has(anc)) {
            hasSelectedAncestor = true;
            break;
          }
          anc = (anc as { parent?: object | null }).parent ?? null;
        }
        if (hasSelectedAncestor) continue;
        const tr = this.#deps.getTransform2D(entry.node);
        if (!tr) continue;
        computeWorld2DMatrix(
          entry.node,
          this.#scene2D,
          this.#ancestorChainScratch,
          this.#worldMatScratch
        );
        this.#multiDragSnapshots.push({
          id: entry.id,
          offsetX: tr.offsetX,
          offsetY: tr.offsetY,
          worldX: this.#worldMatScratch[4],
          worldY: this.#worldMatScratch[5],
          rotation: tr.rotation,
          scaleX: tr.scaleX,
          scaleY: tr.scaleY,
        });
      }
      if (this.#multiDragSnapshots.length === 0) return false;
      this.#draggingHandle = handle;
      this.#dragSessionId += 1;
      this.#dragStartCssX = cssX;
      this.#dragStartCssY = cssY;
      this.#dragPivotCssX = this.#cx;
      this.#dragPivotCssY = this.#cy;
      this.#dragStartWidth = Math.max(16, this.#hw * 2);
      this.#dragStartHeight = Math.max(16, this.#hh * 2);
      this.#dragStartAngleRad = Math.atan2(
        cssY - this.#dragPivotCssY,
        cssX - this.#dragPivotCssX
      );
      return true;
    }

    if (!this.#targetNode || !this.#targetId) return false;
    if (this.#deps.isLocked(this.#targetNode)) return false;

    const tr = this.#deps.getTransform2D(this.#targetNode);
    if (!tr) return false;

    computeWorld2DMatrix(
      this.#targetNode,
      this.#scene2D,
      this.#ancestorChainScratch,
      this.#worldMatScratch
    );

    this.#multiDragSnapshots.length = 0;
    this.#draggingHandle = handle;
    this.#dragSessionId += 1;
    this.#dragStartCssX = cssX;
    this.#dragStartCssY = cssY;
    this.#dragPivotCssX = this.#cx;
    this.#dragPivotCssY = this.#cy;
    this.#dragStartWorldX = this.#worldMatScratch[4];
    this.#dragStartWorldY = this.#worldMatScratch[5];
    this.#dragStartOffsetX = tr.offsetX;
    this.#dragStartOffsetY = tr.offsetY;
    this.#dragStartRotDeg = tr.rotation;
    this.#dragStartScaleX = tr.scaleX;
    this.#dragStartScaleY = tr.scaleY;

    const spriteState = this.#deps.getSprite2D(this.#targetNode);
    const absSx = Math.max(0.05, Math.abs(tr.scaleX));
    const absSy = Math.max(0.05, Math.abs(tr.scaleY));
    this.#dragStartWidth = spriteState ? spriteState.width * absSx : Math.max(16, this.#hw * 2);
    this.#dragStartHeight = spriteState ? spriteState.height * absSy : Math.max(16, this.#hh * 2);
    this.#dragStartAngleRad = Math.atan2(
      cssY - this.#dragPivotCssY,
      cssX - this.#dragPivotCssX
    );
    return true;
  }

  updateDrag(cssX: number, cssY: number, shiftKey: boolean, altKey: boolean = false): void {
    if (this.#draggingHandle === GIZMO_2D_HANDLE.NONE || this.#targets.length === 0) {
      return;
    }
    const handle = this.#draggingHandle;

    if (this.#multiDragSnapshots.length > 0) {
      const batchMergeKey = `ui2d:batch:${handle}:${this.#dragSessionId}`;
      if (handle === GIZMO_2D_HANDLE.BODY) {
        let dx = cssX - this.#dragStartCssX;
        let dy = cssY - this.#dragStartCssY;
        if (shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
          else dx = 0;
        }
        const entries: BatchTransform2DPatchEntry[] = [];
        for (let i = 0; i < this.#multiDragSnapshots.length; i += 1) {
          const snap = this.#multiDragSnapshots[i];
          entries.push({
            nodeId: snap.id,
            patch: {
              offsetX: Math.round(snap.offsetX + dx),
              offsetY: Math.round(snap.offsetY + dy),
            },
          });
        }
        this.#deps.onCommitBatchTransform2D(entries, batchMergeKey);
        this.update();
        return;
      }

      if (handle === GIZMO_2D_HANDLE.ROTATE) {
        const curAngle = Math.atan2(
          cssY - this.#dragPivotCssY,
          cssX - this.#dragPivotCssX
        );
        let deltaDeg = (curAngle - this.#dragStartAngleRad) * RAD_TO_DEG;
        if (shiftKey) {
          deltaDeg = Math.round(deltaDeg / 15) * 15;
        }
        const deltaRad = deltaDeg * DEG_TO_RAD;
        const cosD = Math.cos(deltaRad);
        const sinD = Math.sin(deltaRad);
        const entries: BatchTransform2DPatchEntry[] = [];
        for (let i = 0; i < this.#multiDragSnapshots.length; i += 1) {
          const snap = this.#multiDragSnapshots[i];
          const relX = snap.worldX - this.#dragPivotCssX;
          const relY = snap.worldY - this.#dragPivotCssY;
          const orbitDx = relX * cosD - relY * sinD - relX;
          const orbitDy = relX * sinD + relY * cosD - relY;
          entries.push({
            nodeId: snap.id,
            patch: {
              offsetX: Math.round(snap.offsetX + orbitDx),
              offsetY: Math.round(snap.offsetY + orbitDy),
              rotation: Math.round((snap.rotation + deltaDeg) * 10) / 10,
            },
          });
        }
        this.#deps.onCommitBatchTransform2D(entries, batchMergeKey);
        this.update();
        return;
      }

      const idx = HANDLE_KEYS.indexOf(handle);
      if (idx < 0) return;
      const dx = cssX - this.#dragStartCssX;
      const dy = cssY - this.#dragStartCssY;
      const baseW = Math.max(16, this.#dragStartWidth);
      const baseH = Math.max(16, this.#dragStartHeight);
      computeHandleResize2D(
        idx,
        dx,
        dy,
        0,
        baseW,
        baseH,
        16,
        shiftKey,
        altKey,
        this.#resizeScratch
      );
      const factorX = this.#resizeScratch[0] / baseW;
      const factorY = this.#resizeScratch[1] / baseH;
      const shiftX = this.#resizeScratch[2];
      const shiftY = this.#resizeScratch[3];
      const entries: BatchTransform2DPatchEntry[] = [];
      for (let i = 0; i < this.#multiDragSnapshots.length; i += 1) {
        const snap = this.#multiDragSnapshots[i];
        entries.push({
          nodeId: snap.id,
          patch: {
            offsetX: Math.round(snap.offsetX + shiftX),
            offsetY: Math.round(snap.offsetY + shiftY),
            scaleX: Math.max(0.05, Math.round(snap.scaleX * factorX * 100) / 100),
            scaleY: Math.max(0.05, Math.round(snap.scaleY * factorY * 100) / 100),
          },
        });
      }
      this.#deps.onCommitBatchTransform2D(entries, batchMergeKey);
      this.update();
      return;
    }

    if (!this.#targetNode || !this.#targetId) return;
    const mergeKey = `ui2d:${this.#targetId}:${handle}:${this.#dragSessionId}`;

    if (handle === GIZMO_2D_HANDLE.BODY) {
      let dx = cssX - this.#dragStartCssX;
      let dy = cssY - this.#dragStartCssY;
      if (shiftKey) {
        if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      this.#deps.onCommitTransform2D(
        this.#targetId,
        {
          offsetX: Math.round(this.#dragStartOffsetX + dx),
          offsetY: Math.round(this.#dragStartOffsetY + dy),
        },
        mergeKey
      );
      this.update();
      return;
    }

    if (handle === GIZMO_2D_HANDLE.ROTATE) {
      const curAngle = Math.atan2(
        cssY - this.#dragPivotCssY,
        cssX - this.#dragPivotCssX
      );
      let deltaDeg = (curAngle - this.#dragStartAngleRad) * RAD_TO_DEG;
      let nextDeg = this.#dragStartRotDeg + deltaDeg;
      if (shiftKey) {
        nextDeg = Math.round(nextDeg / 15) * 15;
        deltaDeg = nextDeg - this.#dragStartRotDeg;
      }
      const relX = this.#dragStartWorldX - this.#dragPivotCssX;
      const relY = this.#dragStartWorldY - this.#dragPivotCssY;
      if (Math.abs(relX) > 0.5 || Math.abs(relY) > 0.5) {
        const deltaRad = deltaDeg * DEG_TO_RAD;
        const cosD = Math.cos(deltaRad);
        const sinD = Math.sin(deltaRad);
        const orbitDx = relX * cosD - relY * sinD - relX;
        const orbitDy = relX * sinD + relY * cosD - relY;
        this.#deps.onCommitTransform2D(
          this.#targetId,
          {
            offsetX: Math.round(this.#dragStartOffsetX + orbitDx),
            offsetY: Math.round(this.#dragStartOffsetY + orbitDy),
            rotation: Math.round(nextDeg * 10) / 10,
          },
          mergeKey
        );
      } else {
        this.#deps.onCommitTransform2D(
          this.#targetId,
          { rotation: Math.round(nextDeg * 10) / 10 },
          mergeKey
        );
      }
      this.update();
      return;
    }

    // 8-handle resize (PowerPoint opposite-edge anchor by default, Alt for center-symmetric, Shift for corner aspect lock)
    const idx = HANDLE_KEYS.indexOf(handle);
    if (idx < 0) return;
    const dx = cssX - this.#dragStartCssX;
    const dy = cssY - this.#dragStartCssY;
    const baseW = Math.max(16, this.#dragStartWidth);
    const baseH = Math.max(16, this.#dragStartHeight);
    const kind = this.#deps.getNodeKind(this.#targetNode);
    const minSize = kind === NODE_KIND.SPRITE_2D ? 8 : 16;

    computeHandleResize2D(
      idx,
      dx,
      dy,
      this.#rotRad,
      baseW,
      baseH,
      minSize,
      shiftKey,
      altKey,
      this.#resizeScratch
    );

    const nextScreenW = this.#resizeScratch[0];
    const nextScreenH = this.#resizeScratch[1];
    const shiftWorldX = this.#resizeScratch[2];
    const shiftWorldY = this.#resizeScratch[3];

    if (kind === NODE_KIND.SPRITE_2D) {
      const absSx = Math.max(0.05, Math.abs(this.#dragStartScaleX));
      const absSy = Math.max(0.05, Math.abs(this.#dragStartScaleY));
      const nextW = Math.max(8, Math.round(nextScreenW / absSx));
      const nextH = Math.max(8, Math.round(nextScreenH / absSy));
      this.#deps.onCommitResizeSprite2D(
        this.#targetId,
        {
          offsetX: Math.round(this.#dragStartOffsetX + shiftWorldX),
          offsetY: Math.round(this.#dragStartOffsetY + shiftWorldY),
        },
        { width: nextW, height: nextH },
        mergeKey
      );
    } else {
      const factorX = nextScreenW / baseW;
      const factorY = nextScreenH / baseH;
      const nextScaleX = Math.max(0.05, Math.round(this.#dragStartScaleX * factorX * 100) / 100);
      const nextScaleY = Math.max(0.05, Math.round(this.#dragStartScaleY * factorY * 100) / 100);
      this.#deps.onCommitTransform2D(
        this.#targetId,
        {
          offsetX: Math.round(this.#dragStartOffsetX + shiftWorldX),
          offsetY: Math.round(this.#dragStartOffsetY + shiftWorldY),
          scaleX: nextScaleX,
          scaleY: nextScaleY,
        },
        mergeKey
      );
    }
    this.update();
  }

  endDrag(): void {
    this.#draggingHandle = GIZMO_2D_HANDLE.NONE;
    this.#multiDragSnapshots.length = 0;
  }

  dispose(): void {
    this.#draggingHandle = GIZMO_2D_HANDLE.NONE;
    this.#multiDragSnapshots.length = 0;
    this.#targets = [];
    this.#detachRoot();
    this.#edges.length = 0;
    this.#handles.length = 0;
    this.#edgeMat = null;
    this.#rotateStem = null;
    this.#rotateKnob = null;
    this.#root = null;
    this.#scene2D = null;
    this.#targetId = null;
    this.#targetNode = null;
  }

  #detachRoot(): void {
    if (this.#attached && this.#root && this.#scene2D) {
      asSceneContainerLike<object>(this.#scene2D).removeChild(this.#root);
      this.#attached = false;
    }
  }
}
