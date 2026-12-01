import { describe, expect, it, vi } from 'vitest';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import { AddObjectCommand, type SceneContainerLike } from '../../../src/editor/core/commands/AddObjectCommand';
import { RemoveObjectCommand } from '../../../src/editor/core/commands/RemoveObjectCommand';

function createMockScene(): SceneContainerLike<{ id: string }> {
  const children: Array<{ id: string }> = [];
  return {
    children,
    addChild(child) {
      if (!children.includes(child)) {
        children.push(child);
      }
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx !== -1) {
        children.splice(idx, 1);
      }
      return child;
    },
  };
}

describe('HistoryManager', () => {
  it('executes, undoes, and redoes AddObjectCommand and RemoveObjectCommand deterministically', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const scene = createMockScene();
    const obj = { id: 'mesh-1' };
    const permanentRemove = vi.fn();

    history.execute(
      new AddObjectCommand({
        parent: scene,
        object: obj,
        objectId: obj.id,
        eventBus: bus,
      })
    );
    expect(scene.children).toEqual([obj]);
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);

    history.execute(
      new RemoveObjectCommand({
        parent: scene,
        object: obj,
        objectId: obj.id,
        eventBus: bus,
        onPermanentRemove: permanentRemove,
      })
    );
    expect(scene.children).toEqual([]);
    expect(permanentRemove).not.toHaveBeenCalled();

    history.undo();
    expect(scene.children).toEqual([obj]);

    history.redo();
    expect(scene.children).toEqual([]);
    expect(permanentRemove).not.toHaveBeenCalled();
  });

  it('calls onEvict when maxDepth overflows and triggers permanent removal only for removed objects', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus, { maxDepth: 2 });
    const scene = createMockScene();
    const objA = { id: 'a' };
    const objB = { id: 'b' };
    const objC = { id: 'c' };
    scene.addChild(objA);

    const permanentRemoveA = vi.fn();
    history.execute(
      new RemoveObjectCommand({
        parent: scene,
        object: objA,
        objectId: objA.id,
        eventBus: bus,
        onPermanentRemove: permanentRemoveA,
      })
    );

    history.execute(
      new AddObjectCommand({ parent: scene, object: objB, objectId: objB.id, eventBus: bus })
    );
    expect(permanentRemoveA).not.toHaveBeenCalled();

    history.execute(
      new AddObjectCommand({ parent: scene, object: objC, objectId: objC.id, eventBus: bus })
    );
    expect(history.undoCount).toBe(2);
    expect(permanentRemoveA).toHaveBeenCalledTimes(1);
    expect(permanentRemoveA).toHaveBeenCalledWith(objA, 'a');
  });

  it('discards redo stack and notifies onEvict when a new command executes after undo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const scene = createMockScene();
    const objA = { id: 'a' };
    const objB = { id: 'b' };
    const discardA = vi.fn();

    history.execute(
      new AddObjectCommand({
        parent: scene,
        object: objA,
        objectId: objA.id,
        eventBus: bus,
        onPermanentDiscard: discardA,
      })
    );
    history.undo();
    expect(discardA).not.toHaveBeenCalled();

    history.execute(
      new AddObjectCommand({ parent: scene, object: objB, objectId: objB.id, eventBus: bus })
    );
    expect(history.redoCount).toBe(0);
    expect(discardA).toHaveBeenCalledTimes(1);
  });
});
