import { describe, expect, it } from 'vitest';
import {
  collectGridMarqueeAssetIds,
  collectListMarqueeAssetIds,
  mergeMarqueeSelection,
  normalizeMarqueeRect,
} from '../../../src/ui/panels/assets/assetMarqueeUtils';
import {
  computeVirtualGridMetrics,
  computeVirtualListMetrics,
} from '../../../src/ui/panels/assets/assetBrowserUtils';

function makeItems(count: number): { id: string }[] {
  return Array.from({ length: count }, (_, idx) => ({ id: `asset-${idx}` }));
}

describe('assetMarqueeUtils', () => {
  it('normalizes reverse-direction drag coordinates into a positive rectangle', () => {
    const rect = normalizeMarqueeRect(220, 180, 40, 20);
    expect(rect).toEqual({
      left: 40,
      top: 20,
      right: 220,
      bottom: 180,
      width: 180,
      height: 160,
    });
  });

  it('collects intersecting virtual grid items across multiple rows and columns (including scrolled off-screen rows)', () => {
    const items = makeItems(40);
    const containerWidth = 440;
    const metrics = computeVirtualGridMetrics(containerWidth, items.length, 100);
    // innerWidth = 424, columns = 4, cardWidth = 100, rowHeight = 156
    expect(metrics.columns).toBe(4);

    // Drag across col 1..2 on row 0 and row 1
    const rect = normalizeMarqueeRect(120, 20, 260, 200);
    const hits = collectGridMarqueeAssetIds(items, rect, {
      containerWidth,
      columns: metrics.columns,
      rowHeight: metrics.rowHeight,
    });
    expect(hits).toEqual(['asset-1', 'asset-2', 'asset-5', 'asset-6']);

    // Drag across deep virtual rows (row 8..9) without DOM measurement
    const deepTop = 8 + 8 * metrics.rowHeight + 10;
    const deepBottom = 8 + 9 * metrics.rowHeight + 10;
    const deepHits = collectGridMarqueeAssetIds(items, normalizeMarqueeRect(10, deepTop, 100, deepBottom), {
      containerWidth,
      columns: metrics.columns,
      rowHeight: metrics.rowHeight,
    });
    expect(deepHits).toEqual(['asset-32', 'asset-36']);
  });

  it('ignores pure gap drags that do not touch any grid card', () => {
    const items = makeItems(8);
    const containerWidth = 440;
    const metrics = computeVirtualGridMetrics(containerWidth, items.length, 100);
    // Col 0 ends at 8 + 100 = 108, Col 1 starts at 116 -> gap is [108, 116]
    const gapRect = normalizeMarqueeRect(109, 20, 115, 100);
    const hits = collectGridMarqueeAssetIds(items, gapRect, {
      containerWidth,
      columns: metrics.columns,
      rowHeight: metrics.rowHeight,
    });
    expect(hits).toEqual([]);
  });

  it('collects intersecting virtual list rows respecting header height', () => {
    const items = makeItems(20);
    // padding=8, headerHeight=24 => row 0 starts at y=32, row 1 at 64, row 2 at 96
    const hits = collectListMarqueeAssetIds(items, normalizeMarqueeRect(20, 40, 180, 105), {
      containerWidth: 500,
      headerHeight: 24,
    });
    expect(hits).toEqual(['asset-0', 'asset-1', 'asset-2']);
  });

  it('computes responsive multi-column list metrics scaled by rowHeight and intersects multi-column list items', () => {
    const items = makeItems(12);
    expect(computeVirtualListMetrics(600, 12, 32)).toEqual({
      columns: 1,
      rowCount: 12,
      rowHeight: 32,
    });
    expect(computeVirtualListMetrics(1080, 12, 28)).toEqual({
      columns: 3,
      rowCount: 4,
      rowHeight: 28,
    });
    expect(computeVirtualListMetrics(900, 12, 56)).toEqual({
      columns: 1,
      rowCount: 12,
      rowHeight: 56,
    });

    // containerWidth=720, columns=2, colGap=12 => innerWidth=704, colWidth=346, strideX=358
    // col 0: [8, 354], col 1: [366, 712]; headerHeight=0, rowHeight=44 => row 0: [8, 52], row 1: [52, 96]
    const hits = collectListMarqueeAssetIds(items, normalizeMarqueeRect(370, 12, 500, 60), {
      containerWidth: 720,
      headerHeight: 0,
      columns: 2,
      rowHeight: 44,
    });
    expect(hits).toEqual(['asset-1', 'asset-3']);
  });

  it('merges selection cleanly in replace vs additive (Ctrl/Shift) mode without duplicates', () => {
    expect(mergeMarqueeSelection(['a', 'b'], ['b', 'c'], false)).toEqual(['b', 'c']);
    expect(mergeMarqueeSelection(['a', 'b'], ['b', 'c', 'd'], true)).toEqual(['a', 'b', 'c', 'd']);
  });
});
