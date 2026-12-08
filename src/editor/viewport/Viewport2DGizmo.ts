import * as RedGPU from 'redgpu';
import { markEditorInternal } from '../core/EditorInternalTag';
import { NODE_KIND } from '../core/PrimitiveTypes';
import type { Sprite2DSnapshot, Transform2DSnapshot } from '../core/UI2DTypes';
import type { UI2DNodeObject } from './Viewport2DNodeHelper';
import { asSceneContainerLike } from './redgpuInternalTypes';

export const GIZMO_2D_HANDLE = Object.freeze({
  NONE: 'none',
  BODY: 'body',
  ROTATE: 'rotate',
  NW: 'nw',
  N: 'n',
  NE: 'ne',
  E: 'e',
  SE: 'se',
  S: 's',
  SW: 'sw',
  W: 'w',
} as const);

export type Gizmo2DHandle = (typeof GIZMO_2D_HANDLE)[keyof typeof GIZMO_2D_HANDLE];

const HANDLE_KEYS: Gizmo2DHandle[] = [
  GIZMO_2D_HANDLE.NW,
  GIZMO_2D_HANDLE.N,
  GIZMO_2D_HANDLE.NE,
  GIZMO_2D_HANDLE.E,
  GIZMO_2D_HANDLE.SE,
  GIZMO_2D_HANDLE.S,
  GIZMO_2D_HANDLE.SW,
  GIZMO_2D_HANDLE.W,
];

const HANDLE_SIGNS_X = new Float32Array([-1, 0, 1, 1, 1, 0, -1, -1]);
const HANDLE_SIGNS_Y = new Float32Array([-1, -1, -1, 0, 1, 1, 1, 0]);

const FRAME_COLOR = '#38bdf8';
const HANDLE_COLOR = '#f8fafc';
const ROTATE_COLOR = '#fbbf24';
const BORDER_THICKNESS = 1.5;
const HANDLE_SIZE = 8;
const HANDLE_HIT_RADIUS = 10;
const ROTATE_OFFSET_Y = 26;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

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
  onCommitSprite2D: (
    nodeId: string,
    patch: Partial<Sprite2DSnapshot>,
    mergeKey: string
  ) => void;
}

export class Viewport2DGizmo {
  #deps: Viewport2DGizmoDeps;
  #scene2D: RedGPU.Display.Scene | null = null;
  #root: RedGPU.Display.Group2D | null = null;
  #edges: RedGPU.Display.Sprite2D[] = [];
  #handles: RedGPU.Display.Sprite2D[] = [];
  #rotateStem: RedGPU.Display.Sprite2D | null = null;
  #rotateKnob: RedGPU.Display.Sprite2D | null = null;
  #attached: boolean = false;

  #targetId: string | null = null;
  #targetNode: UI2DNodeObject | null = null;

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

  // Cached screen-space bounds of target (updated in update())
  #cx: number = 0;
  #cy: number = 0;
  #hw: number = 40;
  #hh: number = 40;
  #rotRad: number = 0;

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
    const handleMat = new RedGPU.Material.ColorMaterial(ctx, HANDLE_COLOR);
    const rotMat = new RedGPU.Material.ColorMaterial(ctx, ROTATE_COLOR);

    for (let i = 0; i < 4; i += 1) {
      const edge = markEditorInternal(new RedGPU.Display.Sprite2D(ctx, edgeMat));
      edge.name = `EditorGizmo2DEdge_${i}`;
      root.addChild(edge);
      this.#edges.push(edge);
    }

    for (let i = 0; i < 8; i += 1) {
      const handle = markEditorInternal(new RedGPU.Display.Sprite2D(ctx, handleMat));
      handle.name = `EditorGizmo2DHandle_${i}`;
      handle.setSize(HANDLE_SIZE, HANDLE_SIZE);
      root.addChild(handle);
      this.#handles.push(handle);
    }

    const stem = markEditorInternal(new RedGPU.Display.Sprite2D(ctx, edgeMat));
    stem.name = 'EditorGizmo2DRotateStem';
    stem.setSize(BORDER_THICKNESS, ROTATE_OFFSET_Y);
    root.addChild(stem);
    this.#rotateStem = stem;

