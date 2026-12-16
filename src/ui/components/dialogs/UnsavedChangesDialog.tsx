import { AlertTriangle } from 'lucide-react';
import { ICON_SIZE } from '../../iconSizes';
import { DIALOG_SIZE, EditorDialogShell, dialogShellStyles } from './EditorDialogShell';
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
    <EditorDialogShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
      title="Unsaved Changes"
      icon={<AlertTriangle size={ICON_SIZE.MD} className={styles.warnIcon} aria-hidden="true" />}
      role="alertdialog"
      size={DIALOG_SIZE.SM}
      dataTestId="unsaved-changes-dialog"
      footerRight={
        <>
          <button
            type="button"
            className={dialogShellStyles.btnSecondary}
            data-testid="unsaved-cancel-btn"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={dialogShellStyles.btnPrimary}
            data-testid="unsaved-save-btn"
            onClick={onSaveCurrent}
          >
            Save Current
          </button>
          <button
            type="button"
            className={dialogShellStyles.btnDanger}
            data-testid="unsaved-discard-btn"
            onClick={onDiscardAndContinue}
          >
            Discard &amp; Open
          </button>
        </>
      }
    >
      <p className={styles.description}>{description}</p>
    </EditorDialogShell>
  );
}
