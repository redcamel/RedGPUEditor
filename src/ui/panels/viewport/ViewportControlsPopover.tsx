import { Keyboard, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { Fragment, memo, useState } from 'react';
import { EditorTooltip } from '../../components/EditorTooltip';
import styles from './ViewportControlsPopover.module.css';

type MouseButtonKind = 'lmb' | 'mmb' | 'rmb' | 'wheel';

type ShortcutToken =
  | { kind: 'kbd'; text: string }
  | { kind: 'mouse'; button: MouseButtonKind }
  | { kind: 'gesture'; text: string }
  | { kind: 'sep'; text: '+' | '/' };

interface ControlShortcutItem {
  desc: string;
  tokens: ShortcutToken[];
}

interface ControlShortcutGroup {
  title: string;
  items: ControlShortcutItem[];
}

function MouseButtonIcon({ button }: { button: MouseButtonKind }) {
  return (
    <svg
      className={styles.mouseIcon}
      viewBox="0 0 16 20"
      width={18}
      height={22}
      aria-hidden="true"
    >
      {/* Mouse body base fill */}
      <rect className={styles.mouseBody} x={1.5} y={1.5} width={13} height={17} rx={6.5} />
      {/* Left button highlight */}
      {button === 'lmb' ? (
        <path
          className={styles.mouseHighlight}
          d="M8 1.5 H7.2 C4.0 1.5 1.5 4.0 1.5 7.2 V9.2 H8 Z"
        />
      ) : null}
      {/* Right button highlight */}
      {button === 'rmb' ? (
        <path
          className={styles.mouseHighlight}
          d="M8 1.5 H8.8 C12.0 1.5 14.5 4.0 14.5 7.2 V9.2 H8 Z"
        />
      ) : null}
      {/* Button divider lines */}
      <line className={styles.mouseDivider} x1={1.8} y1={9.2} x2={14.2} y2={9.2} />
      <line className={styles.mouseDivider} x1={8} y1={1.8} x2={8} y2={9.2} />
      {/* Outer stroke */}
      <rect className={styles.mouseOutline} x={1.5} y={1.5} width={13} height={17} rx={6.5} />
      {/* Scroll wheel */}
      <rect
        className={
          button === 'mmb' || button === 'wheel' ? styles.mouseWheelActive : styles.mouseWheel
        }
        x={6.5}
        y={3.6}
        width={3}
        height={4.6}
        rx={1.5}
      />
      {/* Up/Down scroll ticks for Wheel */}
      {button === 'wheel' ? (
        <>
          <path className={styles.mouseWheelTick} d="M6.7 2.8 L8 1.9 L9.3 2.8" />
          <path className={styles.mouseWheelTick} d="M6.7 8.9 L8 9.8 L9.3 8.9" />
        </>
      ) : null}
    </svg>
  );
}

const k = (text: string): ShortcutToken => ({ kind: 'kbd', text });
const m = (button: MouseButtonKind): ShortcutToken => ({ kind: 'mouse', button });
const g = (text: string): ShortcutToken => ({ kind: 'gesture', text });
const plus: ShortcutToken = { kind: 'sep', text: '+' };
const slash: ShortcutToken = { kind: 'sep', text: '/' };

const CONTROL_GROUPS: ControlShortcutGroup[] = [
  {
    title: 'Camera',
    items: [
      { desc: 'Orbit Camera', tokens: [k('Alt'), plus, m('lmb'), g('Drag')] },
      { desc: 'Pan Camera', tokens: [m('mmb'), g('Drag')] },
      { desc: 'Zoom In / Out', tokens: [m('wheel'), g('Scroll')] },
      { desc: 'Fly Camera (Shift: Fast)', tokens: [m('rmb'), plus, k('WASD'), slash, k('Q E')] },
      { desc: 'Focus Selected', tokens: [k('F')] },
    ],
  },
  {
    title: 'Selection & Gizmo',
    items: [
      { desc: 'Select / Marquee', tokens: [m('lmb'), g('Click / Drag')] },
      { desc: 'Multi-Select', tokens: [k('Shift'), slash, k('Ctrl'), plus, m('lmb')] },
      { desc: 'Gizmo Mode', tokens: [k('Q'), k('W'), k('E'), k('R')] },
      { desc: 'Grid Snap', tokens: [k('Ctrl'), plus, m('lmb'), g('Drag')] },
      { desc: 'Duplicate & Move', tokens: [k('Alt'), plus, m('lmb'), g('Gizmo')] },
    ],
  },
  {
    title: 'Edit',
    items: [
      { desc: 'Duplicate', tokens: [k('Ctrl'), plus, k('D')] },
      { desc: 'Group Selection', tokens: [k('Ctrl'), plus, k('G')] },
      { desc: 'Delete Selected', tokens: [k('Del')] },
      { desc: 'Undo / Redo', tokens: [k('Ctrl'), plus, k('Z'), slash, k('Y')] },
    ],
  },
];

export const ViewportControlsPopover = memo(function ViewportControlsPopover() {
  const [open, setOpen] = useState(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <EditorTooltip content="Viewport Controls" side="right" sideOffset={8} disabled={open}>
        <Popover.Trigger asChild>
          <button
            type="button"
            className={styles.trigger}
            data-testid="viewport-controls-help-btn"
            aria-label="Viewport Controls & Shortcuts"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <Keyboard size={17} />
          </button>
        </Popover.Trigger>
      </EditorTooltip>
      <Popover.Portal>
        <Popover.Content
          className={styles.content}
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className={styles.header}>
            <span className={styles.title}>Viewport Controls</span>
            <Popover.Close asChild>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close Viewport Controls"
              >
                <X size={14} />
              </button>
            </Popover.Close>
          </div>

          <div className={styles.groups}>
            {CONTROL_GROUPS.map((group) => (
              <div key={group.title} className={styles.group}>
                <div className={styles.groupTitle}>{group.title}</div>
                <div className={styles.list}>
                  {group.items.map((item) => (
                    <div key={item.desc} className={styles.row}>
                      <span className={styles.desc}>{item.desc}</span>
                      <span className={styles.shortcut}>
                        {item.tokens.map((token, idx) => (
                          <Fragment key={idx}>
                            {token.kind === 'kbd' ? (
                              <kbd className={styles.kbd}>{token.text}</kbd>
                            ) : token.kind === 'mouse' ? (
                              <MouseButtonIcon button={token.button} />
                            ) : token.kind === 'gesture' ? (
                              <span className={styles.gesture}>{token.text}</span>
                            ) : (
                              <span className={styles.sep}>{token.text}</span>
                            )}
                          </Fragment>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
});
