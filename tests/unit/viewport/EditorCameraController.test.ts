import { describe, expect, it } from 'vitest';
import {
  EditorCameraController,
  type EditorCameraLike,
} from '../../../src/editor/viewport/camera/EditorCameraController';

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

  it('updates canvas cursor per camera drag mode and restores it on end/blur/detach', () => {
    const cam = createMockCamera();
    const ctrl = new EditorCameraController(cam);
    const canvas = new EventTarget() as unknown as HTMLCanvasElement;
    const style = { cursor: '' };
    (canvas as unknown as { style: { cursor: string } }).style = style;
    const keyTarget = new EventTarget();
    ctrl.attach(canvas, keyTarget);

    const dispatchPointer = (
      type: string,
      props: {
        button: number;
        buttons: number;
        clientX?: number;
        clientY?: number;
        altKey?: boolean;
        shiftKey?: boolean;
      }
    ) => {
      const ev = new Event(type, { cancelable: true }) as unknown as Record<string, unknown>;
      ev.button = props.button;
      ev.buttons = props.buttons;
      ev.clientX = props.clientX ?? 100;
      ev.clientY = props.clientY ?? 100;
      ev.altKey = Boolean(props.altKey);
      ev.shiftKey = Boolean(props.shiftKey);
      ev.pointerId = 1;
      canvas.dispatchEvent(ev as unknown as Event);
    };

    // Alt + Left = Orbit -> grabbing
    dispatchPointer('pointerdown', { button: 0, buttons: 1, altKey: true });
    expect(style.cursor).toBe('grabbing');
    dispatchPointer('pointerup', { button: 0, buttons: 0 });
    expect(style.cursor).toBe('');

    // Middle = Pan -> grabbing
    dispatchPointer('pointerdown', { button: 1, buttons: 4 });
    expect(style.cursor).toBe('grabbing');
    keyTarget.dispatchEvent(new Event('blur'));
    expect(style.cursor).toBe('');

    // Alt + Right = Zoom -> ns-resize
    dispatchPointer('pointerdown', { button: 2, buttons: 2, altKey: true });
    expect(style.cursor).toBe('ns-resize');
    dispatchPointer('pointerup', { button: 2, buttons: 0 });
    expect(style.cursor).toBe('');

    // Right = Fly -> crosshair, restored on detach
    dispatchPointer('pointerdown', { button: 2, buttons: 2 });
    expect(style.cursor).toBe('crosshair');
    ctrl.detach();
    expect(style.cursor).toBe('');
  });
});
