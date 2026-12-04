import { describe, expect, it } from 'vitest';
import {
  EditorCameraController,
  type EditorCameraLike,
} from '../../../src/editor/viewport/EditorCameraController';

function createMockCamera(): EditorCameraLike & { lookAtTarget: [number, number, number] } {
  const cam = {
    x: 0,
    y: 0,
    z: 0,
    lookAtTarget: [0, 0, 0] as [number, number, number],
    setPosition(x: number, y: number, z: number) {
      cam.x = x;
      cam.y = y;
      cam.z = z;
    },
    lookAt(x: number, y: number, z: number) {
      cam.lookAtTarget = [x, y, z];
    },
  };
  return cam;
}

describe('EditorCameraController', () => {
  it('moves camera target only while right-mouse flying is active', () => {
    const cam = createMockCamera();
    const ctrl = new EditorCameraController(cam, { pan: 0, tilt: 0, distance: 10 });

    ctrl.setKeyState('w', true);
    ctrl.update(0.05);
    expect(ctrl.centerZ).toBe(0);

    ctrl.setFlying(true);
    ctrl.setKeyState('w', true);
    ctrl.update(0.05);
    expect(ctrl.centerZ).toBeLessThan(0);

    ctrl.setKeyState('w', false);
    ctrl.setKeyState('d', true);
    ctrl.setKeyState('e', true);
    ctrl.update(0.05);
    expect(ctrl.centerX).toBeGreaterThan(0);
    expect(ctrl.centerY).toBeGreaterThan(0);

    ctrl.setFlying(false);
    expect(ctrl.isFlying).toBe(false);
  });

  it('applies Shift boost multiplier during fly movement', () => {
    const normalCtrl = new EditorCameraController(createMockCamera(), { pan: 0, tilt: 0 });
    const boostedCtrl = new EditorCameraController(createMockCamera(), { pan: 0, tilt: 0 });

    normalCtrl.setFlying(true);
    normalCtrl.setKeyState('e', true);
    normalCtrl.update(0.05);

    boostedCtrl.setFlying(true);
    boostedCtrl.setKeyState('e', true);
    boostedCtrl.setKeyState('Shift', true);
    boostedCtrl.update(0.05);

    expect(boostedCtrl.centerY).toBeCloseTo(normalCtrl.centerY * 2.5, 5);
  });

  it('computes right-handed camera positions for Orbit, Pan, and Zoom', () => {
    const cam = createMockCamera();
    const ctrl = new EditorCameraController(cam, {
      centerX: 0,
      centerY: 0,
      centerZ: 0,
      pan: 0,
      tilt: 0,
      distance: 10,
    });

    // FRONT view: pan=0, tilt=0 -> camera at (0, 0, +10) looking at origin
    expect(cam.x).toBeCloseTo(0, 5);
    expect(cam.y).toBeCloseTo(0, 5);
    expect(cam.z).toBeCloseTo(10, 5);

    // Orbit +90 deg -> RIGHT view: camera at (+10, 0, 0)
    ctrl.orbitBy(90, 0);
    expect(cam.x).toBeCloseTo(10, 5);
    expect(cam.z).toBeCloseTo(0, 5);

    // Pan right on screen -> center moves along -right (+Z when pan=90)
    ctrl.panByScreenDelta(100, 0);
    expect(ctrl.centerZ).toBeGreaterThan(0);

    // Zoom with min/max clamp
    ctrl.zoomByFactor(0.5);
    expect(ctrl.distance).toBeCloseTo(5, 5);
    ctrl.zoomByFactor(0.001);
    expect(ctrl.distance).toBe(0.5);
  });

  it('keeps camera position anchored in place during first-person flyLookBy', () => {
    const cam = createMockCamera();
    const ctrl = new EditorCameraController(cam, {
      centerX: 0,
      centerY: 0,
      centerZ: 0,
      pan: 0,
      tilt: 0,
      distance: 10,
    });

    const initialX = cam.x;
    const initialY = cam.y;
    const initialZ = cam.z;

    ctrl.flyLookBy(30, -15);
    expect(cam.x).toBeCloseTo(initialX, 4);
    expect(cam.y).toBeCloseTo(initialY, 4);
    expect(cam.z).toBeCloseTo(initialZ, 4);
    expect(ctrl.centerX).not.toBe(0);
    expect(ctrl.centerY).toBeLessThan(0);
  });

  it('smoothly tweens pose via animateTo and cancels immediately on manual orbit', () => {
    const cam = createMockCamera();
    const ctrl = new EditorCameraController(cam, {
      pan: 0,
      tilt: 0,
      distance: 10,
    });

    ctrl.animateTo({ centerX: 5, pan: 90, tilt: -30, distance: 20 });
    expect(ctrl.isTweening).toBe(true);

    ctrl.update(0.05);
    expect(ctrl.pan).toBeGreaterThan(0);
    expect(ctrl.pan).toBeLessThan(90);

    for (let i = 0; i < 60; i += 1) {
      ctrl.update(0.05);
    }
    expect(ctrl.isTweening).toBe(false);
    expect(ctrl.centerX).toBeCloseTo(5, 3);
    expect(ctrl.pan).toBeCloseTo(90, 3);
    expect(ctrl.tilt).toBeCloseTo(-30, 3);
    expect(ctrl.distance).toBeCloseTo(20, 3);

    // Manual orbit interrupts active tween
    ctrl.animateTo({ pan: 180 });
    expect(ctrl.isTweening).toBe(true);
    ctrl.orbitBy(5, 0);
    expect(ctrl.isTweening).toBe(false);
  });
});
