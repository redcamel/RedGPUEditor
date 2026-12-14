import { AlertTriangle, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import styles from './UnsavedChangesDialog.module.css';

export interface UnsavedChangesDialogProps {
  open: boolean;
  targetLabel?: string | null;
  onDiscardAndContinue: () => void;
  onSaveCurrent: () => void;
  onCancel: () => void;
}

export function UnsavedChangesDialog({
  open,
  targetLabel,
  onDiscardAndContinue,
  onSaveCurrent,
  onCancel,
}: UnsavedChangesDialogProps) {
  const description = targetLabel
    ? `Current scene has unsaved changes. Opening "${targetLabel}" will discard them.`
    : 'Current scene has unsaved changes. Opening another scene will discard them.';

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onCancel();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={styles.content}
          role="alertdialog"
          data-testid="unsaved-changes-dialog"
        >
          <div className={styles.header}>
            <div className={styles.titleRow}>
              <AlertTriangle size={16} className={styles.warnIcon} aria-hidden="true" />
              <Dialog.Title className={styles.title}>Unsaved Changes</Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close dialog"
              >
                <X size={14} />
              </button>
            </Dialog.Close>
          </div>

          <Dialog.Description className={styles.description}>
            {description}
          </Dialog.Description>

          <div className={styles.footer}>
            <button
              type="button"
              className={styles.cancelBtn}
              data-testid="unsaved-cancel-btn"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="button"
              className={styles.saveBtn}
              data-testid="unsaved-save-btn"
              onClick={onSaveCurrent}
            >
              Save Current
            </button>
            <button
              type="button"
              className={styles.discardBtn}
              data-testid="unsaved-discard-btn"
              onClick={onDiscardAndContinue}
            >
              Discard &amp; Open
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
