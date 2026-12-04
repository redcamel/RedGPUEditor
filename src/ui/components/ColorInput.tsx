import { useEffect, useRef, useState } from 'react';
import { normalizeHexColor } from '../../editor/core/LookDevTypes';
import styles from './ColorInput.module.css';

export interface ColorInputProps {
  value: string;
  mixed?: boolean;
  disabled?: boolean;
  mergeKeyPrefix: string;
  ariaLabel?: string;
  onChange: (nextHex: string, mergeKey?: string) => void;
}

export function ColorInput({
  value,
  mixed = false,
  disabled = false,
  mergeKeyPrefix,
  ariaLabel,
  onChange,
}: ColorInputProps) {
  const normalized = normalizeHexColor(value, '#ffffff');
  const displayFallback = mixed ? '—' : normalized;
  const [draft, setDraft] = useState(displayFallback);
  const [isEditing, setIsEditing] = useState(false);
  const skipBlurRef = useRef(false);
  const sessionKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraft(mixed ? '—' : normalized);
    }
  }, [normalized, mixed, isEditing]);

  const commitHex = () => {
    const resolved = normalizeHexColor(draft, '');
    if (resolved) {
      setDraft(resolved);
      if (mixed || resolved !== normalized) {
        onChange(resolved);
      }
    } else {
      setDraft(mixed ? '—' : normalized);
    }
  };

  return (
    <div className={disabled ? `${styles.wrap} ${styles.wrapDisabled}` : styles.wrap}>
      <span className={mixed ? `${styles.swatchWrap} ${styles.swatchMixed}` : styles.swatchWrap}>
        <input
          type="color"
          className={styles.colorPicker}
          disabled={disabled}
          value={normalized}
          aria-label={ariaLabel}
          onFocus={() => {
            sessionKeyRef.current = `${mergeKeyPrefix}-${Date.now()}`;
          }}
          onBlur={() => {
            sessionKeyRef.current = null;
          }}
          onChange={(event) => {
            const next = normalizeHexColor(event.target.value, normalized);
            const key = sessionKeyRef.current ?? `${mergeKeyPrefix}-picker`;
            onChange(next, key);
          }}
        />
      </span>
      <input
        type="text"
        className={styles.hexInput}
        disabled={disabled}
        value={draft}
        aria-label={ariaLabel ? `${ariaLabel} hex` : undefined}
        onFocus={(event) => {
          setIsEditing(true);
          if (mixed) {
            setDraft('');
          } else {
            event.currentTarget.select();
          }
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          setIsEditing(false);
          if (skipBlurRef.current) {
            skipBlurRef.current = false;
            return;
          }
          commitHex();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            skipBlurRef.current = true;
            setDraft(mixed ? '—' : normalized);
            event.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}
