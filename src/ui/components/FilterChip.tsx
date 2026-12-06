import { memo, type ReactNode } from 'react';
import styles from './FilterChip.module.css';

export type FilterChipTone = 'accent' | 'secondary' | 'warn' | 'error';

export interface FilterChipProps {
  active: boolean;
  tone?: FilterChipTone;
  onClick: () => void;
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
  children,
}: FilterChipProps) {
  return (
    <button
      type="button"
      className={active ? `${styles.chip} ${getActiveClass(tone)}` : styles.chip}
      data-testid={dataTestId}
      onClick={onClick}
    >
      {children}
    </button>
  );
});
