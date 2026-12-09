import { describe, expect, it } from 'vitest';
import { ASSET_KIND } from '../../../src/editor/core/AssetRegistry';
import {
  VIEWPORT_DROP_MODE,
  computeBatchPlacementPoint,
  resolveViewportDropPreview,
  type ViewportDropResolverInput,
} from '../../../src/ui/panels/viewport/viewportDropResolver';

function baseInput(overrides: Partial<ViewportDropResolverInput> = {}): ViewportDropResolverInput {
  return {
    assetKind: null,
    assetName: null,
    isExternalFiles: false,
    isExternalImageHint: false,
    hitNodeId: null,
    hitNodeName: null,
    isHitLocked: false,
    isPbrTarget: false,
    isSpriteTarget: false,
    selectedIds: [],
    groundPoint: null,
    snapEnabled: false,
    snapStep: 0.5,
    ...overrides,
  };
}

describe('resolveViewportDropPreview', () => {
  it('computes GLTF ground placement with and without grid snap', () => {
    const unsnapped = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.GLTF,
        assetName: 'Helmet.glb',
        groundPoint: { x: 1.32, y: 0, z: -2.74 },
        snapEnabled: false,
      })
    );
    expect(unsnapped.mode).toBe(VIEWPORT_DROP_MODE.PLACEMENT);
    expect(unsnapped.canDrop).toBe(true);
    expect(unsnapped.placementPoint).toEqual({ x: 1.32, y: 0, z: -2.74 });
    expect(unsnapped.snapped).toBe(false);

    const snapped = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.GLTF,
        assetName: 'Helmet.glb',
        groundPoint: { x: 1.32, y: 0, z: -2.74 },
        snapEnabled: true,
        snapStep: 0.5,
      })
    );
    expect(snapped.placementPoint).toEqual({ x: 1.5, y: 0, z: -2.5 });
    expect(snapped.snapped).toBe(true);
    expect(snapped.hudDetail).toContain('[SNAP]');
  });

  it('validates Material drop targets including locked, unsupported, and multi-select', () => {
    const locked = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.MATERIAL,
        assetName: 'Gold',
        hitNodeId: 'box-1',
        hitNodeName: 'Box_1',
        isHitLocked: true,
        isPbrTarget: true,
      })
    );
    expect(locked.mode).toBe(VIEWPORT_DROP_MODE.TARGET_INVALID);
    expect(locked.canDrop).toBe(false);
    expect(locked.hudTone).toBe('danger');

    const unsupported = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.MATERIAL,
        assetName: 'Gold',
        hitNodeId: 'cam-1',
        hitNodeName: 'Camera_1',
        isPbrTarget: false,
      })
    );
    expect(unsupported.canDrop).toBe(false);

    const multi = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.MATERIAL,
        assetName: 'Gold',
        hitNodeId: 'box-1',
        hitNodeName: 'Box_1',
        isPbrTarget: true,
        selectedIds: ['box-1', 'box-2', 'cam-1'],
        isNodeValidForMaterial: (id) => id.startsWith('box-'),
      })
    );
    expect(multi.mode).toBe(VIEWPORT_DROP_MODE.TARGET_VALID);
    expect(multi.canDrop).toBe(true);
    expect(multi.highlightNodeIds).toEqual(['box-1', 'box-2']);
    expect(multi.hudDetail).toBe('→ 2 Objects');
  });

  it('distinguishes Texture drops on Sprite3D vs PBR mesh vs unsupported nodes', () => {
    const onSprite = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.TEXTURE,
        assetName: 'icon.png',
        hitNodeId: 'sp-1',
        hitNodeName: 'Sprite3D_1',
        isSpriteTarget: true,
      })
    );
    expect(onSprite.mode).toBe(VIEWPORT_DROP_MODE.TARGET_VALID);
    expect(onSprite.hudTitle).toContain('Set Texture');
    expect(onSprite.highlightNodeIds).toEqual(['sp-1']);

    const onMesh = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.TEXTURE,
        assetName: 'wood.png',
        hitNodeId: 'box-1',
        hitNodeName: 'Box_1',
        isPbrTarget: true,
      })
    );
    expect(onMesh.mode).toBe(VIEWPORT_DROP_MODE.TARGET_VALID);
    expect(onMesh.hudTitle).toContain('Set BaseColor');
  });

  it('handles HDR environment drops globally across the viewport', () => {
    const hdr = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.HDR,
        assetName: 'studio.hdr',
      })
    );
    expect(hdr.mode).toBe(VIEWPORT_DROP_MODE.ENVIRONMENT);
    expect(hdr.canDrop).toBe(true);
    expect(hdr.hudTone).toBe('amber');
  });

  it('displays multi-model HUD title and computes symmetric batch placement points', () => {
    const multiGltf = resolveViewportDropPreview(
      baseInput({
        assetKind: ASSET_KIND.GLTF,
        assetName: 'Lamp.gltf',
        assetCount: 3,
        groundPoint: { x: 2, y: 0, z: 4 },
      })
    );
    expect(multiGltf.mode).toBe(VIEWPORT_DROP_MODE.PLACEMENT);
    expect(multiGltf.hudTitle).toBe('Place 3 models');

    const base = { x: 2, y: 0, z: 4 };
    expect(computeBatchPlacementPoint(base, 0, 1)).toEqual({ x: 2, y: 0, z: 4 });
    expect(computeBatchPlacementPoint(base, 0, 3, 1.5)).toEqual({ x: 0.5, y: 0, z: 4 });
    expect(computeBatchPlacementPoint(base, 1, 3, 1.5)).toEqual({ x: 2, y: 0, z: 4 });
    expect(computeBatchPlacementPoint(base, 2, 3, 1.5)).toEqual({ x: 3.5, y: 0, z: 4 });
    expect(computeBatchPlacementPoint(null, 0, 3)).toBeNull();
  });
});
