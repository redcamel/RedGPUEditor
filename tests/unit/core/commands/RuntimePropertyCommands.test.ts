import { describe, expect, it, vi } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import {
  SetNodeComponentCommand,
  SetSceneSimulationCommand,
} from '../../../../src/editor/core/commands/RuntimePropertyCommands';
import {
  PHYSICS_BODY_MODE,
  PHYSICS_COLLIDER_SHAPE,
  clonePhysicsBodySnapshot,
  cloneWindSnapshot,
  createDefaultPhysicsBodySnapshot,
  createDefaultWindSnapshot,
  type PhysicsBodySnapshot,
  type WindSnapshot,
} from '../../../../src/editor/core/RuntimeSimulationTypes';

describe('RuntimePropertyCommands', () => {
  it('executes, undoes, and merges SetNodeComponentCommand cleanly', () => {
    const eventBus = new EditorEventBus();
    const events: Array<{ targetId: string; property: string; source?: string }> = [];
    eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => events.push(payload));

    const node = { id: 'box-1' };
    let currentState = createDefaultPhysicsBodySnapshot(PHYSICS_COLLIDER_SHAPE.BOX);
    const applyFn = vi.fn((_target: object, state: PhysicsBodySnapshot) => {
      currentState = clonePhysicsBodySnapshot(state);
    });

    const prev = clonePhysicsBodySnapshot(currentState);
    const mid = { ...prev, enabled: true, mass: 2.5, bodyType: PHYSICS_BODY_MODE.DYNAMIC };
    const finalState = { ...mid, mass: 8.0, restitution: 0.75 };

    const cmd1 = new SetNodeComponentCommand<PhysicsBodySnapshot>({
      name: 'Set Physics Mass',
      property: 'physics',
      node,
      nodeId: 'box-1',
      prev,
      next: mid,
      cloneFn: clonePhysicsBodySnapshot,
      applyFn,
      eventBus,
      mergeKey: 'physics:box-1:mass',
    });

    const cmd2 = new SetNodeComponentCommand<PhysicsBodySnapshot>({
      name: 'Set Physics Mass',
      property: 'physics',
      node,
      nodeId: 'box-1',
      prev: mid,
      next: finalState,
      cloneFn: clonePhysicsBodySnapshot,
      applyFn,
      eventBus,
      mergeKey: 'physics:box-1:mass',
    });

    const otherPropertyCmd = new SetNodeComponentCommand<PhysicsBodySnapshot>({
      name: 'Set Physics Friction',
      property: 'physicsOther',
      node,
      nodeId: 'box-1',
      prev: mid,
      next: finalState,
      cloneFn: clonePhysicsBodySnapshot,
      applyFn,
      eventBus,
      mergeKey: 'physics:box-1:mass',
    });

    cmd1.execute();
    expect(currentState.mass).toBe(2.5);
    expect(cmd1.canMerge(cmd2)).toBe(true);
    expect(cmd1.canMerge(otherPropertyCmd)).toBe(false);

    cmd1.merge(cmd2);
    cmd1.execute();
    expect(currentState.mass).toBe(8.0);
    expect(currentState.restitution).toBe(0.75);

    cmd1.undo();
    expect(currentState).toEqual(prev);
    expect(events[0]).toEqual({ targetId: 'box-1', property: 'physics', source: 'inspector' });
    expect(events[events.length - 1]).toEqual({
      targetId: 'box-1',
      property: 'physics',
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
