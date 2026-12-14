import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

const DEFAULT_SIDE_WIDTH = 252;
const MIN_SIDE_WIDTH = 220;
const MAX_SIDE_WIDTH = 460;
const DEFAULT_BOTTOM_HEIGHT = 210;
const MIN_BOTTOM_HEIGHT = 110;
const MAX_BOTTOM_HEIGHT = 420;

export type ShaderBuiltinsPlacement = 'side' | 'bottom';

export function useShaderPanelLayout() {
  const [showWrapper, setShowWrapper] = useState(true);
  const [builtinsPlacement, setBuiltinsPlacement] = useState<ShaderBuiltinsPlacement>('side');
  const [sideWidth, setSideWidth] = useState(DEFAULT_SIDE_WIDTH);
  const [bottomHeight, setBottomHeight] = useState(DEFAULT_BOTTOM_HEIGHT);

  const dragStateRef = useRef<{
    axis: 'side' | 'bottom' | null;
    startCoord: number;
    startSize: number;
  }>({ axis: null, startCoord: 0, startSize: 0 });

  const handleSideResizeStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current.axis = 'side';
    dragStateRef.current.startCoord = e.clientX;
    dragStateRef.current.startSize = sideWidth;
  };

  const handleSideResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.axis !== 'side') return;
    const dx = dragStateRef.current.startCoord - e.clientX;
    const next = Math.max(
      MIN_SIDE_WIDTH,
      Math.min(MAX_SIDE_WIDTH, Math.round(dragStateRef.current.startSize + dx))
    );
    setSideWidth(next);
  };

  const handleBottomResizeStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current.axis = 'bottom';
    dragStateRef.current.startCoord = e.clientY;
    dragStateRef.current.startSize = bottomHeight;
  };

  const handleBottomResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.axis !== 'bottom') return;
    const dy = dragStateRef.current.startCoord - e.clientY;
    const next = Math.max(
      MIN_BOTTOM_HEIGHT,
      Math.min(MAX_BOTTOM_HEIGHT, Math.round(dragStateRef.current.startSize + dy))
    );
    setBottomHeight(next);
  };

  const handleResizeEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.axis === null) return;
    dragStateRef.current.axis = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const resetSideWidth = () => setSideWidth(DEFAULT_SIDE_WIDTH);
  const resetBottomHeight = () => setBottomHeight(DEFAULT_BOTTOM_HEIGHT);

  return {
    showWrapper,
    setShowWrapper,
    builtinsPlacement,
    setBuiltinsPlacement,
    sideWidth,
    bottomHeight,
    handleSideResizeStart,
    handleSideResizeMove,
    handleBottomResizeStart,
    handleBottomResizeMove,
    handleResizeEnd,
    resetSideWidth,
    resetBottomHeight,
  };
}
