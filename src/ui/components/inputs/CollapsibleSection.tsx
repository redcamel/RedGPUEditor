import { ICON_SIZE } from '../../iconSizes';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Collapsible } from 'radix-ui';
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

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (storageKey && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(storageKey, next ? '1' : '0');
      } catch {
        // Ignore storage write errors.
      }
    }
  };

  return (
    <Collapsible.Root className={styles.section} open={open} onOpenChange={handleOpenChange}>
      <div className={compact ? `${styles.headerRow} ${styles.headerRowCompact}` : styles.headerRow}>
        <Collapsible.Trigger
          type="button"
          className={compact ? `${styles.header} ${styles.headerCompact}` : styles.header}
        >
          <span className={styles.titleGroup}>
            {open ? <ChevronDown size={ICON_SIZE.SM} /> : <ChevronRight size={ICON_SIZE.SM} />}
            <span>{title}</span>
          </span>
          {badge ?? null}
        </Collapsible.Trigger>
        {headerActions ? <div className={styles.headerActions}>{headerActions}</div> : null}
      </div>
      <Collapsible.Content className={compact ? `${styles.body} ${styles.bodyCompact}` : styles.body}>
        {children}
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
