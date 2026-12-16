import { ICON_SIZE } from '../../iconSizes';
import { RotateCcw } from 'lucide-react';
import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { formatNumericWithCommas } from '../../utils/parseMathExpression';
import { EditorTooltip } from '../overlays/EditorTooltip';
import styles from './LightDiagram.module.css';
import {
  POINT_RADIUS_MIN,
  POINT_RADIUS_SOFT_MAX,
  computePointGlowStrength,
  radiusToDiagramRatio,
  ratioToPointRadius,
} from './lightDiagramMath';
import { isNumberModified } from '../inputs/propertyResetUtils';

export interface PointFalloffDiagramProps {
  colorHex: string;
  radius: number;
  intensity: number;
  defaultRadius: number;
  disabled?: boolean;
  mergeKeyPrefix: string;
  onChangeRadius: (nextRadius: number, mergeKey?: string) => void;
  onResetRadius: () => void;
}

const SVG_SIZE = 88;
const CENTER = SVG_SIZE / 2;
const MIN_VIS_R = 8;
const MAX_VIS_R = 36;

export function PointFalloffDiagram({
  colorHex,
  radius,
  intensity,
  defaultRadius,
  disabled = false,
  mergeKeyPrefix,
  onChangeRadius,
  onResetRadius,
}: PointFalloffDiagramProps) {
  const uid = useId();
  const glowGradId = `point-glow-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const dragMergeKeyRef = useRef<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isModified = isNumberModified(radius, defaultRadius);
  const ratio = radiusToDiagramRatio(radius, POINT_RADIUS_SOFT_MAX);
  const visualRadius = MIN_VIS_R + ratio * (MAX_VIS_R - MIN_VIS_R);
  const glowStrength = computePointGlowStrength(intensity);
  const handleX = CENTER + visualRadius;

  const updateFromPointer = (clientX: number, shiftKey: boolean) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = rect.width > 0 ? SVG_SIZE / rect.width : 1;
    const localX = (clientX - rect.left) * scaleX;
    const dx = Math.max(0, localX - CENTER);
    const nextRatio = (dx - MIN_VIS_R) / (MAX_VIS_R - MIN_VIS_R);
    const nextRadius = ratioToPointRadius(nextRatio, POINT_RADIUS_SOFT_MAX, shiftKey);
    onChangeRadius(nextRadius, dragMergeKeyRef.current ?? `${mergeKeyPrefix}-drag`);
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGGElement>) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = true;
    dragMergeKeyRef.current = `${mergeKeyPrefix}-${Date.now()}`;
    setIsDragging(true);
    updateFromPointer(event.clientX, event.shiftKey);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGGElement>) => {
    if (!draggingRef.current) return;
    updateFromPointer(event.clientX, event.shiftKey);
  };

  const handlePointerEnd = (event: ReactPointerEvent<SVGGElement>) => {
    if (!draggingRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    draggingRef.current = false;
    dragMergeKeyRef.current = null;
    setIsDragging(false);
  };

  return (
    <div className={styles.card} data-testid="point-falloff-diagram">
      <div className={styles.header}>
        <span className={isModified ? `${styles.title} ${styles.titleModified}` : styles.title}>
          Radial Falloff
        </span>
        {isModified ? (
          <EditorTooltip content={`Reset Radius (${defaultRadius.toFixed(1)} m)`}>
            <button
              type="button"
              className={styles.resetBtn}
              data-testid="point-falloff-reset-btn"
              disabled={disabled}
              aria-label="Reset Point Radius"
              onClick={onResetRadius}
            >
              <RotateCcw size={ICON_SIZE.XS} />
            </button>
          </EditorTooltip>
        ) : null}
      </div>

      <div className={styles.body}>
        <div
          className={
            disabled ? `${styles.svgFrame} ${styles.svgFrameDisabled}` : styles.svgFrame
          }
        >
          <svg
            ref={svgRef}
            className={styles.svg}
            width={SVG_SIZE}
            height={SVG_SIZE}
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
          >
            <defs>
              <radialGradient id={glowGradId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={colorHex} stopOpacity={(0.85 * glowStrength).toFixed(2)} />
                <stop offset="45%" stopColor={colorHex} stopOpacity={(0.34 * glowStrength).toFixed(2)} />
                <stop offset="100%" stopColor={colorHex} stopOpacity="0.02" />
              </radialGradient>
            </defs>

            {/* Outer soft-max reference ring & crosshairs */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={MAX_VIS_R}
              fill="none"
              stroke="var(--ed-border-subtle)"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <line
              x1={CENTER}
              y1={CENTER}
              x2={handleX}
              y2={CENTER}
              stroke={colorHex}
              strokeOpacity="0.55"
              strokeWidth="1"
              strokeDasharray="2 2"
            />

            {/* Radial glow fill */}
            <circle cx={CENTER} cy={CENTER} r={visualRadius} fill={`url(#${glowGradId})`} />

            {/* Active radius boundary ring */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={visualRadius}
              fill="none"
              stroke={colorHex}
              strokeOpacity="0.72"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />

            {/* Light core dot */}
            <circle cx={CENTER} cy={CENTER} r="3.5" fill={colorHex} />

            {/* Draggable Radius Handle */}
            <g
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label="Point Light Radius Handle"
              aria-valuemin={POINT_RADIUS_MIN}
              aria-valuemax={POINT_RADIUS_SOFT_MAX}
              aria-valuenow={Math.round(radius * 10) / 10}
              data-testid="point-radius-handle"
              className={
                isDragging
                  ? `${styles.handleGroup} ${styles.handleGroupDragging}`
                  : styles.handleGroup
              }
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
            >
              <circle cx={handleX} cy={CENTER} r="9" fill="transparent" />
              <circle
                cx={handleX}
                cy={CENTER}
                r="4"
                fill="var(--ed-bg-0)"
                stroke={colorHex}
                strokeWidth="1.6"
              />
            </g>
          </svg>
        </div>

        <div className={styles.metrics}>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Radius</span>
            <span className={styles.metricValue} data-testid="point-metric-radius">
              {radius.toFixed(1)} m
            </span>
          </div>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Lumen</span>
            <span className={styles.metricValue} data-testid="point-metric-lumen">
              {formatNumericWithCommas(Math.round(intensity), 0)} lm
            </span>
          </div>
          <span className={styles.hint}>Drag ring · Shift: 0.5 m</span>
        </div>
      </div>
    </div>
  );
}
