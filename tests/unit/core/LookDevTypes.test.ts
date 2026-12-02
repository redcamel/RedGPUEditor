import { describe, expect, it } from 'vitest';
import {
  TONE_MAPPING_MODES,
  cloneEnvironmentSnapshot,
  cloneLightSnapshot,
  clonePBRMaterialSnapshot,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  createDefaultPBRMaterialSnapshot,
  hexToRgb01,
  isLightNodeKind,
  normalizeHexColor,
  rgb01ToHex,
} from '../../../src/editor/core/LookDevTypes';
import { NODE_KIND } from '../../../src/editor/core/PrimitiveTypes';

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
});
