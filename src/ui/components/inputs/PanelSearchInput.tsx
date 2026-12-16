import { ICON_SIZE } from '../../iconSizes';
import { Search, X } from 'lucide-react';
import { memo, type CSSProperties } from 'react';
import styles from './PanelSearchInput.module.css';

export interface PanelSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  clearAriaLabel?: string;
  minWidth?: number;
  maxWidth?: number;
  dataTestId?: string;
}

export const PanelSearchInput = memo(function PanelSearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel,
  clearAriaLabel = 'Clear search',
  minWidth,
  maxWidth,
  dataTestId,
}: PanelSearchInputProps) {
  const wrapStyle: CSSProperties | undefined =
    minWidth !== undefined || maxWidth !== undefined
      ? { minWidth, maxWidth }
      : undefined;

  return (
    <div className={styles.wrap} style={wrapStyle}>
      <Search size={14} className={styles.icon} />
      <input
        type="text"
        className={styles.input}
        placeholder={placeholder}
        aria-label={ariaLabel}
        data-testid={dataTestId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button
          type="button"
          className={styles.clearBtn}
          onClick={() => onChange('')}
          aria-label={clearAriaLabel}
        >
          <X size={ICON_SIZE.SM} />
        </button>
      ) : null}
    </div>
  );
});
