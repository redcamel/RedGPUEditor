import { describe, expect, it } from 'vitest';
import { ApplyRenderingPresetCommand } from '../../../src/editor/core/commands/ApplyRenderingPresetCommand';
import { EditorEventBus } from '../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../src/editor/core/HistoryManager';
import {
  TONE_MAPPING_MODES,
  createDefaultEnvironmentSnapshot,
  type EnvironmentSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import { GENERAL_POST_EFFECT_KIND } from '../../../src/editor/core/PostEffectCatalog';
import {
  AUTO_EXPOSURE_METERING_MODE,
  clonePostEffectSnapshot,
  createDefaultPostEffectSnapshot,
  type PostEffectSnapshot,
} from '../../../src/editor/core/RenderDiagnosticsTypes';
import {
  BLOOM_MODE_PRESETS,
  DOF_MODE_PRESETS,
  LENS_FLARE_MODE_PRESETS,
  RENDERING_PRESETS,
  RENDERING_PRESET_ID,
  buildRenderingPresetPostEffect,
  countActiveBuiltInPostEffects,
  countActivePostEffects,
  detectBuiltInEffectModePreset,
  getRenderingPresetById,
} from '../../../src/editor/core/RenderingPresets';

describe('RenderingPresets & AutoExposure Schema', () => {
  it('provides 8 curated presets and resolves each by id', () => {
    expect(RENDERING_PRESETS.length).toBe(8);
    for (const preset of RENDERING_PRESETS) {
      expect(getRenderingPresetById(preset.id)).toBe(preset);
    }
    expect(getRenderingPresetById('non-existent')).toBeNull();
  });

  it('detects Bloom / DOF / LensFlare built-in mode presets accurately', () => {
    const defaults = createDefaultPostEffectSnapshot();
    expect(detectBuiltInEffectModePreset(defaults, BLOOM_MODE_PRESETS)).toBe('natural');
    expect(detectBuiltInEffectModePreset(defaults, DOF_MODE_PRESETS)).toBe('game-default');

    const neon = getRenderingPresetById(RENDERING_PRESET_ID.NEON_CYBER);
    expect(neon).not.toBeNull();
    if (!neon) return;
    const next = buildRenderingPresetPostEffect(neon, defaults);
    expect(detectBuiltInEffectModePreset(next, BLOOM_MODE_PRESETS)).toBe('neon-glow');

    const anamorphic = getRenderingPresetById(RENDERING_PRESET_ID.ANAMORPHIC_ACTION);
    expect(anamorphic).not.toBeNull();
    if (!anamorphic) return;
    const nextAna = buildRenderingPresetPostEffect(anamorphic, defaults);
    expect(detectBuiltInEffectModePreset(nextAna, LENS_FLARE_MODE_PRESETS)).toBe('anamorphic');
  });

  it('defaults useAutoExposure to true (matching RedGPU ACamera) and clamps EV100/speed', () => {
    const defaults = createDefaultPostEffectSnapshot();
    expect(defaults.useAutoExposure).toBe(true);
    expect(defaults.autoExposureMeteringMode).toBe(AUTO_EXPOSURE_METERING_MODE.CENTER_WEIGHTED);
    expect(defaults.autoExposureDebugOverlay).toBe(false);

    const normalized = clonePostEffectSnapshot({
      ...defaults,
      autoExposureMinEV100: 10,
      autoExposureMaxEV100: 4,
      autoExposureSpeedUp: -2,
      autoExposureSpeedDown: -1,
    });
    expect(normalized.autoExposureMinEV100).toBe(10);
    expect(normalized.autoExposureMaxEV100).toBe(10);
    expect(normalized.autoExposureSpeedUp).toBe(0);
    expect(normalized.autoExposureSpeedDown).toBe(0);
  });

  it('preserves aaMode & AutoExposure settings while applying look preset effects', () => {
    const current = createDefaultPostEffectSnapshot();
    current.aaMode = 'taa';
    current.useAutoExposure = false;
    current.autoExposureCompensation = 1.25;

    const noir = getRenderingPresetById(RENDERING_PRESET_ID.FILM_NOIR);
    expect(noir).not.toBeNull();
    if (!noir) return;

    const next = buildRenderingPresetPostEffect(noir, current);
    expect(next.aaMode).toBe('taa');
    expect(next.useAutoExposure).toBe(true);
    expect(next.autoExposureCompensation).toBe(1.25);
    expect(next.useSSAO).toBe(true);
    expect(next.useVignetting).toBe(true);
    expect(next.useFilmGrain).toBe(true);
    expect(next.generalEffects.length).toBe(1);
    expect(next.generalEffects[0].kind).toBe(GENERAL_POST_EFFECT_KIND.GRAYSCALE);
    expect(countActiveBuiltInPostEffects(next)).toBe(3);
    expect(countActivePostEffects(next)).toBe(4);
  });

  it('executes and undoes ToneMapping + PostEffect atomically in 1 step', () => {
    const eventBus = new EditorEventBus();
    const history = new HistoryManager(eventBus);

    let envState: EnvironmentSnapshot = createDefaultEnvironmentSnapshot();
    let postEffectState: PostEffectSnapshot = createDefaultPostEffectSnapshot();

    const cinema = getRenderingPresetById(RENDERING_PRESET_ID.WARM_CINEMA);
    expect(cinema).not.toBeNull();
    if (!cinema) return;

    const nextEnv: EnvironmentSnapshot = {
      ...envState,
      ...cinema.toneMapping,
    };
    const nextPostEffect = buildRenderingPresetPostEffect(cinema, postEffectState);

    history.execute(
      new ApplyRenderingPresetCommand({
        sceneId: 'scene-1',
        presetId: cinema.id,
        prevEnv: envState,
        nextEnv,
        applyEnvFn: (s) => {
          envState = s;
          return true;
        },
        prevPostEffect: postEffectState,
        nextPostEffect,
        applyPostEffectFn: (s) => {
          postEffectState = s;
          return true;
        },
        eventBus,
      })
    );

    expect(envState.toneMappingMode).toBe(TONE_MAPPING_MODES.ACES_FILMIC_HILL);
    expect(envState.toneMappingContrast).toBe(1.1);
    expect(postEffectState.useBloom).toBe(true);
    expect(postEffectState.useDOF).toBe(true);
    expect(postEffectState.useFilmGrain).toBe(true);

    history.undo();
    expect(envState.toneMappingContrast).toBe(1.0);
    expect(postEffectState.useBloom).toBe(false);
    expect(postEffectState.useDOF).toBe(false);
    expect(postEffectState.useFilmGrain).toBe(false);

    history.redo();
    expect(envState.toneMappingContrast).toBe(1.1);
    expect(postEffectState.useBloom).toBe(true);
  });
});
