import type { CSSProperties, ReactNode } from 'react';
import { EditorTooltip } from '../overlays/EditorTooltip';
import styles from './SegmentedControl.module.css';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  icon?: ReactNode;
  title?: string;
  disabled?: boolean;
  dataTestId?: string;
}

export interface SegmentedControlProps<T extends string | number> {
  value: T | null;
  options: SegmentedOption<T>[];
  ariaLabel: string;
  onChange: (value: T) => void;
  disabled?: boolean;
  dataTestId?: string;
}

export function SegmentedControl<T extends string | number>({
  value,
  options,
  ariaLabel,
  onChange,
  disabled = false,
  dataTestId,
}: SegmentedControlProps<T>) {
  const trackStyle = {
    '--seg-cols': Math.max(1, options.length),
  } as CSSProperties;

  return (
    <div
      className={styles.track}
      style={trackStyle}
      role="radiogroup"
      aria-label={ariaLabel}
      data-testid={dataTestId}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <EditorTooltip key={String(opt.value)} content={opt.title} disabled={!opt.title}>
            <button
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={opt.icon ? opt.label : undefined}
              disabled={disabled || opt.disabled}
              data-testid={opt.dataTestId}
              className={active ? `${styles.button} ${styles.buttonActive}` : styles.button}
              onClick={() => onChange(opt.value)}
            >
              {opt.icon ?? opt.label}
            </button>
          </EditorTooltip>
        );
      })}
    </div>
  );
}
