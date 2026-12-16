import { ICON_SIZE } from '../../iconSizes';
import { RotateCcw } from 'lucide-react';
import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { EditorTooltip } from '../overlays/EditorTooltip';
import styles from './LightDiagram.module.css';
import {
  SPOT_INNER_MAX_DEG,
  SPOT_INNER_MIN_DEG,
  SPOT_OUTER_MAX_DEG,
  SPOT_OUTER_MIN_DEG,
  clampSpotAngles,
  computeSpotConeMetrics,
  pointerToSpotAngleDeg,
  spotAngleToSectorPoint,
} from './lightDiagramMath';
import { isNumberModified } from '../inputs/propertyResetUtils';

export interface SpotConeDiagramProps {
  colorHex: string;
  radius: number;
  innerCutoff: number;
  outerCutoff: number;
  defaultInnerCutoff: number;
  defaultOuterCutoff: number;
  disabled?: boolean;
  mergeKeyPrefix: string;
  onChangeCutoffs: (
    patch: { innerCutoff: number; outerCutoff: number },
    mergeKey?: string
  ) => void;
  onResetCutoffs: () => void;
}

const SVG_W = 136;
const SVG_H = 88;
const ORIGIN_X = SVG_W / 2;
const ORIGIN_Y = 12;
const OUTER_R = 64;
const INNER_HANDLE_R = 46;

function buildSectorPath(radiusPx: number, angleDeg: number): string {
  const left = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, radiusPx, angleDeg, -1);
  const right = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, radiusPx, angleDeg, 1);
  return `M ${ORIGIN_X} ${ORIGIN_Y} L ${left.x.toFixed(2)} ${left.y.toFixed(2)} A ${radiusPx} ${radiusPx} 0 0 0 ${right.x.toFixed(2)} ${right.y.toFixed(2)} Z`;
}

function buildArcPath(radiusPx: number, angleDeg: number): string {
  const left = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, radiusPx, angleDeg, -1);
  const right = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, radiusPx, angleDeg, 1);
  return `M ${left.x.toFixed(2)} ${left.y.toFixed(2)} A ${radiusPx} ${radiusPx} 0 0 0 ${right.x.toFixed(2)} ${right.y.toFixed(2)}`;
}

const GUIDE_ARC_PATH = buildArcPath(OUTER_R, 88);