    const knob = markEditorInternal(new RedGPU.Display.Sprite2D(ctx, rotMat));
    knob.name = 'EditorGizmo2DRotateKnob';
    knob.setSize(HANDLE_SIZE + 2, HANDLE_SIZE + 2);
    root.addChild(knob);
    this.#rotateKnob = knob;

    this.#root = root;
    this.update();
  }

  setTarget(nodeId: string | null, node: UI2DNodeObject | null): void {
    this.#targetId = nodeId;
    this.#targetNode = node;
    if (!nodeId || !node) {
      this.#draggingHandle = GIZMO_2D_HANDLE.NONE;
      this.#detachRoot();
      return;
    }
    this.update();
  }

  update(): void {
    if (!this.#root || !this.#scene2D || !this.#targetNode || !this.#targetId) {
      this.#detachRoot();
      return;
    }

    const node = this.#targetNode;
    const rawW = 'width' in node && typeof node.width === 'number' ? Math.max(16, node.width) : 80;
    const rawH = 'height' in node && typeof node.height === 'number' ? Math.max(16, node.height) : 80;
    const m = node.modelMatrix;
    let cx = node.x;
    let cy = node.y;
    if (m && m.length >= 16) {
      cx = m[12];
      cy = m[13];
    }

    const absScaleX = Math.max(0.05, Math.abs(node.scaleX));
    const absScaleY = Math.max(0.05, Math.abs(node.scaleY));
    const w = rawW * absScaleX;
    const h = rawH * absScaleY;
    const hw = w * 0.5;
    const hh = h * 0.5;

    this.#cx = cx;
    this.#cy = cy;
    this.#hw = hw;
    this.#hh = hh;
    this.#rotRad = node.rotation * DEG_TO_RAD;

    this.#root.x = cx;
    this.#root.y = cy;
    this.#root.rotation = node.rotation;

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

    if (!this.#attached) {
      asSceneContainerLike<object>(this.#scene2D).addChild(this.#root);
      this.#attached = true;
    }
  }

  hitTest(cssX: number, cssY: number): Gizmo2DHandle {
    if (!this.#attached || !this.#targetNode) return GIZMO_2D_HANDLE.NONE;
    const dx = cssX - this.#cx;
    const dy = cssY - this.#cy;
    const cos = Math.cos(-this.#rotRad);
    const sin = Math.sin(-this.#rotRad);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    // 1. Rotate knob
    if (Math.hypot(lx, ly - (-this.#hh - ROTATE_OFFSET_Y)) <= HANDLE_HIT_RADIUS) {
      return GIZMO_2D_HANDLE.ROTATE;
    }

    // 2. 8 resize handles
    for (let i = 0; i < 8; i += 1) {
      const hx = HANDLE_SIGNS_X[i] * this.#hw;
      const hy = HANDLE_SIGNS_Y[i] * this.#hh;
      if (Math.hypot(lx - hx, ly - hy) <= HANDLE_HIT_RADIUS) {
        return HANDLE_KEYS[i];
      }
    }

    // 3. Body interior
    if (Math.abs(lx) <= this.#hw && Math.abs(ly) <= this.#hh) {
      return GIZMO_2D_HANDLE.BODY;
    }
    return GIZMO_2D_HANDLE.NONE;
  }

  beginDrag(handle: Gizmo2DHandle, cssX: number, cssY: number): boolean {
    if (handle === GIZMO_2D_HANDLE.NONE || !this.#targetNode || !this.#targetId) return false;
    if (this.#deps.isLocked(this.#targetNode)) return false;

    const tr = this.#deps.getTransform2D(this.#targetNode);
    if (!tr) return false;

    this.#draggingHandle = handle;
    this.#dragSessionId += 1;
    this.#dragStartCssX = cssX;
    this.#dragStartCssY = cssY;
    this.#dragStartOffsetX = tr.offsetX;
    this.#dragStartOffsetY = tr.offsetY;
    this.#dragStartRotDeg = tr.rotation;
    this.#dragStartScaleX = tr.scaleX;
    this.#dragStartScaleY = tr.scaleY;

    const spriteState = this.#deps.getSprite2D(this.#targetNode);
    this.#dragStartWidth = spriteState ? spriteState.width : Math.max(16, this.#hw * 2);
    this.#dragStartHeight = spriteState ? spriteState.height : Math.max(16, this.#hh * 2);
    this.#dragStartAngleRad = Math.atan2(cssY - this.#cy, cssX - this.#cx);
    return true;
  }

  updateDrag(cssX: number, cssY: number, shiftKey: boolean): void {
    if (this.#draggingHandle === GIZMO_2D_HANDLE.NONE || !this.#targetNode || !this.#targetId) {
      return;
    }
    const handle = this.#draggingHandle;
    const mergeKey = `ui2d:${this.#targetId}:${handle}:${this.#dragSessionId}`;

    if (handle === GIZMO_2D_HANDLE.BODY) {
      const dx = cssX - this.#dragStartCssX;
      const dy = cssY - this.#dragStartCssY;
      this.#deps.onCommitTransform2D(
        this.#targetId,
        {
          offsetX: Math.round(this.#dragStartOffsetX + dx),
          offsetY: Math.round(this.#dragStartOffsetY + dy),
        },
        mergeKey
      );
      return;
    }

    if (handle === GIZMO_2D_HANDLE.ROTATE) {
      const curAngle = Math.atan2(cssY - this.#cy, cssX - this.#cx);
      let nextDeg = this.#dragStartRotDeg + (curAngle - this.#dragStartAngleRad) * RAD_TO_DEG;
      if (shiftKey) {
        nextDeg = Math.round(nextDeg / 15) * 15;
      }
      this.#deps.onCommitTransform2D(
        this.#targetId,
        { rotation: Math.round(nextDeg * 10) / 10 },
        mergeKey
      );
      return;
    }

    // 8-handle resize in rotated local space
    const idx = HANDLE_KEYS.indexOf(handle);
    if (idx < 0) return;
    const sx = HANDLE_SIGNS_X[idx];
    const sy = HANDLE_SIGNS_Y[idx];
    const dx = cssX - this.#dragStartCssX;
    const dy = cssY - this.#dragStartCssY;
    const cos = Math.cos(-this.#rotRad);
    const sin = Math.sin(-this.#rotRad);
    const localDx = dx * cos - dy * sin;
    const localDy = dx * sin + dy * cos;

    const kind = this.#deps.getNodeKind(this.#targetNode);
    if (kind === NODE_KIND.SPRITE_2D) {
      const nextW =
        sx !== 0 ? Math.max(8, Math.round(this.#dragStartWidth + sx * localDx * 2)) : this.#dragStartWidth;
      const nextH =
        sy !== 0 ? Math.max(8, Math.round(this.#dragStartHeight + sy * localDy * 2)) : this.#dragStartHeight;
      this.#deps.onCommitSprite2D(this.#targetId, { width: nextW, height: nextH }, mergeKey);
    } else {
      const baseW = Math.max(16, this.#dragStartWidth);
      const baseH = Math.max(16, this.#dragStartHeight);
      const nextScaleX =
        sx !== 0
          ? Math.max(0.05, Math.round((this.#dragStartScaleX + (sx * localDx * 2) / baseW) * 100) / 100)
          : this.#dragStartScaleX;
      const nextScaleY =
        sy !== 0
          ? Math.max(0.05, Math.round((this.#dragStartScaleY + (sy * localDy * 2) / baseH) * 100) / 100)
          : this.#dragStartScaleY;
      this.#deps.onCommitTransform2D(
        this.#targetId,
        { scaleX: nextScaleX, scaleY: nextScaleY },
        mergeKey
      );
    }
  }

  endDrag(): void {
    this.#draggingHandle = GIZMO_2D_HANDLE.NONE;
  }

  dispose(): void {
    this.#draggingHandle = GIZMO_2D_HANDLE.NONE;
    this.#detachRoot();
    this.#edges.length = 0;
    this.#handles.length = 0;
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
