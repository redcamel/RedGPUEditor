import { useEffect, useState, type RefObject } from 'react';
import {
  ASSET_CARD_SIZE_MAX,
  ASSET_CARD_SIZE_MIN,
  ASSET_LIST_ROW_HEIGHT_MAX,
  ASSET_LIST_ROW_HEIGHT_MIN,
  ASSET_LIST_ROW_HEIGHT_STEP,
  ASSET_VIEW_MODE,
  type AssetBrowserPrefs,
} from './assetBrowserUtils';

const CARD_SIZE_WHEEL_STEP = 8;

export interface UseAssetGridAreaParams {
  gridAreaRef: RefObject<HTMLDivElement | null>;
  viewMode: AssetBrowserPrefs['viewMode'];
  cardSize: number;
  listRowHeight: number;
  onChangeCardSize: (nextSize: number) => void;
  onChangeListRowHeight: (nextHeight: number) => void;
}

export function useAssetGridArea({
  gridAreaRef,
  viewMode,
  cardSize,
  listRowHeight,
  onChangeCardSize,
  onChangeListRowHeight,
}: UseAssetGridAreaParams): number {
  const [gridAreaWidth, setGridAreaWidth] = useState(640);

  useEffect(() => {
    const el = gridAreaRef.current;
    if (!el) return;
    const syncWidth = () => {
      const next = el.clientWidth;
      if (next > 0) {
        setGridAreaWidth((prev) => (prev === next ? prev : next));
      }
    };
    syncWidth();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncWidth();
          })
        : null;
    observer?.observe(el);
    return () => {
      observer?.disconnect();
    };
  }, [gridAreaRef]);

  useEffect(() => {
    const el = gridAreaRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.deltaY === 0) return;

      event.preventDefault();
      event.stopPropagation();

      const direction = event.deltaY < 0 ? 1 : -1;
      if (viewMode === ASSET_VIEW_MODE.GRID) {
        const nextSize = Math.max(
          ASSET_CARD_SIZE_MIN,
          Math.min(ASSET_CARD_SIZE_MAX, cardSize + direction * CARD_SIZE_WHEEL_STEP)
        );
        if (nextSize !== cardSize) {
          onChangeCardSize(nextSize);
        }
      } else {
        const nextHeight = Math.max(
          ASSET_LIST_ROW_HEIGHT_MIN,
          Math.min(
            ASSET_LIST_ROW_HEIGHT_MAX,
            listRowHeight + direction * ASSET_LIST_ROW_HEIGHT_STEP
          )
        );
        if (nextHeight !== listRowHeight) {
          onChangeListRowHeight(nextHeight);
        }
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [gridAreaRef, viewMode, cardSize, listRowHeight, onChangeCardSize, onChangeListRowHeight]);

  return gridAreaWidth;
}
