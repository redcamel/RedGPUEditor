import { Switch } from 'radix-ui';
import styles from './ToggleInput.module.css';

export interface ToggleInputProps {
  checked: boolean;
  disabled?: boolean;
  label?: string;
  ariaLabel?: string;
  onChange: (checked: boolean) => void;
}

export function ToggleInput({
  checked,
  disabled = false,
  label,
  ariaLabel,
  onChange,
}: ToggleInputProps) {
  return (
    <label className={disabled ? `${styles.toggleRow} ${styles.toggleDisabled}` : styles.toggleRow}>
      <Switch.Root
        className={styles.switch}
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        onCheckedChange={onChange}
      >
        <Switch.Thumb className={styles.thumb} />
      </Switch.Root>
      {label ? <span className={styles.label}>{label}</span> : null}
    </label>
  );
}
