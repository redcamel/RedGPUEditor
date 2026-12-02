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
    <div
      className={disabled ? `${styles.toggleRow} ${styles.toggleDisabled}` : styles.toggleRow}
      onClick={() => {
        if (!disabled) {
          onChange(!checked);
        }
      }}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel ?? label}
        disabled={disabled}
        className={checked ? `${styles.switch} ${styles.switchChecked}` : styles.switch}
        onClick={(event) => {
          event.stopPropagation();
          if (!disabled) {
            onChange(!checked);
          }
        }}
      >
        <span className={styles.thumb} />
      </button>
      {label ? <span className={styles.label}>{label}</span> : null}
    </div>
  );
}
