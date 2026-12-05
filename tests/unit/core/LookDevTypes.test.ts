import { describe, expect, it } from 'vitest';
import {
  TONE_MAPPING_MODES,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  countActivePbrExtensions,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
  hexToRgb01,
  linearRgb01ToSrgbHex,
  normalizeHexColor,
  rgb01ToHex,
} from '../../../src/editor/core/LookDevTypes';
import { NODE_KIND, isLightNodeKind } from '../../../src/editor/core/PrimitiveTypes';

describe('LookDevTypes utilities & snapshot factories', () => {
  it('normalizes and converts hex colors accurately', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor('ff8040')).toBe('#ff8040');
    expect(normalizeHexColor('invalid', '#123456')).toBe('#123456');

    const [r, g, b] = hexToRgb01('#ff8000');
    expect(r).toBeCloseTo(1, 5);
    expect(g).toBeCloseTo(128 / 255, 5);
    expect(b).toBeCloseTo(0, 5);
    expect(rgb01ToHex([1, 128 / 255, 0])).toBe('#ff8000');

    expect(linearRgb01ToSrgbHex([0.5841, 0.1119, 0.0091])).toBe('#c95e18');
    expect(linearRgb01ToSrgbHex([0, 0, 0])).toBe('#000000');
    expect(linearRgb01ToSrgbHex([1, 1, 1])).toBe('#ffffff');
  });

  it('creates isolated default PBR, Light, and Environment snapshots on clone', () => {
    const pbrA = createDefaultPBRMaterialSnapshot('#e03e52');
    const pbrB = clonePBRMaterialSnapshot(pbrA);
    pbrB.metallicFactor = 0.9;
    pbrB.baseColorTextureId = 'tex-1';
    expect(pbrA.metallicFactor).toBe(0);
    expect(pbrA.baseColorTextureId).toBeNull();
    expect(pbrA.baseColorHex).toBe('#e03e52');

    const dir = createDefaultLightSnapshot('directionalLight');
    const dirClone = cloneLightSnapshot(dir);
    dirClone.intensity = 50000;
    expect(dir.intensity).toBe(100000);

    const env = createDefaultEnvironmentSnapshot();
    const envClone = cloneEnvironmentSnapshot(env);
    envClone.toneMappingMode = TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL;
    expect(env.toneMappingMode).toBe(TONE_MAPPING_MODES.ACES_FILMIC_HILL);
  });

  it('identifies light node kinds cleanly', () => {
    expect(isLightNodeKind(NODE_KIND.DIRECTIONAL_LIGHT)).toBe(true);
    expect(isLightNodeKind(NODE_KIND.POINT_LIGHT)).toBe(true);
    expect(isLightNodeKind(NODE_KIND.SPOT_LIGHT)).toBe(true);
    expect(isLightNodeKind(NODE_KIND.BOX)).toBe(false);
    expect(isLightNodeKind(NODE_KIND.GROUP)).toBe(false);
    expect(isLightNodeKind(null)).toBe(false);
  });

  it('counts active KHR PBR extensions and backfills missing fields on legacy snapshot clone', () => {
    const base = createDefaultPBRMaterialSnapshot();
    expect(countActivePbrExtensions(base)).toBe(0);

    const active = clonePBRMaterialSnapshot({
      ...base,
      unlit: true,
      useClearcoat: true,
      useVolume: true,
      dispersion: 1.5,
      useDiffuseTransmission: true,
    });
    expect(countActivePbrExtensions(active)).toBe(5);

    // Partial legacy snapshot missing Phase 8 KHR fields gets safe defaults
    const upgraded = clonePBRMaterialSnapshot({ baseColorHex: '#abcdef', useSheen: true });
    expect(upgraded.baseColorHex).toBe('#abcdef');
    expect(upgraded.useSheen).toBe(true);
    expect(upgraded.useVolume).toBe(false);
    expect(upgraded.dispersion).toBe(0);
    expect(upgraded.clearcoatNormalScale).toBe(1);
    expect(upgraded.iridescenceThicknessMin).toBe(100);
    expect(upgraded.iridescenceThicknessMax).toBe(400);
    expect(upgraded.clearcoatTextureId).toBeNull();
    expect(upgraded.textureOffsetU).toBe(0);
    expect(upgraded.textureOffsetV).toBe(0);
    expect(upgraded.textureScaleU).toBe(1);
    expect(upgraded.textureScaleV).toBe(1);
    expect(upgraded.samplerOverrides).toBeUndefined();

    const withOverride = clonePBRMaterialSnapshot({
      ...base,
      samplerOverrides: {
        normal: {
          addressModeU: 'repeat',
          addressModeV: 'repeat',
          filter: 'linear',
          mipmapFilter: 'linear',
          maxAnisotropy: 8,
        },
      },
    });
    const clonedOverride = clonePBRMaterialSnapshot(withOverride);
    expect(clonedOverride.samplerOverrides?.normal?.maxAnisotropy).toBe(8);
    expect(clonedOverride.samplerOverrides?.normal).not.toBe(withOverride.samplerOverrides?.normal);
    expect(upgraded.alphaBlend).toBe(0);
    expect(upgraded.useCutOff).toBe(false);
    expect(upgraded.cutOff).toBe(0.5);
    expect(upgraded.use2PathRender).toBe(false);
    expect(upgraded.useVertexColor).toBe(false);
    expect(upgraded.useTint).toBe(false);
    expect(upgraded.tintHex).toBe('#ff0000');
    expect(upgraded.tintAlpha).toBe(1);
    expect(upgraded.tintBlendMode).toBe('MULTIPLY');
    expect(countActivePbrExtensions(upgraded)).toBe(1);
  });
});
