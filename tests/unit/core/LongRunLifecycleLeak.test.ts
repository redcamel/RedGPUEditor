import { describe, expect, it } from 'vitest';
import { ASSET_KIND, AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import type { EditorCommand } from '../../../src/editor/core/commands/EditorCommand';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';

describe('Long-Run Stress & Lifecycle Zero-Leak Audit (v0.0.32)', () => {
  it('maintains zero EventBus listener leaks across 20 panel mount/unmount & scene-reset cycles', () => {
    const bus = new EditorEventBus();
    for (let cycle = 0; cycle < 20; cycle += 1) {
      const unsubs = [
        bus.on(EDITOR_EVENT.SCENE_CHANGED, () => {}),
        bus.on(EDITOR_EVENT.HIERARCHY_CHANGED, () => {}),
        bus.on(EDITOR_EVENT.SELECTION_CHANGED, () => {}),
        bus.on(EDITOR_EVENT.TIMELINE_CHANGED, () => {}),
        bus.on(EDITOR_EVENT.HISTORY_CHANGED, () => {}),
      ];
      bus.emit(EDITOR_EVENT.SCENE_CHANGED, { sceneId: `stress-${cycle}` });
      for (let i = 0; i < unsubs.length; i += 1) {
        unsubs[i]();
      }
    }
    expect(bus.getListenerCount()).toBe(0);
  });

  it('enforces bounded HistoryManager stack and zero AssetRegistry orphan refs across 100 cycles', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus, { maxDepth: 50 });
    const registry = new AssetRegistry();

    let disposedCount = 0;
    const sharedId = registry.register(
      ASSET_KIND.MATERIAL,
      {
        destroy: () => {
          disposedCount += 1;
        },
      },
      { name: 'StressMat' }
    );
    // Keep 1 base reference during stress loop
    registry.retain(sharedId);

    let counter = 0;
    for (let i = 0; i < 100; i += 1) {
      registry.retain(sharedId);
      const cmd: EditorCommand = {
        name: `Op ${i}`,
        execute: () => {
          counter += 1;
        },
        undo: () => {
          counter -= 1;
        },
      };
      history.execute(cmd);
      registry.release(sharedId);
    }

    expect(counter).toBe(100);
    expect(history.undoCount).toBeLessThanOrEqual(50);
    expect(registry.getRefCount(sharedId)).toBe(1);
    expect(disposedCount).toBe(0);

    while (history.canUndo) {
      history.undo();
    }
    expect(history.undoCount).toBe(0);
    expect(history.redoCount).toBe(50);

    // Final release drops refCount to 0 and disposes GPU resource exactly once
    registry.release(sharedId);
    expect(registry.getRefCount(sharedId)).toBe(0);
    expect(disposedCount).toBe(1);
  });
});
