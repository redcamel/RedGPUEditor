import { describe, expect, it } from 'vitest';
import {
  EditorOrthoCameraController,
  ORTHO_VIEW_AXIS,
  type EditorOrthoCameraLike,
} from '../../../src/editor/viewport/EditorOrthoCameraController';

function createMockOrthoCamera(): EditorOrthoCameraLike & {
  pos: [number, number, number];
  lookAtTarget: [number, number, number];
} {
  const cam = {
    top: 10,
    bottom: -10,
    left: -10,
    right: 10,
    pos: [0, 0, 0] as [number, number, number],
    lookAtTarget: [0, 0, 0] as [number, number, number],
    setPosition(x: number, y: number, z: number) {
      cam.pos = [x, y, z];
    },
    lookAt(x: number, y: number, z: number) {
      cam.lookAtTarget = [x, y, z];
    },
  };
  return cam;
}

describe('EditorOrthoCameraController', () => {
  it('pans each ortho axis (Top XZ, Front XY, Right ZY) in screen-aligned directions', () => {
    const topCam = createMockOrthoCamera();
    const topCtrl = new EditorOrthoCameraController(topCam, {
      axis: ORTHO_VIEW_AXIS.TOP,
      halfHeight: 10,
      getAspect: () => 2,
      getPaneHeightPx: () => 200,
    });
    // worldPerPx = 20 / 200 = 0.1
    topCtrl.panByScreenDelta(50, 20);
    expect(topCtrl.centerX).toBeCloseTo(-5, 5);
    expect(topCtrl.centerZ).toBeCloseTo(-2, 5);
    expect(topCam.left).toBeCloseTo(-20, 5);
    expect(topCam.right).toBeCloseTo(20, 5);
    expect(topCam.pos[1]).toBe(100);

    const frontCam = createMockOrthoCamera();
    const frontCtrl = new EditorOrthoCameraController(frontCam, {
      axis: ORTHO_VIEW_AXIS.FRONT,
      halfHeight: 10,
      getPaneHeightPx: () => 200,
    });
    frontCtrl.panByScreenDelta(40, 30);
    expect(frontCtrl.centerX).toBeCloseTo(-4, 5);
    expect(frontCtrl.centerY).toBeCloseTo(3, 5);
    expect(frontCam.pos[2]).toBe(100);

    const rightCam = createMockOrthoCamera();
    const rightCtrl = new EditorOrthoCameraController(rightCam, {
      axis: ORTHO_VIEW_AXIS.RIGHT,
      halfHeight: 10,
      getPaneHeightPx: () => 200,
    });
    rightCtrl.panByScreenDelta(40, 30);
    expect(rightCtrl.centerZ).toBeCloseTo(4, 5);
    expect(rightCtrl.centerY).toBeCloseTo(3, 5);
    expect(rightCam.pos[0]).toBe(100);
  });

  it('zooms halfHeight with min/max clamps and resets cleanly', () => {
    const cam = createMockOrthoCamera();
    const ctrl = new EditorOrthoCameraController(cam, {
      axis: ORTHO_VIEW_AXIS.TOP,
      halfHeight: 10,
      minHalfHeight: 1,
      maxHalfHeight: 200,
      getAspect: () => 1.5,
    });

    ctrl.zoomByFactor(0.5);
    expect(ctrl.halfHeight).toBeCloseTo(5, 5);
    expect(cam.top).toBeCloseTo(5, 5);
    expect(cam.right).toBeCloseTo(7.5, 5);

    ctrl.zoomByFactor(0.01);
    expect(ctrl.halfHeight).toBe(1);

    ctrl.zoomByFactor(1000);
    expect(ctrl.halfHeight).toBe(200);

    ctrl.panByScreenDelta(20, 20, 200);
    ctrl.reset();
    expect(ctrl.centerX).toBe(0);
    expect(ctrl.centerY).toBe(0);
    expect(ctrl.centerZ).toBe(0);
    expect(ctrl.halfHeight).toBe(10);
  });

  it('preserves world point under cursor during Zoom-to-Cursor and supports focusOn', () => {
    const aspect = 2;
    const topCtrl = new EditorOrthoCameraController(createMockOrthoCamera(), {
      axis: ORTHO_VIEW_AXIS.TOP,
      halfHeight: 10,
      getAspect: () => aspect,
    });
    // Before zoom: cursor at (normX=0.5, normY=0.5) corresponds to world X = +10, Z = -5
    const worldXBefore = topCtrl.centerX + 0.5 * aspect * topCtrl.halfHeight;
    const worldZBefore = topCtrl.centerZ - 0.5 * topCtrl.halfHeight;

    topCtrl.zoomAtNormalizedPoint(0.5, 0.5, 0.5);

    const worldXAfter = topCtrl.centerX + 0.5 * aspect * topCtrl.halfHeight;
    const worldZAfter = topCtrl.centerZ - 0.5 * topCtrl.halfHeight;
    expect(worldXAfter).toBeCloseTo(worldXBefore, 5);
    expect(worldZAfter).toBeCloseTo(worldZBefore, 5);

    topCtrl.focusOn(3, 4, -6, 6);
    expect(topCtrl.centerX).toBe(3);
    expect(topCtrl.centerY).toBe(4);
    expect(topCtrl.centerZ).toBe(-6);
    expect(topCtrl.halfHeight).toBe(6);
  });
});
