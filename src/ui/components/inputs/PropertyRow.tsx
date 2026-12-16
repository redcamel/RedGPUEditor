import { ICON_SIZE } from '../../iconSizes';
import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { EditorContextMenu, type ContextMenuEntry } from '../overlays/ContextMenu';
import { EditorTooltip } from '../overlays/EditorTooltip';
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
  const showResetTooltip = canReset && isModified;
  const labelTitle = showResetTooltip ? `${label} (Right-click to Reset to Default)` : undefined;
  const labelClassName = canReset
    ? `${styles.label} ${styles.labelResettable}`
    : styles.label;

  const labelElement = labelAction ? (
    <div className={styles.labelGroup}>
      <EditorTooltip content={labelTitle} side="left" sideOffset={28} disabled={!showResetTooltip}>
        <span className={labelClassName}>{label}</span>
      </EditorTooltip>
      {labelAction}
    </div>
  ) : (
    <EditorTooltip content={labelTitle} side="left" sideOffset={28} disabled={!showResetTooltip}>
      <span className={labelClassName}>{label}</span>
    </EditorTooltip>
  );

  const menuEntries: ContextMenuEntry[] | null = onReset
    ? [
        {
          id: 'reset-default',
          label: 'Reset to Default',
          icon: <RotateCcw size={ICON_SIZE.SM} />,
          disabled: resetDisabled || !isModified,
          onSelect: onReset,
        },
      ]
    : null;

  const isConditionallyDisabled = Boolean(disabledReason);
  const rowClassName = [
    styles.row,
    isModified && !isConditionallyDisabled ? styles.rowModified : '',
    isConditionallyDisabled ? styles.rowDisabled : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={rowClassName}
      data-modified={isModified && !isConditionallyDisabled ? 'true' : undefined}
    >
      {menuEntries ? (
        <EditorContextMenu entries={menuEntries}>{labelElement}</EditorContextMenu>
      ) : (
        labelElement
      )}
      <div className={styles.content}>
        {disabledReason ? (
          <div className={styles.disabledReason} title={disabledReason}>
            {disabledReason}
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
