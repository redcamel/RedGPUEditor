import type * as RedGPU from 'redgpu';
import { describe, expect, it, vi } from 'vitest';

vi.mock('redgpu', () => ({}));

import {
  PBR_TEXTURE_NONE,
  createDefaultPBRMaterialSnapshot,
} from '../../../src/editor/core/LookDevTypes';
import {
  buildEmbeddedPbrTextureLabels,
  type EmbeddedPbrTextures,
} from '../../../src/editor/viewport/material/ViewportMaterialBridge';
import { resolvePbrDependencyState } from '../../../src/ui/panels/inspector/sections/material/pbrDependencyRules';

function makeEmptyEmbedded(): EmbeddedPbrTextures {
  return {
    baseColorTexture: null,
    normalTexture: null,
    metallicRoughnessTexture: null,
    occlusionTexture: null,
    emissiveTexture: null,
    clearcoatTexture: null,
    clearcoatRoughnessTexture: null,
    clearcoatNormalTexture: null,
    transmissionTexture: null,
    thicknessTexture: null,
    diffuseTransmissionTexture: null,
    diffuseTransmissionColorTexture: null,
    sheenColorTexture: null,
    sheenRoughnessTexture: null,
    iridescenceTexture: null,
    iridescenceThicknessTexture: null,
    specularTexture: null,
    specularColorTexture: null,
    anisotropyTexture: null,
  };
}

function makeFakeTex(width: number, height: number): RedGPU.Resource.BitmapTexture {
  return { width, height } as unknown as RedGPU.Resource.BitmapTexture;
}

describe('buildEmbeddedPbrTextureLabels', () => {
  it('returns empty map when embedded textures are undefined or all null', () => {
    expect(buildEmbeddedPbrTextureLabels(undefined)).toEqual({});
    expect(buildEmbeddedPbrTextureLabels(makeEmptyEmbedded())).toEqual({});
  });

  it('formats dimensions and maps core + extension channels accurately', () => {
    const embedded = makeEmptyEmbedded();
    embedded.baseColorTexture = makeFakeTex(1024, 1024);
    embedded.transmissionTexture = makeFakeTex(512, 256);
    embedded.thicknessTexture = {
      width: 0,
      height: 0,
      gpuTexture: { width: 2048, height: 2048 },
    } as unknown as RedGPU.Resource.BitmapTexture;
    embedded.anisotropyTexture = makeFakeTex(0, 0);

    const labels = buildEmbeddedPbrTextureLabels(embedded);
    expect(labels).toEqual({
      baseColorTextureId: 'Embedded (GLB · 1024×1024)',
      transmissionTextureId: 'Embedded (GLB · 512×256)',
      thicknessTextureId: 'Embedded (GLB · 2048×2048)',
      anisotropyTextureId: 'Embedded (GLB)',
    });
  });
});

describe('resolvePbrDependencyState with per-channel embeddedTextures', () => {
  it('counts embedded core maps in activeMapCount and keeps non-embedded channels disabled', () => {
    const pbr = createDefaultPBRMaterialSnapshot('#ffffff');
    const deps = resolvePbrDependencyState(pbr, {
      embeddedTextures: {
        baseColorTextureId: 'Embedded (GLB · 1024×1024)',
      },
    });

    expect(deps.activeMapCount).toBe(1);
    expect(deps.uvTransformHint).toBeNull();
    expect(deps.normalScaleReason).toBe('Requires Normal Map');
    expect(deps.aoStrengthReason).toBe('Requires Occlusion Map');
    expect(deps.coatNormalReason).toBe('Requires Coat Norm Map');
    expect(deps.emissiveStrengthReason).toBe('Requires Emissive Color or Map');
  });

  it('enables normalScale, aoStrength, coatNormalScale, and emissiveStrength when their exact embedded channels exist', () => {
    const pbr = createDefaultPBRMaterialSnapshot('#ffffff');
    const deps = resolvePbrDependencyState(pbr, {
      embeddedTextures: {
        normalTextureId: 'Embedded (GLB · 1024×1024)',
        occlusionTextureId: 'Embedded (GLB · 1024×1024)',
        clearcoatNormalTextureId: 'Embedded (GLB · 512×512)',
        emissiveTextureId: 'Embedded (GLB · 512×512)',
      },
    });

    expect(deps.activeMapCount).toBe(3);
    expect(deps.normalScaleReason).toBeNull();
    expect(deps.aoStrengthReason).toBeNull();
    expect(deps.coatNormalReason).toBeNull();
    expect(deps.emissiveStrengthReason).toBeNull();
  });

  it('hides uvTransformHint when only an embedded extension texture exists', () => {
    const pbr = createDefaultPBRMaterialSnapshot('#ffffff');
    const deps = resolvePbrDependencyState(pbr, {
      embeddedTextures: {
        thicknessTextureId: 'Embedded (GLB · 512×512)',
      },
    });

    expect(deps.activeMapCount).toBe(0);
    expect(deps.uvTransformHint).toBeNull();
  });

  it('treats PBR_TEXTURE_NONE as explicitly cleared even when embedded textures exist', () => {
    const pbr = createDefaultPBRMaterialSnapshot('#ffffff');
    pbr.baseColorTextureId = PBR_TEXTURE_NONE;
    pbr.normalTextureId = PBR_TEXTURE_NONE;
    pbr.thicknessTextureId = PBR_TEXTURE_NONE;

    const deps = resolvePbrDependencyState(pbr, {
      embeddedTextures: {
        baseColorTextureId: 'Embedded (GLB · 1024×1024)',
        normalTextureId: 'Embedded (GLB · 1024×1024)',
        thicknessTextureId: 'Embedded (GLB · 2048×1024)',
      },
    });

    expect(deps.activeMapCount).toBe(0);
    expect(deps.normalScaleReason).toBe('Requires Normal Map');
    expect(deps.uvTransformHint).toBe('No texture map assigned');
  });
});
