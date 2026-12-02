import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import type { SceneContainerLike } from '../../../../src/editor/core/commands/AddObjectCommand';
import {
  ReparentCommand,
  canReparent,
  type HierarchyNodeLike,
} from '../../../../src/editor/core/commands/ReparentCommand';

function createContainer(x = 0, y = 0, z = 0): HierarchyNodeLike {
  const node: HierarchyNodeLike = {
    x,
    y,
    z,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    children: [],
    parent: null,
    addChild(child: HierarchyNodeLike) {
      if (!node.children.includes(child)) {
        node.children.push(child);
        child.parent = node;
      }
      return child;
    },
    addChildAt(child: HierarchyNodeLike, index: number) {
      const existing = node.children.indexOf(child);
      if (existing !== -1) {
        node.children.splice(existing, 1);
      }
      node.children.splice(index, 0, child);
      child.parent = node;
      return node;
    },
    removeChild(child: HierarchyNodeLike) {
      const idx = node.children.indexOf(child);
      if (idx !== -1) {
        node.children.splice(idx, 1);
        child.parent = null;
      }
      return child;
    },
  };
  return node;
}

describe('ReparentCommand', () => {
  it('reparents a node while keeping its world position and restores cleanly on undo/redo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const root: SceneContainerLike<HierarchyNodeLike> = createContainer(0, 0, 0);
    const parentA = createContainer(10, 2, 0);
    const child = createContainer(15, 5, -3);

    root.addChild(parentA);
    root.addChild(child);

    history.execute(
      new ReparentCommand({
        node: child,
        nodeId: 'child-1',
        prevParent: root,
        nextParent: parentA,
        eventBus: bus,
        keepWorldTransform: true,
      })
    );

    expect(root.children).toEqual([parentA]);
    expect(parentA.children).toEqual([child]);
    // World position was (15, 5, -3), new parent is at (10, 2, 0) -> local should be (5, 3, -3)
    expect([child.x, child.y, child.z]).toEqual([5, 3, -3]);

    history.undo();
    expect(root.children).toEqual([parentA, child]);
    expect(parentA.children).toEqual([]);
    expect([child.x, child.y, child.z]).toEqual([15, 5, -3]);

    history.redo();
    expect(parentA.children).toEqual([child]);
    expect([child.x, child.y, child.z]).toEqual([5, 3, -3]);
  });

  it('blocks cyclic reparenting into self or descendants', () => {
    const bus = new EditorEventBus();
    const root = createContainer();
    const parent = createContainer();
    const child = createContainer();
    const grandChild = createContainer();

    root.addChild(parent);
    parent.addChild(child);
    child.addChild(grandChild);

    expect(canReparent(parent, parent)).toBe(false);
    expect(canReparent(parent, child)).toBe(false);
    expect(canReparent(parent, grandChild)).toBe(false);
    expect(canReparent(grandChild, root)).toBe(true);

    expect(
      () =>
        new ReparentCommand({
          node: parent,
          nodeId: 'p',
          prevParent: root,
          nextParent: grandChild,
          eventBus: bus,
        })
    ).toThrow(/Cannot reparent/);
  });

  it('reparents a nested child to root at a specific sibling index and restores original index on undo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const root = createContainer(0, 0, 0);
    const box2 = createContainer(0, 0, 0);
    const group4 = createContainer(2, 0, 0);
    const box5 = createContainer(3, 1, 0);

    root.addChild(box2);
    root.addChild(group4);
    group4.addChild(box5);

    // Drop Box_5 before Box_2 (root index 0) while preserving world position (2+3=5, 0+1=1, 0)
    history.execute(
      new ReparentCommand({
        node: box5,
        nodeId: 'box-5',
        prevParent: group4,
        nextParent: root,
        nextIndex: 0,
        eventBus: bus,
        keepWorldTransform: true,
      })
    );

    expect(root.children).toEqual([box5, box2, group4]);
    expect(group4.children).toEqual([]);
    expect([box5.x, box5.y, box5.z]).toEqual([5, 1, 0]);

    history.undo();
    expect(root.children).toEqual([box2, group4]);
    expect(group4.children).toEqual([box5]);
    expect([box5.x, box5.y, box5.z]).toEqual([3, 1, 0]);

    history.redo();
    expect(root.children).toEqual([box5, box2, group4]);
    expect(group4.children).toEqual([]);
    expect([box5.x, box5.y, box5.z]).toEqual([5, 1, 0]);
  });

  it('reorders siblings within the same parent and restores previous order on undo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const root = createContainer();
    const a = createContainer(1, 0, 0);
    const b = createContainer(2, 0, 0);
    const c = createContainer(3, 0, 0);

    root.addChild(a);
    root.addChild(b);
    root.addChild(c);

    history.execute(
      new ReparentCommand({
        node: c,
        nodeId: 'c',
        prevParent: root,
        nextParent: root,
        nextIndex: 0,
        eventBus: bus,
        keepWorldTransform: false,
      })
    );

    expect(root.children).toEqual([c, a, b]);

    history.undo();
    expect(root.children).toEqual([a, b, c]);

    history.redo();
    expect(root.children).toEqual([c, a, b]);
  });
});
