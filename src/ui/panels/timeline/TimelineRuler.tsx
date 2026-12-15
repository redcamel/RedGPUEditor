import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import styles from './TimelinePanel.module.css';

export interface TimelineRulerProps {
  duration: number;
  pixelsPerSecond: number;
  scrollTime: number;
  widthPx: number;
  onSeek: (time: number, scrubbing: boolean) => void;
  onZoomWheel: (event: ReactWheelEvent<HTMLDivElement>) => void;
}

function chooseMajorStep(pixelsPerSecond: number): number {
  const candidates = [0.1, 0.25, 0.5, 1, 2, 5, 10, 30];
  for (let i = 0; i < candidates.length; i += 1) {
    if (candidates[i] * pixelsPerSecond >= 56) {
      return candidates[i];
    }
  }
  return 30;
}

export function TimelineRuler({
  duration,
  pixelsPerSecond,
  scrollTime,
  widthPx,
  onSeek,
  onZoomWheel,
}: TimelineRulerProps) {
  const majorStep = chooseMajorStep(pixelsPerSecond);
  const minorStep = majorStep / 5;
  const startTime = Math.max(0, Math.floor(scrollTime / majorStep) * majorStep);
  const endTime = scrollTime + Math.max(widthPx, 200) / Math.max(10, pixelsPerSecond) + majorStep;

  const majorTicks: number[] = [];
  const minorTicks: number[] = [];
  for (let t = startTime; t <= endTime; t += majorStep) {
    const rounded = Math.round(t * 1000) / 1000;
    majorTicks.push(rounded);
    for (let m = 1; m < 5; m += 1) {
      minorTicks.push(rounded + minorStep * m);
    }
  }

  const clientXToTime = (el: HTMLDivElement, clientX: number): number => {
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    return Math.max(0, Math.min(duration, scrollTime + x / pixelsPerSecond));
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    let lastTime = clientXToTime(target, event.clientX);
    onSeek(lastTime, true);

    const handleMove = (moveEvent: PointerEvent) => {
      lastTime = clientXToTime(target, moveEvent.clientX);
      onSeek(lastTime, true);
    };
    const cleanup = () => {
      if (target.hasPointerCapture(event.pointerId)) {
        target.releasePointerCapture(event.pointerId);
      }
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
      onSeek(lastTime, false);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
  };

  return (
    <div
      className={styles.ruler}
      data-testid="timeline-ruler"
      onPointerDown={handlePointerDown}
      onWheel={onZoomWheel}
    >
      {minorTicks.map((t, idx) => {
        const left = (t - scrollTime) * pixelsPerSecond;
        if (left < -2 || left > widthPx + 2) return null;
        return <span key={`m-${idx}`} className={styles.rulerTickMinor} style={{ left }} />;
      })}
      {majorTicks.map((t) => {
        const left = (t - scrollTime) * pixelsPerSecond;
        if (left < -40 || left > widthPx + 40) return null;
        return (
          <span key={`M-${t}`} className={styles.rulerTick} style={{ left }}>
            <span className={styles.rulerLabel}>{t.toFixed(majorStep < 1 ? 2 : 1)}s</span>
          </span>
        );
      })}
    </div>
  );
}
