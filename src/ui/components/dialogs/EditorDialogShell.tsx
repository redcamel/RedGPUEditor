import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { ICON_SIZE } from '../../iconSizes';
import styles from './EditorDialogShell.module.css';

export const DIALOG_SIZE = {
  SM: 'sm',
  MD: 'md',
  LG: 'lg',
  XL: 'xl',
} as const;

export type DialogSize = (typeof DIALOG_SIZE)[keyof typeof DIALOG_SIZE];

const SIZE_CLASS_MAP: Record<DialogSize, string> = {
  sm: styles.sizeSm,
  md: styles.sizeMd,
  lg: styles.sizeLg,
  xl: styles.sizeXl,
};

export interface EditorDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  role?: 'dialog' | 'alertdialog';
  size?: DialogSize;
  dataTestId?: string;
  bodyNoPadding?: boolean;
  showCloseButton?: boolean;
  footerLeft?: ReactNode;
  footerRight?: ReactNode;
  children: ReactNode;
}

export function EditorDialogShell({
  open,
  onOpenChange,
  title,
  subtitle,
  icon,
  role = 'dialog',
  size = DIALOG_SIZE.MD,
  dataTestId,
  bodyNoPadding = false,
  showCloseButton = true,
  footerLeft,
  footerRight,
  children,
}: EditorDialogShellProps) {
  const hasFooter = footerLeft !== undefined || footerRight !== undefined;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={`${styles.content} ${SIZE_CLASS_MAP[size]}`}
          role={role}
          data-testid={dataTestId}
        >
          <div className={styles.header}>
            <div className={styles.headerText}>
              <div className={styles.titleRow}>
                {icon ? (
                  <span className={styles.titleIcon} aria-hidden="true">
                    {icon}
                  </span>
                ) : null}
                <Dialog.Title className={styles.title}>{title}</Dialog.Title>
              </div>
              {subtitle ? (
                <Dialog.Description className={styles.subtitle}>{subtitle}</Dialog.Description>
              ) : null}
            </div>
            {showCloseButton ? (
              <Dialog.Close asChild>
                <button type="button" className={styles.closeBtn} aria-label="Close dialog">
                  <X size={ICON_SIZE.SM} />
                </button>
              </Dialog.Close>
            ) : null}
          </div>

          <div className={bodyNoPadding ? styles.bodyNoPadding : styles.body}>{children}</div>

          {hasFooter ? (
            <div className={styles.footer}>
              {footerLeft ? <div className={styles.footerLeft}>{footerLeft}</div> : null}
              {footerRight ? <div className={styles.footerRight}>{footerRight}</div> : null}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export { styles as dialogShellStyles };
