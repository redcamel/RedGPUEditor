import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import { NODE_KIND, is2DNodeKind } from '../../../../src/editor/core/PrimitiveTypes';
import {
  BLEND_MODE_2D,
  UI_ANCHOR_2D,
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
import { SetTransform2DCommand } from '../../../../src/editor/core/commands/SetTransform2DCommand';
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
});
