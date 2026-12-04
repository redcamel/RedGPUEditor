import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';

export interface VirtualWindow {
  startIndex: number;
  endIndex: number;
  offsetTop: number;
  totalHeight: number;
}

export interface UseVirtualRowsOptions {
  count: number;
  rowHeight: number;
  overscan?: number;
  scrollRef: RefObject<HTMLElement | null>;
}

export interface UseVirtualRowsResult extends VirtualWindow {
  scrollToIndex: (index: number) => void;
}

export function computeVirtualWindow(
  count: number,
  rowHeight: number,
  scrollTop: number,
  viewportHeight: number,
  overscan: number = 8
): VirtualWindow {
  if (count <= 0 || rowHeight <= 0) {
    return { startIndex: 0, endIndex: 0, offsetTop: 0, totalHeight: 0 };
  }

  const safeScrollTop = scrollTop > 0 ? scrollTop : 0;
  const safeViewport = viewportHeight > 0 ? viewportHeight : rowHeight * 20;
  const rawStart = Math.floor(safeScrollTop / rowHeight) - overscan;
  const rawEnd = Math.ceil((safeScrollTop + safeViewport) / rowHeight) + overscan;

  const startIndex = rawStart < 0 ? 0 : rawStart > count ? count : rawStart;
  const endIndex = rawEnd < startIndex ? startIndex : rawEnd > count ? count : rawEnd;

  return {
    startIndex,
    endIndex,
    offsetTop: startIndex * rowHeight,
    totalHeight: count * rowHeight,
  };
}

export function useVirtualRows({
  count,
  rowHeight,
  overscan = 8,
  scrollRef,
}: UseVirtualRowsOptions): UseVirtualRowsResult {
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(rowHeight * 20);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let rafId = 0;
    const syncViewport = () => {
      const nextHeight = el.clientHeight;
      if (nextHeight > 0) {
        setViewportHeight((prev) => (prev === nextHeight ? prev : nextHeight));
      }
      const nextTop = el.scrollTop;
      setScrollTop((prev) => (prev === nextTop ? prev : nextTop));
    };

    syncViewport();

    const handleScroll = () => {
      if (rafId !== 0) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const nextTop = el.scrollTop;
        setScrollTop((prev) => (prev === nextTop ? prev : nextTop));
      });
    };

    el.addEventListener('scroll', handleScroll, { passive: true });

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncViewport();
          })
        : null;
    observer?.observe(el);

    return () => {
      el.removeEventListener('scroll', handleScroll);
      observer?.disconnect();
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [scrollRef]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = scrollRef.current;
      if (!el || index < 0 || index >= count || rowHeight <= 0) return;

      const itemTop = index * rowHeight;
      const itemBottom = itemTop + rowHeight;
      const viewTop = el.scrollTop;
      const viewHeight = el.clientHeight;
      if (viewHeight <= 0) return;

      if (itemTop < viewTop) {
        el.scrollTop = itemTop;
        setScrollTop(itemTop);
      } else if (itemBottom > viewTop + viewHeight) {
        const nextTop = Math.max(0, itemBottom - viewHeight);
        el.scrollTop = nextTop;
        setScrollTop(nextTop);
      }
    },
    [count, rowHeight, scrollRef]
  );

  const windowSlice = useMemo(
    () => computeVirtualWindow(count, rowHeight, scrollTop, viewportHeight, overscan),
    [count, rowHeight, scrollTop, viewportHeight, overscan]
  );

  return {
    ...windowSlice,
    scrollToIndex,
  };
}
