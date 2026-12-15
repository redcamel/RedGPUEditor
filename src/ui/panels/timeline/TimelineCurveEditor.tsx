import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY_META,
  EASING_PRESET,
  TANGENT_MODE,
  type AnimationKeyframe,
  type AnimationTrack,
  type EasingPreset,
} from '../../../editor/core/AnimationTypes';
import type { KeyframeMoveSpec, KeyframeRef } from '../../../editor/controllers/TimelineController';
import { makeKeyRefKey, parseKeyRefKey } from './TimelineDopeSheet';
import {
  buildTrackCurveSvgPath,
  computeAlignedOppositeTangent,
  computeCurveValueRange,
  curveYToValue,
  timeToCurveX,
  valueToCurveY,
  type CurveViewportTransform,
} from './curveGraphMath';
import styles from './TimelinePanel.module.css';

export interface TimelineCurveEditorProps {
  tracks: AnimationTrack[];
  duration: number;
  fps: number;
  pixelsPerSecond: number;
  scrollTime: number;
  selectedTrackId: string | null;
  selectedKeyKeys: Set<string>;
  onSelectTrack: (trackId: string) => void;
  onSelectKeys: (nextKeys: Set<string>) => void;
  onMoveKeys: (moves: KeyframeMoveSpec[], mergeKey: string, dedupe?: boolean) => void;
  onCommitKeyDrag: (refs: KeyframeRef[], mergeKey: string) => void;
  onUpdateTangent: (
    trackId: string,
    keyframeId: string,
    patch: {
      inTangent?: [number, number];
      outTangent?: [number, number];
      tangentMode?: 'auto' | 'aligned' | 'broken';
    },
    mergeKey: string
  ) => void;
  onApplyEasingPreset: (refs: KeyframeRef[], preset: EasingPreset) => void;
  onLivePreviewSeek: () => void;
  onPanScrollTime: (nextScrollTime: number) => void;
  onZoomWheel: (event: ReactWheelEvent<HTMLDivElement>) => void;
}

const PRESET_BUTTONS: Array<{ id: EasingPreset; label: string }> = [
  { id: EASING_PRESET.LINEAR, label: 'Linear' },
  { id: EASING_PRESET.EASE_IN, label: 'Ease In' },
  { id: EASING_PRESET.EASE_OUT, label: 'Ease Out' },
  { id: EASING_PRESET.EASE_IN_OUT, label: 'Ease In-Out' },
  { id: EASING_PRESET.STEP, label: 'Step' },
];

