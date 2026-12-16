import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatNumericWithCommas, parseMathExpression } from '../../utils/parseMathExpression';
import { EditorTooltip } from '../overlays/EditorTooltip';
import styles from './NumberScrubber.module.css';

export interface NumberScrubberProps {
  label: string;
  icon?: ReactNode;
  unit?: string;
  value: number;
  mixed?: boolean;
  step?: number;
  min?: number;
  max?: number;
  integer?: boolean;
  accentColor?: string;
  disabled?: boolean;
  onChange: (nextValue: number, mergeKey?: string) => void;
}

function formatNumber(value: number): string {
  return formatNumericWithCommas(value, 3);
}

function formatRawNumber(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isFinite(rounded) ? String(rounded) : '0';
}

export function NumberScrubber({
  label,
  icon,
  unit,
  value,
  mixed = false,
  step = 0.1,
  min,
  max,
  integer = false,
  accentColor,
  disabled = false,
  onChange,
}: NumberScrubberProps) {
  const clampAndRound = (raw: number): number => {
    let next = integer ? Math.round(raw) : Math.round(raw * 1000) / 1000;
    if (min !== undefined && next < min) next = min;
    if (max !== undefined && next > max) next = max;
    return integer ? Math.round(next) : next;
  };
  const formatDisplay = (v: number): string =>
    integer ? formatNumericWithCommas(Math.round(v), 0) : formatNumber(v);
  const [text, setText] = useState(() => (mixed ? '—' : formatDisplay(value)));
  const [isEditing, setIsEditing] = useState(false);
  const skipNextBlurCommitRef = useRef(false);
  const dragSessionRef = useRef<{
    startX: number;
    startValue: number;
    mergeKey: string;
  } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setText(mixed ? '—' : formatDisplay(value));
    }
  }, [value, mixed, isEditing, integer]);

  const commitText = () => {
    const parsed = parseMathExpression(text);
    if (parsed !== null) {
      const rounded = clampAndRound(parsed);
      setText(formatDisplay(rounded));
      if (mixed || rounded !== value) {
        onChange(rounded);
      }
    } else {
      setText(mixed ? '—' : formatDisplay(value));
    }
  };

  const handleBadgePointerDown = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (disabled) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragSessionRef.current = {
      startX: event.clientX,
      startValue: value,
      mergeKey: `scrub-${label}-${Date.now()}`,
    };
  };

  const handleBadgePointerMove = (event: React.PointerEvent<HTMLSpanElement>) => {
    const session = dragSessionRef.current;
    if (!session) return;
    const dx = event.clientX - session.startX;
    const multiplier = integer ? (event.shiftKey ? 0.25 : 0.5) : event.shiftKey ? 0.1 : 1;
    const delta = dx * step * multiplier;
    const nextValue = clampAndRound(session.startValue + delta);
    setText(formatDisplay(nextValue));
    onChange(nextValue, session.mergeKey);
  };

  const handleBadgePointerUp = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (!dragSessionRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragSessionRef.current = null;
  };

  return (
    <div className={disabled ? `${styles.scrubber} ${styles.scrubberDisabled}` : styles.scrubber}>
      <EditorTooltip content={`Drag to scrub ${label} (Shift for fine control)`}>
        <span
          className={
            accentColor ? styles.axisBadge : `${styles.axisBadge} ${styles.axisBadgeNeutral}`
          }
          style={accentColor ? { backgroundColor: accentColor } : undefined}
          onPointerDown={handleBadgePointerDown}
          onPointerMove={handleBadgePointerMove}
          onPointerUp={handleBadgePointerUp}
          onPointerCancel={handleBadgePointerUp}
        >
          {icon ?? label}
        </span>
      </EditorTooltip>
      <input
        type="text"
        className={styles.input}
        disabled={disabled}
        value={text}
        onFocus={(event) => {
          setIsEditing(true);
          if (mixed) {
            setText('');
          } else {
            setText(integer ? String(Math.round(value)) : formatRawNumber(value));
            const target = event.currentTarget;
            requestAnimationFrame(() => target.select());
          }
        }}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          setIsEditing(false);
          if (skipNextBlurCommitRef.current) {
            skipNextBlurCommitRef.current = false;
            return;
          }
          commitText();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            skipNextBlurCommitRef.current = true;
            setText(mixed ? '—' : formatDisplay(value));
            event.currentTarget.blur();
          }
        }}
      />
      {unit ? <span className={styles.unit}>{unit}</span> : null}
    </div>
  );
}
