import * as RedGPU from 'redgpu';
import { EDITOR_EVENT, type EditorEventBus } from '../../core/EditorEventBus';
import { isEditorInternal } from '../../core/EditorInternalTag';
import type { EditorObjectIdMap } from '../../core/EditorObjectIdMap';
import type { EditorState } from '../../core/EditorState';
import { is2DNodeKind, type EditorNodeMetadata, type NodeKind } from '../../core/PrimitiveTypes';
import type { SceneNodeMeta } from '../../core/SceneNodeMeta';
import type {
  Sprite2DSnapshot,
  SpriteSheet2DSnapshot,
  TextField2DSnapshot,
  Transform2DSnapshot,
} from '../../core/UI2DTypes';
import {
  Viewport2DGizmo,
  type BatchTransform2DPatchEntry,
  type Gizmo2DTargetEntry,
} from './Viewport2DGizmo';
import { GIZMO_2D_HANDLE } from './Viewport2DGizmoMath';
import {
  Viewport2DNodeHelper,
  type Create2DNodeOptions,
  type UI2DNodeObject,
} from './Viewport2DNodeHelper';
import type { ViewportTextureCache } from '../material/ViewportTextureCache';
import { asSceneContainerLike } from '../redgpuInternalTypes';

export interface Viewport2DBridgeDeps {
  eventBus: EditorEventBus;
  state: EditorState;
  idMap: EditorObjectIdMap;
  nodeMeta: SceneNodeMeta;
  nodeMetaMap: WeakMap<object, EditorNodeMetadata>;
  textureCache: ViewportTextureCache;
  getRedGPUContext: () => RedGPU.Context.RedGPUContext | null;
  applyInitialFlags: (node: object, options?: { visible?: boolean; locked?: boolean }) => void;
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
  onDuplicateForDrag?: () => boolean;
}

export class Viewport2DBridge {
  #deps: Viewport2DBridgeDeps;
  #helper: Viewport2DNodeHelper;
  #gizmo: Viewport2DGizmo;
  #raycaster2D: RedGPU.Picking.Raycaster2D = new RedGPU.Picking.Raycaster2D();

  #scene2D: RedGPU.Display.Scene | null = null;
  #view2D: RedGPU.Display.View2D | null = null;
  #viewAttached: boolean = false;

  #rectX: number = 0;
  #rectY: number = 0;
  #rectW: number = 1280;
  #rectH: number = 720;

  #showOverlay: boolean = true;
  #canvas: HTMLCanvasElement | null = null;
  #unbindCanvasListeners: (() => void) | null = null;
  #unsubSelection: (() => void) | null = null;
  #unsubHierarchy: (() => void) | null = null;
  #lastInteractAtMs: number = 0;
  #lastDownTimeMs: number = 0;
  #lastDownX: number = 0;
  #lastDownY: number = 0;
  #appliedCursor: string = '';

