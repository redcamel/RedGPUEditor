import { ICON_SIZE } from '../../iconSizes';
import { ChevronDown, Search, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useMemo, useState, type ReactNode } from 'react';
import styles from './PresetPickerPopover.module.css';

export interface PresetPickerItem {
  id: string;
  label: string;
  group: string;
  description?: string;
}

export type PresetThumbBackdrop = 'dark' | 'white' | 'checker';

export interface PresetPickerPopoverProps<T extends PresetPickerItem> {
  items: T[];
  revision?: number;
  disabled?: boolean;
  columns?: 3 | 4;
  triggerLabel: string;
  triggerAriaLabel: string;
  triggerTestId?: string;
  searchPlaceholder?: string;
  searchAriaLabel: string;
  tabsAriaLabel: string;
  listboxAriaLabel: string;
  getCardTestId?: (item: T) => string;
  getThumbBackdrop?: (item: T) => PresetThumbBackdrop;
  renderThumb: (item: T) => ReactNode;
  onOpen?: () => void;
  onSelectPreset: (presetId: string) => void;
}

const ALL_GROUP = 'all';

export { styles as presetPickerStyles };

export function PresetPickerPopover<T extends PresetPickerItem>({
  items,
  revision = 0,
  disabled = false,
  columns = 4,
  triggerLabel,
  triggerAriaLabel,
  triggerTestId,
  searchPlaceholder = 'Search presets...',
  searchAriaLabel,
  tabsAriaLabel,
  listboxAriaLabel,
  getCardTestId,
  getThumbBackdrop,
  renderThumb,
  onOpen,
  onSelectPreset,
}: PresetPickerPopoverProps<T>) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>(ALL_GROUP);

  const groups = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const g = items[i].group;
      if (g && !seen.has(g)) {
        seen.add(g);
        list.push(g);
      }
    }
    return list;
  }, [items, revision]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (activeGroup !== ALL_GROUP && item.group !== activeGroup) return false;
      if (!normalizedQuery) return true;
      return (
        item.label.toLowerCase().includes(normalizedQuery) ||
        item.group.toLowerCase().includes(normalizedQuery) ||
        Boolean(item.description && item.description.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [items, activeGroup, normalizedQuery, revision]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled && nextOpen) return;
    setOpen(nextOpen);
    if (nextOpen) {
      onOpen?.();
    } else {
      setSearchQuery('');
      setActiveGroup(ALL_GROUP);
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={open ? `${styles.trigger} ${styles.triggerOpen}` : styles.trigger}
          disabled={disabled}
          data-testid={triggerTestId}
          aria-label={triggerAriaLabel}
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <span className={styles.triggerLabel}>{triggerLabel}</span>
          <ChevronDown
            size={12}
            className={open ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron}
          />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          className={columns === 3 ? `${styles.popover} ${styles.popoverCols3}` : styles.popover}
          side="bottom"
          align="end"
          sideOffset={6}
          collisionPadding={10}
        >
          <div className={styles.searchBar}>
            <Search size={ICON_SIZE.SM} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder={searchPlaceholder}
              aria-label={searchAriaLabel}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setOpen(false);
                  setSearchQuery('');
                }
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                className={styles.searchClearBtn}
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
              >
                <X size={12} />
              </button>
            ) : null}
            <span className={styles.countBadge}>{filteredItems.length}</span>
          </div>

          <div className={styles.tabs} role="tablist" aria-label={tabsAriaLabel}>
            <button
              type="button"
              role="tab"
              aria-selected={activeGroup === ALL_GROUP}
              className={
                activeGroup === ALL_GROUP ? `${styles.tab} ${styles.tabActive}` : styles.tab
              }
              onClick={() => setActiveGroup(ALL_GROUP)}
            >
              All
            </button>
            {groups.map((group) => (
              <button
                key={group}
                type="button"
                role="tab"
                aria-selected={activeGroup === group}
                className={
                  activeGroup === group ? `${styles.tab} ${styles.tabActive}` : styles.tab
                }
                onClick={() => setActiveGroup(group)}
              >
                {group}
              </button>
            ))}
          </div>

          {filteredItems.length === 0 ? (
            <div className={styles.emptyState}>No matching presets</div>
          ) : (
            <div
              className={columns === 3 ? `${styles.grid} ${styles.gridCols3}` : styles.grid}
              role="listbox"
              aria-label={listboxAriaLabel}
            >
              {filteredItems.map((item) => {
                const backdrop = getThumbBackdrop ? getThumbBackdrop(item) : 'dark';
                const thumbClass =
                  backdrop === 'white'
                    ? `${styles.cardThumb} ${styles.cardThumbWhite}`
                    : backdrop === 'checker'
                      ? `${styles.cardThumb} ${styles.cardThumbChecker}`
                      : styles.cardThumb;

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className={styles.card}
                    title={item.description}
                    data-testid={getCardTestId ? getCardTestId(item) : undefined}
                    onClick={() => {
                      onSelectPreset(item.id);
                      setOpen(false);
                      setSearchQuery('');
                    }}
                  >
                    <span className={thumbClass}>
                      {renderThumb(item)}
                      {activeGroup === ALL_GROUP && item.group ? (
                        <span className={styles.groupBadge}>{item.group}</span>
                      ) : null}
                    </span>
                    <span className={styles.cardLabel}>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
