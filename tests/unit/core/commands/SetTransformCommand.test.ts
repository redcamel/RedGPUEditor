import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  SetTransformCommand,
  captureTransform,
  type TransformSnapshot,
} from '../../../../src/editor/core/commands/SetTransformCommand';

function createMeshTransform(): TransformSnapshot {
  return {
    x: 0,
    y: 0,
    z: 0,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
  };
}

describe('SetTransformCommand', () => {
  it('merges 5 consecutive drag updates with the same mergeKey into a single undo step', () => {
    let clock = 1000;
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus, { mergeWindowMs: 300, now: () => clock });
    const mesh = createMeshTransform();

    for (let step = 1; step <= 5; step += 1) {
      const prev = captureTransform(mesh);
      const next = { ...prev, x: step * 2 };
      clock += 20;

      history.execute(
        new SetTransformCommand({
          target: mesh,
          targetId: 'mesh-1',
          prev,
          next,
          eventBus: bus,
          mergeKey: 'drag-session-1',
        })
      );
    }

    expect(mesh.x).toBe(10);
    expect(history.undoCount).toBe(1);

    history.undo();
    expect(mesh.x).toBe(0);

    history.redo();
    expect(mesh.x).toBe(10);
  });

  it('starts a separate undo step when mergeWindowMs is exceeded', () => {
    let clock = 1000;
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus, { mergeWindowMs: 300, now: () => clock });
    const mesh = createMeshTransform();

    const initial = captureTransform(mesh);
    history.execute(
      new SetTransformCommand({
        target: mesh,
        targetId: 'mesh-1',
        prev: initial,
        next: { ...initial, y: 5 },
        eventBus: bus,
        mergeKey: 'drag-session-1',
      })
    );

    clock += 500;
    const mid = captureTransform(mesh);
    history.execute(
      new SetTransformCommand({
        target: mesh,
        targetId: 'mesh-1',
        prev: mid,
        next: { ...mid, y: 12 },
        eventBus: bus,
        mergeKey: 'drag-session-1',
      })
    );

    expect(history.undoCount).toBe(2);
    history.undo();
    expect(mesh.y).toBe(5);
    history.undo();
    expect(mesh.y).toBe(0);
  });
});
