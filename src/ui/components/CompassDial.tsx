import { useRef, useState } from 'react';
import styles from './CompassDial.module.css';
import {
  compassAngleToUnitXY,
  getCompassDirectionLabel,
  normalizeAngle360,
  pointerToCompassAngle,
} from './CompassDialMath';

export interface CompassDialProps {
  angle: number;
  disabled?: boolean;
  ariaLabel: string;
  mergeKeyPrefix: string;
  onChange: (nextAngle: number, mergeKey?: string) => void;
}

const DIAL_SIZE = 76;
const CENTER = DIAL_SIZE / 2;
const RADIUS = 32;
const TICK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export function CompassDial({
  angle,
  disabled = false,
  ariaLabel,
  mergeKeyPrefix,
  onChange,
}: CompassDialProps) {
  const dialRef = useRef<HTMLDivElement | null>(null);
  const dragMergeKeyRef = useRef<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const normalized = Math.round(normalizeAngle360(angle));
  const dirLabel = getCompassDirectionLabel(normalized);
  const unit = compassAngleToUnitXY(normalized);
  const tipX = CENTER + unit.x * (RADIUS - 8);
  const tipY = CENTER + unit.y * (RADIUS - 8);

  const updateFromPointer = (clientX: number, clientY: number, shiftKey: boolean) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const nextAngle = pointerToCompassAngle(clientX - cx, clientY - cy, shiftKey ? 15 : 0);
    onChange(nextAngle, dragMergeKeyRef.current ?? `${mergeKeyPrefix}-drag`);
  };

  return (
    <div className={styles.wrap}>
      <div
        ref={dialRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={normalized}
        aria-valuetext={`${normalized}° (${dirLabel})`}
        title="Drag to rotate (Shift: 15° snap)"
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
          const step = event.shiftKey ? 15 : 5;
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            event.preventDefault();
            onChange(normalizeAngle360(normalized + step), `${mergeKeyPrefix}-key`);
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            event.preventDefault();
            onChange(normalizeAngle360(normalized - step), `${mergeKeyPrefix}-key`);
          }
        }}
      >
        <svg viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`} className={styles.svg} aria-hidden="true">
          <circle cx={CENTER} cy={CENTER} r={RADIUS} className={styles.ring} />
          {TICK_ANGLES.map((deg) => {
            const isMajor = deg % 90 === 0;
            const u = compassAngleToUnitXY(deg);
            const rOuter = RADIUS;
            const rInner = isMajor ? RADIUS - 5 : RADIUS - 3;
            return (
              <line
                key={deg}
                x1={CENTER + u.x * rInner}
                y1={CENTER + u.y * rInner}
                x2={CENTER + u.x * rOuter}
                y2={CENTER + u.y * rOuter}
                className={isMajor ? styles.tickMajor : styles.tick}
              />
            );
          })}
          <text x={CENTER} y={13} className={styles.cardinal}>
            N
          </text>
          <text x={DIAL_SIZE - 12} y={CENTER} className={styles.cardinal}>
            E
          </text>
          <text x={CENTER} y={DIAL_SIZE - 12} className={styles.cardinal}>
            S
          </text>
          <text x={12} y={CENTER} className={styles.cardinal}>
            W
          </text>
          <line x1={CENTER} y1={CENTER} x2={tipX} y2={tipY} className={styles.needleLine} />
          <circle cx={tipX} cy={tipY} r={3} className={styles.needleHead} />
          <circle cx={CENTER} cy={CENTER} r={2} className={styles.centerDot} />
        </svg>
      </div>

      <div className={styles.readout}>
        <span className={styles.angleText}>{normalized}°</span>
        <span className={styles.dirText}>{dirLabel}</span>
        <span className={styles.hintText}>Shift: 15°</span>
      </div>
    </div>
  );
}
