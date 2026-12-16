import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { markEditorInternal } from '../../../../src/editor/core/EditorInternalTag';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import { NODE_KIND, is2DNodeKind } from '../../../../src/editor/core/PrimitiveTypes';
import {
  BLEND_MODE_2D,
  UI_ANCHOR_2D,
  areSprite2DEqual,
  areSpriteSheet2DEqual,
  areTextField2DEqual,
  areTransform2DEqual,
  cloneSprite2DSnapshot,
  cloneSpriteSheet2DSnapshot,
  cloneTextField2DSnapshot,
  cloneTransform2DSnapshot,
  createDefaultSprite2DSnapshot,
  createDefaultSpriteSheet2DSnapshot,
  createDefaultTextField2DSnapshot,
  createDefaultTransform2DSnapshot,
  type Sprite2DSnapshot,
  type SpriteSheet2DSnapshot,
  type TextField2DSnapshot,
  type Transform2DSnapshot,
} from '../../../../src/editor/core/UI2DTypes';
import { BatchTransform2DCommand } from '../../../../src/editor/core/commands/BatchTransform2DCommand';
import { Group2DSelectionCommand } from '../../../../src/editor/core/commands/Group2DSelectionCommand';
import {
  LAYER_ORDER_2D_ACTION,
  Reorder2DLayerCommand,
  computeReorderedUserSiblings,
} from '../../../../src/editor/core/commands/Reorder2DLayerCommand';
import type { HierarchyNodeLike } from '../../../../src/editor/core/commands/ReparentCommand';
import { ResizeSprite2DCommand } from '../../../../src/editor/core/commands/ResizeSprite2DCommand';
import { SetTransform2DCommand } from '../../../../src/editor/core/commands/SetTransform2DCommand';
import {
  GIZMO_2D_HANDLE,
  HANDLE_KEYS,
  ROTATE_2D_CURSOR,
  computeGroupLocalBounds2D,
  computeHandleResize2D,
  computeWorld2DMatrix,
  resolveGizmo2DCursor,
} from '../../../../src/editor/viewport/viewport2d/Viewport2DGizmoMath';
import {
  SetSprite2DPropertyCommand,
  SetSpriteSheet2DPropertyCommand,
  SetTextField2DPropertyCommand,
} from '../../../../src/editor/core/commands/SetUI2DPropertyCommand';

