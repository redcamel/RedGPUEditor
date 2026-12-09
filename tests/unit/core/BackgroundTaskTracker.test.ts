import { describe, expect, it } from 'vitest';
import { BackgroundTaskTracker } from '../../../src/editor/core/BackgroundTaskTracker';
import {
  EDITOR_EVENT,
  EditorEventBus,
  type EditorTaskSnapshot,
} from '../../../src/editor/core/EditorEventBus';

describe('BackgroundTaskTracker', () => {
  it('tracks begin, update, clamping, and idempotent end while emitting TASKS_CHANGED', () => {
    const bus = new EditorEventBus();
    const tracker = new BackgroundTaskTracker(bus);
    const snapshots: EditorTaskSnapshot[][] = [];
    const unsub = bus.on(EDITOR_EVENT.TASKS_CHANGED, ({ tasks }) => {
      snapshots.push(tasks);
    });

    const id = tracker.begin({
      category: 'asset',
      label: 'Importing assets',
      total: 10,
    });
    expect(tracker.list()).toHaveLength(1);
    expect(tracker.list()[0]).toMatchObject({
      id,
      category: 'asset',
      label: 'Importing assets',
      completed: 0,
      total: 10,
    });

    tracker.update(id, { completed: 15, detail: 'Lamp.gltf' });
    expect(tracker.list()[0].completed).toBe(10);
    expect(tracker.list()[0].detail).toBe('Lamp.gltf');

    tracker.end(id);
    expect(tracker.list()).toHaveLength(0);

    const emitCountAfterEnd = snapshots.length;
    tracker.end(id);
    expect(snapshots.length).toBe(emitCountAfterEnd);

    unsub();
  });

  it('supports concurrent tasks and clears cleanly', () => {
    const bus = new EditorEventBus();
    const tracker = new BackgroundTaskTracker(bus);

    const t1 = tracker.begin({ category: 'asset', label: 'Importing assets', total: 5 });
    const t2 = tracker.begin({ category: 'environment', label: 'Applying HDR', detail: 'sky.hdr' });

    expect(tracker.list().map((t) => t.id)).toEqual([t1, t2]);
    expect(tracker.list()[1].total).toBeNull();

    tracker.end(t1);
    expect(tracker.list().map((t) => t.id)).toEqual([t2]);

    tracker.clear();
    expect(tracker.list()).toHaveLength(0);
  });
});
