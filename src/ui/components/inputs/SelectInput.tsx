import { ICON_SIZE } from '../../iconSizes';
import { Check, ChevronDown } from 'lucide-react';
import { Select } from 'radix-ui';
import { Fragment, useMemo, type CSSProperties, type ReactNode } from 'react';
import { EditorTooltip } from '../overlays/EditorTooltip';
import styles from './SelectInput.module.css';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  triggerLabel?: string;
  badge?: string;
  icon?: ReactNode;
  group?: string;
  disabled?: boolean;
}

export type SelectVariant = 'field' | 'compact' | 'inline';

export interface SelectInputProps<T extends string = string> {
  value: T;
  mixed?: boolean;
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
  inModal?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const DEFAULT_MENU_MIN_WIDTH = 136;
const EMPTY_VALUE_SENTINEL = '__REDGPU_EMPTY_SELECT_VALUE__';

function encodeValue(raw: string): string {
  return raw === '' ? EMPTY_VALUE_SENTINEL : raw;
}

function decodeValue<T extends string>(encoded: string): T {
  return (encoded === EMPTY_VALUE_SENTINEL ? '' : encoded) as T;
}

interface OptionGroupBucket<T extends string> {
  group?: string;
  items: SelectOption<T>[];
}

export function SelectInput<T extends string = string>({
  value,
  mixed = false,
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
  inModal = false,
  onOpenChange,
}: SelectInputProps<T>) {
  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const buckets = useMemo<OptionGroupBucket<T>[]>(() => {
    const result: OptionGroupBucket<T>[] = [];
    for (let i = 0; i < options.length; i += 1) {
      const opt = options[i];
      const prev = result[result.length - 1];
      if (prev && prev.group === opt.group) {
        prev.items.push(opt);
      } else {
        result.push({ group: opt.group, items: [opt] });
      }
    }
    return result;
  }, [options]);

  const triggerText = mixed
    ? 'Mixed (—)'
    : (selectedOption?.triggerLabel ?? selectedOption?.label ?? placeholder);
  const hasSelectedOption = !mixed && selectedOption !== undefined;
  const triggerClassName = [
    styles.trigger,
    variant === 'compact' ? styles.triggerCompact : '',
    variant === 'inline' ? styles.triggerInline : '',
  ]
    .filter(Boolean)
    .join(' ');

  const contentStyle = {
    '--select-menu-min-width': `${menuMinWidth}px`,
    ...(inModal ? { '--select-menu-z-index': 'calc(var(--ed-z-modal) + 10)' } : null),
  } as CSSProperties;

  return (
    <Select.Root
      value={hasSelectedOption ? encodeValue(value) : ''}
      disabled={disabled || options.length === 0}
      onOpenChange={onOpenChange}
      onValueChange={(nextEncoded) => {
        const nextValue = decodeValue<T>(nextEncoded);
        if (mixed || nextValue !== value) {
          onChange(nextValue);
        }
      }}
    >
      <EditorTooltip content={title} disabled={!title}>
        <Select.Trigger
          aria-label={ariaLabel}
          data-testid={dataTestId}
          className={triggerClassName}
        >
          {!mixed && selectedOption?.icon ? (
            <span className={styles.triggerIcon}>{selectedOption.icon}</span>
          ) : null}
          <span className={styles.triggerLabel}>{triggerText}</span>
          <Select.Icon className={styles.chevron}>
            <ChevronDown size={ICON_SIZE.SM} />
          </Select.Icon>
        </Select.Trigger>
      </EditorTooltip>

      <Select.Portal>
        <Select.Content
          position="popper"
          side="bottom"
          sideOffset={4}
          align={align}
          collisionPadding={8}
          className={styles.menu}
          style={contentStyle}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          <Select.Viewport className={styles.viewport}>
            {buckets.map((bucket, bucketIndex) => {
              const showDivider = bucketIndex > 0;
              const itemsNode = bucket.items.map((opt) => (
                <Select.Item
                  key={encodeValue(opt.value)}
                  value={encodeValue(opt.value)}
                  disabled={opt.disabled}
                  className={styles.option}
                >
                  {opt.icon ? <span className={styles.optionIcon}>{opt.icon}</span> : null}
                  <Select.ItemText>
                    <span className={styles.optionLabel}>{opt.label}</span>
                  </Select.ItemText>
                  {opt.badge ? <span className={styles.optionBadge}>{opt.badge}</span> : null}
                  <Select.ItemIndicator className={styles.optionCheck}>
                    <Check size={14} />
                  </Select.ItemIndicator>
                </Select.Item>
              ));

              if (bucket.group) {
                return (
                  <Fragment key={`group-${bucketIndex}-${bucket.group}`}>
                    {showDivider ? <Select.Separator className={styles.groupDivider} /> : null}
                    <Select.Group>
                      <Select.Label className={styles.groupLabel}>{bucket.group}</Select.Label>
                      {itemsNode}
                    </Select.Group>
                  </Fragment>
                );
              }

              return (
                <Fragment key={`ungrouped-${bucketIndex}`}>
                  {showDivider ? <Select.Separator className={styles.groupDivider} /> : null}
                  {itemsNode}
                </Fragment>
              );
            })}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
