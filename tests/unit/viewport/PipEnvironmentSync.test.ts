import { describe, expect, it, vi } from 'vitest';

const { mockSkyBoxInstances, mockSkyAtmInstances, mockIblInstances } = vi.hoisted(() => ({
  mockSkyBoxInstances: [] as Array<{
    texture: unknown;
    luminance: number;
    blur: number;
    opacity: number;
    intensityMultiplier: number;
  }>,
  mockSkyAtmInstances: [] as Array<{
    cloudCoverage: number;
    destroy: ReturnType<typeof vi.fn>;
  }>,
  mockIblInstances: [] as Array<{
    environmentTexture: { cacheKey: string };
    luminance: number;
    intensityMultiplier: number;
    destroy: ReturnType<typeof vi.fn>;
  }>,
}));

vi.mock('redgpu', () => ({
  Resource: {
    IBL: class MockIBL {
      environmentTexture = { cacheKey: 'env-tex-1' };
      luminance = 1;
      intensityMultiplier = 1;
      destroy = vi.fn();
      constructor() {
        mockIblInstances.push(this);
      }
    },
  },
  Display: {
    SkyBox: class MockSkyBox {
      texture: unknown;
      luminance = 1;
      blur = 0;
      opacity = 1;
      intensityMultiplier = 1;
      constructor(_ctx: unknown, texture: unknown) {
        this.texture = texture;
        mockSkyBoxInstances.push(this);
      }
    },
    SkyAtmosphere: class MockSkyAtmosphere {
      cloudCoverage = 0.4;
      cloudDensity = 0.7;
      cloudHeight = 5;
      cloudTimeMultiplier = 0;
      sunSize = 0.533;
      sunLimbDarkening = 0.5;
      mieAnisotropy = 0.8;
      multiScatteringFactor = 1;
      aerialPerspectiveDistanceScale = 100;
      aerialPerspectiveStartDepth = 0;
      destroy = vi.fn();
      constructor() {
        mockSkyAtmInstances.push(this);
      }
    },
  },
  Light: {
    AmbientLight: class MockAmbientLight {
      color = { setColorByHEX: vi.fn() };
      lux = 0;
      intensityMultiplier = 1;
    },
  },
  PostEffect: {
    Core: {
      ASingleRenderPassPostEffect: class MockSingleRenderPassPostEffect {},
    },
  },
}));

