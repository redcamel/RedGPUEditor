import { Slider } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import { formatNumericWithCommas, parseMathExpression } from '../../utils/parseMathExpression';
import styles from './SliderInput.module.css';

export interface SliderInputProps {
  value: number;
  mixed?: boolean;
  min: number;
  max: number;
  hardMin?: number;
  hardMax?: number;
  step?: number;
  precision?: number;
  unit?: string;
  disabled?: boolean;
  commitOnRelease?: boolean;
  mergeKeyPrefix: string;
  ariaLabel?: string;
  onChange: (nextValue: number, mergeKey?: string) => void;
}

function roundToPrecision(value: number, precision: number): number {
  const factor = Math.pow(10, precision);
  const rounded = Math.round(value * factor) / factor;
  return Number.isFinite(rounded) ? rounded : 0;
}

export function resolveHardBounds(
  min: number,
  max: number,
  hardMin?: number,
  hardMax?: number
): { min: number; max: number } {
  return {
    min: hardMin !== undefined && Number.isFinite(hardMin) ? Math.min(hardMin, min) : min,
    max: hardMax !== undefined && Number.isFinite(hardMax) ? Math.max(hardMax, max) : max,
  };
}

export function clampSliderInputValue(
  raw: number,
  min: number,
  max: number,
  precision: number
): number {
  const clamped = Math.max(min, Math.min(max, Number.isFinite(raw) ? raw : min));
  return roundToPrecision(clamped, precision);
}

export function SliderInput({
  value,
  mixed = false,
  min,
  max,
  hardMin,
  hardMax,
  step = 0.01,
  precision = 2,
  unit,
  disabled = false,
  commitOnRelease = false,
  mergeKeyPrefix,
  ariaLabel,
  onChange,
}: SliderInputProps) {
  const [text, setText] = useState(() =>
    mixed ? '—' : formatNumericWithCommas(value, precision)
  );
  const [isEditing, setIsEditing] = useState(false);
  const [draftSliderValue, setDraftSliderValue] = useState<number | null>(null);
  const skipBlurRef = useRef(false);
  const dragMergeKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isEditing && draftSliderValue === null) {
      setText(mixed ? '—' : formatNumericWithCommas(value, precision));
    }
  }, [value, mixed, precision, isEditing, draftSliderValue]);

  const effectiveHardMin =
    hardMin !== undefined && Number.isFinite(hardMin) ? Math.min(hardMin, min) : min;
  const effectiveHardMax =
    hardMax !== undefined && Number.isFinite(hardMax) ? Math.max(hardMax, max) : max;

  const clampSlider = (raw: number): number => {
    return clampSliderInputValue(raw, min, max, precision);
  };

  const commitText = () => {
    const parsed = parseMathExpression(text);
    if (parsed !== null) {
      const rounded = clampSliderInputValue(parsed, effectiveHardMin, effectiveHardMax, precision);
      setText(formatNumericWithCommas(rounded, precision));
      if (mixed || rounded !== value) {
        onChange(rounded);
      }
    } else {
      setText(mixed ? '—' : formatNumericWithCommas(value, precision));
    }
  };

  const displayedValue = draftSliderValue ?? value;
  const sliderValue = Math.max(
    min,
    Math.min(max, Number.isFinite(displayedValue) ? displayedValue : min)
  );

  return (
    <div className={disabled ? `${styles.wrap} ${styles.wrapDisabled}` : styles.wrap}>
      <Slider.Root
        className={styles.sliderRoot}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={[sliderValue]}
        onPointerDown={() => {
          dragMergeKeyRef.current = `${mergeKeyPrefix}-${Date.now()}`;
        }}
        onValueChange={(values) => {
          const raw = values[0];
          if (raw === undefined) return;
          const next = clampSlider(raw);
          if (commitOnRelease) {
            setDraftSliderValue(next);
            setText(formatNumericWithCommas(next, precision));
            return;
          }
          const key = dragMergeKeyRef.current ?? `${mergeKeyPrefix}-key`;
          onChange(next, key);
        }}
        onValueCommit={(values) => {
          if (commitOnRelease) {
            const raw = values[0];
            setDraftSliderValue(null);
            if (raw !== undefined) {
              const next = clampSlider(raw);
              if (mixed || next !== value) {
                onChange(next);
              }
            }
          }
          dragMergeKeyRef.current = null;
        }}
      >
        <Slider.Track className={styles.sliderTrack}>
          <Slider.Range className={styles.sliderRange} />
        </Slider.Track>
        <Slider.Thumb className={styles.sliderThumb} aria-label={ariaLabel} />
      </Slider.Root>
      <div className={styles.numberWrap}>
        <input
          type="text"
          className={styles.numberInput}
          style={{ width: `${Math.max(4, text.length + 0.5)}ch` }}
          disabled={disabled}
          value={text}
          aria-label={ariaLabel ? `${ariaLabel} numeric` : undefined}
          onFocus={(event) => {
            setIsEditing(true);
            if (mixed) {
              setText('');
            } else {
              const raw = String(roundToPrecision(value, precision));
              setText(raw);
              const target = event.currentTarget;
              requestAnimationFrame(() => target.select());
            }
          }}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            setIsEditing(false);
            if (skipBlurRef.current) {
              skipBlurRef.current = false;
              return;
            }
            commitText();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.currentTarget.blur();
            } else if (event.key === 'Escape') {
              skipBlurRef.current = true;
              setText(mixed ? '—' : formatNumericWithCommas(value, precision));
              event.currentTarget.blur();
            }
          }}
        />
        {unit ? <span className={styles.unit}>{unit}</span> : null}
      </div>
    </div>
  );
}
