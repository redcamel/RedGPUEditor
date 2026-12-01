import { describe, expect, it } from 'vitest';
import {
  EditorCameraController,
  type OrbitCameraTargetLike,
} from '../../../src/editor/viewport/EditorCameraController';

function createCameraTarget(): OrbitCameraTargetLike {
  return {
    centerX: 0,
    centerY: 0,
    centerZ: 0,
    pan: 0,
    tilt: 0,
  };
}

describe('EditorCameraController', () => {
  it('moves camera target only while right-mouse flying is active', () => {
    const target = createCameraTarget();
    const fly = new EditorCameraController(target);

    fly.setKeyState('w', true);
    fly.update(0.05);
    expect(target.centerZ).toBe(0);

    fly.setFlying(true);
    fly.setKeyState('w', true);
    fly.update(0.05);
    expect(target.centerZ).toBeLessThan(0);

    fly.setKeyState('w', false);
    fly.setKeyState('d', true);
    fly.setKeyState('e', true);
    fly.update(0.05);
    expect(target.centerX).toBeGreaterThan(0);
    expect(target.centerY).toBeGreaterThan(0);

    fly.setFlying(false);
    expect(fly.isFlying).toBe(false);
  });

  it('applies Shift boost multiplier during fly movement', () => {
    const normalTarget = createCameraTarget();
    const boostedTarget = createCameraTarget();

    const normalFly = new EditorCameraController(normalTarget);
    const boostedFly = new EditorCameraController(boostedTarget);

    normalFly.setFlying(true);
    normalFly.setKeyState('e', true);
    normalFly.update(0.05);

    boostedFly.setFlying(true);
    boostedFly.setKeyState('e', true);
    boostedFly.setKeyState('Shift', true);
    boostedFly.update(0.05);

    expect(boostedTarget.centerY).toBeCloseTo(normalTarget.centerY * 2.5, 5);
  });
});