import type * as RedGPU from 'redgpu';
import {
  SKY_MODE,
  createDefaultEnvironmentSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { ViewportEnvSimBridge } from '../../../src/editor/viewport/ViewportEnvSimBridge';

function createMockView() {
  return {
    ibl: null as unknown,
    skybox: null as unknown,
    skyAtmosphere: null as unknown,
    toneMappingManager: {
      mode: 'neutral',
      contrast: 1,
      brightness: 1,
    },
  } as unknown as RedGPU.Display.View3D;
}

describe('ViewportEnvSimBridge PiP environment synchronization', () => {
  it('syncs separate SkyBox/SkyAtmosphere instances to Perspective PiP and strips sky on Orthographic PiP', () => {
    mockSkyBoxInstances.length = 0;
    mockSkyAtmInstances.length = 0;
    mockIblInstances.length = 0;

    const mainView = createMockView();
    const pipView = createMockView();
    let pipOrtho = false;
    let pipActive = true;

    const scene = {
      lightManager: { ambientLight: null },
      shadowManager: { directionalShadowManager: null },
      windManager: { enabled: false, directionAngle: 0, speed: 0, strength: 0 },
    } as unknown as RedGPU.Display.Scene;

    const bridge = new ViewportEnvSimBridge({
      nodeMetaMap: new WeakMap(),
      getRedGPUContext: () => ({}) as unknown as RedGPU.Context.RedGPUContext,
      getScene: () => scene,
      getView: () => mainView,
      getPipViewState: () => (pipActive ? { view: pipView, isOrthographic: pipOrtho } : null),
      syncNodeFlags: vi.fn(),
      syncLibraryAssetRefCounts: () => true,
      applyBackgroundColorOverride: vi.fn(),
    });

    // 1. Apply SkyAtmosphere + ToneMapping -> both views get independent SkyAtmosphere instances
    const envAtm = createDefaultEnvironmentSnapshot();
    envAtm.skyMode = SKY_MODE.ATMOSPHERE;
    envAtm.cloudCoverage = 0.65;
    envAtm.toneMappingContrast = 1.25;
    bridge.applyEnvironmentState(envAtm);

    expect(mainView.skyAtmosphere).toBeTruthy();
    expect(pipView.skyAtmosphere).toBeTruthy();
    expect(pipView.skyAtmosphere).not.toBe(mainView.skyAtmosphere);
    expect(pipView.toneMappingManager.contrast).toBe(1.25);

    // 2. Switch PiP to Orthographic -> PiP SkyAtmosphere destroyed & cleared, mainView untouched
    const pipAtmBefore = mockSkyAtmInstances[1];
    pipOrtho = true;
    bridge.syncPipViewEnvironment(pipView, true);
    expect(pipView.skyAtmosphere).toBeNull();
    expect(pipAtmBefore.destroy).toHaveBeenCalledTimes(1);
    expect(mainView.skyAtmosphere).toBe(mockSkyAtmInstances[0]);

    // 3. Switch to HDRI Skybox + Perspective PiP -> IBL shared, SkyBox instances separate but share texture
    pipOrtho = false;
    const envSkybox = { ...envAtm, skyMode: SKY_MODE.SKYBOX, showSkybox: true };
    bridge.applyEnvironmentState(envSkybox);
    bridge.applyEnvironmentAsset({ assetId: 'hdr-1', source: 'studio.hdr' });

    expect(mainView.ibl).toBe(mockIblInstances[0]);
    expect(pipView.ibl).toBe(mockIblInstances[0]);
    expect(mainView.skybox).toBeTruthy();
    expect(pipView.skybox).toBeTruthy();
    expect(pipView.skybox).not.toBe(mainView.skybox);
    expect(mockSkyBoxInstances[0].texture).toBe(mockSkyBoxInstances[1].texture);

    // 4. Detach PiP -> clears pipView references without destroying shared IBL
    pipActive = false;
    bridge.detachPipViewEnvironment(pipView);
    expect(pipView.skybox).toBeNull();
    expect(pipView.ibl).toBeNull();
    expect(mockIblInstances[0].destroy).not.toHaveBeenCalled();
    expect(mainView.skybox).toBe(mockSkyBoxInstances[0]);
  });

  it('syncs shared HDRI IBL and ToneMapping to 4-View ortho aux views without skybox or skyAtmosphere', () => {
    mockSkyBoxInstances.length = 0;
    mockSkyAtmInstances.length = 0;
    mockIblInstances.length = 0;

    const mainView = createMockView();
    const orthoViews = [createMockView(), createMockView(), createMockView()];

    const scene = {
      lightManager: { ambientLight: null },
      shadowManager: { directionalShadowManager: null },
      windManager: { enabled: false, directionAngle: 0, speed: 0, strength: 0 },
    } as unknown as RedGPU.Display.Scene;

    const bridge = new ViewportEnvSimBridge({
      nodeMetaMap: new WeakMap(),
      getRedGPUContext: () => ({}) as unknown as RedGPU.Context.RedGPUContext,
      getScene: () => scene,
      getView: () => mainView,
      getOrthoAuxViews: () => orthoViews,
      syncNodeFlags: vi.fn(),
      syncLibraryAssetRefCounts: () => true,
      applyBackgroundColorOverride: vi.fn(),
    });

    const env = createDefaultEnvironmentSnapshot();
    env.skyMode = SKY_MODE.SKYBOX;
    env.showSkybox = true;
    env.toneMappingBrightness = 1.15;
    bridge.applyEnvironmentState(env);
    bridge.applyEnvironmentAsset({ assetId: 'hdr-ortho', source: 'studio.hdr' });

    for (let i = 0; i < orthoViews.length; i += 1) {
      expect(orthoViews[i].ibl).toBe(mockIblInstances[0]);
      expect(orthoViews[i].toneMappingManager.brightness).toBe(1.15);
      expect(orthoViews[i].skybox).toBeNull();
      expect(orthoViews[i].skyAtmosphere).toBeNull();
    }

    // Detach ortho views -> clears ibl refs without destroying shared IBL
    for (let i = 0; i < orthoViews.length; i += 1) {
      bridge.detachOrthoViewEnvironment(orthoViews[i]);
      expect(orthoViews[i].ibl).toBeNull();
    }
    expect(mockIblInstances[0].destroy).not.toHaveBeenCalled();
    expect(mainView.ibl).toBe(mockIblInstances[0]);
  });
});
