import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import styles from './CollapsibleSection.module.css';

export interface CollapsibleSectionProps {
  title: string;
  badge?: ReactNode;
  headerActions?: ReactNode;
  defaultOpen?: boolean;
  storageKey?: string;
  compact?: boolean;
  children: ReactNode;
}

function readPersistedOpen(storageKey: string | undefined, fallback: boolean): boolean {
  if (!storageKey || typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return fallback;
}

export function CollapsibleSection({
  title,
  badge,
  headerActions,
  defaultOpen = true,
  storageKey,
  compact = false,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(() => readPersistedOpen(storageKey, defaultOpen));

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (storageKey && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(storageKey, next ? '1' : '0');
        } catch {
          // Ignore storage write errors.
        }
      }
      return next;
    });
  };

  return (
    <div className={styles.section}>
      <div className={compact ? `${styles.headerRow} ${styles.headerRowCompact}` : styles.headerRow}>
        <button
          type="button"
          className={compact ? `${styles.header} ${styles.headerCompact}` : styles.header}
          aria-expanded={open}
          onClick={toggleOpen}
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
