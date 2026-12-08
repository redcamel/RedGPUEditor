import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatNumericWithCommas, parseMathExpression } from '../utils/parseMathExpression';
import { EditorTooltip } from './EditorTooltip';
import styles from './NumberScrubber.module.css';

export interface NumberScrubberProps {
  label: string;
  icon?: ReactNode;
  unit?: string;
  value: number;
  mixed?: boolean;
  step?: number;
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
  accentColor,
  disabled = false,
  onChange,
}: NumberScrubberProps) {
  const [text, setText] = useState(() => (mixed ? '—' : formatNumber(value)));
  const [isEditing, setIsEditing] = useState(false);
  const skipNextBlurCommitRef = useRef(false);
  const dragSessionRef = useRef<{
    startX: number;
    startValue: number;
    mergeKey: string;
  } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setText(mixed ? '—' : formatNumber(value));
    }
  }, [value, mixed, isEditing]);

  const commitText = () => {
    const parsed = parseMathExpression(text);
    if (parsed !== null) {
      const rounded = Math.round(parsed * 1000) / 1000;
      setText(formatNumber(rounded));
      if (mixed || rounded !== value) {
        onChange(rounded);
      }
    } else {
      setText(mixed ? '—' : formatNumber(value));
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
    const multiplier = event.shiftKey ? 0.1 : 1;
    const delta = (event.clientX - session.startX) * step * multiplier;
    const nextValue = Math.round((session.startValue + delta) * 1000) / 1000;
    setText(formatNumber(nextValue));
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
            setText(formatRawNumber(value));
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
            setText(mixed ? '—' : formatNumber(value));
            event.currentTarget.blur();
          }
        }}
      />
      {unit ? <span className={styles.unit}>{unit}</span> : null}
    </div>
  );
}
