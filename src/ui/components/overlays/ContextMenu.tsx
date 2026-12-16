import { ICON_SIZE } from '../../iconSizes';
import { Check, ChevronRight } from 'lucide-react';
import { ContextMenu } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';
import styles from './ContextMenu.module.css';

export interface ContextMenuItemEntry {
  type?: 'item';
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  onSelect?: () => void;
  children?: ContextMenuEntry[];
}

export interface ContextMenuDividerEntry {
  type: 'divider';
  id: string;
}

export interface ContextMenuLabelEntry {
  type: 'label';
  id: string;
  label: string;
}

export type ContextMenuEntry =
  | ContextMenuItemEntry
  | ContextMenuDividerEntry
  | ContextMenuLabelEntry;

export interface EditorContextMenuProps {
  entries: ContextMenuEntry[];
  disabled?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactElement;
}

function renderEntries(entries: ContextMenuEntry[]): ReactNode {
  return entries.map((entry) => {
    if (entry.type === 'divider') {
      return <ContextMenu.Separator key={entry.id} className={styles.separator} />;
    }

    if (entry.type === 'label') {
      return (
        <ContextMenu.Label key={entry.id} className={styles.label}>
          {entry.label}
        </ContextMenu.Label>
      );
    }

    if (entry.children && entry.children.length > 0) {
      return (
        <ContextMenu.Sub key={entry.id}>
          <ContextMenu.SubTrigger
            disabled={entry.disabled}
            className={entry.danger ? `${styles.item} ${styles.itemDanger}` : styles.item}
          >
            {entry.icon ? <span className={styles.icon}>{entry.icon}</span> : null}
            <span className={styles.itemLabel}>{entry.label}</span>
            <span className={styles.subArrow}>
              <ChevronRight size={ICON_SIZE.SM} />
            </span>
          </ContextMenu.SubTrigger>
          <ContextMenu.Portal>
            <ContextMenu.SubContent
              className={styles.content}
              sideOffset={4}
              alignOffset={-4}
              collisionPadding={8}
            >
              {renderEntries(entry.children)}
            </ContextMenu.SubContent>
          </ContextMenu.Portal>
        </ContextMenu.Sub>
      );
    }

    return (
      <ContextMenu.Item
        key={entry.id}
        disabled={entry.disabled}
        className={entry.danger ? `${styles.item} ${styles.itemDanger}` : styles.item}
        onSelect={() => {
          entry.onSelect?.();
        }}
      >
        {entry.icon ? (
          <span className={styles.icon}>{entry.icon}</span>
        ) : entry.checked !== undefined ? (
          <span className={styles.icon}>{entry.checked ? <Check size={ICON_SIZE.SM} /> : null}</span>
        ) : null}
        <span className={styles.itemLabel}>{entry.label}</span>
        {entry.shortcut ? <span className={styles.shortcut}>{entry.shortcut}</span> : null}
      </ContextMenu.Item>
    );
  });
}

export function EditorContextMenu({
  entries,
  disabled = false,
  onOpenChange,
  children,
}: EditorContextMenuProps) {
  if (disabled || entries.length === 0) {
    return children;
  }

  return (
    <ContextMenu.Root onOpenChange={onOpenChange}>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className={styles.content} collisionPadding={8}>
          {renderEntries(entries)}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
