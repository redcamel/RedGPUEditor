import { Keyboard, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import styles from './KeyboardShortcutsDialog.module.css';

interface ShortcutItem {
  label: string;
  keys: string[];
}

interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'File',
    items: [
      { label: 'Open Scene', keys: ['Ctrl', 'O'] },
      { label: 'Save Scene', keys: ['Ctrl', 'S'] },
      { label: 'Save Scene As', keys: ['Ctrl', 'Shift', 'S'] },
      { label: 'Keyboard Shortcuts', keys: ['?'] },
    ],
  },
  {
    title: 'Edit & Selection',
    items: [
      { label: 'Undo', keys: ['Ctrl', 'Z'] },
      { label: 'Redo', keys: ['Ctrl', 'Y'] },
      { label: 'Redo (Alt)', keys: ['Ctrl', 'Shift', 'Z'] },
      { label: 'Duplicate Selected', keys: ['Ctrl', 'D'] },
      { label: 'Group Selected', keys: ['Ctrl', 'G'] },
      { label: 'Rename Selected', keys: ['F2'] },
      { label: 'Delete Selected', keys: ['Del'] },
      { label: 'Delete (Mac)', keys: ['Backspace'] },
      { label: 'Clear Selection', keys: ['Esc'] },
    ],
  },
  {
    title: 'Transform & Gizmo',
    items: [
      { label: 'Select Mode', keys: ['Q'] },
      { label: 'Translate Gizmo', keys: ['W'] },
      { label: 'Rotate Gizmo', keys: ['E'] },
      { label: 'Scale Gizmo', keys: ['R'] },
      { label: 'World / Local Space', keys: ['X'] },
      { label: 'Toggle Grid Snap', keys: ['G'] },
      { label: 'Hide / Show Selected', keys: ['H'] },
    ],
  },
  {
    title: 'Viewport & Camera',
    items: [
      { label: 'Focus Selection', keys: ['F'] },
      { label: 'Fly Camera (Hold RMB)', keys: ['W', 'A', 'S', 'D'] },
    ],
  },
  {
    title: '2D UI Layout',
    items: [
      { label: 'Nudge 1px', keys: ['Arrows'] },
      { label: 'Nudge 10px', keys: ['Shift', 'Arrows'] },
      { label: 'Bring Forward / Back', keys: ['Ctrl', '] / ['] },
      { label: 'Bring to Front / Back', keys: ['Ctrl', 'Shift', '] / ['] },
    ],
  },
  {
    title: 'Timeline & Animation',
    items: [
      { label: 'Play / Pause', keys: ['Space'] },
      { label: 'Previous / Next Keyframe', keys: [', / .'] },
      { label: 'Delete Selected Keyframes', keys: ['Del'] },
    ],
  },
];

export interface KeyboardShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

export function KeyboardShortcutsDialog({ open, onClose }: KeyboardShortcutsDialogProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={styles.content}
          data-testid="keyboard-shortcuts-dialog"
        >
          <div className={styles.header}>
            <div>
              <div className={styles.titleRow}>
                <Keyboard size={16} className={styles.icon} aria-hidden="true" />
                <Dialog.Title className={styles.title}>Keyboard Shortcuts</Dialog.Title>
              </div>
              <Dialog.Description className={styles.description}>
                Use Cmd instead of Ctrl on macOS. Shortcuts pause automatically while typing.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className={styles.closeBtn} aria-label="Close dialog">
                <X size={14} />
              </button>
            </Dialog.Close>
          </div>

          <div className={styles.grid}>
            {SHORTCUT_GROUPS.map((group) => (
              <section key={group.title} className={styles.group}>
                <div className={styles.groupTitle}>{group.title}</div>
                {group.items.map((item) => (
                  <div key={item.label} className={styles.row}>
                    <span className={styles.actionLabel}>{item.label}</span>
                    <span className={styles.keys}>
                      {item.keys.map((keyLabel) => (
                        <kbd key={keyLabel} className={styles.kbd}>
                          {keyLabel}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
