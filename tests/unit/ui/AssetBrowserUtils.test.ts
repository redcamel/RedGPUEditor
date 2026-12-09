import { describe, expect, it } from 'vitest';
import { ASSET_KIND, type AssetEntry } from '../../../src/editor/core/AssetRegistry';
import {
  ASSET_SORT_BY,
  ASSET_SORT_DIR,
  buildAssetDeleteConfirmContent,
  formatAssetByteSize,
  getAssetKindBadgeLabel,
  sortAssets,
} from '../../../src/ui/panels/assets/assetBrowserUtils';

function makeAsset(
  id: string,
  name: string,
  kind: AssetEntry['kind'],
  refCount: number,
  metadata?: Record<string, unknown>
): AssetEntry {
  return {
    id,
    name,
    kind,
    resource: {},
    refCount,
    keepAliveWhenUnused: true,
    metadata,
  };
}

describe('assetBrowserUtils', () => {
  const sampleAssets: AssetEntry[] = [
    makeAsset('a', 'Zebra.glb', ASSET_KIND.GLTF, 1, {
      extension: 'glb',
      byteLength: 2_048_000,
      createdAt: 1000,
    }),
    makeAsset('b', 'alpha.png', ASSET_KIND.TEXTURE, 3, {
      extension: 'png',
      byteLength: 512_000,
      createdAt: 3000,
    }),
    makeAsset('c', 'Chrome', ASSET_KIND.MATERIAL, 0, {
      materialType: 'pbr',
      byteLength: 0,
      createdAt: 2000,
    }),
  ];

  it('sorts by name asc/desc case-insensitively', () => {
    expect(sortAssets(sampleAssets, ASSET_SORT_BY.NAME, ASSET_SORT_DIR.ASC).map((e) => e.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(sortAssets(sampleAssets, ASSET_SORT_BY.NAME, ASSET_SORT_DIR.DESC).map((e) => e.id)).toEqual([
      'a',
      'c',
      'b',
    ]);
  });

  it('sorts by recent createdAt asc/desc', () => {
    expect(
      sortAssets(sampleAssets, ASSET_SORT_BY.RECENT, ASSET_SORT_DIR.DESC).map((e) => e.id)
    ).toEqual(['b', 'c', 'a']);
    expect(
      sortAssets(sampleAssets, ASSET_SORT_BY.RECENT, ASSET_SORT_DIR.ASC).map((e) => e.id)
    ).toEqual(['a', 'c', 'b']);
  });

  it('sorts by byteLength size desc/asc', () => {
    expect(
      sortAssets(sampleAssets, ASSET_SORT_BY.SIZE, ASSET_SORT_DIR.DESC).map((e) => e.id)
    ).toEqual(['a', 'b', 'c']);
    expect(
      sortAssets(sampleAssets, ASSET_SORT_BY.SIZE, ASSET_SORT_DIR.ASC).map((e) => e.id)
    ).toEqual(['c', 'b', 'a']);
  });

  it('sorts by usage refCount desc/asc', () => {
    expect(
      sortAssets(sampleAssets, ASSET_SORT_BY.USAGE, ASSET_SORT_DIR.DESC).map((e) => e.id)
    ).toEqual(['b', 'a', 'c']);
    expect(
      sortAssets(sampleAssets, ASSET_SORT_BY.USAGE, ASSET_SORT_DIR.ASC).map((e) => e.id)
    ).toEqual(['c', 'a', 'b']);
  });

  it('formats byte sizes cleanly', () => {
    expect(formatAssetByteSize(undefined)).toBe('—');
    expect(formatAssetByteSize(0)).toBe('—');
    expect(formatAssetByteSize(512)).toBe('512 B');
    expect(formatAssetByteSize(2048)).toBe('2.0 KB');
    expect(formatAssetByteSize(3 * 1024 * 1024)).toBe('3.00 MB');
  });

  it('resolves kind badge labels from extension and material type', () => {
    expect(getAssetKindBadgeLabel(sampleAssets[0])).toBe('GLB');
    expect(getAssetKindBadgeLabel(sampleAssets[1])).toBe('PNG');
    expect(getAssetKindBadgeLabel(sampleAssets[2])).toBe('PBR');
    expect(
      getAssetKindBadgeLabel(makeAsset('d', 'Lamp.gltf', ASSET_KIND.GLTF, 0, { extension: 'gltf' }))
    ).toBe('GLTF');
    expect(
      getAssetKindBadgeLabel(makeAsset('e', 'Sky.hdr', ASSET_KIND.HDR, 0))
    ).toBe('HDR');
  });

  it('builds single, batch, mixed, in-use, and purge delete confirmation content', () => {
    const single = buildAssetDeleteConfirmContent([{ name: 'Lamp.gltf', inUse: false }], 'delete');
    expect(single.title).toBe('Delete "Lamp.gltf"?');
    expect(single.items).toEqual([]);
    expect(single.overflowCount).toBe(0);
    expect(single.confirmLabel).toBe('Delete');
    expect(single.secondaryLabel).toBeUndefined();

    const batch = buildAssetDeleteConfirmContent(
      [
        { name: 'a.glb', inUse: false },
        { name: 'b.glb', inUse: false },
        { name: 'c.glb', inUse: false },
      ],
      'delete'
    );
    expect(batch.title).toBe('Delete 3 unused assets?');
    expect(batch.items).toEqual(['a.glb', 'b.glb', 'c.glb']);
    expect(batch.confirmLabel).toBe('Delete (3)');
    expect(batch.secondaryLabel).toBeUndefined();

    const mixed = buildAssetDeleteConfirmContent(
      [
        { name: 'a.glb', inUse: false },
        { name: 'b.glb', inUse: true },
        { name: 'c.glb', inUse: true },
      ],
      'delete'
    );
    expect(mixed.title).toBe('Delete 3 selected assets?');
    expect(mixed.items).toEqual(['a.glb', 'b.glb (In Use)', 'c.glb (In Use)']);
    expect(mixed.secondaryLabel).toBe('Delete Unused Only (1)');
    expect(mixed.confirmLabel).toBe('Delete All (3)');

    const allInUse = buildAssetDeleteConfirmContent(
      [{ name: 'Lamp.gltf', inUse: true }],
      'delete'
    );
    expect(allInUse.title).toBe('Delete "Lamp.gltf" (In Use)?');
    expect(allInUse.confirmLabel).toBe('Force Delete');
    expect(allInUse.secondaryLabel).toBeUndefined();

    const purge = buildAssetDeleteConfirmContent(
      ['1', '2', '3', '4', '5', '6', '7'].map((name) => ({ name, inUse: false })),
      'purge'
    );
    expect(purge.title).toBe('Purge 7 unused assets?');
    expect(purge.items).toEqual(['1', '2', '3', '4', '5']);
    expect(purge.overflowCount).toBe(2);
    expect(purge.confirmLabel).toBe('Purge (7)');
  });
});
