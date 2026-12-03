import type { ReactNode } from 'react';
import styles from './PropertyRow.module.css';

export interface PropertyRowProps {
  label: string;
  labelAction?: ReactNode;
  children: ReactNode;
}

export function PropertyRow({ label, labelAction, children }: PropertyRowProps) {
  return (
    <div className={styles.row}>
      {labelAction ? (
        <div className={styles.labelGroup}>
          <span className={styles.label} title={label}>
            {label}
          </span>
          {labelAction}
        </div>
      ) : (
        <span className={styles.label} title={label}>
          {label}
        </span>
      )}
      <div className={styles.content}>{children}</div>
    </div>
  );
}
