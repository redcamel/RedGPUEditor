import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { AssetEntry } from '../../../editor/core/AssetRegistry';
import {
  ASSET_VIEW_MODE,
  type AssetViewMode,
  type VirtualGridMetrics,
} from './assetBrowserUtils';
import {
  ASSET_MARQUEE_DRAG_THRESHOLD,
  collectGridMarqueeAssetIds,
  collectListMarqueeAssetIds,
  mergeMarqueeSelection,
  normalizeMarqueeRect,
  type MarqueeRect,
} from './assetMarqueeUtils';

const AUTO_SCROLL_EDGE_PX = 28;
const AUTO_SCROLL_MAX_SPEED = 14;
const DEFAULT_LIST_HEADER_HEIGHT = 25;

export interface UseAssetMarqueeSelectionParams {
  gridAreaRef: RefObject<HTMLDivElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  assets: AssetEntry[];
  viewMode: AssetViewMode;
  gridAreaWidth: number;
  gridMetrics: VirtualGridMetrics;
  listColumns: number;
  listRowHeight: number;
  selectedAssetIds: string[];
  onApplySelection: (ids: string[]) => void;
}

export interface UseAssetMarqueeSelectionResult {
  marqueeRect: MarqueeRect | null;
  handleGridPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  consumeSuppressClick: () => boolean;
}

interface ActiveMarqueeSession {
  pointerId: number;
  startX: number;
  startY: number;
  lastClientX: number;
  lastClientY: number;
  maxContentWidth: number;
  maxContentHeight: number;
  listHeaderHeight: number;
  additive: boolean;
  baseSelectedIds: string[];
  activated: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function useAssetMarqueeSelection({
  gridAreaRef,
  panelRef,
  assets,
  viewMode,
  gridAreaWidth,
  gridMetrics,
  listColumns,
  listRowHeight,
  selectedAssetIds,
  onApplySelection,
}: UseAssetMarqueeSelectionParams): UseAssetMarqueeSelectionResult {
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const sessionRef = useRef<ActiveMarqueeSession | null>(null);
  const rafIdRef = useRef<number>(0);
  const suppressNextClickRef = useRef(false);
  const cleanupListenersRef = useRef<(() => void) | null>(null);

  const latestRef = useRef({
    assets,
    viewMode,
    gridAreaWidth,
    gridMetrics,
    listColumns,
    listRowHeight,
    selectedAssetIds,
    onApplySelection,
  });
  latestRef.current = {
    assets,
    viewMode,
    gridAreaWidth,
    gridMetrics,
    listColumns,
    listRowHeight,
    selectedAssetIds,
    onApplySelection,
  };

  const stopAutoScroll = useCallback(() => {
    if (rafIdRef.current !== 0) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
  }, []);

  const updateFromPointer = useCallback((clientX: number, clientY: number) => {
    const session = sessionRef.current;
    const el = gridAreaRef.current;
    if (!session || !el) return;

    session.lastClientX = clientX;
    session.lastClientY = clientY;

    const bounds = el.getBoundingClientRect();
    const rawX = clientX - bounds.left - el.clientLeft + el.scrollLeft;
    const rawY = clientY - bounds.top - el.clientTop + el.scrollTop;
    const currentX = clamp(rawX, 0, session.maxContentWidth);
    const currentY = clamp(rawY, 0, session.maxContentHeight);

    const dx = currentX - session.startX;
    const dy = currentY - session.startY;
    if (!session.activated) {
      if (Math.hypot(dx, dy) < ASSET_MARQUEE_DRAG_THRESHOLD) {
        return;
      }
      session.activated = true;
      panelRef.current?.focus();
    }

    const rect = normalizeMarqueeRect(session.startX, session.startY, currentX, currentY);
    setMarqueeRect(rect);

    const latest = latestRef.current;
    const hitIds =
      latest.viewMode === ASSET_VIEW_MODE.LIST
        ? collectListMarqueeAssetIds(latest.assets, rect, {
            containerWidth: latest.gridAreaWidth,
            headerHeight: session.listHeaderHeight,
            columns: latest.listColumns,
            rowHeight: latest.listRowHeight,
          })
        : collectGridMarqueeAssetIds(latest.assets, rect, {
            containerWidth: latest.gridAreaWidth,
            columns: latest.gridMetrics.columns,
            rowHeight: latest.gridMetrics.rowHeight,
          });

    const nextIds = mergeMarqueeSelection(session.baseSelectedIds, hitIds, session.additive);
    latest.onApplySelection(nextIds);
  }, [gridAreaRef, panelRef]);

  const finishSession = useCallback(() => {
    const session = sessionRef.current;
    stopAutoScroll();
    cleanupListenersRef.current?.();
    cleanupListenersRef.current = null;
    sessionRef.current = null;
    setMarqueeRect(null);

    if (session?.activated) {
      suppressNextClickRef.current = true;
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 0);
    }
  }, [stopAutoScroll]);

