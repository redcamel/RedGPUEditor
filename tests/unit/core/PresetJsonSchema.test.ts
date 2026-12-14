import { describe, expect, it } from 'vitest';
import materialsJson from '../../../public/presets/materials.json';
import environmentsJson from '../../../public/presets/environments.json';
import renderingJson from '../../../public/presets/rendering.json';
import lightsJson from '../../../public/presets/lights.json';
import particlesJson from '../../../public/presets/particles.json';
import textFieldsJson from '../../../public/presets/textFields.json';
import shadersJson from '../../../public/presets/shaders.json';
import {
  PRESET_SCHEMA_VERSION,
  getPresetRevision,
  hydratePresetStore,
  lightKelvinPresetsStore,
  particleGradientPresetsStore,
  pointLightPresetsStore,
  shaderPresetsStore,
  spotLightPresetsStore,
  textFieldPresetsStore,
} from '../../../src/editor/core/PresetStore';
import { ENVIRONMENT_PRESETS } from '../../../src/editor/core/EnvironmentPresets';
import { PARTICLE_PRESETS, resolveParticlePresetSnapshot } from '../../../src/editor/core/ParticlePresets';
import { PBR_PRESETS, STANDARD_MATERIAL_PRESETS } from '../../../src/editor/core/PbrPresets';
import {
  BLOOM_MODE_PRESETS,
  DOF_MODE_PRESETS,
  FILM_GRAIN_MODE_PRESETS,
  LENS_FLARE_MODE_PRESETS,
  RENDERING_PRESETS,
} from '../../../src/editor/core/RenderingPresets';

describe('External JSON Presets (public/presets/*.json)', () => {
  it('validates schemaVersion and unique IDs for all 7 domain preset JSON files', () => {
    expect(materialsJson.schemaVersion).toBe(PRESET_SCHEMA_VERSION);
    expect(environmentsJson.schemaVersion).toBe(PRESET_SCHEMA_VERSION);
    expect(renderingJson.schemaVersion).toBe(PRESET_SCHEMA_VERSION);
    expect(lightsJson.schemaVersion).toBe(PRESET_SCHEMA_VERSION);
    expect(particlesJson.schemaVersion).toBe(PRESET_SCHEMA_VERSION);
    expect(textFieldsJson.schemaVersion).toBe(PRESET_SCHEMA_VERSION);
    expect(shadersJson.schemaVersion).toBe(PRESET_SCHEMA_VERSION);

    expect(STANDARD_MATERIAL_PRESETS.length).toBe(5);
    expect(PBR_PRESETS.length).toBeGreaterThanOrEqual(10);
    expect(ENVIRONMENT_PRESETS.length).toBeGreaterThanOrEqual(10);
    expect(RENDERING_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(BLOOM_MODE_PRESETS.length).toBeGreaterThan(0);
    expect(DOF_MODE_PRESETS.length).toBeGreaterThan(0);
    expect(LENS_FLARE_MODE_PRESETS.length).toBeGreaterThan(0);
    expect(FILM_GRAIN_MODE_PRESETS.length).toBeGreaterThan(0);
    expect(lightKelvinPresetsStore.length).toBe(4);
    expect(pointLightPresetsStore.length).toBeGreaterThanOrEqual(5);
    expect(spotLightPresetsStore.length).toBeGreaterThanOrEqual(5);
    expect(PARTICLE_PRESETS.length).toBeGreaterThanOrEqual(6);
    expect(particleGradientPresetsStore.length).toBeGreaterThanOrEqual(6);
    expect(textFieldPresetsStore.length).toBeGreaterThanOrEqual(4);
    expect(shaderPresetsStore.length).toBeGreaterThanOrEqual(6);

    const checkUniqueIds = (items: Array<{ id: string }>) => {
      const seen = new Set<string>();
      for (let i = 0; i < items.length; i += 1) {
        expect(items[i].id.length).toBeGreaterThan(0);
        expect(seen.has(items[i].id)).toBe(false);
        seen.add(items[i].id);
      }
    };

    checkUniqueIds([...STANDARD_MATERIAL_PRESETS, ...PBR_PRESETS]);
    checkUniqueIds(ENVIRONMENT_PRESETS);
    checkUniqueIds(RENDERING_PRESETS);
    checkUniqueIds(BLOOM_MODE_PRESETS);
    checkUniqueIds(DOF_MODE_PRESETS);
    checkUniqueIds(LENS_FLARE_MODE_PRESETS);
    checkUniqueIds(FILM_GRAIN_MODE_PRESETS);
    checkUniqueIds(lightKelvinPresetsStore);
    checkUniqueIds([...pointLightPresetsStore, ...spotLightPresetsStore]);
    checkUniqueIds(PARTICLE_PRESETS);
    checkUniqueIds(particleGradientPresetsStore);
    checkUniqueIds(textFieldPresetsStore);
    checkUniqueIds(shaderPresetsStore);

    for (const shaderPreset of shaderPresetsStore) {
      expect(shaderPreset.label.length).toBeGreaterThan(0);
      expect(shaderPreset.fragmentBody.trim().length).toBeGreaterThan(0);
      expect(Array.isArray(shaderPreset.uniforms)).toBe(true);
      expect(typeof shaderPreset.transparent).toBe('boolean');
    }

    for (const preset of [
      ...pointLightPresetsStore,
      ...spotLightPresetsStore,
      ...particleGradientPresetsStore,
      ...textFieldPresetsStore,
    ]) {
      expect(preset.group.length).toBeGreaterThan(0);
    }

    for (const gradient of particleGradientPresetsStore) {
      expect(gradient.stops.length).toBeGreaterThanOrEqual(2);
    }

    for (const preset of PARTICLE_PRESETS) {
      expect(preset.group.length).toBeGreaterThan(0);
      if (preset.thumbnail !== undefined) {
        expect(typeof preset.thumbnail).toBe('string');
        expect(preset.thumbnail.trim().length).toBeGreaterThan(0);
      }
      expect(resolveParticlePresetSnapshot(preset.id)).not.toBeNull();
    }
  });

  it('ignores unsupported schemaVersion without corrupting existing presets', () => {
    const prevRev = getPresetRevision();
    const prevCount = PBR_PRESETS.length;

    hydratePresetStore({
      materials: {
        schemaVersion: 999,
        standard: [],
        pbr: [],
      },
    });

    expect(getPresetRevision()).toBe(prevRev);
    expect(PBR_PRESETS.length).toBe(prevCount);
  });
});
