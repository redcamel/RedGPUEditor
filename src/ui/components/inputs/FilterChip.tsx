import { memo, type ButtonHTMLAttributes, type ReactNode } from 'react';
import styles from './FilterChip.module.css';

export type FilterChipTone = 'accent' | 'secondary' | 'warn' | 'error';

export interface FilterChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active: boolean;
  tone?: FilterChipTone;
  dataTestId?: string;
  children: ReactNode;
}

function getActiveClass(tone: FilterChipTone): string {
  if (tone === 'accent') return styles.chipAccentActive;
  if (tone === 'warn') return styles.chipWarnActive;
  if (tone === 'error') return styles.chipErrActive;
  return styles.chipSecondaryActive;
}

export const FilterChip = memo(function FilterChip({
  active,
  tone = 'secondary',
  onClick,
  dataTestId,
  className,
  children,
  ...rest
}: FilterChipProps) {
  const baseClass = active ? `${styles.chip} ${getActiveClass(tone)}` : styles.chip;
  return (
    <button
      type="button"
      {...rest}
      className={className ? `${baseClass} ${className}` : baseClass}
      data-testid={dataTestId}
      onClick={onClick}
    >
      {children}
    </button>
  );
});
