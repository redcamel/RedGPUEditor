import { describe, expect, it, vi } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  GroupSelectionCommand,
  filterTopLevelGroupMembers,
} from '../../../../src/editor/core/commands/GroupSelectionCommand';
import type { SceneContainerLike } from '../../../../src/editor/core/commands/AddObjectCommand';
import type { HierarchyNodeLike } from '../../../../src/editor/core/commands/ReparentCommand';

function createMockContainer(name: string): SceneContainerLike<HierarchyNodeLike> {
  const container: SceneContainerLike<HierarchyNodeLike> = {
    children: [],
    addChild(child) {
      child.parent = container;
      this.children.push(child);
    },
    addChildAt(child, index) {
      child.parent = container;
      this.children.splice(index, 0, child);
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) {
        this.children.splice(idx, 1);
        if (child.parent === container) {
          child.parent = null;
        }
      }
    },
  };
  Object.defineProperty(container, 'name', { value: name });
  return container;
}

function createMockNode(
  name: string,
  x: number = 0,
  y: number = 0,
  z: number = 0
): HierarchyNodeLike {
  const base = createMockContainer(name);
  return Object.assign(base, {
    parent: null as SceneContainerLike<HierarchyNodeLike> | null,
    x,
    y,
    z,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
  });
}

describe('GroupSelectionCommand', () => {
  it('groups multiple nodes under a new group while preserving world positions and restores on undo/redo', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);
    const scene = createMockContainer('Scene');

    const a = createMockNode('BoxA', 2, 0, 0);
    const b = createMockNode('BoxB', 6, 4, -2);
    const c = createMockNode('BoxC', 10, 0, 0);
    scene.addChild(a);
    scene.addChild(b);
    scene.addChild(c);

    const group = createMockNode('Group1');
    let selected: string[] = ['id-a', 'id-b'];

    const cmd = new GroupSelectionCommand({
      groupNode: group,
      groupId: 'id-group',
      groupParent: scene,
      groupInsertIndex: 0,
      members: [
        { node: a, nodeId: 'id-a', prevParent: scene },
        { node: b, nodeId: 'id-b', prevParent: scene },
      ],
      eventBus,
      prevSelectedIds: ['id-a', 'id-b'],
      onSelectionChange: (ids) => {
        selected = ids;
      },
    });

    history.execute(cmd);

    // Group placed at average world position (4, 2, -1)
    expect(scene.children).toEqual([group, c]);
    expect(group.children).toEqual([a, b]);
    expect(group.x).toBeCloseTo(4, 5);
    expect(group.y).toBeCloseTo(2, 5);
    expect(group.z).toBeCloseTo(-1, 5);

    // Children world positions preserved: group.pos + child.localPos === original world pos
    expect(group.x + a.x).toBeCloseTo(2, 5);
    expect(group.y + a.y).toBeCloseTo(0, 5);
    expect(group.z + a.z).toBeCloseTo(0, 5);
    expect(group.x + b.x).toBeCloseTo(6, 5);
    expect(group.y + b.y).toBeCloseTo(4, 5);
    expect(group.z + b.z).toBeCloseTo(-2, 5);
    expect(selected).toEqual(['id-group']);

    // Undo restores exact original hierarchy order, transforms, and selection
    expect(history.undo()).toBe(true);
    expect(scene.children).toEqual([a, b, c]);
    expect(group.children).toEqual([]);
    expect(a.x).toBeCloseTo(2, 5);
    expect(b.x).toBeCloseTo(6, 5);
    expect(b.y).toBeCloseTo(4, 5);
    expect(b.z).toBeCloseTo(-2, 5);
    expect(selected).toEqual(['id-a', 'id-b']);

    // Redo re-applies grouping cleanly
    expect(history.redo()).toBe(true);
    expect(scene.children).toEqual([group, c]);
    expect(group.children).toEqual([a, b]);
    expect(selected).toEqual(['id-group']);
  });

  it('filters out descendant nodes when both ancestor and descendant are selected', () => {
    const scene = createMockContainer('Scene');
    const parent = createMockNode('Parent');
    const child = createMockNode('Child');
    const sibling = createMockNode('Sibling');
    scene.addChild(parent);
    parent.addChild(child);
    scene.addChild(sibling);

    const filtered = filterTopLevelGroupMembers([
      { node: parent, nodeId: 'parent' },
      { node: child, nodeId: 'child' },
      { node: sibling, nodeId: 'sibling' },
    ]);

    expect(filtered.map((item) => item.nodeId)).toEqual(['parent', 'sibling']);
  });

  it('invokes onPermanentDiscard only when group is detached on dispose', () => {
    const eventBus = new EditorEventBus();
    const scene = createMockContainer('Scene');
    const node = createMockNode('BoxA', 1, 2, 3);
    scene.addChild(node);

    const group = createMockNode('Group1');
    const onPermanentDiscard = vi.fn();

    const cmd = new GroupSelectionCommand({
      groupNode: group,
      groupId: 'id-group',
      groupParent: scene,
      members: [{ node, nodeId: 'id-a', prevParent: scene }],
      eventBus,
      onPermanentDiscard,
    });

    cmd.execute();
    cmd.dispose();
    expect(onPermanentDiscard).not.toHaveBeenCalled();

    cmd.undo();
    cmd.dispose();
    expect(onPermanentDiscard).toHaveBeenCalledTimes(1);
    expect(onPermanentDiscard).toHaveBeenCalledWith(group, 'id-group');
  });
});
