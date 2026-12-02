import { describe, expect, it, vi } from 'vitest';
import { EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import { SceneNodeMeta } from '../../../../src/editor/core/SceneNodeMeta';
import {
  AddObjectCommand,
  type SceneContainerLike,
} from '../../../../src/editor/core/commands/AddObjectCommand';
import { DuplicateObjectCommand } from '../../../../src/editor/core/commands/DuplicateObjectCommand';
import { RemoveObjectCommand } from '../../../../src/editor/core/commands/RemoveObjectCommand';
import { RenameObjectCommand } from '../../../../src/editor/core/commands/RenameObjectCommand';
import { SetNodeFlagsCommand } from '../../../../src/editor/core/commands/SetNodeFlagsCommand';

describe('SceneGraph Commands (Rename · Duplicate · SetNodeFlags)', () => {
  it('executes, undoes, and redoes RenameObjectCommand', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const mesh = { name: 'Box_1' };

    history.execute(
      new RenameObjectCommand({
        target: mesh,
        targetId: 'id-1',
        prevName: 'Box_1',
        nextName: 'HeroCube',
        eventBus: bus,
      })
    );
    expect(mesh.name).toBe('HeroCube');

    history.undo();
    expect(mesh.name).toBe('Box_1');

    history.redo();
    expect(mesh.name).toBe('HeroCube');
  });

  it('handles DuplicateObjectCommand undo and triggers permanent discard on redo eviction', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const children: Array<{ id: string }> = [];
    const scene: SceneContainerLike<{ id: string }> = {
      children,
      addChild(c) {
        if (!children.includes(c)) children.push(c);
        return c;
      },
      removeChild(c) {
        const idx = children.indexOf(c);
        if (idx !== -1) children.splice(idx, 1);
        return c;
      },
    };

    const clone = { id: 'clone-1' };
    const onDiscard = vi.fn();

    history.execute(
      new DuplicateObjectCommand({
        items: [{ parent: scene, clone, cloneId: clone.id }],
        eventBus: bus,
        onPermanentDiscard: onDiscard,
      })
    );
    expect(scene.children).toEqual([clone]);

    history.undo();
    expect(scene.children).toEqual([]);
    expect(onDiscard).not.toHaveBeenCalled();

    // Executing a new command discards the undone duplicate from redo stack -> calls onDiscard
    history.execute(
      new RenameObjectCommand({
        target: { name: 'A' },
        targetId: 'other',
        prevName: 'A',
        nextName: 'B',
        eventBus: bus,
      })
    );
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onDiscard).toHaveBeenCalledWith(clone, 'clone-1');
  });

  it('toggles visible and locked flags non-invasively with Undo/Redo', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const meta = new SceneNodeMeta();
    const mesh = { visible: true };

    history.execute(
      new SetNodeFlagsCommand({
        node: mesh,
        nodeId: 'mesh-1',
        nodeMeta: meta,
        nextFlags: { visible: false, locked: true },
        eventBus: bus,
      })
    );

    expect(mesh.visible).toBe(false);
    expect(meta.isVisible(mesh)).toBe(false);
    expect(meta.isLocked(mesh)).toBe(true);
    expect(Object.keys(mesh)).toEqual(['visible']);

    history.undo();
    expect(mesh.visible).toBe(true);
    expect(meta.isVisible(mesh)).toBe(true);
    expect(meta.isLocked(mesh)).toBe(false);
  });

  it('safely removes and restores WaterLake without double removeChild error when RedGPU Scene.removeWater calls removeChild', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);

    interface LakeLike {
      id: string;
      parent: object | null;
      isWater: boolean;
    }

    const children: LakeLike[] = [];
    const waterChildren: LakeLike[] = [];
    const redGpuLikeScene: SceneContainerLike<LakeLike> & {
      waterChildren: LakeLike[];
      addWater: (lake: LakeLike) => void;
      removeWater: (lake: LakeLike) => void;
    } = {
      children,
      waterChildren,
      addChild(c) {
        if (!children.includes(c)) {
          c.parent = redGpuLikeScene;
          children.push(c);
        }
        return c;
      },
      removeChild(c) {
        const idx = children.indexOf(c);
        if (idx === -1) {
          throw new Error('Error: Child not found within parent.');
        }
        c.parent = null;
        children.splice(idx, 1);
        return c;
      },
      addWater(lake) {
        if (!waterChildren.includes(lake)) {
          waterChildren.push(lake);
          if (!children.includes(lake)) {
            this.addChild(lake);
          }
        }
      },
      removeWater(lake) {
        const idx = waterChildren.indexOf(lake);
        if (idx > -1) {
          waterChildren.splice(idx, 1);
          this.removeChild(lake);
        }
      },
    };

    const syncWaterRegistration = (lake: LakeLike, attached: boolean) => {
      if (attached) {
        if (redGpuLikeScene.children.includes(lake) && !redGpuLikeScene.waterChildren.includes(lake)) {
          redGpuLikeScene.addWater(lake);
        }
      } else if (redGpuLikeScene.waterChildren.includes(lake)) {
        if (redGpuLikeScene.children.includes(lake)) {
          redGpuLikeScene.removeWater(lake);
        } else {
          redGpuLikeScene.addChild(lake);
          redGpuLikeScene.removeWater(lake);
        }
      }
    };

    const lakeNode: LakeLike = { id: 'lake-1', parent: null, isWater: true };

    history.execute(
      new AddObjectCommand({
        parent: redGpuLikeScene,
        object: lakeNode,
        objectId: lakeNode.id,
        eventBus: bus,
        onAttach: (obj) => syncWaterRegistration(obj, true),
        onDetach: (obj) => syncWaterRegistration(obj, false),
      })
    );

    expect(redGpuLikeScene.children).toEqual([lakeNode]);
    expect(redGpuLikeScene.waterChildren).toEqual([lakeNode]);

    history.execute(
      new RemoveObjectCommand({
        parent: redGpuLikeScene,
        object: lakeNode,
        objectId: lakeNode.id,
        eventBus: bus,
        onAttach: (obj) => syncWaterRegistration(obj, true),
        onDetach: (obj) => syncWaterRegistration(obj, false),
      })
    );

    expect(redGpuLikeScene.children).toEqual([]);
    expect(redGpuLikeScene.waterChildren).toEqual([]);

    history.undo();
    expect(redGpuLikeScene.children).toEqual([lakeNode]);
    expect(redGpuLikeScene.waterChildren).toEqual([lakeNode]);

    history.redo();
    expect(redGpuLikeScene.children).toEqual([]);
    expect(redGpuLikeScene.waterChildren).toEqual([]);

    // Undo back to attached, then undo initial AddObjectCommand
    history.undo();
    history.undo();
    expect(redGpuLikeScene.children).toEqual([]);
    expect(redGpuLikeScene.waterChildren).toEqual([]);
  });
});
