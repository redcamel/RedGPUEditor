import { describe, expect, it } from 'vitest';
import { ASSET_KIND, type AssetEntry } from '../../../src/editor/core/AssetRegistry';
import {
  ASSET_SORT_BY,
  ASSET_SORT_DIR,
  MATERIAL_SUB_FILTER_ALL,
  MODEL_SUB_FILTER_ALL,
  buildAssetDeleteConfirmContent,
  collectMaterialSubFilterGroups,
  collectModelSubFilterGroups,
  computeVirtualGridMetrics,
  formatAssetByteSize,
  getAssetKindBadgeLabel,
  getMaterialSubFilterDisplayLabel,
  getModelSubFilterDisplayLabel,
  matchesMaterialSubFilter,
  matchesModelSubFilter,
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

  it('computes virtual grid columns, rowCount, and rowHeight across sizes', () => {
    const empty = computeVirtualGridMetrics(800, 0, 100);
    expect(empty.rowCount).toBe(0);
    expect(empty.columns).toBeGreaterThanOrEqual(6);

    const narrow = computeVirtualGridMetrics(90, 5, 100);
    expect(narrow.columns).toBe(1);
    expect(narrow.rowCount).toBe(5);

    const large = computeVirtualGridMetrics(1000, 1000, 100);
    expect(large.columns).toBeGreaterThanOrEqual(8);
    expect(large.rowCount).toBe(Math.ceil(1000 / large.columns));
    expect(large.rowHeight).toBeGreaterThan(140);

    const zoomed = computeVirtualGridMetrics(1000, 100, 152);
    expect(zoomed.columns).toBeLessThan(large.columns);
    expect(zoomed.rowHeight).toBeGreaterThan(large.rowHeight);
  });

  it('dynamically collects and filters model formats and compression badges', () => {
    const assets: AssetEntry[] = [
      makeAsset('m1', 'Truck.glb', ASSET_KIND.GLTF, 0, {
        extension: 'glb',
        compressionBadges: [{ label: 'DRACO', color: '#000' }],
      }),
      makeAsset('m2', 'Lamp.gltf', ASSET_KIND.GLTF, 1, {
        extension: 'gltf',
        compressionBadges: [
          { label: 'GLTF', color: '#000' }, // legacy duplicate should be ignored
          { label: 'WEBP', color: '#000' },
        ],
      }),
      makeAsset('m3', 'Duck.gltf', ASSET_KIND.GLTF, 0, {
        extension: 'gltf',
        compressionBadges: [{ label: 'EMBED', color: '#000' }],
      }),
      makeAsset('t1', 'albedo.png', ASSET_KIND.TEXTURE, 0, { extension: 'png' }),
    ];

    expect(matchesModelSubFilter(assets[3], MODEL_SUB_FILTER_ALL)).toBe(false);
    expect(matchesModelSubFilter(assets[0], 'ext:glb')).toBe(true);
    expect(matchesModelSubFilter(assets[0], 'badge:DRACO')).toBe(true);
    expect(matchesModelSubFilter(assets[1], 'ext:gltf')).toBe(true);
    expect(matchesModelSubFilter(assets[1], 'badge:WEBP')).toBe(true);
    expect(matchesModelSubFilter(assets[2], 'badge:EMBED')).toBe(true);
    expect(getModelSubFilterDisplayLabel('badge:EMBED')).toBe('Embedded');
    expect(getModelSubFilterDisplayLabel('ext:glb')).toBe('GLB');

    const groups = collectModelSubFilterGroups(assets);
    expect(groups.totalCount).toBe(3);
    expect(groups.formatOptions).toEqual([
      { key: 'ext:glb', label: 'GLB', count: 1 },
      { key: 'ext:gltf', label: 'GLTF', count: 2 },
    ]);
    // EMBED first, then alphabetical; legacy 'GLTF' excluded; unregistered KTX2/MESHOPT omitted
    expect(groups.badgeOptions).toEqual([
      { key: 'badge:EMBED', label: 'Embedded', count: 1 },
      { key: 'badge:DRACO', label: 'DRACO', count: 1 },
      { key: 'badge:WEBP', label: 'WEBP', count: 1 },
    ]);
  });

  it('dynamically collects and filters shared material types with pbr default fallback', () => {
    const assets: AssetEntry[] = [
      makeAsset('mat1', 'Gold', ASSET_KIND.MATERIAL, 1, { materialType: 'pbr' }),
      makeAsset('mat2', 'LegacyDefault', ASSET_KIND.MATERIAL, 0, {}),
      makeAsset('mat3', 'Plastic', ASSET_KIND.MATERIAL, 2, { materialType: 'phong' }),
      makeAsset('mat4', 'FlatRed', ASSET_KIND.MATERIAL, 0, { materialType: 'color' }),
      makeAsset('mat5', 'CustomFX', ASSET_KIND.MATERIAL, 0, { materialType: 'shader' }),
      makeAsset('m1', 'Truck.glb', ASSET_KIND.GLTF, 0, { extension: 'glb' }),
    ];

    expect(matchesMaterialSubFilter(assets[5], MATERIAL_SUB_FILTER_ALL)).toBe(false);
    expect(matchesMaterialSubFilter(assets[0], 'mat:pbr')).toBe(true);
    expect(matchesMaterialSubFilter(assets[1], 'mat:pbr')).toBe(true);
    expect(matchesMaterialSubFilter(assets[2], 'mat:phong')).toBe(true);
    expect(matchesMaterialSubFilter(assets[4], 'mat:shader')).toBe(true);
    expect(getMaterialSubFilterDisplayLabel('mat:pbr')).toBe('PBR');
    expect(getMaterialSubFilterDisplayLabel('mat:shader')).toBe('Shader');

    const groups = collectMaterialSubFilterGroups(assets);
    expect(groups.totalCount).toBe(5);
    // PBR first, then alphabetical; unregistered 'bitmap' omitted
    expect(groups.typeOptions).toEqual([
      { key: 'mat:pbr', label: 'PBR', count: 2 },
      { key: 'mat:color', label: 'Color', count: 1 },
      { key: 'mat:phong', label: 'Phong', count: 1 },
      { key: 'mat:shader', label: 'Shader', count: 1 },
    ]);
  });
});
