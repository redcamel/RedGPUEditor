import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEXTURE_SAMPLER_CONFIG,
  MATERIAL_TYPE,
  PBR_SAMPLER_CHANNEL,
  PBR_TEXTURE_CHANNELS,
  PBR_TEXTURE_NONE,
  clonePBRMaterialSnapshot,
  createDefaultPBRMaterialSnapshot,
  normalizeMaterialType,
  type PBRMaterialSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import {
  PBR_PRESETS,
  STANDARD_MATERIAL_PRESETS,
  buildPbrPresetPatch,
} from '../../../src/editor/core/PbrPresets';

describe('PbrPresets', () => {
  it('provides unique preset IDs and complete PBR snapshots for every preset', () => {
    const ids = new Set<string>();
    const defaultKeys = Object.keys(createDefaultPBRMaterialSnapshot('#ffffff')).sort();

    for (let i = 0; i < PBR_PRESETS.length; i += 1) {
      const preset = PBR_PRESETS[i];
      expect(ids.has(preset.id)).toBe(false);
      ids.add(preset.id);

      const patch = buildPbrPresetPatch(preset.id);
      expect(patch).not.toBeNull();
      expect(patch?.baseColorHex).toMatch(/^#[0-9a-fA-F]{6}$/);
      if (patch) {
        const patchKeys = Object.keys(patch)
          .filter((k) => k !== 'samplerOverrides')
          .sort();
        expect(patchKeys).toEqual(defaultKeys);
        expect(Object.prototype.hasOwnProperty.call(patch, 'samplerOverrides')).toBe(true);
        expect(patch.samplerOverrides).toBeUndefined();
      }
    }
    expect(buildPbrPresetPatch('non-existent')).toBeNull();
  });

  it('fully overwrites residual alpha, 2-pass, tint, UV, samplers, extensions, and all 19 textures', () => {
    const dirty: PBRMaterialSnapshot = {
      ...createDefaultPBRMaterialSnapshot('#123456'),
      opacity: 0.35,
      alphaBlend: 2,
      useCutOff: true,
      cutOff: 0.72,
      doubleSided: true,
      use2PathRender: true,
      useVertexColor: true,
      useTint: true,
      tintHex: '#00ff88',
      tintAlpha: 0.65,
      tintBlendMode: 'SCREEN',
      normalScale: 2.5,
      occlusionStrength: 0.25,
      textureOffsetU: 0.4,
      textureOffsetV: -0.2,
      textureScaleU: 3,
      textureScaleV: 4,
      clearcoatNormalScale: 1.8,
      diffuseTransmissionColorHex: '#ff00ff',
      iridescenceIor: 1.9,
      iridescenceThicknessMin: 200,
      iridescenceThicknessMax: 650,
      useTransmission: true,
      useVolume: true,
      useClearcoat: true,
      samplerOverrides: {
        [PBR_SAMPLER_CHANNEL.BASE_COLOR]: {
          ...DEFAULT_TEXTURE_SAMPLER_CONFIG,
          addressModeU: 'repeat',
          filter: 'nearest',
        },
      },
    };
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      dirty[PBR_TEXTURE_CHANNELS[i]] = `asset-tex-${i}`;
    }

    const goldPatch = buildPbrPresetPatch('gold');
    expect(goldPatch).not.toBeNull();
    const merged: PBRMaterialSnapshot = { ...dirty, ...(goldPatch as PBRMaterialSnapshot) };
    const defaults = createDefaultPBRMaterialSnapshot('#f5c542');

    expect(merged.baseColorHex).toBe('#f5c542');
    expect(merged.metallicFactor).toBe(1);
    expect(merged.roughnessFactor).toBe(0.18);
    expect(merged.opacity).toBe(1);
    expect(merged.alphaBlend).toBe(defaults.alphaBlend);
    expect(merged.useCutOff).toBe(false);
    expect(merged.cutOff).toBe(defaults.cutOff);
    expect(merged.doubleSided).toBe(false);
    expect(merged.use2PathRender).toBe(false);
    expect(merged.useVertexColor).toBe(false);
    expect(merged.useTint).toBe(false);
    expect(merged.tintHex).toBe(defaults.tintHex);
    expect(merged.tintAlpha).toBe(defaults.tintAlpha);
    expect(merged.tintBlendMode).toBe(defaults.tintBlendMode);
    expect(merged.normalScale).toBe(defaults.normalScale);
    expect(merged.occlusionStrength).toBe(defaults.occlusionStrength);
    expect(merged.textureOffsetU).toBe(0);
    expect(merged.textureOffsetV).toBe(0);
    expect(merged.textureScaleU).toBe(1);
    expect(merged.textureScaleV).toBe(1);
    expect(merged.clearcoatNormalScale).toBe(defaults.clearcoatNormalScale);
    expect(merged.diffuseTransmissionColorHex).toBe(defaults.diffuseTransmissionColorHex);
    expect(merged.iridescenceIor).toBe(defaults.iridescenceIor);
    expect(merged.iridescenceThicknessMin).toBe(defaults.iridescenceThicknessMin);
    expect(merged.iridescenceThicknessMax).toBe(defaults.iridescenceThicknessMax);
    expect(merged.useTransmission).toBe(false);
    expect(merged.useVolume).toBe(false);
    expect(merged.useClearcoat).toBe(false);
    expect(merged.samplerOverrides).toBeUndefined();
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      expect(merged[PBR_TEXTURE_CHANNELS[i]]).toBeNull();
    }
  });

  it('sets use2PathRender true for glass presets and false for opaque presets', () => {
    const clearGlass = buildPbrPresetPatch('clear-glass');
    const frostedGlass = buildPbrPresetPatch('frosted-glass');
    const chrome = buildPbrPresetPatch('chrome');

    expect(clearGlass?.useTransmission).toBe(true);
    expect(clearGlass?.useVolume).toBe(true);
    expect(clearGlass?.use2PathRender).toBe(true);

    expect(frostedGlass?.useTransmission).toBe(true);
    expect(frostedGlass?.useVolume).toBe(true);
    expect(frostedGlass?.use2PathRender).toBe(true);

    expect(chrome?.useTransmission).toBe(false);
    expect(chrome?.use2PathRender).toBe(false);
  });

  it('explicitly clears GLB embedded texture channels using PBR_TEXTURE_NONE when requested', () => {
    const patch = buildPbrPresetPatch('frosted-glass', {
      embeddedTextures: {
        baseColorTextureId: 'Embedded (GLB · 1024×1024)',
        thicknessTextureId: 'Embedded (GLB · 2048×1024)',
      },
    });
    expect(patch?.baseColorTextureId).toBe(PBR_TEXTURE_NONE);
    expect(patch?.thicknessTextureId).toBe(PBR_TEXTURE_NONE);
    expect(patch?.normalTextureId).toBeNull();

    const multiPatch = buildPbrPresetPatch('gold', { clearAllEmbedded: true });
    for (let i = 0; i < PBR_TEXTURE_CHANNELS.length; i += 1) {
      expect(multiPatch?.[PBR_TEXTURE_CHANNELS[i]]).toBe(PBR_TEXTURE_NONE);
    }
  });

  it('defines all 5 standard material types (PBR, Phong, Color, Bitmap, Shader) and normalizes snapshots', () => {
    const types = STANDARD_MATERIAL_PRESETS.map((item) => item.materialType);
    expect(types).toEqual([
      MATERIAL_TYPE.PBR,
      MATERIAL_TYPE.PHONG,
      MATERIAL_TYPE.COLOR,
      MATERIAL_TYPE.BITMAP,
      MATERIAL_TYPE.SHADER,
    ]);

    expect(normalizeMaterialType('phong')).toBe(MATERIAL_TYPE.PHONG);
    expect(normalizeMaterialType('color')).toBe(MATERIAL_TYPE.COLOR);
    expect(normalizeMaterialType('bitmap')).toBe(MATERIAL_TYPE.BITMAP);
    expect(normalizeMaterialType('unknown')).toBe(MATERIAL_TYPE.PBR);
    expect(normalizeMaterialType(undefined)).toBe(MATERIAL_TYPE.PBR);

    const phong = clonePBRMaterialSnapshot({ materialType: MATERIAL_TYPE.PHONG, shininess: 999 });
    expect(phong.materialType).toBe(MATERIAL_TYPE.PHONG);
    expect(phong.shininess).toBe(256);

    const legacy = clonePBRMaterialSnapshot({ baseColorHex: '#ff0000' });
    expect(legacy.materialType).toBe(MATERIAL_TYPE.PBR);
    expect(legacy.shininess).toBe(32);
  });
});