  constructor(deps: Viewport2DBridgeDeps) {
    this.#deps = deps;
    this.#helper = new Viewport2DNodeHelper({
      idMap: deps.idMap,
      nodeMetaMap: deps.nodeMetaMap,
      textureCache: deps.textureCache,
      getRedGPUContext: deps.getRedGPUContext,
      applyInitialFlags: deps.applyInitialFlags,
    });
    this.#gizmo = new Viewport2DGizmo({
      getTransform2D: (node) => this.#helper.getTransform2DState(node),
      getSprite2D: (node) => this.#helper.getSprite2DState(node),
      getNodeKind: (node) => this.#deps.nodeMetaMap.get(node)?.nodeKind ?? null,
      isLocked: (node) => this.#deps.nodeMeta.isLocked(node),
      onCommitTransform2D: deps.onCommitTransform2D,
      onCommitBatchTransform2D: deps.onCommitBatchTransform2D,
      onCommitResizeSprite2D: deps.onCommitResizeSprite2D,
    });

    this.#unsubSelection = deps.eventBus.on(EDITOR_EVENT.SELECTION_CHANGED, () => {
      this.#syncGizmoTarget();
    });
    this.#unsubHierarchy = deps.eventBus.on(EDITOR_EVENT.HIERARCHY_CHANGED, () => {
      if (!this.#scene2D) return;
      this.reflowAnchoredRoots();
      this.#syncViewAttachment();
      this.#syncGizmoTarget();
    });
  }

  get scene2D(): RedGPU.Display.Scene | null {
    return this.#scene2D;
  }

  get root2DChildren(): UI2DNodeObject[] {
    if (!this.#scene2D) return [];
    const out: UI2DNodeObject[] = [];
    const raw = this.#scene2D.children;
    for (let i = 0; i < raw.length; i += 1) {
      const child = raw[i];
      if (!isEditorInternal(child)) {
        out.push(child as UI2DNodeObject);
      }
    }
    return out;
  }

  get showOverlay(): boolean {
    return this.#showOverlay;
  }

  get isDraggingGizmo(): boolean {
    return this.#gizmo.isDragging;
  }

  wasRecentlyInteracting(windowMs: number = 300): boolean {
    if (this.#gizmo.isDragging) return true;
    return performance.now() - this.#lastInteractAtMs <= windowMs;
  }

  get viewportWidth(): number {
    return this.#rectW;
  }

  get viewportHeight(): number {
    return this.#rectH;
  }

  attachCanvas(canvas: HTMLCanvasElement): void {
    this.#detachCanvas();
    this.#canvas = canvas;

    const onPointerDown = (event: PointerEvent) => {
      if (!this.#showOverlay || !this.#viewAttached || event.button !== 0 || !this.#canvas) return;
      const rect = this.#canvas.getBoundingClientRect();
      const localX = event.clientX - rect.left - this.#rectX;
      const localY = event.clientY - rect.top - this.#rectY;
      if (localX < 0 || localY < 0 || localX > this.#rectW || localY > this.#rectH) return;

      const now = performance.now();
      const isDoubleClick =
        now - this.#lastDownTimeMs <= 350 &&
        Math.hypot(localX - this.#lastDownX, localY - this.#lastDownY) <= 6;
      this.#lastDownTimeMs = isDoubleClick ? 0 : now;
      this.#lastDownX = localX;
      this.#lastDownY = localY;

      const isMultiToggle = event.ctrlKey || event.metaKey || event.shiftKey;

      if (!isMultiToggle) {
        const handle = this.#gizmo.hitTest(localX, localY);
        const isDoubleClickDrill =
          handle === GIZMO_2D_HANDLE.BODY && isDoubleClick && !event.altKey;
        if (handle !== GIZMO_2D_HANDLE.NONE && !isDoubleClickDrill) {
          if (handle === GIZMO_2D_HANDLE.BODY && event.altKey) {
            this.#deps.onDuplicateForDrag?.();
            this.#syncGizmoTarget();
          }
          if (this.#gizmo.beginDrag(handle, localX, localY)) {
            this.#lastInteractAtMs = now;
            event.preventDefault();
            event.stopImmediatePropagation();
            this.#canvas.setPointerCapture?.(event.pointerId);
            return;
          }
        }
      }

      const hitId = this.pick2DAtLocalPoint(localX, localY, isDoubleClick);
      if (hitId) {
        this.#lastInteractAtMs = performance.now();
        event.preventDefault();
        event.stopImmediatePropagation();
        if (isMultiToggle) {
          this.#deps.state.toggleSelection(hitId);
          this.#syncGizmoTarget();
        } else {
          this.#deps.state.setSelection([hitId]);
          if (event.altKey) {
            this.#deps.onDuplicateForDrag?.();
          }
          this.#syncGizmoTarget();
          const bodyHandle = this.#gizmo.hitTest(localX, localY);
          if (bodyHandle !== GIZMO_2D_HANDLE.NONE) {
            this.#gizmo.beginDrag(bodyHandle, localX, localY);
            this.#canvas.setPointerCapture?.(event.pointerId);
          }
        }
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!this.#canvas) return;
      const rect = this.#canvas.getBoundingClientRect();
      const localX = event.clientX - rect.left - this.#rectX;
      const localY = event.clientY - rect.top - this.#rectY;

      if (this.#gizmo.isDragging) {
        this.#gizmo.updateDrag(localX, localY, event.shiftKey, event.altKey);
        this.#applyCanvasCursor(this.#gizmo.getCursorAt(localX, localY));
        event.preventDefault();
        return;
      }

      if (!this.#showOverlay || !this.#viewAttached) {
        this.#applyCanvasCursor('');
        return;
      }
      if (localX < 0 || localY < 0 || localX > this.#rectW || localY > this.#rectH) {
        this.#applyCanvasCursor('');
        return;
      }
      this.#applyCanvasCursor(this.#gizmo.getCursorAt(localX, localY));
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!this.#gizmo.isDragging) return;
      this.#lastInteractAtMs = performance.now();
      this.#gizmo.endDrag();
      this.#applyCanvasCursor('');
      try {
        this.#canvas?.releasePointerCapture?.(event.pointerId);
      } catch {
        // ignore if pointer was not captured
      }
    };

    const onPointerLeave = () => {
      if (!this.#gizmo.isDragging) {
        this.#applyCanvasCursor('');
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown, true);
    canvas.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.#unbindCanvasListeners = () => {
      canvas.removeEventListener('pointerdown', onPointerDown, true);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  setShowOverlay(visible: boolean): void {
    if (this.#showOverlay === visible) return;
    this.#showOverlay = visible;
    if (!visible) this.#applyCanvasCursor('');
    this.#syncViewAttachment();
    this.#syncGizmoTarget();
  }

  syncViewportRect(x: number, y: number, width: number, height: number): void {
    this.#rectX = Math.max(0, Math.round(x));
    this.#rectY = Math.max(0, Math.round(y));
    this.#rectW = Math.max(1, Math.round(width));
    this.#rectH = Math.max(1, Math.round(height));

    if (this.#view2D) {
      this.#view2D.setPosition(this.#rectX, this.#rectY);
      this.#view2D.setSize(this.#rectW, this.#rectH);
    }
    this.reflowAnchoredRoots();
    this.#gizmo.update();
  }

  create2DNode(
    nodeKind: NodeKind,
    options?: Create2DNodeOptions
  ): { node: UI2DNodeObject; id: string; metadata: EditorNodeMetadata } | null {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return null;
    const created = this.#helper.create2DNode(ctx, nodeKind, options);
    if (!created) return null;
    this.#ensureSceneAndView(ctx);
    return created;
  }

  attach2DNode(parent: UI2DNodeObject | null, child: UI2DNodeObject, index?: number): void {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx) return;
    this.#ensureSceneAndView(ctx);
    if (!this.#scene2D) return;
    const container = asSceneContainerLike<object>(parent ?? this.#scene2D);
    if (typeof index === 'number' && typeof container.addChildAt === 'function') {
      const clamped = Math.max(0, Math.min(Math.trunc(index), container.children.length));
      container.addChildAt(child, clamped);
    } else {
      container.addChild(child);
    }
    const tr = this.#helper.getTransform2DState(child);
    if (tr) {
      this.#helper.applyTransform2D(child, tr, this.#rectW, this.#rectH, parent === null);
    }
    this.#syncViewAttachment();
    this.#syncGizmoTarget();
  }

  detach2DNode(node: UI2DNodeObject): void {
    const parent = (node as { parent?: { removeChild?: (c: object) => void } }).parent;
    if (parent && typeof parent.removeChild === 'function') {
      parent.removeChild(node);
    } else if (this.#scene2D) {
      asSceneContainerLike<object>(this.#scene2D).removeChild(node);
    }
    this.#syncViewAttachment();
    this.#syncGizmoTarget();
  }

  dispose2DSubtree(node: object): void {
    const children = (node as { children?: object[] }).children;
    if (Array.isArray(children)) {
      for (let i = 0; i < children.length; i += 1) {
        this.dispose2DSubtree(children[i]);
      }
    }
    this.#helper.dispose2DNode(node);
  }

  clearAll2DNodes(): void {
    if (!this.#scene2D) return;
    const roots = this.root2DChildren;
    const container = asSceneContainerLike<object>(this.#scene2D);
    for (let i = 0; i < roots.length; i += 1) {
      container.removeChild(roots[i]);
      this.dispose2DSubtree(roots[i]);
    }
    this.#gizmo.setTargets([]);
    this.#syncViewAttachment();
  }

  getTransform2DState(node: object): Transform2DSnapshot | null {
    return this.#helper.getTransform2DState(node);
  }

  applyTransform2DState(node: object, state: Transform2DSnapshot): boolean {
    const isRoot = (node as { parent?: unknown }).parent === this.#scene2D;
    const ok = this.#helper.applyTransform2D(
      node as UI2DNodeObject,
      state,
      this.#rectW,
      this.#rectH,
      isRoot
    );
    if (ok) {
      this.#gizmo.update();
    }
    return ok;
  }

  getSprite2DState(node: object): Sprite2DSnapshot | null {
    return this.#helper.getSprite2DState(node);
  }

  applySprite2DState(node: object, state: Sprite2DSnapshot): boolean {
    const ok = this.#helper.applySprite2DState(node, state);
    if (ok) this.#gizmo.update();
    return ok;
  }

  getSpriteSheet2DState(node: object): SpriteSheet2DSnapshot | null {
    return this.#helper.getSpriteSheet2DState(node);
  }

  applySpriteSheet2DState(node: object, state: SpriteSheet2DSnapshot): boolean {
    const ok = this.#helper.applySpriteSheet2DState(node, state);
    if (ok) this.#gizmo.update();
    return ok;
  }

  controlSpriteSheet2DPlayback(node: object, action: 'play' | 'pause' | 'stop'): boolean {
    return this.#helper.controlSpriteSheet2DPlayback(node, action);
  }

  getSpriteSheet2DPlaybackState(node: object): 'play' | 'pause' | 'stop' | null {
    return this.#helper.getSpriteSheet2DPlaybackState(node);
  }

  getTextField2DState(node: object): TextField2DSnapshot | null {
    return this.#helper.getTextField2DState(node);
  }

  applyTextField2DState(node: object, state: TextField2DSnapshot): boolean {
    const ok = this.#helper.applyTextField2DState(node, state);
    if (ok) this.#gizmo.update();
    return ok;
  }

  reflowAnchoredRoots(): void {
    if (!this.#scene2D) return;
    const children = this.#scene2D.children;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (isEditorInternal(child)) continue;
      const tr = this.#helper.getTransform2DState(child);
      if (tr) {
        this.#helper.applyTransform2D(
          child as UI2DNodeObject,
          tr,
          this.#rectW,
          this.#rectH,
          true
        );
      }
    }
  }

  pick2DAtLocalPoint(localX: number, localY: number, allowDrillDown: boolean = false): string | null {
    if (!this.#view2D || !this.#scene2D || !this.#viewAttached) return null;
    this.#raycaster2D.setFromCamera(localX, localY, this.#view2D);
    const hits = this.#raycaster2D.intersectObjects(this.#scene2D.children, true);
    if (!hits || hits.length === 0) return null;
    // Last drawn non-internal node is visually on top
    for (let i = hits.length - 1; i >= 0; i -= 1) {
      const obj = hits[i]?.object;
      if (!obj || isEditorInternal(obj)) continue;
      const resolvedId = this.#resolveGroupPickTarget(obj, allowDrillDown);
      if (resolvedId) return resolvedId;
    }
    return null;
  }

  #resolveGroupPickTarget(hitObj: object, allowDrillDown: boolean): string | null {
    // Build ancestor chain from outermost (direct child of scene2D) down to hitObj
    const chain: object[] = [];
    let cur: object | null = hitObj;
    let guard = 0;
    while (cur && cur !== (this.#scene2D as unknown) && guard < 128) {
      if (isEditorInternal(cur)) return null;
      chain.push(cur);
      cur = (cur as { parent?: object | null }).parent ?? null;
      guard += 1;
    }
    if (chain.length === 0) return null;
    chain.reverse();

    if (chain.length === 1) {
      return this.#deps.idMap.getId(chain[0]);
    }

    // Collect currently selected objects and their ancestors to check group drill-down context
    const selectedIds = this.#deps.state.selectedIds;
    const selectedObjects = new Set<object>();
    const selectedAncestors = new Set<object>();
    for (let i = 0; i < selectedIds.length; i += 1) {
      const selObj = this.#deps.idMap.getObject<object>(selectedIds[i]);
      if (!selObj) continue;
      selectedObjects.add(selObj);
      let anc = (selObj as { parent?: object | null }).parent ?? null;
      let g = 0;
      while (anc && anc !== (this.#scene2D as unknown) && g < 128) {
        selectedAncestors.add(anc);
        anc = (anc as { parent?: object | null }).parent ?? null;
        g += 1;
      }
    }

    // PowerPoint / Figma group selection:
    // - If an ancestor is already entered (its child/descendant is selected), drill down past it.
    // - If the ancestor itself is selected and user double-clicked, drill one level deeper.
    // - Otherwise select the outermost unentered group.
    for (let i = 0; i < chain.length - 1; i += 1) {
      const candidate = chain[i];
      if (selectedAncestors.has(candidate)) {
        continue;
      }
      if (allowDrillDown && selectedObjects.has(candidate)) {
        continue;
      }
      const groupId = this.#deps.idMap.getId(candidate);
      if (groupId) return groupId;
    }

    return this.#deps.idMap.getId(chain[chain.length - 1]);
  }

  update(): void {
    if (this.#viewAttached) {
      this.#gizmo.update();
    }
  }

  unmount(): void {
    this.#detachCanvas();
    this.#gizmo.dispose();
    if (this.#viewAttached && this.#view2D) {
      const ctx = this.#deps.getRedGPUContext();
      if (ctx) {
        try {
          ctx.removeView(this.#view2D);
        } catch {
          // ignore if already removed during context teardown
        }
      }
    }
    this.#viewAttached = false;
    this.#view2D = null;
    this.#scene2D = null;
  }

  dispose(): void {
    this.unmount();
    this.#unsubSelection?.();
    this.#unsubSelection = null;
    this.#unsubHierarchy?.();
    this.#unsubHierarchy = null;
  }

  #ensureSceneAndView(ctx: RedGPU.Context.RedGPUContext): void {
    if (!this.#scene2D) {
      const scene2D = new RedGPU.Display.Scene();
      scene2D.useBackgroundColor = false;
      this.#scene2D = scene2D;
    }
    if (!this.#view2D) {
      const view2D = new RedGPU.Display.View2D(ctx, this.#scene2D, 'EditorUI2DView');
      view2D.setPosition(this.#rectX, this.#rectY);
      view2D.setSize(this.#rectW, this.#rectH);
      this.#view2D = view2D;
    }
    this.#gizmo.attachToScene(ctx, this.#scene2D);
  }

  #syncViewAttachment(): void {
    const ctx = this.#deps.getRedGPUContext();
    if (!ctx || !this.#view2D) return;
    const has2DContent = this.root2DChildren.length > 0;
    const shouldAttach = has2DContent && this.#showOverlay;

    if (shouldAttach && !this.#viewAttached) {
      ctx.addView(this.#view2D);
      this.#viewAttached = true;
      this.#view2D.setPosition(this.#rectX, this.#rectY);
      this.#view2D.setSize(this.#rectW, this.#rectH);
    } else if (!shouldAttach && this.#viewAttached) {
      try {
        ctx.removeView(this.#view2D);
      } catch {
        // ignore if already removed
      }
      this.#viewAttached = false;
    }
  }

  #syncGizmoTarget(): void {
    const ids = this.#deps.state.selectedIds;
    if (ids.length === 0 || !this.#showOverlay) {
      this.#gizmo.setTargets([]);
      return;
    }
    const entries: Gizmo2DTargetEntry[] = [];
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      const obj = this.#deps.idMap.getObject<UI2DNodeObject>(id);
      const meta = obj ? this.#deps.nodeMetaMap.get(obj) : null;
      if (!obj || !meta || !is2DNodeKind(meta.nodeKind)) {
        this.#gizmo.setTargets([]);
        return;
      }
      entries.push({ id, node: obj });
    }
    this.#gizmo.setTargets(entries);
  }

  #applyCanvasCursor(cursor: string): void {
    if (!this.#canvas) {
      this.#appliedCursor = '';
      return;
    }
    if (cursor === '' && this.#appliedCursor === '') return;
    if (this.#canvas.style.cursor !== cursor) {
      this.#canvas.style.cursor = cursor;
    }
    this.#appliedCursor = cursor;
  }

  #detachCanvas(): void {
    this.#applyCanvasCursor('');
    if (this.#unbindCanvasListeners) {
      this.#unbindCanvasListeners();
      this.#unbindCanvasListeners = null;
    }
    this.#canvas = null;
  }
}
