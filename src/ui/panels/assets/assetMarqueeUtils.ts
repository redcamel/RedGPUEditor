import type { AssetEntry } from '../../../editor/core/AssetRegistry';
import { ASSET_GRID_GAP, ASSET_LIST_COL_GAP, ASSET_LIST_ROW_HEIGHT } from './assetBrowserUtils';

export const ASSET_MARQUEE_PADDING = 8;
export const ASSET_MARQUEE_DRAG_THRESHOLD = 4;

export interface MarqueeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface GridMarqueeLayout {
  containerWidth: number;
  columns: number;
  rowHeight: number;
  gap?: number;
  padding?: number;
}

export interface ListMarqueeLayout {
  containerWidth: number;
  headerHeight: number;
  columns?: number;
  columnGap?: number;
  rowHeight?: number;
  padding?: number;
}

export function normalizeMarqueeRect(
  startX: number,
  startY: number,
  endX: number,
  endY: number
): MarqueeRect {
  const left = Math.min(startX, endX);
  const top = Math.min(startY, endY);
  const right = Math.max(startX, endX);
  const bottom = Math.max(startY, endY);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export function collectGridMarqueeAssetIds(
  assets: Pick<AssetEntry, 'id'>[],
  rect: MarqueeRect,
  layout: GridMarqueeLayout
): string[] {
  if (assets.length === 0 || layout.columns <= 0 || layout.rowHeight <= 0) return [];
  if (rect.width <= 0 && rect.height <= 0) return [];

  const gap = layout.gap ?? ASSET_GRID_GAP;
  const padding = layout.padding ?? ASSET_MARQUEE_PADDING;
  const innerWidth = Math.max(1, layout.containerWidth - padding * 2);
  const cardWidth = (innerWidth - gap * (layout.columns - 1)) / layout.columns;
  const cardHeight = Math.max(1, layout.rowHeight - gap);
  if (cardWidth <= 0) return [];

  const strideX = cardWidth + gap;
  const strideY = layout.rowHeight;
  const rowCount = Math.ceil(assets.length / layout.columns);

  const firstRow = Math.max(0, Math.floor((rect.top - padding) / strideY));
  const lastRow = Math.min(rowCount - 1, Math.floor((rect.bottom - padding) / strideY));
  const firstCol = Math.max(0, Math.floor((rect.left - padding) / strideX));
  const lastCol = Math.min(layout.columns - 1, Math.floor((rect.right - padding) / strideX));

  if (firstRow > lastRow || firstCol > lastCol) return [];

  const hitIds: string[] = [];
  for (let row = firstRow; row <= lastRow; row += 1) {
    const cellTop = padding + row * strideY;
    const cellBottom = cellTop + cardHeight;
    if (cellBottom <= rect.top || cellTop >= rect.bottom) continue;

    for (let col = firstCol; col <= lastCol; col += 1) {
      const index = row * layout.columns + col;
      if (index >= assets.length) break;

      const cellLeft = padding + col * strideX;
      const cellRight = cellLeft + cardWidth;
      if (cellRight > rect.left && cellLeft < rect.right) {
        hitIds.push(assets[index].id);
      }
    }
  }
  return hitIds;
}

export function collectListMarqueeAssetIds(
  assets: Pick<AssetEntry, 'id'>[],
  rect: MarqueeRect,
  layout: ListMarqueeLayout
): string[] {
  if (assets.length === 0) return [];
  if (rect.width <= 0 && rect.height <= 0) return [];

  const padding = layout.padding ?? ASSET_MARQUEE_PADDING;
  const rowHeight = layout.rowHeight ?? ASSET_LIST_ROW_HEIGHT;
  const columns = Math.max(1, layout.columns ?? 1);
  const colGap = layout.columnGap ?? ASSET_LIST_COL_GAP;
  if (rowHeight <= 0) return [];

  const innerWidth = Math.max(1, layout.containerWidth - padding * 2);
  const colWidth = (innerWidth - colGap * (columns - 1)) / columns;
  if (colWidth <= 0) return [];

  const rowLeft = padding;
  const rowRight = padding + innerWidth;
  if (rect.right <= rowLeft || rect.left >= rowRight) return [];

  const listTop = padding + Math.max(0, layout.headerHeight);
  const rowCount = Math.ceil(assets.length / columns);
  const firstRow = Math.max(0, Math.floor((rect.top - listTop) / rowHeight));
  const lastRow = Math.min(rowCount - 1, Math.floor((rect.bottom - listTop) / rowHeight));
  if (firstRow > lastRow) return [];

  const strideX = colWidth + colGap;
  const firstCol = Math.max(0, Math.floor((rect.left - padding) / strideX));
  const lastCol = Math.min(columns - 1, Math.floor((rect.right - padding) / strideX));
  if (firstCol > lastCol) return [];

  const hitIds: string[] = [];
  for (let row = firstRow; row <= lastRow; row += 1) {
    const rowTop = listTop + row * rowHeight;
    const rowBottom = rowTop + rowHeight;
    if (rowBottom <= rect.top || rowTop >= rect.bottom) continue;

    for (let col = firstCol; col <= lastCol; col += 1) {
      const index = row * columns + col;
      if (index >= assets.length) break;

      const cellLeft = padding + col * strideX;
      const cellRight = cellLeft + colWidth;
      if (cellRight > rect.left && cellLeft < rect.right) {
        hitIds.push(assets[index].id);
      }
    }
  }
  return hitIds;
}

export function mergeMarqueeSelection(
  baseIds: string[],
  hitIds: string[],
  additive: boolean
): string[] {
  if (!additive || baseIds.length === 0) {
    return hitIds;
  }
  const merged = baseIds.slice();
  const seen = new Set(baseIds);
  for (let i = 0; i < hitIds.length; i += 1) {
    const id = hitIds[i];
    if (!seen.has(id)) {
      seen.add(id);
      merged.push(id);
    }
  }
  return merged;
}
