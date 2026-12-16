import { describe, expect, it } from 'vitest';
import { createDefaultPBRMaterialSnapshot } from '../../../src/editor/core/LookDevTypes';
import { resolvePbrDependencyState } from '../../../src/ui/panels/inspector/sections/material/pbrDependencyRules';

describe('resolvePbrDependencyState (Phase 3-B 10-rule matrix)', () => {
  it('flags texture-dependent scales, emissive strength, optical chain, and UV hint on default PBR', () => {
    const pbr = createDefaultPBRMaterialSnapshot('#ffffff');
    const deps = resolvePbrDependencyState(pbr);

    expect(deps.unlitReason).toBeNull();
    expect(deps.normalScaleReason).toBe('Requires Normal Map');
    expect(deps.aoStrengthReason).toBe('Requires Occlusion Map');
    expect(deps.coatNormalReason).toBe('Requires Coat Norm Map');
    expect(deps.emissiveStrengthReason).toBe('Requires Emissive Color or Map');
    expect(deps.volumeReason).toBe('Requires Transmission');
    expect(deps.dispersionReason).toBe('Requires Transmission · Volume');
    expect(deps.auto2PassReason).toBeNull();
    expect(deps.cullModeOverrideReason).toBeNull();
    expect(deps.transparentAutoReason).toBeNull();
    expect(deps.uvTransformHint).toBe('No texture map assigned');
  });

  it('clears texture/emissive/optical locks when prerequisites are satisfied or glTF embedded textures exist', () => {
    const pbr = createDefaultPBRMaterialSnapshot('#ffffff');
    pbr.normalTextureId = 'tex-n';
    pbr.occlusionTextureId = 'tex-ao';
    pbr.clearcoatNormalTextureId = 'tex-ccn';
    pbr.emissiveHex = '#ff4400';
    pbr.useTransmission = true;
    pbr.useVolume = true;
    pbr.doubleSided = true;
    pbr.opacity = 0.5;
    pbr.alphaBlend = 2;

    const deps = resolvePbrDependencyState(pbr);
    expect(deps.normalScaleReason).toBeNull();
    expect(deps.aoStrengthReason).toBeNull();
    expect(deps.coatNormalReason).toBeNull();
    expect(deps.emissiveStrengthReason).toBeNull();
    expect(deps.volumeReason).toBeNull();
    expect(deps.dispersionReason).toBeNull();
    expect(deps.auto2PassReason).toBe('Required by Transmission · Volume');
    expect(deps.cullModeOverrideReason).toBe('Overridden by Double Sided');
    expect(deps.transparentAutoReason).toBe('Required by Opacity < 1 · Alpha Blend · Volume');
    expect(deps.uvTransformHint).toBeNull();

    // glTF embedded texture fallback unlocks matching channels accurately
    const gltfDeps = resolvePbrDependencyState(createDefaultPBRMaterialSnapshot('#ffffff'), {
      embeddedTextures: {
        normalTextureId: 'Embedded (GLB · 1024×1024)',
        occlusionTextureId: 'Embedded (GLB · 1024×1024)',
        clearcoatNormalTextureId: 'Embedded (GLB · 512×512)',
      },
    });
    expect(gltfDeps.normalScaleReason).toBeNull();
    expect(gltfDeps.aoStrengthReason).toBeNull();
    expect(gltfDeps.coatNormalReason).toBeNull();
    expect(gltfDeps.uvTransformHint).toBeNull();
  });

  it('marks lighting and KHR properties as ignored when Unlit is active', () => {
    const pbr = createDefaultPBRMaterialSnapshot('#ffffff');
    pbr.unlit = true;
    pbr.normalTextureId = 'tex-n';
    pbr.useTransmission = true;
    pbr.useVolume = true;

    const deps = resolvePbrDependencyState(pbr);
    expect(deps.unlitReason).toBe('Ignored while Unlit');
    expect(deps.normalScaleReason).toBe('Ignored while Unlit');
    expect(deps.aoStrengthReason).toBe('Ignored while Unlit');
    expect(deps.coatNormalReason).toBe('Ignored while Unlit');
    expect(deps.emissiveStrengthReason).toBe('Ignored while Unlit');
    expect(deps.volumeReason).toBe('Ignored while Unlit');
    expect(deps.dispersionReason).toBe('Ignored while Unlit');
  });
});
