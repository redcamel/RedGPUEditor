import { describe, expect, it } from 'vitest';
import { ASSET_KIND } from '../../../src/editor/core/AssetRegistry';
import {
  ASSET_DRAG_MIME,
  clearActiveDraggedAsset,
  getActiveDraggedAsset,
  getAssetKindDragMime,
  hasDraggedAssetKind,
  hasExternalImageDragItem,
  isExternalFileDrag,
  readDraggedAsset,
  setActiveDraggedAsset,
} from '../../../src/ui/utils/assetDragPayload';

describe('assetDragPayload', () => {
  it('reads valid dragged asset payloads and rejects malformed or unknown kinds', () => {
    const valid = readDraggedAsset({
      getData: (mime) =>
        mime === ASSET_DRAG_MIME
          ? JSON.stringify({ id: 'mat-1', kind: ASSET_KIND.MATERIAL })
          : '',
    });
    expect(valid).toEqual({ id: 'mat-1', kind: ASSET_KIND.MATERIAL });

    expect(readDraggedAsset({ getData: () => '{bad json' })).toBeNull();
    expect(
      readDraggedAsset({
        getData: () => JSON.stringify({ id: 'x', kind: 'unknown-kind' }),
      })
    ).toBeNull();
    expect(readDraggedAsset({ getData: () => '' })).toBeNull();
  });

  it('distinguishes internal asset drags from external OS file drags', () => {
    expect(
      hasDraggedAssetKind({ types: [ASSET_DRAG_MIME, getAssetKindDragMime(ASSET_KIND.HDR)] }, ASSET_KIND.HDR)
    ).toBe(true);
    expect(
      hasDraggedAssetKind({ types: [ASSET_DRAG_MIME, getAssetKindDragMime(ASSET_KIND.HDR)] }, ASSET_KIND.MATERIAL)
    ).toBe(false);

    expect(isExternalFileDrag({ types: ['Files'] })).toBe(true);
    expect(isExternalFileDrag({ types: ['Files', ASSET_DRAG_MIME] })).toBe(false);
    expect(isExternalFileDrag({ types: ['text/plain'] })).toBe(false);
  });

  it('tracks activeDraggedAsset metadata and detects external image items', () => {
    clearActiveDraggedAsset();
    expect(getActiveDraggedAsset()).toBeNull();

    setActiveDraggedAsset({ id: 'tex-1', kind: ASSET_KIND.TEXTURE, name: 'albedo.png' });
    expect(getActiveDraggedAsset()).toEqual({
      id: 'tex-1',
      kind: ASSET_KIND.TEXTURE,
      name: 'albedo.png',
    });

    clearActiveDraggedAsset();
    expect(getActiveDraggedAsset()).toBeNull();

    expect(
      hasExternalImageDragItem({
        items: [{ kind: 'file', type: 'image/png' }] as unknown as DataTransferItemList,
      })
    ).toBe(true);
    expect(
      hasExternalImageDragItem({
        items: [{ kind: 'file', type: 'model/gltf-binary' }] as unknown as DataTransferItemList,
      })
    ).toBe(false);
  });
});
