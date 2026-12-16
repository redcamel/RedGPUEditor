import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { EditorTooltip } from '../overlays/EditorTooltip';
import styles from './PanelCard.module.css';
import { usePanelCardOpen } from './panelCardStateStore';
import { ToggleInput } from './ToggleInput';

export interface PanelCardProps {
  title: string;
  storageKey?: string;
  defaultOpen?: boolean;
  icon?: ReactNode;
  active?: boolean;
  toggleChecked?: boolean;
  toggleMixed?: boolean;
  toggleDisabled?: boolean;
  toggleAriaLabel?: string;
  onToggle?: (checked: boolean) => void;
  /** If true, hides body when toggleChecked is false (default true when onToggle is provided). */
  hideBodyWhenDisabled?: boolean;
  meta?: ReactNode;
  showReset?: boolean;
  resetTitle?: string;
  onReset?: () => void;
  dataTestId?: string;
  children: ReactNode;
}

export const PanelCard = memo(function PanelCard({
  title,
  storageKey,
  defaultOpen = true,
  icon,
  active,
  toggleChecked,
  toggleMixed = false,
  toggleDisabled = false,
  toggleAriaLabel,
  onToggle,
  hideBodyWhenDisabled = true,
  meta,
  showReset = false,
  resetTitle,
  onReset,
  dataTestId,
  children,
}: PanelCardProps) {
  const [storedOpen, setStoredOpen] = usePanelCardOpen(storageKey, defaultOpen);
  const [localOpen, setLocalOpen] = useState(defaultOpen);
  const isOpen = storageKey ? storedOpen : localOpen;
  const setOpen = storageKey ? setStoredOpen : setLocalOpen;

  const hasBody = children !== undefined && children !== null && children !== false;
  const isToggleCard = typeof onToggle === 'function';
  const isEnabled = isToggleCard ? Boolean(toggleChecked) && !toggleDisabled : true;
  const canExpand = hasBody && (!isToggleCard || !hideBodyWhenDisabled || isEnabled);

  // Auto-expand when user enables a toggle card (false -> true).
  const prevEnabledRef = useRef<boolean>(isEnabled);
  useEffect(() => {
    if (isToggleCard && !prevEnabledRef.current && isEnabled) {
      setOpen(true);
    }
    prevEnabledRef.current = isEnabled;
  }, [isToggleCard, isEnabled, setOpen]);

  const showBody = canExpand && isOpen;
  const isActiveCard = active ?? (isToggleCard ? isEnabled : false);

  const handleToggleCollapse = () => {
    if (!canExpand) return;
    setOpen(!isOpen);
  };

  return (
    <div
      className={isActiveCard ? `${styles.card} ${styles.cardActive}` : styles.card}
      data-testid={dataTestId}
    >
      <div className={showBody ? styles.header : `${styles.header} ${styles.headerCollapsed}`}>
        <div className={styles.headerLead}>
          <button
            type="button"
            className={styles.chevronBtn}
            disabled={!canExpand}
            aria-expanded={showBody}
            aria-label={`${showBody ? 'Collapse' : 'Expand'} ${title}`}
            onClick={handleToggleCollapse}
          >
            {showBody ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>

          {isToggleCard ? (
            <span onClick={(event) => event.stopPropagation()}>
              <ToggleInput
                checked={Boolean(toggleChecked)}
                mixed={toggleMixed}
                disabled={toggleDisabled}
                ariaLabel={toggleAriaLabel ?? `Toggle ${title}`}
                onChange={onToggle}
              />
            </span>
          ) : null}

          <button
            type="button"
            className={styles.titleBtn}
            disabled={!canExpand}
            aria-expanded={showBody}
            onClick={handleToggleCollapse}
          >
            {icon}
            <span className={styles.titleText}>{title}</span>
          </button>
        </div>

        {meta || (showReset && onReset) ? (
          <div className={styles.headerTrail}>
            {typeof meta === 'string' ? <span className={styles.meta}>{meta}</span> : meta}
            {showReset && onReset ? (
              <EditorTooltip content={resetTitle ?? `Reset ${title}`}>
                <button
                  type="button"
                  className={styles.resetBtn}
                  aria-label={resetTitle ?? `Reset ${title}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onReset();
                  }}
                >
                  <RotateCcw size={12} />
                </button>
              </EditorTooltip>
            ) : null}
          </div>
        ) : null}
      </div>

      {showBody ? <div className={styles.body}>{children}</div> : null}
    </div>
  );
});
