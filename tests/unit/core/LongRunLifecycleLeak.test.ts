import { describe, expect, it } from 'vitest';
import { normalizeAnimationClip } from '../../../src/editor/core/AnimationTypes';
import { ASSET_KIND, AssetRegistry } from '../../../src/editor/core/AssetRegistry';
import { OFFICIAL_DEMO_SCENES } from '../../../src/editor/core/DemoSceneCatalog';
import type { EditorCommand } from '../../../src/editor/core/commands/EditorCommand';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import { deserializeScene } from '../../../src/editor/serialization/SceneDeserializer';
import { SCENE_SCHEMA_VERSION } from '../../../src/editor/serialization/SceneSchema';

interface NodeFsLite {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}

function isNodeFsLite(value: unknown): value is NodeFsLite {
  return (
    typeof value === 'object' &&
    value !== null &&
    'readFileSync' in value &&
    typeof value.readFileSync === 'function'
  );
}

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

  it('validates all 3 official built-in demo scenes deserialize cleanly on v1.4.0 schema', async () => {
    const modName = 'node:' + 'fs';
    const fsMod: unknown = await import(/* @vite-ignore */ modName);
    if (!isNodeFsLite(fsMod)) throw new Error('node:fs unavailable');

    expect(OFFICIAL_DEMO_SCENES).toHaveLength(3);
    for (const demo of OFFICIAL_DEMO_SCENES) {
      const diskPath = `public${demo.url}`;
      const raw = fsMod.readFileSync(diskPath, 'utf8');
      const parsed = JSON.parse(raw) as { schemaVersion: string };
      expect(parsed.schemaVersion).toBe(SCENE_SCHEMA_VERSION);

      let nodeCount = 0;
      let animTrackCount = 0;
      deserializeScene(raw, {
        createNode: (p) => {
          nodeCount += 1;
          return p;
        },
        attachChild: () => {},
        createNode2D: (p) => p,
        attachChild2D: () => {},
        applyAnimations: (clips) => {
          for (const c of clips) {
            const normalized = normalizeAnimationClip(c);
            if (normalized) animTrackCount += normalized.tracks.length;
          }
        },
      });
      expect(nodeCount).toBeGreaterThanOrEqual(3);
      if (demo.id === 'demo-motion-timeline') {
        expect(animTrackCount).toBe(3);
      }
    }
  });
});
