import { describe, expect, it } from 'vitest';
import {
  buildRuntimeCameraConfig,
  injectRuntimeCameraIntoSceneJson,
} from '../../../src/editor/controllers/SceneWebPublishController';
import { SCENE_SCHEMA_VERSION } from '../../../src/editor/serialization/SceneSchema';

describe('SceneWebPublishController — RuntimeCameraConfig', () => {
  it('captures current viewport pose and clamps under-floor tilt and zoom bounds', () => {
    const cfg = buildRuntimeCameraConfig(
      { centerX: 2, centerY: 1, centerZ: -3, distance: 0.2, pan: 90, tilt: 15 },
      {
        useCurrentCameraView: true,
        preventUnderFloor: true,
        minDistance: 2,
        maxDistance: 50,
        lockCameraControls: true,
      }
    );

    expect(cfg).toEqual({
      centerX: 2,
      centerY: 1,
      centerZ: -3,
      distance: 2,
      pan: 90,
      tilt: -2,
      minDistance: 2,
      maxDistance: 50,
      minTilt: -89,
      maxTilt: -2,
      lockControls: true,
    });
  });

  it('falls back to default pose when useCurrentCameraView is false and guards inverted zoom limits', () => {
    const cfg = buildRuntimeCameraConfig(
      { centerX: 99, centerY: 99, centerZ: 99, distance: 40, pan: 180, tilt: -45 },
      {
        useCurrentCameraView: false,
        preventUnderFloor: false,
        minDistance: 20,
        maxDistance: 5,
      }
    );

    expect(cfg.centerX).toBe(0);
    expect(cfg.centerY).toBe(0);
    expect(cfg.centerZ).toBe(0);
    expect(cfg.pan).toBe(35);
    expect(cfg.tilt).toBe(-28);
    expect(cfg.minDistance).toBe(20);
    expect(cfg.maxDistance).toBe(20);
    expect(cfg.distance).toBe(20);
    expect(cfg.maxTilt).toBe(89);
    expect(cfg.lockControls).toBeUndefined();
  });

  it('injects runtimeCamera into serialized scene JSON non-destructively', () => {
    const raw = JSON.stringify({
      schemaVersion: SCENE_SCHEMA_VERSION,
      sceneId: 'pub-1',
      nodes: [],
      assets: { geometries: {}, materials: {} },
    });
    const cfg = buildRuntimeCameraConfig(null);
    const next = injectRuntimeCameraIntoSceneJson(raw, cfg);
    const parsed = JSON.parse(next) as { sceneId: string; runtimeCamera?: { distance: number } };
    expect(parsed.sceneId).toBe('pub-1');
    expect(parsed.runtimeCamera?.distance).toBe(12);
    expect(injectRuntimeCameraIntoSceneJson('{invalid-json', cfg)).toBe('{invalid-json');
  });
});
