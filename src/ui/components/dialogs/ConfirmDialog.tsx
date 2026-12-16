import { AlertTriangle } from 'lucide-react';
import { ICON_SIZE } from '../../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
import styles from './ConfirmDialog.module.css';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  items?: string[];
  overflowCount?: number;
  confirmLabel?: string;
  secondaryLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  items,
  overflowCount = 0,
  confirmLabel = 'Confirm',
  secondaryLabel,
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onSecondary,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <EditorDialogShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
      title={title}
      icon={
        danger ? (
          <AlertTriangle size={ICON_SIZE.MD} className={styles.dangerIcon} aria-hidden="true" />
        ) : undefined
      }
      role="alertdialog"
      size={DIALOG_SIZE.SM}
      dataTestId="confirm-dialog"
      footerRight={
        <>
          <button
            type="button"
            className={dialogShellStyles.btnSecondary}
            data-testid="confirm-dialog-cancel-btn"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          {secondaryLabel && onSecondary ? (
            <button
              type="button"
              className={dialogShellStyles.btnSecondary}
              data-testid="confirm-dialog-secondary-btn"
              onClick={onSecondary}
            >
              {secondaryLabel}
            </button>
          ) : null}
          <button
            type="button"
            className={danger ? dialogShellStyles.btnDanger : dialogShellStyles.btnPrimary}
            data-testid="confirm-dialog-confirm-btn"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className={styles.description}>{description}</p>
      {items && items.length > 0 ? (
        <ul className={styles.itemList}>
          {items.map((name, index) => (
            <li key={`${name}-${index}`} className={styles.itemRow} title={name}>
              {name}
            </li>
          ))}
          {overflowCount > 0 ? (
            <li className={styles.itemMore}>...and {overflowCount} more</li>
          ) : null}
        </ul>
      ) : null}
    </EditorDialogShell>
  );
}
