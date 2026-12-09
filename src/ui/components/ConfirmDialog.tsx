import { AlertTriangle } from 'lucide-react';
import { AlertDialog } from 'radix-ui';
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
    <AlertDialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onCancel();
        }
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.overlay} />
        <AlertDialog.Content
          className={styles.content}
          data-testid="confirm-dialog"
        >
          <div className={styles.header}>
            {danger ? (
              <span className={styles.dangerIcon} aria-hidden="true">
                <AlertTriangle size={14} />
              </span>
            ) : null}
            <AlertDialog.Title className={styles.title}>{title}</AlertDialog.Title>
          </div>

          <AlertDialog.Description className={styles.description}>
            {description}
          </AlertDialog.Description>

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

          <div className={styles.footer}>
            <AlertDialog.Cancel asChild>
              <button
                type="button"
                className={styles.cancelBtn}
                data-testid="confirm-dialog-cancel-btn"
              >
                {cancelLabel}
              </button>
            </AlertDialog.Cancel>
            {secondaryLabel && onSecondary ? (
              <AlertDialog.Action asChild>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  data-testid="confirm-dialog-secondary-btn"
                  onClick={onSecondary}
                >
                  {secondaryLabel}
                </button>
              </AlertDialog.Action>
            ) : null}
            <AlertDialog.Action asChild>
              <button
                type="button"
                className={`${styles.confirmBtn} ${danger ? styles.confirmBtnDanger : ''}`}
                data-testid="confirm-dialog-confirm-btn"
                onClick={onConfirm}
              >
                {confirmLabel}
              </button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
