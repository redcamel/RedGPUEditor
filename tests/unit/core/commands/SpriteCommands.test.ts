import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  cloneSpriteSheet3DSnapshot,
  createDefaultSprite3DSnapshot,
  createDefaultSpriteSheet3DSnapshot,
  sanitizeSpriteSheetGrid,
  type Sprite3DSnapshot,
  type SpriteSheet3DSnapshot,
} from '../../../../src/editor/core/RuntimeSimulationTypes';
import {
  SetSprite3DPropertyCommand,
  SetSpriteSheet3DPropertyCommand,
} from '../../../../src/editor/core/commands/SetSpritePropertyCommand';

describe('SpriteCommands & sanitizeSpriteSheetGrid', () => {
  it('sanitizeSpriteSheetGrid clamps invalid grid dimensions, startIndex, and endIndex safely', () => {
    expect(sanitizeSpriteSheetGrid(0, -2, 10)).toEqual({
      segmentW: 1,
      segmentH: 1,
      startIndex: 0,
      endIndex: 0,
    });
    expect(sanitizeSpriteSheetGrid(4, 3, 15)).toEqual({
      segmentW: 4,
      segmentH: 3,
      startIndex: 11,
      endIndex: 11,
    });
    expect(sanitizeSpriteSheetGrid(5, 3, -3, 99)).toEqual({
      segmentW: 5,
      segmentH: 3,
      startIndex: 0,
      endIndex: 14,
    });
    // Allows reverse playback ranges (startIndex > endIndex)
    expect(sanitizeSpriteSheetGrid(5, 3, 14, 7)).toEqual({
      segmentW: 5,
      segmentH: 3,
      startIndex: 14,
      endIndex: 7,
    });
  });

  it('cloneSpriteSheet3DSnapshot clamps frameRate to valid unsigned integer range [0, 240]', () => {
    const base = createDefaultSpriteSheet3DSnapshot();
    expect(cloneSpriteSheet3DSnapshot({ ...base, frameRate: 12.7 }).frameRate).toBe(13);
    expect(cloneSpriteSheet3DSnapshot({ ...base, frameRate: -5 }).frameRate).toBe(0);
    expect(cloneSpriteSheet3DSnapshot({ ...base, frameRate: 999 }).frameRate).toBe(240);
    expect(cloneSpriteSheet3DSnapshot({ ...base, frameRate: Number.NaN }).frameRate).toBe(0);
  });

  it('SetSprite3DPropertyCommand executes, merges by mergeKey, and undoes/redoes cleanly', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const node = {};
    let live: Sprite3DSnapshot = createDefaultSprite3DSnapshot();
    const events: string[] = [];
    bus.on(EDITOR_EVENT.PROPERTY_CHANGED, (e) => events.push(`${e.property}:${e.source}`));

    const next1: Sprite3DSnapshot = { ...live, worldSize: 2.5 };
    const next2: Sprite3DSnapshot = { ...live, worldSize: 4.0, usePixelSize: true };

    history.execute(
      new SetSprite3DPropertyCommand({
        node,
        nodeId: 'sprite-1',
        prev: live,
        next: next1,
        applyFn: (_n, s) => {
          live = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'sprite-size-1',
      })
    );
    history.execute(
      new SetSprite3DPropertyCommand({
        node,
        nodeId: 'sprite-1',
        prev: next1,
        next: next2,
        applyFn: (_n, s) => {
          live = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'sprite-size-1',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(live.worldSize).toBe(4.0);
    expect(live.usePixelSize).toBe(true);

    history.undo();
    expect(live.worldSize).toBe(1);
    expect(live.usePixelSize).toBe(false);

    history.redo();
    expect(live.worldSize).toBe(4.0);
    expect(events).toContain('sprite:inspector');
    expect(events).toContain('sprite:history');
  });

  it('SetSpriteSheet3DPropertyCommand sanitizes grid values and supports undo/redo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const node = {};
    let live: SpriteSheet3DSnapshot = createDefaultSpriteSheet3DSnapshot();

    const next: SpriteSheet3DSnapshot = {
      ...live,
      segmentW: 3,
      segmentH: 2,
      startIndex: 10, // clamped to 5 (3 * 2 - 1)
      endIndex: 2, // reverse playback (5 -> 2)
      frameRate: 24,
      loop: false,
      useTint: true,
      tintHex: '#38bdf8',
      tintAlpha: 0.75,
      tintBlendMode: 'OVERLAY',
    };

    history.execute(
      new SetSpriteSheet3DPropertyCommand({
        node,
        nodeId: 'sheet-1',
        prev: live,
        next,
        applyFn: (_n, s) => {
          live = s;
          return true;
        },
        eventBus: bus,
      })
    );

    expect(live.segmentW).toBe(3);
    expect(live.segmentH).toBe(2);
    expect(live.startIndex).toBe(5);
    expect(live.endIndex).toBe(2);
    expect(live.frameRate).toBe(24);
    expect(live.loop).toBe(false);
    expect(live.useTint).toBe(true);
    expect(live.tintHex).toBe('#38bdf8');
    expect(live.tintAlpha).toBe(0.75);
    expect(live.tintBlendMode).toBe('OVERLAY');

    history.undo();
    expect(live.segmentW).toBe(4);
    expect(live.segmentH).toBe(2);
    expect(live.endIndex).toBe(7);
    expect(live.loop).toBe(true);
    expect(live.useTint).toBe(false);
    expect(live.tintBlendMode).toBe('MULTIPLY');
  });
});
