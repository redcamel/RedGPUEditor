import { describe, expect, it, vi } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import {
  SetNodeComponentCommand,
  SetSceneSimulationCommand,
} from '../../../../src/editor/core/commands/RuntimePropertyCommands';
import {
  cloneSprite3DSnapshot,
  cloneWindSnapshot,
  createDefaultSprite3DSnapshot,
  createDefaultWindSnapshot,
  type Sprite3DSnapshot,
  type WindSnapshot,
} from '../../../../src/editor/core/RuntimeSimulationTypes';

describe('RuntimePropertyCommands', () => {
  it('executes, undoes, and merges SetNodeComponentCommand cleanly', () => {
    const eventBus = new EditorEventBus();
    const events: Array<{ targetId: string; property: string; source?: string }> = [];
    eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => events.push(payload));

    const node = { id: 'sprite-1' };
    let currentState = createDefaultSprite3DSnapshot();
    const applyFn = vi.fn((_target: object, state: Sprite3DSnapshot) => {
      currentState = cloneSprite3DSnapshot(state);
    });

    const prev = cloneSprite3DSnapshot(currentState);
    const mid = { ...prev, worldSize: 2.5, opacity: 0.75 };
    const finalState = { ...mid, worldSize: 4.0, useBillboard: false };

    const cmd1 = new SetNodeComponentCommand<Sprite3DSnapshot>({
      name: 'Set Sprite3D Size',
      property: 'sprite3D',
      node,
      nodeId: 'sprite-1',
      prev,
      next: mid,
      cloneFn: cloneSprite3DSnapshot,
      applyFn,
      eventBus,
      mergeKey: 'sprite3D:sprite-1:size',
    });

    const cmd2 = new SetNodeComponentCommand<Sprite3DSnapshot>({
      name: 'Set Sprite3D Size',
      property: 'sprite3D',
      node,
      nodeId: 'sprite-1',
      prev: mid,
      next: finalState,
      cloneFn: cloneSprite3DSnapshot,
      applyFn,
      eventBus,
      mergeKey: 'sprite3D:sprite-1:size',
    });

    const otherPropertyCmd = new SetNodeComponentCommand<Sprite3DSnapshot>({
      name: 'Set Sprite3D Other',
      property: 'sprite3DOther',
      node,
      nodeId: 'sprite-1',
      prev: mid,
      next: finalState,
      cloneFn: cloneSprite3DSnapshot,
      applyFn,
      eventBus,
      mergeKey: 'sprite3D:sprite-1:size',
    });

    cmd1.execute();
    expect(currentState.worldSize).toBe(2.5);
    expect(cmd1.canMerge(cmd2)).toBe(true);
    expect(cmd1.canMerge(otherPropertyCmd)).toBe(false);

    cmd1.merge(cmd2);
    cmd1.execute();
    expect(currentState.worldSize).toBe(4.0);
    expect(currentState.useBillboard).toBe(false);

    cmd1.undo();
    expect(currentState).toEqual(prev);
    expect(events[0]).toEqual({ targetId: 'sprite-1', property: 'sprite3D', source: 'inspector' });
    expect(events[events.length - 1]).toEqual({
      targetId: 'sprite-1',
      property: 'sprite3D',
      source: 'history',
    });
  });

  it('executes, undoes, and merges SetSceneSimulationCommand cleanly', () => {
    const eventBus = new EditorEventBus();
    const sceneEvents: string[] = [];
    const propEvents: Array<{ targetId: string; property: string; source?: string }> = [];
    eventBus.on(EDITOR_EVENT.SCENE_CHANGED, ({ sceneId }) => sceneEvents.push(sceneId));
    eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => propEvents.push(payload));

    let currentWind = createDefaultWindSnapshot();
    const prev = cloneWindSnapshot(currentWind);
    const next1: WindSnapshot = { ...prev, speed: 4.0 };
    const next2: WindSnapshot = { ...prev, speed: 9.5, directionAngle: 120 };

    const cmd1 = new SetSceneSimulationCommand<WindSnapshot>({
      name: 'Set Wind',
      property: 'wind',
      sceneId: 'scene-main',
      prev,
      next: next1,
      cloneFn: cloneWindSnapshot,
      applyFn: (state) => {
        currentWind = cloneWindSnapshot(state);
      },
      eventBus,
      mergeKey: 'wind:speed',
    });

    const cmd2 = new SetSceneSimulationCommand<WindSnapshot>({
      name: 'Set Wind',
      property: 'wind',
      sceneId: 'scene-main',
      prev: next1,
      next: next2,
      cloneFn: cloneWindSnapshot,
      applyFn: (state) => {
        currentWind = cloneWindSnapshot(state);
      },
      eventBus,
      mergeKey: 'wind:speed',
    });

    cmd1.execute();
    expect(currentWind.speed).toBe(4.0);
    expect(cmd1.canMerge(cmd2)).toBe(true);

    cmd1.merge(cmd2);
    cmd1.execute();
    expect(currentWind.speed).toBe(9.5);
    expect(currentWind.directionAngle).toBe(120);

    cmd1.undo();
    expect(currentWind).toEqual(prev);
    expect(sceneEvents).toEqual(['scene-main', 'scene-main', 'scene-main']);
    expect(propEvents[propEvents.length - 1]).toEqual({
      targetId: 'scene-main',
      property: 'wind',
      source: 'history',
    });
  });
});
