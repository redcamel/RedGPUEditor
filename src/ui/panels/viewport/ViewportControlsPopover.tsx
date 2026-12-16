import { ICON_SIZE } from '../../iconSizes';
import { Keyboard, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { Fragment, memo, useId, useState } from 'react';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import styles from './ViewportControlsPopover.module.css';

type MouseButtonKind = 'lmb' | 'mmb' | 'rmb' | 'wheel';

type ShortcutToken =
  | { kind: 'kbd'; text: string }
  | { kind: 'mouse'; button: MouseButtonKind; text: string }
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

function MouseMiniIcon({ button }: { button: MouseButtonKind }) {
  const isMiddle = button === 'mmb' || button === 'wheel';
  const clipId = useId();

  return (
    <svg
      className={styles.mouseMiniIcon}
      viewBox="0 0 20 26"
      width={24}
      height={31}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={2} y={1.5} width={16} height={23} rx={8} />
        </clipPath>
      </defs>

      {/* Base capsule fill */}
      <rect className={styles.mouseMiniBody} x={2} y={1.5} width={16} height={23} rx={8} />

      {/* Active L / R quadrant cleanly clipped to capsule */}
      <g clipPath={`url(#${clipId})`}>
        {button === 'lmb' ? (
          <rect className={styles.mouseMiniActive} x={2} y={1.5} width={8} height={10.5} />
        ) : null}
        {button === 'rmb' ? (
          <rect className={styles.mouseMiniActive} x={10} y={1.5} width={8} height={10.5} />
        ) : null}
      </g>

      {/* Clean T-divider */}
      <line className={styles.mouseMiniDivider} x1={2} y1={12} x2={18} y2={12} />
      <line className={styles.mouseMiniDivider} x1={10} y1={1.5} x2={10} y2={12} />

      {/* Crisp outer capsule stroke */}
      <rect className={styles.mouseMiniOutline} x={2} y={1.5} width={16} height={23} rx={8} />

      {/* Center scroll wheel */}
      <rect
        className={isMiddle ? styles.mouseMiniWheelActive : styles.mouseMiniWheel}
        x={isMiddle ? 7.8 : 8.2}
        y={isMiddle ? 4 : 4.5}
        width={isMiddle ? 4.4 : 3.6}
        height={isMiddle ? 6.4 : 5.6}
        rx={isMiddle ? 2.2 : 1.8}
      />
    </svg>
  );
}

const k = (text: string): ShortcutToken => ({ kind: 'kbd', text });
const m = (button: MouseButtonKind, text: string): ShortcutToken => ({
  kind: 'mouse',
  button,
  text,
});
const g = (text: string): ShortcutToken => ({ kind: 'gesture', text });
const plus: ShortcutToken = { kind: 'sep', text: '+' };
const slash: ShortcutToken = { kind: 'sep', text: '/' };

const CONTROL_GROUPS: ControlShortcutGroup[] = [
  {
    title: 'Camera',
    items: [
      { desc: 'Orbit Camera', tokens: [k('Alt'), plus, m('lmb', 'LMB'), g('Drag')] },
      { desc: 'Pan Camera', tokens: [m('mmb', 'MMB'), g('Drag')] },
      { desc: 'Zoom In / Out', tokens: [m('wheel', 'Wheel')] },
      { desc: 'Fly Camera (Shift: Fast)', tokens: [m('rmb', 'RMB'), plus, k('WASD'), slash, k('Q E')] },
      { desc: 'Focus Selected', tokens: [k('F')] },
    ],
  },
  {
    title: 'Selection & Gizmo',
    items: [
      { desc: 'Select / Marquee', tokens: [m('lmb', 'LMB'), g('Click / Drag')] },
      { desc: 'Multi-Select', tokens: [k('Shift'), slash, k('Ctrl'), plus, m('lmb', 'LMB')] },
      { desc: 'Gizmo Mode', tokens: [k('Q'), k('W'), k('E'), k('R')] },
      { desc: 'Grid Snap', tokens: [k('Ctrl'), plus, m('lmb', 'LMB'), g('Drag')] },
      { desc: 'Duplicate & Move', tokens: [k('Alt'), plus, m('lmb', 'LMB'), g('Gizmo')] },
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
            <Keyboard size={ICON_SIZE.MD} />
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
                              <span className={styles.mouseWrap} aria-label={token.text}>
                                <MouseMiniIcon button={token.button} />
                              </span>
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
