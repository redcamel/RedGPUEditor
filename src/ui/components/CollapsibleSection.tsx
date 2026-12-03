import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import styles from './CollapsibleSection.module.css';

export interface CollapsibleSectionProps {
  title: string;
  badge?: ReactNode;
  headerActions?: ReactNode;
  defaultOpen?: boolean;
  compact?: boolean;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  badge,
  headerActions,
  defaultOpen = true,
  compact = false,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={styles.section}>
      <div className={compact ? `${styles.headerRow} ${styles.headerRowCompact}` : styles.headerRow}>
        <button
          type="button"
          className={compact ? `${styles.header} ${styles.headerCompact}` : styles.header}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span className={styles.titleGroup}>
            {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span>{title}</span>
          </span>
          {badge ?? null}
        </button>
        {headerActions ? <div className={styles.headerActions}>{headerActions}</div> : null}
      </div>
      {open ? (
        <div className={compact ? `${styles.body} ${styles.bodyCompact}` : styles.body}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
