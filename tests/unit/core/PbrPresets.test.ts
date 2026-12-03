import { describe, expect, it } from 'vitest';
import { PBR_PRESETS, buildPbrPresetPatch } from '../../../src/editor/core/PbrPresets';

describe('PbrPresets', () => {
  it('provides unique preset IDs and valid patches for every preset', () => {
    const ids = new Set<string>();
    for (let i = 0; i < PBR_PRESETS.length; i += 1) {
      const preset = PBR_PRESETS[i];
      expect(ids.has(preset.id)).toBe(false);
      ids.add(preset.id);

      const patch = buildPbrPresetPatch(preset.id);
      expect(patch).not.toBeNull();
      expect(patch?.baseColorHex).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
    expect(buildPbrPresetPatch('non-existent')).toBeNull();
  });

  it('clears previous KHR extension flags when switching from glass to metal', () => {
    const glass = buildPbrPresetPatch('clear-glass');
    expect(glass?.useTransmission).toBe(true);
    expect(glass?.useVolume).toBe(true);

    const gold = buildPbrPresetPatch('gold');
    expect(gold?.metallicFactor).toBe(1);
    expect(gold?.useTransmission).toBe(false);
    expect(gold?.useVolume).toBe(false);
    expect(gold?.useClearcoat).toBe(false);
  });
});
