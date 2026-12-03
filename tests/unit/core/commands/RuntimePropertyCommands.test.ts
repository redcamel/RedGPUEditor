import { describe, expect, it, vi } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import {
  SetNodeComponentCommand,
  SetSceneSimulationCommand,
} from '../../../../src/editor/core/commands/RuntimePropertyCommands';
import {
  cloneParticleEmitterSnapshot,
  cloneWindSnapshot,
  createDefaultParticleEmitterSnapshot,
  createDefaultWindSnapshot,
  type ParticleEmitterSnapshot,
  type WindSnapshot,
} from '../../../../src/editor/core/RuntimeSimulationTypes';

describe('RuntimePropertyCommands', () => {
  it('executes, undoes, and merges SetNodeComponentCommand cleanly', () => {
    const eventBus = new EditorEventBus();
    const events: Array<{ targetId: string; property: string; source?: string }> = [];
    eventBus.on(EDITOR_EVENT.PROPERTY_CHANGED, (payload) => events.push(payload));

    const node = { id: 'emitter-1' };
    let currentState = createDefaultParticleEmitterSnapshot();
    const applyFn = vi.fn((_target: object, state: ParticleEmitterSnapshot) => {
      currentState = cloneParticleEmitterSnapshot(state);
    });

    const prev = cloneParticleEmitterSnapshot(currentState);
    const mid = { ...prev, particleNum: 800, maxEndY: 6.5 };
    const finalState = { ...mid, particleNum: 2000, useBillboard: false };

    const cmd1 = new SetNodeComponentCommand<ParticleEmitterSnapshot>({
      name: 'Set Particle Count',
      property: 'particle',
      node,
      nodeId: 'emitter-1',
      prev,
      next: mid,
      cloneFn: cloneParticleEmitterSnapshot,
      applyFn,
      eventBus,
      mergeKey: 'particle:emitter-1:count',
    });

    const cmd2 = new SetNodeComponentCommand<ParticleEmitterSnapshot>({
      name: 'Set Particle Count',
      property: 'particle',
      node,
      nodeId: 'emitter-1',
      prev: mid,
      next: finalState,
      cloneFn: cloneParticleEmitterSnapshot,
      applyFn,
      eventBus,
      mergeKey: 'particle:emitter-1:count',
    });

    const otherPropertyCmd = new SetNodeComponentCommand<ParticleEmitterSnapshot>({
      name: 'Set Particle Life',
      property: 'particleOther',
      node,
      nodeId: 'emitter-1',
      prev: mid,
      next: finalState,
      cloneFn: cloneParticleEmitterSnapshot,
      applyFn,
      eventBus,
      mergeKey: 'particle:emitter-1:count',
    });

    cmd1.execute();
    expect(currentState.particleNum).toBe(800);
    expect(cmd1.canMerge(cmd2)).toBe(true);
    expect(cmd1.canMerge(otherPropertyCmd)).toBe(false);

    cmd1.merge(cmd2);
    cmd1.execute();
    expect(currentState.particleNum).toBe(2000);
    expect(currentState.useBillboard).toBe(false);

    cmd1.undo();
    expect(currentState).toEqual(prev);
    expect(events[0]).toEqual({ targetId: 'emitter-1', property: 'particle', source: 'inspector' });
    expect(events[events.length - 1]).toEqual({
      targetId: 'emitter-1',
      property: 'particle',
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