export function TimelineCurveEditor({
  tracks,
  duration,
  fps,
  pixelsPerSecond,
  scrollTime,
  selectedTrackId,
  selectedKeyKeys,
  onSelectTrack,
  onSelectKeys,
  onMoveKeys,
  onCommitKeyDrag,
  onUpdateTangent,
  onApplyEasingPreset,
  onLivePreviewSeek,
  onPanScrollTime,
  onZoomWheel,
}: TimelineCurveEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 600, height: 180 });
  const [yRangeOverride, setYRangeOverride] = useState<{
    minValue: number;
    maxValue: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visibleTracks = useMemo(() => {
    const enabled = tracks.filter((t) => t.enabled && t.keyframes.length > 0);
    if (!selectedTrackId) return enabled;
    const focused = enabled.find((t) => t.id === selectedTrackId);
    if (!focused) return enabled;
    // Render focused track last (on top)
    return [...enabled.filter((t) => t.id !== selectedTrackId), focused];
  }, [tracks, selectedTrackId]);

  const autoRange = useMemo(() => computeCurveValueRange(visibleTracks), [visibleTracks]);
  const activeRange = yRangeOverride ?? autoRange;

  const view: CurveViewportTransform = useMemo(
    () => ({
      pixelsPerSecond,
      scrollTime,
      minValue: activeRange.minValue,
      maxValue: activeRange.maxValue,
      heightPx: size.height,
      paddingTop: 18,
      paddingBottom: 18,
    }),
    [pixelsPerSecond, scrollTime, activeRange, size.height]
  );

  const selectedRefs = useMemo<KeyframeRef[]>(() => {
    const out: KeyframeRef[] = [];
    for (const key of selectedKeyKeys) {
      const parsed = parseKeyRefKey(key);
      if (parsed) out.push(parsed);
    }
    return out;
  }, [selectedKeyKeys]);

  const startKeyNodeDrag = (
    event: ReactPointerEvent<SVGCircleElement>,
    track: AnimationTrack,
    kf: AnimationKeyframe
  ) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const refKey = makeKeyRefKey(track.id, kf.id);
    onSelectTrack(track.id);
    if (!selectedKeyKeys.has(refKey)) {
      onSelectKeys(new Set([refKey]));
    }
    const startX = event.clientX;
    const startY = event.clientY;
    const origTime = kf.time;
    const origVal = kf.value;
    const lockedRange = { minValue: activeRange.minValue, maxValue: activeRange.maxValue };
    setYRangeOverride(lockedRange);
    const dragView: CurveViewportTransform = {
      ...view,
      minValue: lockedRange.minValue,
      maxValue: lockedRange.maxValue,
    };
    const mergeKey = `curve-key:${kf.id}:${Date.now()}`;
    let movedAny = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      const lockAxis = moveEvent.shiftKey;
      const moveX = !lockAxis || Math.abs(dx) >= Math.abs(dy);
      const moveY = !lockAxis || Math.abs(dy) > Math.abs(dx);
      const rawTime = moveX ? origTime + dx / pixelsPerSecond : origTime;
      const nextTime = Math.max(0, Math.min(duration, Math.round(rawTime * fps) / fps));
      const basePy = valueToCurveY(origVal, dragView);
      const nextVal = moveY ? curveYToValue(basePy + dy, dragView) : origVal;

      movedAny = true;
      onMoveKeys(
        [{ trackId: track.id, keyframeId: kf.id, nextTime, nextValue: nextVal }],
        mergeKey,
        false
      );
      onLivePreviewSeek();
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
      if (movedAny) {
        onCommitKeyDrag([{ trackId: track.id, keyframeId: kf.id }], mergeKey);
      }
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
  };

  const startTangentDrag = (
    event: ReactPointerEvent<SVGCircleElement>,
    track: AnimationTrack,
    kf: AnimationKeyframe,
    side: 'in' | 'out'
  ) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const container = containerRef.current;
    if (!container) return;
    const kfIdx = track.keyframes.findIndex((k) => k.id === kf.id);
    const prevKf = kfIdx > 0 ? track.keyframes[kfIdx - 1] : null;
    const nextKf = kfIdx >= 0 && kfIdx < track.keyframes.length - 1 ? track.keyframes[kfIdx + 1] : null;
    const maxInSpan = prevKf ? Math.max(0, kf.time - prevKf.time) : Number.POSITIVE_INFINITY;
    const maxOutSpan = nextKf ? Math.max(0, nextKf.time - kf.time) : Number.POSITIVE_INFINITY;
    const lockedRange = { minValue: activeRange.minValue, maxValue: activeRange.maxValue };
    setYRangeOverride(lockedRange);
    const dragView: CurveViewportTransform = {
      ...view,
      minValue: lockedRange.minValue,
      maxValue: lockedRange.maxValue,
    };
    const mergeKey = `curve-tan:${kf.id}:${side}:${Date.now()}`;

    const handleMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const px = moveEvent.clientX - rect.left;
      const py = moveEvent.clientY - rect.top;
      const handleTime = scrollTime + px / pixelsPerSecond;
      const handleVal = curveYToValue(py, dragView);
      const rawDt = handleTime - kf.time;
      const rawDv = handleVal - kf.value;
      const clampedDt =
        side === 'in'
          ? Math.max(-maxInSpan, Math.min(0, rawDt))
          : Math.min(maxOutSpan, Math.max(0, rawDt));
      const nextMode =
        kf.tangentMode === TANGENT_MODE.BROKEN ? TANGENT_MODE.BROKEN : TANGENT_MODE.ALIGNED;

      if (side === 'in') {
        const patch: {
          inTangent: [number, number];
          outTangent?: [number, number];
          tangentMode: 'aligned' | 'broken';
        } = {
          inTangent: [clampedDt, rawDv],
          tangentMode: nextMode,
        };
        if (nextMode === TANGENT_MODE.ALIGNED) {
          const opp = computeAlignedOppositeTangent(clampedDt, rawDv, kf.outTangent, 1);
          patch.outTangent = [Math.min(maxOutSpan, opp[0]), opp[1]];
        }
        onUpdateTangent(track.id, kf.id, patch, mergeKey);
      } else {
        const patch: {
          inTangent?: [number, number];
          outTangent: [number, number];
          tangentMode: 'aligned' | 'broken';
        } = {
          outTangent: [clampedDt, rawDv],
          tangentMode: nextMode,
        };
        if (nextMode === TANGENT_MODE.ALIGNED) {
          const opp = computeAlignedOppositeTangent(clampedDt, rawDv, kf.inTangent, -1);
          patch.inTangent = [Math.max(-maxInSpan, opp[0]), opp[1]];
        }
        onUpdateTangent(track.id, kf.id, patch, mergeKey);
      }
      onLivePreviewSeek();
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
  };

  const yGridTicks = useMemo(() => {
    const ticks: number[] = [];
    const count = 4;
    const span = activeRange.maxValue - activeRange.minValue;
    for (let i = 0; i <= count; i += 1) {
      ticks.push(activeRange.minValue + (span * i) / count);
    }
    return ticks;
  }, [activeRange]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className={styles.curveToolbar} data-testid="timeline-curve-toolbar">
        <span className={styles.smallLabel}>Easing:</span>
        {PRESET_BUTTONS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={styles.presetChip}
            disabled={selectedRefs.length === 0}
            onClick={() => {
              onApplyEasingPreset(selectedRefs, preset.id);
              onLivePreviewSeek();
            }}
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          className={styles.presetChip}
          onClick={() => setYRangeOverride(null)}
        >
          Fit Y
        </button>
      </div>

      <div
        ref={containerRef}
        style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden' }}
        data-testid="timeline-curve-editor"
        onWheel={onZoomWheel}
        onPointerDown={(event) => {
          if (event.button === 0 && !event.ctrlKey && !event.shiftKey) {
            onSelectKeys(new Set());
            return;
          }
          if (event.button === 1) {
            event.preventDefault();
            const startX = event.clientX;
            const startScroll = scrollTime;
            const handlePan = (moveEvent: PointerEvent) => {
              onPanScrollTime(Math.max(0, startScroll - (moveEvent.clientX - startX) / pixelsPerSecond));
            };
            const cleanup = () => {
              window.removeEventListener('pointermove', handlePan);
              window.removeEventListener('pointerup', cleanup);
              window.removeEventListener('pointercancel', cleanup);
              window.removeEventListener('blur', cleanup);
            };
            window.addEventListener('pointermove', handlePan);
            window.addEventListener('pointerup', cleanup);
            window.addEventListener('pointercancel', cleanup);
            window.addEventListener('blur', cleanup);
          }
        }}
      >
        {visibleTracks.length === 0 ? (
          <div className={styles.emptyState}>
            Add at least 1 keyframe to inspect and edit F-Curves.
          </div>
        ) : (
          <svg className={styles.curveSvg} width={size.width} height={size.height}>
            {yGridTicks.map((val, idx) => {
              const py = valueToCurveY(val, view);
              return (
                <g key={idx}>
                  <line
                    x1={0}
                    y1={py}
                    x2={size.width}
                    y2={py}
                    stroke="var(--ed-border-subtle)"
                    strokeWidth={1}
                  />
                  <text
                    x={4}
                    y={py - 3}
                    fill="var(--ed-text-muted)"
                    fontSize={9}
                    fontFamily="var(--ed-font-mono)"
                  >
                    {val.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {visibleTracks.map((track) => {
              const meta = ANIMATION_PROPERTY_META[track.property];
              const isFocused = !selectedTrackId || selectedTrackId === track.id;
              const pathD = buildTrackCurveSvgPath(track, view);
              return (
                <g key={track.id} opacity={isFocused ? 1 : 0.35}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={meta.channelColor}
                    strokeWidth={isFocused ? 2 : 1.2}
                  />
                  {track.keyframes.map((kf, kfIdx) => {
                    const kx = timeToCurveX(kf.time, view);
                    const ky = valueToCurveY(kf.value, view);
                    const refKey = makeKeyRefKey(track.id, kf.id);
                    const isSelected = selectedKeyKeys.has(refKey);
                    const showTangents =
                      isSelected && kf.interpolation === ANIMATION_INTERPOLATION.BEZIER;
                    const showInHandle = showTangents && kfIdx > 0;
                    const showOutHandle = showTangents && kfIdx < track.keyframes.length - 1;
                    const inX = timeToCurveX(kf.time + kf.inTangent[0], view);
                    const inY = valueToCurveY(kf.value + kf.inTangent[1], view);
                    const outX = timeToCurveX(kf.time + kf.outTangent[0], view);
                    const outY = valueToCurveY(kf.value + kf.outTangent[1], view);

                    return (
                      <g key={kf.id}>
                        {showInHandle ? (
                          <>
                            <line
                              x1={kx}
                              y1={ky}
                              x2={inX}
                              y2={inY}
                              stroke="#cbd5e1"
                              strokeWidth={1}
                              strokeDasharray="2 2"
                            />
                            <circle
                              cx={inX}
                              cy={inY}
                              r={4}
                              fill="#0b0d12"
                              stroke="#f8fafc"
                              strokeWidth={1.5}
                              style={{ cursor: 'grab' }}
                              onPointerDown={(e) => startTangentDrag(e, track, kf, 'in')}
                            />
                          </>
                        ) : null}
                        {showOutHandle ? (
                          <>
                            <line
                              x1={kx}
                              y1={ky}
                              x2={outX}
                              y2={outY}
                              stroke="#cbd5e1"
                              strokeWidth={1}
                              strokeDasharray="2 2"
                            />
                            <circle
                              cx={outX}
                              cy={outY}
                              r={4}
                              fill="#0b0d12"
                              stroke="#f8fafc"
                              strokeWidth={1.5}
                              style={{ cursor: 'grab' }}
                              onPointerDown={(e) => startTangentDrag(e, track, kf, 'out')}
                            />
                          </>
                        ) : null}
                        <circle
                          cx={kx}
                          cy={ky}
                          r={isSelected ? 5 : 4}
                          fill={meta.channelColor}
                          stroke={isSelected ? '#ffffff' : '#0b0d12'}
                          strokeWidth={isSelected ? 2 : 1.2}
                          style={{ cursor: 'move' }}
                          onPointerDown={(e) => startKeyNodeDrag(e, track, kf)}
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
