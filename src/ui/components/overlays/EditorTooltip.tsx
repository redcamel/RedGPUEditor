import { Tooltip } from 'radix-ui';
import type { ComponentPropsWithoutRef, ReactElement, ReactNode, Ref } from 'react';
import styles from './EditorTooltip.module.css';

export interface EditorTooltipProviderProps {
  delayDuration?: number;
  skipDelayDuration?: number;
  children: ReactNode;
}

export function EditorTooltipProvider({
  delayDuration = 350,
  skipDelayDuration = 150,
  children,
}: EditorTooltipProviderProps) {
  return (
    <Tooltip.Provider
      delayDuration={delayDuration}
      skipDelayDuration={skipDelayDuration}
      disableHoverableContent
    >
      {children}
    </Tooltip.Provider>
  );
}

export interface EditorTooltipProps
  extends Omit<ComponentPropsWithoutRef<typeof Tooltip.Trigger>, 'children' | 'content' | 'asChild'> {
  ref?: Ref<HTMLButtonElement>;
  content: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
  disabled?: boolean;
  children: ReactElement;
}

export function EditorTooltip({
  ref,
  content,
  side = 'top',
  align = 'center',
  sideOffset = 6,
  disabled = false,
  children,
  ...triggerProps
}: EditorTooltipProps) {
  if (disabled || !content) {
    return children;
  }

  return (
    <Tooltip.Root>
      <Tooltip.Trigger ref={ref} asChild {...triggerProps}>
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          className={styles.content}
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={8}
        >
          {content}
          <Tooltip.Arrow asChild width={10} height={6}>
            <svg className={styles.arrow} viewBox="0 0 10 6" width={10} height={6} aria-hidden="true">
              <polygon
                className={styles.arrowFill}
                points="0.5,0 9.5,0 9.5,1 5,5.2 0.5,1"
              />
              <path
                className={styles.arrowStroke}
                d="M0.5 0.5 L5 5 L9.5 0.5"
              />
            </svg>
          </Tooltip.Arrow>
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export interface TooltipHintItem {
  action: string;
  description: string;
}

export interface StructuredTooltipProps {
  title: string;
  badge?: string;
  hints: TooltipHintItem[];
}

export function StructuredTooltipContent({ title, badge, hints }: StructuredTooltipProps) {
  return (
    <div className={styles.structured}>
      <div className={styles.titleRow}>
        <span className={styles.title}>{title}</span>
        {badge ? <span className={styles.badge}>{badge}</span> : null}
      </div>
      {hints.length > 0 ? (
        <div className={styles.hintList}>
          {hints.map((hint, idx) => (
            <div key={idx} className={styles.hintRow}>
              <span className={styles.hintKey}>{hint.action}</span>
              <span className={styles.hintDesc}>{hint.description}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