describe('UI2DTypes & 2D Undo/Redo Commands', () => {
  it('classifies 2D vs 3D node kinds accurately and clamps invalid snapshot fields', () => {
    expect(is2DNodeKind(NODE_KIND.GROUP_2D)).toBe(true);
    expect(is2DNodeKind(NODE_KIND.SPRITE_2D)).toBe(true);
    expect(is2DNodeKind(NODE_KIND.SPRITE_SHEET_2D)).toBe(true);
    expect(is2DNodeKind(NODE_KIND.TEXT_FIELD_2D)).toBe(true);
    expect(is2DNodeKind(NODE_KIND.SPRITE_3D)).toBe(false);
    expect(is2DNodeKind(NODE_KIND.BOX)).toBe(false);

    const sprite = cloneSprite2DSnapshot({
      width: -20,
      height: 99999,
      opacity: 2.5,
      colorHex: 'invalid',
      blendMode: 'BAD_MODE' as unknown as typeof BLEND_MODE_2D.NORMAL,
    });
    expect(sprite.width).toBe(1);
    expect(sprite.height).toBe(8192);
    expect(sprite.opacity).toBe(1);
    expect(sprite.colorHex).toBe('#3b82f6');
    expect(sprite.blendMode).toBe(BLEND_MODE_2D.NORMAL);

    const sheet = cloneSpriteSheet2DSnapshot({
      segmentW: 0,
      segmentH: 64,
      startIndex: 999,
      endIndex: -5,
      frameRate: 500,
    });
    expect(sheet.segmentW).toBe(1);
    expect(sheet.segmentH).toBe(32);
    expect(sheet.startIndex).toBe(31);
    expect(sheet.endIndex).toBe(0);
    expect(sheet.frameRate).toBe(240);

    const text = cloneTextField2DSnapshot({
      useSmoothing: false,
      blendMode: BLEND_MODE_2D.SCREEN,
    });
    expect(text.useSmoothing).toBe(false);
    expect(text.blendMode).toBe(BLEND_MODE_2D.SCREEN);
  });

  it('executes, merges consecutive drags, and undoes/redoes SetTransform2DCommand', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const node = { name: 'HUD_Title' };
    let live: Transform2DSnapshot = createDefaultTransform2DSnapshot();
    const events: string[] = [];
    bus.on(EDITOR_EVENT.PROPERTY_CHANGED, (p) => events.push(`${p.property}:${p.source}`));

    const s1 = cloneTransform2DSnapshot({ ...live, anchor: UI_ANCHOR_2D.TOP_LEFT, offsetX: 24, offsetY: 16 });
    const s2 = cloneTransform2DSnapshot({ ...s1, offsetX: 64, offsetY: 40 });

    history.execute(
      new SetTransform2DCommand({
        node,
        nodeId: 'ui-1',
        prev: live,
        next: s1,
        applyFn: (_n, st) => {
          live = st;
          return true;
        },
        eventBus: bus,
        mergeKey: 'ui-1:drag',
      })
    );
    history.execute(
      new SetTransform2DCommand({
        node,
        nodeId: 'ui-1',
        prev: s1,
        next: s2,
        applyFn: (_n, st) => {
          live = st;
          return true;
        },
        eventBus: bus,
        mergeKey: 'ui-1:drag',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(live.offsetX).toBe(64);
    expect(live.anchor).toBe(UI_ANCHOR_2D.TOP_LEFT);

    history.undo();
    expect(live.offsetX).toBe(0);
    expect(live.anchor).toBe(UI_ANCHOR_2D.CENTER);

    history.redo();
    expect(live.offsetX).toBe(64);
    expect(events).toContain('transform2d:inspector');
    expect(events).toContain('transform2d:history');
  });

  it('executes and undoes Sprite2D, SpriteSheet2D, and TextField2D property commands', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const node = { name: 'UI_Node' };

    let spriteState: Sprite2DSnapshot = createDefaultSprite2DSnapshot();
    history.execute(
      new SetSprite2DPropertyCommand({
        node,
        nodeId: 's2d-1',
        prev: spriteState,
        next: { ...spriteState, width: 240, blendMode: BLEND_MODE_2D.SCREEN },
        applyFn: (_n, st) => {
          spriteState = st;
        },
        eventBus: bus,
      })
    );
    expect(spriteState.width).toBe(240);
    expect(spriteState.blendMode).toBe(BLEND_MODE_2D.SCREEN);
    history.undo();
    expect(spriteState.width).toBe(160);

    let sheetState: SpriteSheet2DSnapshot = createDefaultSpriteSheet2DSnapshot();
    history.execute(
      new SetSpriteSheet2DPropertyCommand({
        node,
        nodeId: 'ss2d-1',
        prev: sheetState,
        next: { ...sheetState, frameRate: 24, loop: false },
        applyFn: (_n, st) => {
          sheetState = st;
        },
        eventBus: bus,
      })
    );
    expect(sheetState.frameRate).toBe(24);
    expect(sheetState.loop).toBe(false);
    history.undo();
    expect(sheetState.frameRate).toBe(12);

    let textState: TextField2DSnapshot = createDefaultTextField2DSnapshot();
    history.execute(
      new SetTextField2DPropertyCommand({
        node,
        nodeId: 'tf2d-1',
        prev: textState,
        next: { ...textState, text: 'SCORE 999', useSmoothing: false },
        applyFn: (_n, st) => {
          textState = st;
        },
        eventBus: bus,
      })
    );
    expect(textState.text).toBe('SCORE 999');
    expect(textState.useSmoothing).toBe(false);
    history.undo();
    expect(textState.text).toBe('UI Label');
    expect(textState.useSmoothing).toBe(true);
  });

  it('merges consecutive BatchTransform2DCommand drags into a single atomic undo entry', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const nodeA = { name: 'HUD_A' };
    const nodeB = { name: 'HUD_B' };
    const a0 = createDefaultTransform2DSnapshot();
    const b0 = cloneTransform2DSnapshot({ offsetX: 100, offsetY: 50 });
    const liveMap = new Map<object, Transform2DSnapshot>([
      [nodeA, a0],
      [nodeB, b0],
    ]);

    const applyFn = (n: object, st: Transform2DSnapshot): boolean => {
      liveMap.set(n, st);
      return true;
    };

    const a1 = cloneTransform2DSnapshot({ ...a0, offsetX: 10, offsetY: 20 });
    const b1 = cloneTransform2DSnapshot({ ...b0, offsetX: 110, offsetY: 70 });
    const a2 = cloneTransform2DSnapshot({ ...a0, offsetX: 40, offsetY: 60 });
    const b2 = cloneTransform2DSnapshot({ ...b0, offsetX: 140, offsetY: 110 });

    history.execute(
      new BatchTransform2DCommand({
        items: [
          { node: nodeA, nodeId: 'a', prev: a0, next: a1 },
          { node: nodeB, nodeId: 'b', prev: b0, next: b1 },
        ],
        applyFn,
        eventBus: bus,
        mergeKey: 'ui2d:batch:body:1',
      })
    );
    history.execute(
      new BatchTransform2DCommand({
        items: [
          { node: nodeA, nodeId: 'a', prev: a1, next: a2 },
          { node: nodeB, nodeId: 'b', prev: b1, next: b2 },
        ],
        applyFn,
        eventBus: bus,
        mergeKey: 'ui2d:batch:body:1',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(liveMap.get(nodeA)?.offsetX).toBe(40);
    expect(liveMap.get(nodeB)?.offsetX).toBe(140);

    history.undo();
    expect(liveMap.get(nodeA)?.offsetX).toBe(0);
    expect(liveMap.get(nodeB)?.offsetX).toBe(100);

    history.redo();
    expect(liveMap.get(nodeA)?.offsetX).toBe(40);
    expect(liveMap.get(nodeB)?.offsetX).toBe(140);
  });

  it('detects equal vs modified 2D snapshots accurately for no-op history guards', () => {
    const tr = createDefaultTransform2DSnapshot();
    expect(areTransform2DEqual(tr, cloneTransform2DSnapshot(tr))).toBe(true);
    expect(areTransform2DEqual(tr, { ...tr, offsetX: 1 })).toBe(false);

    const sp = createDefaultSprite2DSnapshot();
    expect(areSprite2DEqual(sp, cloneSprite2DSnapshot(sp))).toBe(true);
    expect(areSprite2DEqual(sp, { ...sp, opacity: 0.5 })).toBe(false);
    expect(areSprite2DEqual(sp, { ...sp, useTint: true })).toBe(false);
    expect(areSprite2DEqual(sp, { ...sp, tintHex: '#22c55e' })).toBe(false);
    expect(areSprite2DEqual(sp, { ...sp, tintAlpha: 0.4 })).toBe(false);
    expect(areSprite2DEqual(sp, { ...sp, tintBlendMode: 'SCREEN' })).toBe(false);

    const ss = createDefaultSpriteSheet2DSnapshot();
    expect(areSpriteSheet2DEqual(ss, cloneSpriteSheet2DSnapshot(ss))).toBe(true);
    expect(areSpriteSheet2DEqual(ss, { ...ss, frameRate: 24 })).toBe(false);
    expect(areSpriteSheet2DEqual(ss, { ...ss, useTint: true, tintBlendMode: 'OVERLAY' })).toBe(false);

    const tf = createDefaultTextField2DSnapshot();
    expect(areTextField2DEqual(tf, cloneTextField2DSnapshot(tf))).toBe(true);
    expect(areTextField2DEqual(tf, { ...tf, borderRadius: [4, 4, 4, 8] })).toBe(false);
    expect(areTextField2DEqual(tf, { ...tf, useTint: true, tintHex: '#00ff88' })).toBe(false);

    // Clamping & legacy fallback safety for missing tint fields
    const clamped = cloneSprite2DSnapshot({
      useTint: true,
      tintHex: 'invalid',
      tintAlpha: 5,
      tintBlendMode: 'UNKNOWN_MODE' as Sprite2DSnapshot['tintBlendMode'],
    });
    expect(clamped.useTint).toBe(true);
    expect(clamped.tintHex).toBe('#ff0000');
    expect(clamped.tintAlpha).toBe(1);
    expect(clamped.tintBlendMode).toBe('MULTIPLY');
  });

  it('groups 2D nodes preserving Screen Pin & Offset on Group2D and restores child on Undo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);

    const makeContainer = (): HierarchyNodeLike => {
      const node: HierarchyNodeLike = {
        x: 0,
        y: 0,
        z: 0,
        rotationX: 0,
        rotationY: 0,
        rotationZ: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        parent: null,
        children: [],
        addChild(child: HierarchyNodeLike) {
          this.children.push(child);
          child.parent = this;
        },
        addChildAt(child: HierarchyNodeLike, index: number) {
          this.children.splice(index, 0, child);
          child.parent = this;
        },
        removeChild(child: HierarchyNodeLike) {
          const i = this.children.indexOf(child);
          if (i >= 0) this.children.splice(i, 1);
          if (child.parent === this) child.parent = null;
        },
      };
      return node;
    };

    const scene2D = makeContainer();
    const textNode = makeContainer();
    const groupNode = makeContainer();
    scene2D.addChild(textNode);

    const trMap = new Map<object, Transform2DSnapshot>();
    const prevTextTr = cloneTransform2DSnapshot({
      anchor: UI_ANCHOR_2D.BOTTOM_RIGHT,
      offsetX: -120,
      offsetY: -60,
    });
    trMap.set(textNode, prevTextTr);

    const groupTr = cloneTransform2DSnapshot({
      anchor: UI_ANCHOR_2D.BOTTOM_RIGHT,
      offsetX: -120,
      offsetY: -60,
    });
    const nextTextTr = cloneTransform2DSnapshot({
      ...prevTextTr,
      anchor: UI_ANCHOR_2D.CENTER,
      offsetX: 0,
      offsetY: 0,
    });

    let selected: string[] = ['tf-1'];

    history.execute(
      new Group2DSelectionCommand({
        groupNode,
        groupId: 'grp-1',
        groupParent: scene2D,
        groupInsertIndex: 0,
        groupTransform2D: groupTr,
        members: [
          {
            node: textNode,
            nodeId: 'tf-1',
            prevParent: scene2D,
            prevIndex: 0,
            prevTransform2D: prevTextTr,
            nextTransform2D: nextTextTr,
          },
        ],
        applyTransform2D: (n, st) => {
          trMap.set(n, st);
          return true;
        },
        eventBus: bus,
        prevSelectedIds: ['tf-1'],
        onSelectionChange: (ids) => {
          selected = ids;
        },
      })
    );

    expect(scene2D.children).toEqual([groupNode]);
    expect(groupNode.children).toEqual([textNode]);
    expect(selected).toEqual(['grp-1']);
    expect(trMap.get(groupNode)?.anchor).toBe(UI_ANCHOR_2D.BOTTOM_RIGHT);
    expect(trMap.get(groupNode)?.offsetX).toBe(-120);
    expect(trMap.get(textNode)?.offsetX).toBe(0);
    expect(trMap.get(textNode)?.offsetY).toBe(0);

    history.undo();
    expect(scene2D.children).toEqual([textNode]);
    expect(groupNode.children).toEqual([]);
    expect(selected).toEqual(['tf-1']);
    expect(trMap.get(textNode)?.anchor).toBe(UI_ANCHOR_2D.BOTTOM_RIGHT);
    expect(trMap.get(textNode)?.offsetX).toBe(-120);
    expect(trMap.get(textNode)?.offsetY).toBe(-60);
  });

  it('computes opposite-edge anchor resize, Alt symmetric resize, Shift aspect lock, and rotated cursors', () => {
    const out = new Float32Array(4);
    const seIdx = HANDLE_KEYS.indexOf(GIZMO_2D_HANDLE.SE);
    const eIdx = HANDLE_KEYS.indexOf(GIZMO_2D_HANDLE.E);

    // Opposite-edge anchor (default): dragging SE by (+40, +20) on 100x50 -> 140x70, center shifts (+20, +10)
    computeHandleResize2D(seIdx, 40, 20, 0, 100, 50, 8, false, false, out);
    expect(out[0]).toBeCloseTo(140);
    expect(out[1]).toBeCloseTo(70);
    expect(out[2]).toBeCloseTo(20);
    expect(out[3]).toBeCloseTo(10);

    // Alt symmetric resize: dragging E by (+25, 0) on 100x50 -> 150x50, center shift = (0, 0)
    computeHandleResize2D(eIdx, 25, 0, 0, 100, 50, 8, false, true, out);
    expect(out[0]).toBeCloseTo(150);
    expect(out[1]).toBeCloseTo(50);
    expect(out[2]).toBeCloseTo(0);
    expect(out[3]).toBeCloseTo(0);

    // Shift aspect-ratio lock on SE corner: 100x50 (2:1) dragged by (+100, +10) -> 200x100
    computeHandleResize2D(seIdx, 100, 10, 0, 100, 50, 8, true, false, out);
    expect(out[0]).toBeCloseTo(200);
    expect(out[1]).toBeCloseTo(100);
    expect(out[2]).toBeCloseTo(50);
    expect(out[3]).toBeCloseTo(25);

    // Cursor rotation mapping
    expect(resolveGizmo2DCursor(GIZMO_2D_HANDLE.BODY, 0, false)).toBe('move');
    expect(resolveGizmo2DCursor(GIZMO_2D_HANDLE.ROTATE, 0, false)).toBe(ROTATE_2D_CURSOR);
    expect(resolveGizmo2DCursor(GIZMO_2D_HANDLE.ROTATE, 0, true)).toBe(ROTATE_2D_CURSOR);
    expect(resolveGizmo2DCursor(GIZMO_2D_HANDLE.E, 0, false)).toBe('ew-resize');
    expect(resolveGizmo2DCursor(GIZMO_2D_HANDLE.E, 90, false)).toBe('ns-resize');
    expect(resolveGizmo2DCursor(GIZMO_2D_HANDLE.SE, 0, false)).toBe('nwse-resize');
  });

  it('merges consecutive ResizeSprite2DCommand steps into a single atomic undo/redo entry', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const node = { name: 'Sprite2D_1' };
    let liveTr = createDefaultTransform2DSnapshot();
    let liveSp = createDefaultSprite2DSnapshot();

    const tr1 = cloneTransform2DSnapshot({ ...liveTr, offsetX: 10, offsetY: 5 });
    const sp1 = cloneSprite2DSnapshot({ ...liveSp, width: 180, height: 170 });
    const tr2 = cloneTransform2DSnapshot({ ...liveTr, offsetX: 25, offsetY: 15 });
    const sp2 = cloneSprite2DSnapshot({ ...liveSp, width: 210, height: 190 });

    history.execute(
      new ResizeSprite2DCommand({
        node,
        nodeId: 's2d-1',
        prevTransform: liveTr,
        nextTransform: tr1,
        prevSprite: liveSp,
        nextSprite: sp1,
        applyTransformFn: (_n, st) => {
          liveTr = st;
          return true;
        },
        applySpriteFn: (_n, st) => {
          liveSp = st;
          return true;
        },
        eventBus: bus,
        mergeKey: 'ui2d:s2d-1:se:1',
      })
    );
    history.execute(
      new ResizeSprite2DCommand({
        node,
        nodeId: 's2d-1',
        prevTransform: tr1,
        nextTransform: tr2,
        prevSprite: sp1,
        nextSprite: sp2,
        applyTransformFn: (_n, st) => {
          liveTr = st;
          return true;
        },
        applySpriteFn: (_n, st) => {
          liveSp = st;
          return true;
        },
        eventBus: bus,
        mergeKey: 'ui2d:s2d-1:se:1',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(liveTr.offsetX).toBe(25);
    expect(liveSp.width).toBe(210);

    history.undo();
    expect(liveTr.offsetX).toBe(0);
    expect(liveSp.width).toBe(160);

    history.redo();
    expect(liveTr.offsetX).toBe(25);
    expect(liveSp.width).toBe(210);
  });

  it('reorders 2D layer Z-order (bringToFront/bringForward/sendBackward/sendToBack) with Undo/Redo while preserving trailing internal gizmo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);

    const a = { name: 'A' };
    const b = { name: 'B' };
    const c = { name: 'C' };
    const gizmoInternal = { name: '__gizmo__' };

    const parent = {
      children: [a, b, c, gizmoInternal] as object[],
      addChild(child: object) {
        this.children.push(child);
      },
      addChildAt(child: object, index: number) {
        this.children.splice(index, 0, child);
      },
      removeChild(child: object) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
      },
    };

    // Bring A forward: [A, B, C] -> [B, A, C], gizmo stays last
    const userSiblings0 = [a, b, c];
    const nextForward = computeReorderedUserSiblings(
      userSiblings0,
      new Set([a]),
      LAYER_ORDER_2D_ACTION.BRING_FORWARD
    );
    expect(nextForward).toEqual([b, a, c]);

    // Bring A to front: [A, B, C] -> [B, C, A]
    const nextFront = computeReorderedUserSiblings(
      userSiblings0,
      new Set([a]),
      LAYER_ORDER_2D_ACTION.BRING_TO_FRONT
    );
    expect(nextFront).toEqual([b, c, a]);

    // Send C to back: [A, B, C] -> [C, A, B]
    const nextBack = computeReorderedUserSiblings(
      userSiblings0,
      new Set([c]),
      LAYER_ORDER_2D_ACTION.SEND_TO_BACK
    );
    expect(nextBack).toEqual([c, a, b]);

    // Already front-most returns null (no-op)
    expect(
      computeReorderedUserSiblings(
        userSiblings0,
        new Set([c]),
        LAYER_ORDER_2D_ACTION.BRING_TO_FRONT
      )
    ).toBeNull();

    // Multi-select Bring Forward: {A, C} in [A, B, C] -> [B, A, C]
    expect(
      computeReorderedUserSiblings(
        userSiblings0,
        new Set([a, c]),
        LAYER_ORDER_2D_ACTION.BRING_FORWARD
      )
    ).toEqual([b, a, c]);

    // Execute command & verify Undo/Redo keeps gizmoInternal at the end
    const emitted: string[] = [];
    bus.on(EDITOR_EVENT.HIERARCHY_CHANGED, ({ reason }) => {
      emitted.push(reason);
    });

    history.execute(
      new Reorder2DLayerCommand({
        plans: [{ parent, prevOrder: userSiblings0, nextOrder: nextFront ?? userSiblings0 }],
        targetIds: ['a'],
        action: LAYER_ORDER_2D_ACTION.BRING_TO_FRONT,
        eventBus: bus,
      })
    );

    expect(parent.children).toEqual([b, c, a, gizmoInternal]);
    expect(emitted).toEqual(['reorder']);

    history.undo();
    expect(parent.children).toEqual([a, b, c, gizmoInternal]);

    history.redo();
    expect(parent.children).toEqual([b, c, a, gizmoInternal]);
  });

  it('computes live 2D world matrices and Group2D local OBB bounds excluding internal nodes', () => {
    const scene2D = { name: 'scene2D', children: [] as object[] };
    const group: {
      x: number;
      y: number;
      rotation: number;
      scaleX: number;
      scaleY: number;
      parent: object;
      children: object[];
    } = {
      x: 100,
      y: 200,
      rotation: 90,
      scaleX: 2,
      scaleY: 2,
      parent: scene2D,
      children: [],
    };
    const childA = {
      x: 30,
      y: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      width: 40,
      height: 20,
      parent: group,
      children: [],
    };
    const childB = {
      x: -10,
      y: 20,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      width: 20,
      height: 20,
      parent: group,
      children: [],
    };
    const internalGhost = markEditorInternal({
      x: 9999,
      y: 9999,
      width: 500,
      height: 500,
      parent: group,
      children: [],
    });
    group.children.push(childA, childB, internalGhost);

    const chainBuf: object[] = [];
    const worldMat = new Float32Array(6);
    // Under group (pos 100,200, rot +90 deg, scale 2): local (30, 0) -> (0, 60) + (100, 200) = (100, 260)
    computeWorld2DMatrix(childA, scene2D, chainBuf, worldMat);
    expect(worldMat[4]).toBeCloseTo(100, 4);
    expect(worldMat[5]).toBeCloseTo(260, 4);
    expect(Math.hypot(worldMat[0], worldMat[1])).toBeCloseTo(2, 4);

    // Group2D local OBB bounds: childA x=[10..50], y=[-10..10]; childB x=[-20..0], y=[10..30]; internalGhost excluded
    const stack: object[] = [];
    const bounds = new Float32Array(4);
    expect(computeGroupLocalBounds2D(group, stack, chainBuf, worldMat, bounds)).toBe(true);
    expect(bounds[0]).toBeCloseTo(-20, 4);
    expect(bounds[1]).toBeCloseTo(-10, 4);
    expect(bounds[2]).toBeCloseTo(50, 4);
    expect(bounds[3]).toBeCloseTo(30, 4);
  });
});
