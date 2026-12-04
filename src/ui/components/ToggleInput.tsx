import { Switch } from 'radix-ui';
import styles from './ToggleInput.module.css';

export interface ToggleInputProps {
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  label?: string;
  ariaLabel?: string;
  onChange: (checked: boolean) => void;
}

export function ToggleInput({
  checked,
  mixed = false,
  disabled = false,
  label,
  ariaLabel,
  onChange,
}: ToggleInputProps) {
  const displayLabel = mixed ? 'Mixed' : label;
  return (
    <label className={disabled ? `${styles.toggleRow} ${styles.toggleDisabled}` : styles.toggleRow}>
      <Switch.Root
        className={styles.switch}
        checked={mixed ? false : checked}
        data-mixed={mixed ? 'true' : undefined}
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        onCheckedChange={(next) => onChange(mixed ? true : next)}
      >
        <Switch.Thumb className={styles.thumb} />
      </Switch.Root>
      {displayLabel ? <span className={styles.label}>{displayLabel}</span> : null}
    </label>
  );
}