export function SpotConeDiagram({
  colorHex,
  radius,
  innerCutoff,
  outerCutoff,
  defaultInnerCutoff,
  defaultOuterCutoff,
  disabled = false,
  mergeKeyPrefix,
  onChangeCutoffs,
  onResetCutoffs,
}: SpotConeDiagramProps) {
  const uid = useId();
  const outerGradId = `spot-outer-${uid}`;
  const innerGradId = `spot-inner-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragHandleRef = useRef<'inner' | 'outer' | null>(null);
  const dragMergeKeyRef = useRef<string | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<'inner' | 'outer' | null>(null);

  const safeInner = Math.max(SPOT_INNER_MIN_DEG, Math.min(SPOT_INNER_MAX_DEG, innerCutoff));
  const safeOuter = Math.max(
    safeInner,
    Math.max(SPOT_OUTER_MIN_DEG, Math.min(SPOT_OUTER_MAX_DEG, outerCutoff))
  );

  const isModified =
    isNumberModified(innerCutoff, defaultInnerCutoff) ||
    isNumberModified(outerCutoff, defaultOuterCutoff);
  const metrics = computeSpotConeMetrics(radius, safeInner, safeOuter);

  const outerPath = buildSectorPath(OUTER_R, safeOuter);
  const innerPath = buildSectorPath(OUTER_R, safeInner);
  const outerHandlePt = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, OUTER_R, safeOuter, 1);
  const innerHandlePt = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, INNER_HANDLE_R, safeInner, 1);
  const outerLeftPt = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, OUTER_R, safeOuter, -1);
  const innerLeftPt = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, OUTER_R, safeInner, -1);
  const innerRightPt = spotAngleToSectorPoint(ORIGIN_X, ORIGIN_Y, OUTER_R, safeInner, 1);

  const updateFromPointer = (
    handle: 'inner' | 'outer',
    clientX: number,
    clientY: number,
    shiftKey: boolean
  ) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = rect.width > 0 ? SVG_W / rect.width : 1;
    const scaleY = rect.height > 0 ? SVG_H / rect.height : 1;
    const localX = (clientX - rect.left) * scaleX;
    const localY = (clientY - rect.top) * scaleY;
    const deg = pointerToSpotAngleDeg(localX - ORIGIN_X, localY - ORIGIN_Y, shiftKey);
    const next =
      handle === 'inner'
        ? clampSpotAngles(deg, safeOuter, 'inner')
        : clampSpotAngles(safeInner, deg, 'outer');
    onChangeCutoffs(next, dragMergeKeyRef.current ?? `${mergeKeyPrefix}-drag`);
  };

  const startDrag = (
    handle: 'inner' | 'outer',
    event: ReactPointerEvent<SVGGElement>
  ) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragHandleRef.current = handle;
    dragMergeKeyRef.current = `${mergeKeyPrefix}-${handle}-${Date.now()}`;
    setDraggingHandle(handle);
    updateFromPointer(handle, event.clientX, event.clientY, event.shiftKey);
  };

  const moveDrag = (event: ReactPointerEvent<SVGGElement>) => {
    const handle = dragHandleRef.current;
    if (!handle) return;
    updateFromPointer(handle, event.clientX, event.clientY, event.shiftKey);
  };

  const endDrag = (event: ReactPointerEvent<SVGGElement>) => {
    if (!dragHandleRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragHandleRef.current = null;
    dragMergeKeyRef.current = null;
    setDraggingHandle(null);
  };

  return (
    <div className={styles.card} data-testid="spot-cone-diagram">
      <div className={styles.header}>
        <span className={isModified ? `${styles.title} ${styles.titleModified}` : styles.title}>
          Beam Cone &amp; Falloff
        </span>
        {isModified ? (
          <EditorTooltip content={`Reset Cutoffs (${defaultInnerCutoff}° / ${defaultOuterCutoff}°)`}>
            <button
              type="button"
              className={styles.resetBtn}
              data-testid="spot-cone-reset-btn"
              disabled={disabled}
              aria-label="Reset Spot Cutoffs"
              onClick={onResetCutoffs}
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
            width={SVG_W}
            height={SVG_H}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          >
            <defs>
              <radialGradient
                id={outerGradId}
                cx={ORIGIN_X}
                cy={ORIGIN_Y}
                r={OUTER_R}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor={colorHex} stopOpacity="0.42" />
                <stop offset="70%" stopColor={colorHex} stopOpacity="0.18" />
                <stop offset="100%" stopColor={colorHex} stopOpacity="0.03" />
              </radialGradient>
              <radialGradient
                id={innerGradId}
                cx={ORIGIN_X}
                cy={ORIGIN_Y}
                r={OUTER_R}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor={colorHex} stopOpacity="0.72" />
                <stop offset="65%" stopColor={colorHex} stopOpacity="0.32" />
                <stop offset="100%" stopColor={colorHex} stopOpacity="0.08" />
              </radialGradient>
            </defs>

            {/* Reference angular arc & center axis */}
            <path
              d={GUIDE_ARC_PATH}
              fill="none"
              stroke="var(--ed-border-subtle)"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <line
              x1={ORIGIN_X}
              y1={ORIGIN_Y}
              x2={ORIGIN_X}
              y2={ORIGIN_Y + OUTER_R}
              stroke="var(--ed-border-subtle)"
              strokeWidth="1"
              strokeDasharray="2 2"
            />

            {/* Outer & Inner Cone fills */}
            <path d={outerPath} fill={`url(#${outerGradId})`} />
            <path d={innerPath} fill={`url(#${innerGradId})`} />

            {/* Outer & Inner Cone boundary rays */}
            <line
              x1={ORIGIN_X}
              y1={ORIGIN_Y}
              x2={outerLeftPt.x}
              y2={outerLeftPt.y}
              stroke={colorHex}
              strokeOpacity="0.48"
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            <line
              x1={ORIGIN_X}
              y1={ORIGIN_Y}
              x2={outerHandlePt.x}
              y2={outerHandlePt.y}
              stroke={colorHex}
              strokeOpacity="0.7"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
            <line
              x1={ORIGIN_X}
              y1={ORIGIN_Y}
              x2={innerLeftPt.x}
              y2={innerLeftPt.y}
              stroke={colorHex}
              strokeOpacity="0.72"
              strokeWidth="1"
            />
            <line
              x1={ORIGIN_X}
              y1={ORIGIN_Y}
              x2={innerRightPt.x}
              y2={innerRightPt.y}
              stroke={colorHex}
              strokeOpacity="0.95"
              strokeWidth="1.2"
            />

            {/* Light Source Origin Dot */}
            <circle cx={ORIGIN_X} cy={ORIGIN_Y} r="3.5" fill={colorHex} />
            <circle
              cx={ORIGIN_X}
              cy={ORIGIN_Y}
              r="5.5"
              fill="none"
              stroke={colorHex}
              strokeOpacity="0.4"
              strokeWidth="1"
            />

            {/* Outer Cutoff Handle (R = 100%, never collides with Inner) */}
            <g
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label="Spot Outer Cutoff Handle"
              aria-valuemin={SPOT_OUTER_MIN_DEG}
              aria-valuemax={SPOT_OUTER_MAX_DEG}
              aria-valuenow={Math.round(safeOuter)}
              data-testid="spot-outer-handle"
              className={
                draggingHandle === 'outer'
                  ? `${styles.handleGroup} ${styles.handleGroupDragging}`
                  : styles.handleGroup
              }
              onPointerDown={(e) => startDrag('outer', e)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <circle cx={outerHandlePt.x} cy={outerHandlePt.y} r="9" fill="transparent" />
              <circle
                cx={outerHandlePt.x}
                cy={outerHandlePt.y}
                r="4"
                fill="var(--ed-bg-0)"
                stroke={colorHex}
                strokeWidth="1.6"
              />
            </g>

            {/* Inner Cutoff Handle (R = 72%, physically separated from Outer) */}
            <g
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label="Spot Inner Cutoff Handle"
              aria-valuemin={SPOT_INNER_MIN_DEG}
              aria-valuemax={SPOT_INNER_MAX_DEG}
              aria-valuenow={Math.round(safeInner)}
              data-testid="spot-inner-handle"
              className={
                draggingHandle === 'inner'
                  ? `${styles.handleGroup} ${styles.handleGroupDragging}`
                  : styles.handleGroup
              }
              onPointerDown={(e) => startDrag('inner', e)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <circle cx={innerHandlePt.x} cy={innerHandlePt.y} r="9" fill="transparent" />
              <circle
                cx={innerHandlePt.x}
                cy={innerHandlePt.y}
                r="3.8"
                fill={colorHex}
                stroke="var(--ed-bg-0)"
                strokeWidth="1.2"
              />
            </g>
          </svg>
        </div>

        <div className={styles.metrics}>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Inner</span>
            <span className={styles.metricValue} data-testid="spot-metric-inner">
              {Math.round(safeInner)}°
            </span>
          </div>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Outer</span>
            <span className={styles.metricValue} data-testid="spot-metric-outer">
              {Math.round(safeOuter)}°
            </span>
          </div>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Soft</span>
            <span className={styles.metricValue} data-testid="spot-metric-soft">
              {metrics.softnessPct}%
            </span>
          </div>
          <div className={styles.metricRow}>
            <span className={styles.metricLabel}>Span</span>
            <span className={styles.metricValue} data-testid="spot-metric-span">
              {metrics.spanLabel}
            </span>
          </div>
          <span className={styles.hint}>Drag handles · Shift: 5°</span>
        </div>
      </div>
    </div>
  );
}
