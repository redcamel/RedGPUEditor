import { useRef, useState } from 'react';
import styles from './ElevationDial.module.css';
import { EditorTooltip } from '../overlays/EditorTooltip';
import {
  ELEVATION_MAX_DEG,
  ELEVATION_MIN_DEG,
  ELEVATION_PHASE,
  clampElevationDeg,
  elevationToUnitXY,
  getElevationPhase,
  getElevationPhaseLabel,
  pointerToElevationDeg,
  type ElevationPhase,
} from './ElevationDialMath';

export interface ElevationDialProps {
  elevation: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  ariaLabel: string;
  mergeKeyPrefix: string;
  onChange: (nextElevation: number, mergeKey?: string) => void;
}

const DIAL_SIZE = 76;
const PIVOT_X = 20;
const PIVOT_Y = 52;
const ARC_RADIUS = 37;

function getPhaseClass(phase: ElevationPhase): string {
  if (phase === ELEVATION_PHASE.NIGHT) return styles.phaseNight;
  if (phase === ELEVATION_PHASE.GOLDEN) return styles.phaseGolden;
  if (phase === ELEVATION_PHASE.NOON) return styles.phaseNoon;
  return styles.phaseDay;
}

function buildArcPath(startDeg: number, endDeg: number): string {
  const start = elevationToUnitXY(startDeg);
  const end = elevationToUnitXY(endDeg);
  const sx = PIVOT_X + start.x * ARC_RADIUS;
  const sy = PIVOT_Y + start.y * ARC_RADIUS;
  const ex = PIVOT_X + end.x * ARC_RADIUS;
  const ey = PIVOT_Y + end.y * ARC_RADIUS;
  // Counter-clockwise (sweep=0) goes from lower angle up toward zenith in SVG Y-down space
  return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 0 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
}

const SKY_ARC_PATH = buildArcPath(0, 90);
const NIGHT_ARC_PATH = buildArcPath(ELEVATION_MIN_DEG, 0);
const TICK_45_UNIT = elevationToUnitXY(45);

export function ElevationDial({
  elevation,
  min = ELEVATION_MIN_DEG,
  max = ELEVATION_MAX_DEG,
  disabled = false,
  ariaLabel,
  mergeKeyPrefix,
  onChange,
}: ElevationDialProps) {
  const dialRef = useRef<HTMLDivElement | null>(null);
  const dragMergeKeyRef = useRef<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const clamped = clampElevationDeg(elevation, min, max);
  const displayDeg = Math.round(clamped * 10) / 10;
  const phase = getElevationPhase(clamped);
  const phaseLabel = getElevationPhaseLabel(clamped);
  const phaseClass = getPhaseClass(phase);

  const unit = elevationToUnitXY(clamped);
  const sunX = PIVOT_X + unit.x * ARC_RADIUS;
  const sunY = PIVOT_Y + unit.y * ARC_RADIUS;

  const updateFromPointer = (clientX: number, clientY: number, shiftKey: boolean) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const scaleX = rect.width > 0 ? DIAL_SIZE / rect.width : 1;
    const scaleY = rect.height > 0 ? DIAL_SIZE / rect.height : 1;
    const localX = (clientX - rect.left) * scaleX;
    const localY = (clientY - rect.top) * scaleY;
    const nextDeg = pointerToElevationDeg(
      localX - PIVOT_X,
      localY - PIVOT_Y,
      shiftKey ? 5 : 0,
      min,
      max
    );
    onChange(nextDeg, dragMergeKeyRef.current ?? `${mergeKeyPrefix}-drag`);
  };

  return (
    <div className={styles.wrap}>
      <EditorTooltip content="Drag to adjust sun elevation (Shift: 5° snap)" disabled={isDragging}>
        <div
          ref={dialRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={ariaLabel}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={displayDeg}
          aria-valuetext={`${displayDeg}° (${phaseLabel})`}
          className={[
          styles.dial,
          isDragging ? styles.dialDragging : '',
          disabled ? styles.dialDisabled : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          dragMergeKeyRef.current = `${mergeKeyPrefix}-${Date.now()}`;
          setIsDragging(true);
          updateFromPointer(event.clientX, event.clientY, event.shiftKey);
        }}
        onPointerMove={(event) => {
          if (!isDragging || disabled) return;
          updateFromPointer(event.clientX, event.clientY, event.shiftKey);
        }}
        onPointerUp={(event) => {
          if (!isDragging) return;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
          dragMergeKeyRef.current = null;
          setIsDragging(false);
        }}
        onPointerCancel={() => {
          dragMergeKeyRef.current = null;
          setIsDragging(false);
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          const step = event.shiftKey ? 5 : 1;
          if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
            event.preventDefault();
            onChange(clampElevationDeg(clamped + step, min, max), `${mergeKeyPrefix}-key`);
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
            event.preventDefault();
            onChange(clampElevationDeg(clamped - step, min, max), `${mergeKeyPrefix}-key`);
          }
        }}
      >
        <svg viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`} className={styles.svg} aria-hidden="true">
          {/* Subtle below-horizon ground band */}
          <rect
            x={0}
            y={PIVOT_Y}
            width={DIAL_SIZE}
            height={DIAL_SIZE - PIVOT_Y}
            className={styles.groundFill}
          />
          {/* Horizon line (0°) */}
          <line x1={0} y1={PIVOT_Y} x2={DIAL_SIZE} y2={PIVOT_Y} className={styles.horizonLine} />

          {/* Sky arc (0° -> 90°) and Night sub-horizon arc (-15° -> 0°) */}
          <path d={SKY_ARC_PATH} className={styles.arcTrack} />
          <path d={NIGHT_ARC_PATH} className={styles.arcSubHorizon} />

          {/* 45° midpoint tick */}
          <line
            x1={PIVOT_X + TICK_45_UNIT.x * (ARC_RADIUS - 3)}
            y1={PIVOT_Y + TICK_45_UNIT.y * (ARC_RADIUS - 3)}
            x2={PIVOT_X + TICK_45_UNIT.x * (ARC_RADIUS + 2)}
            y2={PIVOT_Y + TICK_45_UNIT.y * (ARC_RADIUS + 2)}
            className={styles.tick}
          />

          {/* Reference labels */}
          <text x={PIVOT_X + 12} y={PIVOT_Y - ARC_RADIUS - 3} className={styles.degLabel}>
            90°
          </text>
          <text x={PIVOT_X + ARC_RADIUS + 7} y={PIVOT_Y - 5} className={styles.degLabel}>
            0°
          </text>

          {/* Sun ray + glowing sun head */}
          <line
            x1={PIVOT_X}
            y1={PIVOT_Y}
            x2={sunX}
            y2={sunY}
            className={`${styles.rayLine} ${phaseClass}`}
          />
          <circle cx={sunX} cy={sunY} r={5.5} className={`${styles.sunGlow} ${phaseClass}`} />
          <circle cx={sunX} cy={sunY} r={3} className={phaseClass} />
          <circle cx={PIVOT_X} cy={PIVOT_Y} r={2} className={styles.pivotDot} />
        </svg>
      </div>
      </EditorTooltip>

      <div className={styles.readout}>
        <span className={styles.angleText}>{displayDeg.toFixed(1)}°</span>
        <span className={`${styles.phaseText} ${phaseClass}`}>{phaseLabel}</span>
        <span className={styles.hintText}>Shift: 5°</span>
      </div>
    </div>
  );
}
