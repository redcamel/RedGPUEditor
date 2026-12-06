import { describe, expect, it } from 'vitest';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import {
  ENVIRONMENT_PRESETS,
  SHADOW_QUALITY_PRESET_ID,
  SHADOW_QUALITY_PRESETS,
  detectShadowQualityPreset,
  estimateShadowVramMb,
  resolveEnvironmentPreset,
} from '../../../src/editor/core/EnvironmentPresets';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import {
  SKY_MODE,
  cloneEnvironmentSnapshot,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { ApplyEnvironmentPresetCommand } from '../../../src/editor/core/commands/ApplyEnvironmentPresetCommand';

describe('EnvironmentPresets & EnvironmentSnapshot', () => {
  it('resolves all 5 environment presets with valid bounds and preserves shadow/tonemapping settings', () => {
    const baseEnv = cloneEnvironmentSnapshot({
      ...createDefaultEnvironmentSnapshot(),
      shadowMapSize: 4096,
      shadowCascadeCount: 3,
      shadowMaxDistance: 300,
      skyboxBlur: 0.4,
      toneMappingContrast: 1.25,
    });
    const baseLight = createDefaultLightSnapshot('directionalLight');

    const ids = new Set<string>();
    for (let i = 0; i < ENVIRONMENT_PRESETS.length; i += 1) {
      const preset = ENVIRONMENT_PRESETS[i];
      expect(ids.has(preset.id)).toBe(false);
      ids.add(preset.id);

      const resolved = resolveEnvironmentPreset(preset.id, baseEnv, baseLight);
      expect(resolved).not.toBeNull();
      expect(resolved?.environment.shadowMapSize).toBe(4096);
      expect(resolved?.environment.shadowCascadeCount).toBe(3);
      expect(resolved?.environment.shadowMaxDistance).toBe(300);
      expect(resolved?.environment.toneMappingContrast).toBe(1.25);
      expect(resolved?.environment.skyboxBlur).toBe(0);
      expect(resolved?.environment.useAmbientLight).toBe(false);
      expect(resolved?.directionalLight?.kind).toBe('directionalLight');
    }

    expect(resolveEnvironmentPreset('missing-preset', baseEnv, baseLight)).toBeNull();
  });

  it('supports 1-step Undo/Redo via ApplyEnvironmentPresetCommand for both environment and primary directional light', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);

    let liveEnv: EnvironmentSnapshot = createDefaultEnvironmentSnapshot();
    let liveLight: LightSnapshot = createDefaultLightSnapshot('directionalLight');
    const lightNode = { name: 'Sun' };

    const resolved = resolveEnvironmentPreset('sunset', liveEnv, liveLight);
    expect(resolved).not.toBeNull();
    if (!resolved || !resolved.directionalLight) {
      throw new Error('Expected sunset preset to resolve');
    }

    history.execute(
      new ApplyEnvironmentPresetCommand({
        sceneId: 'scene-1',
        presetId: 'sunset',
        prevEnv: liveEnv,
        nextEnv: resolved.environment,
        applyEnvFn: (state) => {
          liveEnv = state;
          return true;
        },
        lightTarget: {
          node: lightNode,
          nodeId: 'light-sun',
          prev: liveLight,
          next: resolved.directionalLight,
          applyLightFn: (_node, state) => {
            liveLight = state;
            return true;
          },
        },
        eventBus: bus,
      })
    );

    expect(liveEnv.skyMode).toBe(SKY_MODE.ATMOSPHERE);
    expect(liveEnv.useSkyAtmosphere).toBe(true);
    expect(liveEnv.iblIntensity).toBe(0);
    expect(liveLight.elevation).toBe(5);
    expect(liveLight.azimuth).toBe(255);

    history.undo();
    expect(liveEnv.skyMode).toBe(SKY_MODE.SKYBOX);
    expect(liveEnv.useSkyAtmosphere).toBe(false);
    expect(liveLight.elevation).toBe(50);
    expect(liveLight.azimuth).toBe(35);

    history.redo();
    expect(liveEnv.skyMode).toBe(SKY_MODE.ATMOSPHERE);
    expect(liveLight.elevation).toBe(5);
  });

  it('detects CSM shadow quality presets and computes exact 4-layer depth32float VRAM', () => {
    for (let i = 0; i < SHADOW_QUALITY_PRESETS.length; i += 1) {
      const p = SHADOW_QUALITY_PRESETS[i];
      expect(
        detectShadowQualityPreset({
          shadowMapSize: p.shadowMapSize,
          shadowCascadeCount: p.shadowCascadeCount,
          shadowMaxDistance: p.shadowMaxDistance,
        })
      ).toBe(p.id);
    }

    expect(
      detectShadowQualityPreset({
        shadowMapSize: 2048,
        shadowCascadeCount: 2,
        shadowMaxDistance: 200,
      })
    ).toBe(SHADOW_QUALITY_PRESET_ID.CUSTOM);

    expect(estimateShadowVramMb(512)).toBe(4);
    expect(estimateShadowVramMb(1024)).toBe(16);
    expect(estimateShadowVramMb(2048)).toBe(64);
    expect(estimateShadowVramMb(4096)).toBe(256);
  });

  it('migrates legacy useSkyAtmosphere scenes and clamps values to RedGPU validator ranges', () => {
    const legacy = cloneEnvironmentSnapshot({
      useSkyAtmosphere: true,
    });
    expect(legacy.skyMode).toBe(SKY_MODE.ATMOSPHERE);
    expect(legacy.useSkyAtmosphere).toBe(true);

    const clamped = cloneEnvironmentSnapshot({
      sunSize: 99,
      sunLimbDarkening: 50,
      mieAnisotropy: 1.5,
      cloudHeight: 0,
      shadowCascadeCount: 9,
      shadowMaxDistance: 5000,
    });
    expect(clamped.sunSize).toBe(10);
    expect(clamped.sunLimbDarkening).toBe(10);
    expect(clamped.mieAnisotropy).toBe(0.999);
    expect(clamped.cloudHeight).toBe(0.1);
    expect(clamped.shadowCascadeCount).toBe(4);
    expect(clamped.shadowMaxDistance).toBe(1000);
  });
});
