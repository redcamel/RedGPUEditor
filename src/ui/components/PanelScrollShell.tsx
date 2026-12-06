import type { ReactNode } from 'react';
import styles from './PanelScrollShell.module.css';

export interface PanelScrollShellProps {
  header?: ReactNode;
  dataTestId?: string;
  children: ReactNode;
}

export function PanelScrollShell({ header, dataTestId, children }: PanelScrollShellProps) {
  return (
    <div className={styles.shell} data-testid={dataTestId}>
      {header}
      <div className={styles.body}>{children}</div>
    </div>
  );
}
