import type { ReactNode } from 'react';
import styles from './PropertyRow.module.css';

export interface PropertyRowProps {
  label: string;
  children: ReactNode;
}

export function PropertyRow({ label, children }: PropertyRowProps) {
  return (
    <div className={styles.row}>
      <span className={styles.label} title={label}>
        {label}
      </span>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
