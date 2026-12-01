import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import { BatchTransformCommand } from '../../../../src/editor/core/commands/BatchTransformCommand';
import {
  captureTransform,
  type TransformSnapshot,
} from '../../../../src/editor/core/commands/SetTransformCommand';

function createMesh(x: number): TransformSnapshot {
  return {
    x,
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

describe('BatchTransformCommand', () => {
  it('merges 5 consecutive drag steps across 3 objects into 1 undo step', () => {
    let clock = 2000;
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus, { mergeWindowMs: 300, now: () => clock });
    const meshA = createMesh(0);
    const meshB = createMesh(2);
    const meshC = createMesh(4);

    for (let step = 1; step <= 5; step += 1) {
      clock += 16;
      const items = [
        { target: meshA, targetId: 'a', prev: captureTransform(meshA), next: { ...captureTransform(meshA), x: step } },
        { target: meshB, targetId: 'b', prev: captureTransform(meshB), next: { ...captureTransform(meshB), x: 2 + step } },
        { target: meshC, targetId: 'c', prev: captureTransform(meshC), next: { ...captureTransform(meshC), x: 4 + step } },
      ];
      history.execute(
        new BatchTransformCommand({
          items,
          eventBus: bus,
          mergeKey: 'gizmo-batch-1',
        })
      );
    }

    expect(history.undoCount).toBe(1);
    expect([meshA.x, meshB.x, meshC.x]).toEqual([5, 7, 9]);

    history.undo();
    expect([meshA.x, meshB.x, meshC.x]).toEqual([0, 2, 4]);

    history.redo();
    expect([meshA.x, meshB.x, meshC.x]).toEqual([5, 7, 9]);
  });
});
