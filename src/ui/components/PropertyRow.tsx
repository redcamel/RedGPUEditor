import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { EditorContextMenu, type ContextMenuEntry } from './ContextMenu';
import styles from './PropertyRow.module.css';

export interface PropertyRowProps {
  label: string;
  labelAction?: ReactNode;
  isModified?: boolean;
  onReset?: () => void;
  resetDisabled?: boolean;
  disabledReason?: string | null;
  children: ReactNode;
}

export function PropertyRow({
  label,
  labelAction,
  isModified = false,
  onReset,
  resetDisabled = false,
  disabledReason,
  children,
}: PropertyRowProps) {
  const canReset = Boolean(onReset) && !resetDisabled;
  const labelTitle =
    canReset && isModified ? `${label} (Right-click to Reset to Default)` : label;
  const labelClassName = canReset
    ? `${styles.label} ${styles.labelResettable}`
    : styles.label;

  const labelElement = labelAction ? (
    <div className={styles.labelGroup}>
      <span className={labelClassName} title={labelTitle}>
        {label}
      </span>
      {labelAction}
    </div>
  ) : (
    <span className={labelClassName} title={labelTitle}>
      {label}
    </span>
  );

  const menuEntries: ContextMenuEntry[] | null = onReset
    ? [
        {
          id: 'reset-default',
          label: 'Reset to Default',
          icon: <RotateCcw size={13} />,
          disabled: resetDisabled || !isModified,
          onSelect: onReset,
        },
      ]
    : null;

  return (
    <div
      className={isModified ? `${styles.row} ${styles.rowModified}` : styles.row}
      data-modified={isModified ? 'true' : undefined}
    >
      {menuEntries ? (
        <EditorContextMenu entries={menuEntries}>{labelElement}</EditorContextMenu>
      ) : (
        labelElement
      )}
      <div className={styles.content}>
        {children}
        {disabledReason ? (
          <div className={styles.disabledReason} title={disabledReason}>
            {disabledReason}
          </div>
        ) : null}
      </div>
    </div>
  );
}