  const stepAutoScroll = useCallback(() => {
    const session = sessionRef.current;
    const el = gridAreaRef.current;
    if (!session || !el || !session.activated) {
      rafIdRef.current = 0;
      return;
    }

    const bounds = el.getBoundingClientRect();
    let deltaY = 0;
    if (session.lastClientY < bounds.top + AUTO_SCROLL_EDGE_PX) {
      const ratio = clamp((bounds.top + AUTO_SCROLL_EDGE_PX - session.lastClientY) / AUTO_SCROLL_EDGE_PX, 0, 1);
      deltaY = -Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED);
    } else if (session.lastClientY > bounds.bottom - AUTO_SCROLL_EDGE_PX) {
      const ratio = clamp((session.lastClientY - (bounds.bottom - AUTO_SCROLL_EDGE_PX)) / AUTO_SCROLL_EDGE_PX, 0, 1);
      deltaY = Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED);
    }

    if (deltaY !== 0) {
      const prevScrollTop = el.scrollTop;
      el.scrollTop = prevScrollTop + deltaY;
      if (el.scrollTop !== prevScrollTop) {
        updateFromPointer(session.lastClientX, session.lastClientY);
      }
      rafIdRef.current = requestAnimationFrame(stepAutoScroll);
    } else {
      rafIdRef.current = 0;
    }
  }, [gridAreaRef, updateFromPointer]);

  const handleGridPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      if (latestRef.current.assets.length === 0) return;

      const el = gridAreaRef.current;
      if (!el) return;

      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, button, a, select')) {
        return;
      }
      const isOnAssetItem = Boolean(target?.closest('[data-asset-item]'));
      if (isOnAssetItem && !event.altKey) {
        return;
      }
      if (isOnAssetItem && event.altKey) {
        // Prevent native HTML5 dragstart / text selection when forcing marquee over a card
        event.preventDefault();
      }

      const bounds = el.getBoundingClientRect();
      // Ignore clicks on native scrollbar track/thumb
      if (
        event.clientX >= bounds.left + el.clientLeft + el.clientWidth ||
        event.clientY >= bounds.top + el.clientTop + el.clientHeight
      ) {
        return;
      }

      finishSession();

      const headerRow = el.querySelector('[data-list-header]') as HTMLElement | null;
      const listHeaderHeight =
        latestRef.current.listColumns > 1
          ? 0
          : headerRow && headerRow.offsetHeight > 0
            ? headerRow.offsetHeight
            : DEFAULT_LIST_HEADER_HEIGHT;

      const maxContentWidth = Math.max(1, el.clientWidth);
      const maxContentHeight = Math.max(el.clientHeight, el.scrollHeight);
      const startX = clamp(
        event.clientX - bounds.left - el.clientLeft + el.scrollLeft,
        0,
        maxContentWidth
      );
      const startY = clamp(
        event.clientY - bounds.top - el.clientTop + el.scrollTop,
        0,
        maxContentHeight
      );

      sessionRef.current = {
        pointerId: event.pointerId,
        startX,
        startY,
        lastClientX: event.clientX,
        lastClientY: event.clientY,
        maxContentWidth,
        maxContentHeight,
        listHeaderHeight,
        additive: event.ctrlKey || event.metaKey || event.shiftKey,
        baseSelectedIds: latestRef.current.selectedAssetIds.slice(),
        activated: false,
      };

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const current = sessionRef.current;
        if (!current || moveEvent.pointerId !== current.pointerId) return;
        updateFromPointer(moveEvent.clientX, moveEvent.clientY);
        if (current.activated) {
          moveEvent.preventDefault();
          if (rafIdRef.current === 0) {
            rafIdRef.current = requestAnimationFrame(stepAutoScroll);
          }
        }
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        const current = sessionRef.current;
        if (!current || upEvent.pointerId !== current.pointerId) return;
        finishSession();
      };

      const handleWindowBlur = () => {
        finishSession();
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
      window.addEventListener('blur', handleWindowBlur);

      cleanupListenersRef.current = () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
        window.removeEventListener('blur', handleWindowBlur);
      };
    },
    [finishSession, gridAreaRef, stepAutoScroll, updateFromPointer]
  );

  const consumeSuppressClick = useCallback(() => {
    if (!suppressNextClickRef.current) return false;
    suppressNextClickRef.current = false;
    return true;
  }, []);

  useEffect(() => {
    return () => {
      finishSession();
    };
  }, [finishSession]);

  return {
    marqueeRect,
    handleGridPointerDown,
    consumeSuppressClick,
  };
}
