import { Check, ChevronDown } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import styles from './SelectInput.module.css';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  triggerLabel?: string;
  icon?: ReactNode;
  group?: string;
  disabled?: boolean;
}

export type SelectVariant = 'field' | 'compact' | 'inline';

export interface SelectInputProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  title?: string;
  placeholder?: string;
  disabled?: boolean;
  variant?: SelectVariant;
  menuMinWidth?: number;
  align?: 'start' | 'end';
  dataTestId?: string;
}

const DEFAULT_MENU_MIN_WIDTH = 136;
const MENU_MAX_HEIGHT = 260;
const VIEWPORT_PADDING = 8;

let activeSelectClose: (() => void) | null = null;

function findNextEnabledIndex<T extends string>(
  options: SelectOption<T>[],
  startIndex: number,
  direction: 1 | -1
): number {
  const count = options.length;
  if (count === 0) return -1;

  for (let step = 0; step < count; step += 1) {
    const idx = (startIndex + step * direction + count) % count;
    if (!options[idx].disabled) {
      return idx;
    }
  }
  return -1;
}

export function SelectInput<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  title,
  placeholder = '',
  disabled = false,
  variant = 'field',
  menuMinWidth = DEFAULT_MENU_MIN_WIDTH,
  align = 'start',
  dataTestId,
}: SelectInputProps<T>) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const suppressClickForKeyRef = useRef<'Enter' | ' ' | null>(null);
  const clearSuppressTimerRef = useRef<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});

  const selectedIndex = useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value]
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const triggerText = selectedOption?.triggerLabel ?? selectedOption?.label ?? placeholder;

  const clearSuppressClick = useCallback(() => {
    if (clearSuppressTimerRef.current !== null) {
      window.clearTimeout(clearSuppressTimerRef.current);
      clearSuppressTimerRef.current = null;
    }
    suppressClickForKeyRef.current = null;
  }, []);

  const scheduleClearSuppressClick = useCallback((delayMs: number = 0) => {
    if (clearSuppressTimerRef.current !== null) {
      window.clearTimeout(clearSuppressTimerRef.current);
    }
    clearSuppressTimerRef.current = window.setTimeout(() => {
      suppressClickForKeyRef.current = null;
      clearSuppressTimerRef.current = null;
    }, delayMs);
  }, []);

  const closeFromOutside = useCallback(() => {
    setIsOpen(false);
  }, []);

  const closeMenu = useCallback(
    (refocusTrigger: boolean = false) => {
      if (activeSelectClose === closeFromOutside) {
        activeSelectClose = null;
      }
      setIsOpen(false);
      if (refocusTrigger) {
        triggerRef.current?.focus();
      }
    },
    [closeFromOutside]
  );

  useEffect(() => {
    return () => {
      if (activeSelectClose === closeFromOutside) {
        activeSelectClose = null;
      }
      if (clearSuppressTimerRef.current !== null) {
        window.clearTimeout(clearSuppressTimerRef.current);
        clearSuppressTimerRef.current = null;
      }
    };
  }, [closeFromOutside]);

  const commitIndex = useCallback(
    (index: number) => {
      const targetOption = options[index];
      if (!targetOption || targetOption.disabled) return;
      if (targetOption.value !== value) {
        onChange(targetOption.value);
      }
      closeMenu(true);
    },
    [closeMenu, onChange, options, value]
  );

  const openMenu = useCallback(
    (initialDirection?: 1 | -1) => {
      if (disabled || options.length === 0) return;

      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect && typeof window !== 'undefined') {
        const menuWidth = Math.max(Math.ceil(rect.width), menuMinWidth);
        const rawLeft = align === 'end' ? rect.right - menuWidth : rect.left;
        const clampedLeft = Math.max(
          VIEWPORT_PADDING,
          Math.min(rawLeft, window.innerWidth - menuWidth - VIEWPORT_PADDING)
        );

        const spaceBelow = Math.max(80, window.innerHeight - rect.bottom - VIEWPORT_PADDING);
        const spaceAbove = Math.max(80, rect.top - VIEWPORT_PADDING);
        const estimatedHeight = Math.min(MENU_MAX_HEIGHT, options.length * 26 + 12);
        const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

        setMenuStyle(
          openUpward
            ? {
                left: `${clampedLeft}px`,
                width: `${menuWidth}px`,
                bottom: `${window.innerHeight - rect.top + 4}px`,
                maxHeight: `${Math.min(MENU_MAX_HEIGHT, spaceAbove)}px`,
              }
            : {
                left: `${clampedLeft}px`,
                width: `${menuWidth}px`,
                top: `${rect.bottom + 4}px`,
                maxHeight: `${Math.min(MENU_MAX_HEIGHT, spaceBelow)}px`,
              }
        );
      }

      let nextActive =
        selectedIndex >= 0 && !options[selectedIndex]?.disabled
          ? selectedIndex
          : findNextEnabledIndex(options, 0, 1);

      if (initialDirection) {
        const seed = selectedIndex >= 0 ? selectedIndex : initialDirection === 1 ? -1 : 0;
        const stepped = findNextEnabledIndex(options, seed + initialDirection, initialDirection);
        if (stepped >= 0) {
          nextActive = stepped;
        }
      }

      if (activeSelectClose && activeSelectClose !== closeFromOutside) {
        activeSelectClose();
      }
      activeSelectClose = closeFromOutside;

      setActiveIndex(nextActive);
      setIsOpen(true);
    },
    [align, closeFromOutside, disabled, menuMinWidth, options, selectedIndex]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        (triggerRef.current && target && triggerRef.current.contains(target)) ||
        (menuRef.current && target && menuRef.current.contains(target))
      ) {
        return;
      }
      closeMenu(false);
    };

    const handleScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (menuRef.current && target && menuRef.current.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleResize = () => {
      closeMenu(false);
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      }

      if (event.key === 'Tab') {
        closeMenu(false);
        return;
      }

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        setActiveIndex((prev) => findNextEnabledIndex(options, prev + 1, 1));
        return;
      }

      if (event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        setActiveIndex((prev) =>
          findNextEnabledIndex(options, prev >= 0 ? prev - 1 : options.length - 1, -1)
        );
        return;
      }

      if (event.key === 'Home') {
        event.preventDefault();
        event.stopPropagation();
        setActiveIndex(findNextEnabledIndex(options, 0, 1));
        return;
      }

      if (event.key === 'End') {
        event.preventDefault();
        event.stopPropagation();
        setActiveIndex(findNextEnabledIndex(options, options.length - 1, -1));
        return;
      }

      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        suppressClickForKeyRef.current = event.key;
        if (event.key === 'Enter') {
          scheduleClearSuppressClick(120);
        }
        if (activeIndex >= 0) {
          commitIndex(activeIndex);
        } else {
          closeMenu(true);
        }
      }
    };

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [activeIndex, closeMenu, commitIndex, isOpen, options, scheduleClearSuppressClick]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !menuRef.current) return;
    const optionEls = menuRef.current.querySelectorAll<HTMLButtonElement>('[role="option"]');
    optionEls[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled || isOpen) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      openMenu(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      openMenu(-1);
    }
  };

  const triggerClassName = [
    styles.trigger,
    variant === 'compact' ? styles.triggerCompact : '',
    variant === 'inline' ? styles.triggerInline : '',
    isOpen ? styles.triggerOpen : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        data-testid={dataTestId}
        className={triggerClassName}
        onClick={(event) => {
          if (suppressClickForKeyRef.current && event.detail === 0) {
            clearSuppressClick();
            return;
          }
          clearSuppressClick();
          if (isOpen) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        onKeyUp={(event) => {
          if (suppressClickForKeyRef.current && event.key === suppressClickForKeyRef.current) {
            if (event.key === ' ') {
              event.preventDefault();
            }
            scheduleClearSuppressClick(0);
          }
        }}
        onBlur={clearSuppressClick}
      >
        <span className={styles.triggerLabel}>{triggerText}</span>
        <span className={isOpen ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron}>
          <ChevronDown size={13} />
        </span>
      </button>

      {isOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              className={styles.menu}
              style={menuStyle}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              {options.map((opt, index) => {
                const prevGroup = index > 0 ? options[index - 1].group : undefined;
                const showGroupHeader = Boolean(opt.group && opt.group !== prevGroup);
                const showDivider = index > 0 && opt.group !== prevGroup && Boolean(opt.group || prevGroup);
                const isSelected = opt.value === value;
                const isHighlighted = index === activeIndex;

                const optionClassName = [
                  styles.option,
                  isHighlighted && !opt.disabled ? styles.optionHighlighted : '',
                  isSelected ? styles.optionSelected : '',
                  opt.disabled ? styles.optionDisabled : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <div key={opt.value}>
                    {showDivider ? <div className={styles.groupDivider} /> : null}
                    {showGroupHeader ? (
                      <div className={styles.groupLabel}>{opt.group}</div>
                    ) : null}
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      className={optionClassName}
                      onMouseEnter={() => {
                        if (!opt.disabled) {
                          setActiveIndex(index);
                        }
                      }}
                      onClick={() => commitIndex(index)}
                    >
                      {opt.icon ? <span className={styles.optionIcon}>{opt.icon}</span> : null}
                      <span className={styles.optionLabel}>{opt.label}</span>
                      <span className={styles.optionCheck}>
                        {isSelected ? <Check size={14} /> : null}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
