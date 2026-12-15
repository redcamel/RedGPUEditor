import { afterEach, describe, expect, it, vi } from 'vitest';

const createdOrbitControllers: Array<Record<string, unknown>> = [];

vi.mock('redgpu', () => ({
  Color: {
    ColorRGBA: class {
      r: number;
      g: number;
      b: number;
      a: number;
      constructor(r = 0, g = 0, b = 0, a = 1) {
        this.r = r;
        this.g = g;
        this.b = b;
        this.a = a;
      }
    },
  },
  Camera: {
    OrbitController: class {
      centerX = 0;
      centerY = 0;
      centerZ = 0;
      distance = 15;
      pan = 0;
      tilt = -35;
      minDistance = 0.1;
      maxDistance = Infinity;
      minTilt = -90;
      maxTilt = 90;
      speedRotation = 3;
      speedDistance = 1.5;
      constructor() {
        createdOrbitControllers.push(this as unknown as Record<string, unknown>);
      }
    },
  },
  Display: {
    Scene: class {
      backgroundColor = { setColorByHEX: () => undefined };
      useBackgroundColor = false;
      lightManager = {
        ambientLight: null,
        addDirectionalLight: () => undefined,
        addPointLight: () => undefined,
        addSpotLight: () => undefined,
      };
      shadowManager = { directionalShadowManager: null };
      addChild = () => undefined;
    },
    View3D: class {
      scene: unknown;
      rawCamera = { fieldOfView: 60, nearClipping: 0.02, farClipping: 2500 };
      toneMappingManager = { mode: 'neutral', exposure: 1 };
      postEffectManager = {
        removeAllEffect: () => undefined,
        addEffect: () => undefined,
        useSSR: false,
        useSSAO: false,
        useBloom: false,
        useDOF: false,
        useFog: false,
        useAutoExposure: false,
      };
      antialiasingManager = { useMSAA: true, useFXAA: false, useTAA: false, useFSR: false };
      ibl = null;
      skybox = null;
      skyAtmosphere = null;
      constructor(_ctx: unknown, scene: unknown) {
        this.scene = scene;
      }
    },
  },
  Light: {
    AmbientLight: class {
      color = { setColorByHEX: () => undefined };
      intensity = 1;
      lux = 1;
    },
  },
}));

import {
  LOAD_SCENE_PHASE,
  loadRedGPUScene,
  type LoadRedGPUSceneProgress,
} from '../../../src/runtime/loadRedGPUScene';
import { SCENE_SCHEMA_VERSION } from '../../../src/editor/serialization/SceneSchema';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function createMinimalRedGPUContextStub() {
  const sceneStub = {
    backgroundColor: { setColorByHEX: vi.fn() },
    useBackgroundColor: false,
    lightManager: {
      ambientLight: null,
      addDirectionalLight: vi.fn(),
      addPointLight: vi.fn(),
      addSpotLight: vi.fn(),
    },
    shadowManager: { directionalShadowManager: null },
    addChild: vi.fn(),
  };
  const viewStub = {
    scene: sceneStub,
    rawCamera: { fieldOfView: 60, nearClipping: 0.02, farClipping: 2500 },
    toneMappingManager: { mode: 'neutral', exposure: 1 },
    postEffectManager: {
      removeAllEffect: vi.fn(),
      addEffect: vi.fn(),
      useSSR: false,
      useSSAO: false,
      useBloom: false,
      useDOF: false,
      useFog: false,
      useAutoExposure: false,
    },
    antialiasingManager: {
      useMSAA: true,
      useFXAA: false,
      useTAA: false,
      useFSR: false,
    },
    ibl: null,
    skybox: null,
    skyAtmosphere: null,
  };
  return {
    ctx: {
      backgroundColor: null,
      addView: vi.fn(),
    } as never,
    view: viewStub as never,
  };
}

describe('loadRedGPUScene Streaming Progress & AbortSignal', () => {
  it('reports monotonic download progress with loadedBytes/totalBytes from ReadableStream', async () => {
    const jsonBytes = new TextEncoder().encode(
      JSON.stringify({
        schemaVersion: SCENE_SCHEMA_VERSION,
        sceneId: 'stream-1',
        sceneName: 'Stream Test',
        nodes: [],
        assets: { geometries: {}, materials: {} },
      })
    );
    const mid = Math.floor(jsonBytes.byteLength / 2);
    const part1 = jsonBytes.slice(0, mid);
    const part2 = jsonBytes.slice(mid);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(part1);
        controller.enqueue(part2);
        controller.close();
      },
    });

    globalThis.fetch = vi.fn(async () =>
      new Response(stream, {
        status: 200,
        headers: { 'content-length': String(jsonBytes.byteLength) },
      })
    ) as typeof fetch;

    const { ctx, view } = createMinimalRedGPUContextStub();
    const events: LoadRedGPUSceneProgress[] = [];

    const handle = await loadRedGPUScene(ctx, '/scenes/stream.json', {
      view,
      onProgress: (p) => events.push(p),
    });

    expect(events.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < events.length; i += 1) {
      expect(events[i].percent).toBeGreaterThanOrEqual(events[i - 1].percent);
    }
    const downloadEvents = events.filter(
      (e) => e.phase === LOAD_SCENE_PHASE.DOWNLOAD && typeof e.loadedBytes === 'number'
    );
    expect(downloadEvents.length).toBeGreaterThanOrEqual(2);
    expect(downloadEvents[downloadEvents.length - 1].loadedBytes).toBe(jsonBytes.byteLength);
    expect(downloadEvents[downloadEvents.length - 1].totalBytes).toBe(jsonBytes.byteLength);
    expect(events[events.length - 1].percent).toBe(100);
    handle.dispose();
  });

  it('aborts immediately when AbortSignal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const { ctx, view } = createMinimalRedGPUContextStub();

    await expect(
      loadRedGPUScene(ctx, '/scenes/aborted.redgpu', {
        view,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('applies serialized runtimeCamera pose, orbit limits, and lockControls to OrbitController', async () => {
    createdOrbitControllers.length = 0;
    const { ctx } = createMinimalRedGPUContextStub();

    const handle = await loadRedGPUScene(ctx, {
      schemaVersion: SCENE_SCHEMA_VERSION,
      sceneId: 'cam-cfg-1',
      sceneName: 'Camera Config Test',
      runtimeCamera: {
        centerX: 1.5,
        centerY: 2.0,
        centerZ: -3.5,
        distance: 18,
        pan: 120,
        tilt: -15,
        minDistance: 2,
        maxDistance: 80,
        minTilt: -85,
        maxTilt: -2,
        lockControls: true,
      },
      nodes: [],
      assets: { geometries: {}, materials: {} },
    });

    expect(createdOrbitControllers.length).toBe(1);
    const orbit = createdOrbitControllers[0];
    expect(orbit.centerX).toBe(1.5);
    expect(orbit.centerY).toBe(2.0);
    expect(orbit.centerZ).toBe(-3.5);
    expect(orbit.distance).toBe(18);
    expect(orbit.pan).toBe(120);
    expect(orbit.tilt).toBe(-15);
    expect(orbit.minDistance).toBe(2);
    expect(orbit.maxDistance).toBe(80);
    expect(orbit.minTilt).toBe(-85);
    expect(orbit.maxTilt).toBe(-2);
    expect(orbit.speedRotation).toBe(0);
    expect(orbit.speedDistance).toBe(0);
    handle.dispose();
  });
});
