import { describe, expect, it, vi } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { PLAYBACK_STATE, type PlaybackState } from '../../../src/editor/core/RuntimeSimulationTypes';
import type { TransformSnapshot } from '../../../src/editor/core/commands/SetTransformCommand';
import { RuntimeSandboxController } from '../../../src/editor/runtime/RuntimeSandboxController';

function makeTransform(y: number): TransformSnapshot {
  return {
    x: 1,
    y,
    z: -2,
    rotationX: 0,
    rotationY: 45,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
  };
}

describe('RuntimeSandboxController', () => {
  it('manages EDIT -> PLAYING -> PAUSED -> PLAYING -> EDIT transitions and restores initial transforms on Stop', async () => {
    const eventBus = new EditorEventBus();
    const events: Array<{ state: PlaybackState; elapsedSec: number }> = [];
    eventBus.on(EDITOR_EVENT.PLAYBACK_CHANGED, (payload) => {
      events.push(payload);
    });

    const liveTransforms = new Map<string, TransformSnapshot>([['box-1', makeTransform(3)]]);
    const onStart = vi.fn();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const onStop = vi.fn();
    const onStep = vi.fn((dtSec: number) => {
      const box = liveTransforms.get('box-1');
      if (box) {
        box.y -= dtSec * 9.81;
      }
    });

    const controller = new RuntimeSandboxController({
      eventBus,
      captureSceneTransforms: () => {
        const snapshot = new Map<string, TransformSnapshot>();
        liveTransforms.forEach((value, key) => snapshot.set(key, { ...value }));
        return snapshot;
      },
      restoreSceneTransforms: (snapshot) => {
        snapshot.forEach((value, key) => {
          liveTransforms.set(key, { ...value });
        });
      },
      onStartSimulation: onStart,
      onPauseSimulation: onPause,
      onResumeSimulation: onResume,
      onStopSimulation: onStop,
      onStepSimulation: onStep,
    });

    expect(controller.state).toBe(PLAYBACK_STATE.EDIT);
    expect(controller.elapsedSec).toBe(0);
    expect(controller.isSimulating).toBe(false);

    await controller.play();
    expect(controller.state).toBe(PLAYBACK_STATE.PLAYING);
    expect(controller.isSimulating).toBe(true);
    expect(onStart).toHaveBeenCalledTimes(1);

    controller.step(0.04);
    controller.step(0.2); // Clamped to 0.05s; total elapsed = 0.09s
    expect(onStep).toHaveBeenCalledTimes(2);
    expect(onStep).toHaveBeenNthCalledWith(2, 0.05, expect.closeTo(0.09, 6));
    expect(liveTransforms.get('box-1')?.y).toBeLessThan(2.5);

    controller.pause();
    expect(controller.state).toBe(PLAYBACK_STATE.PAUSED);
    expect(onPause).toHaveBeenCalledTimes(1);

    // Ignored while paused
    controller.step(0.05);
    expect(onStep).toHaveBeenCalledTimes(2);

    await controller.play();
    expect(controller.state).toBe(PLAYBACK_STATE.PLAYING);
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledTimes(1); // Not restarted from scratch

    controller.step(0.03); // Total elapsed = 0.12s (>= 0.1s triggers emit)
    expect(controller.elapsedSec).toBeCloseTo(0.12, 6);

    controller.stop();
    expect(controller.state).toBe(PLAYBACK_STATE.EDIT);
    expect(controller.isSimulating).toBe(false);
    expect(controller.elapsedSec).toBe(0);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(liveTransforms.get('box-1')).toEqual(makeTransform(3));
    expect(events[events.length - 1]).toEqual({ state: PLAYBACK_STATE.EDIT, elapsedSec: 0 });
  });

  it('guards against duplicate play() calls and cancels transition if stop() runs during async init', async () => {
    const eventBus = new EditorEventBus();
    let resolveStart: () => void = () => {};
    const onStart = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveStart = resolve;
        })
    );
    const onStop = vi.fn();

    const controller = new RuntimeSandboxController({
      eventBus,
      captureSceneTransforms: () => new Map(),
      restoreSceneTransforms: () => {},
      onStartSimulation: onStart,
      onStopSimulation: onStop,
    });

    const firstPlay = controller.play();
    const duplicatePlay = controller.play();
    expect(onStart).toHaveBeenCalledTimes(1);

    controller.stop();
    expect(onStop).toHaveBeenCalledTimes(1);

    resolveStart();
    await Promise.all([firstPlay, duplicatePlay]);

    expect(controller.state).toBe(PLAYBACK_STATE.EDIT);
  });
});
