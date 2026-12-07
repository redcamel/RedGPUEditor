import { ChevronDown, Search, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { memo, useMemo, useState } from 'react';
import { PBR_PRESETS, type PbrPresetDefinition } from '../../../../editor/core/PbrPresets';
import { PREVIEW_BACKDROP } from '../../../../editor/viewport/OffscreenPreviewRenderer';
import { usePresetRevision } from '../../../hooks/usePresetRevision';
import styles from './PbrPresetPickerPopover.module.css';

export interface PbrPresetPickerPopoverProps {
  disabled?: boolean;
  thumbnails: Record<string, string>;
  onEnsureThumbnails: () => void;
  onSelectPreset: (presetId: string) => void;
}

type GroupFilter = 'all' | PbrPresetDefinition['group'];

export const PbrPresetPickerPopover = memo(function PbrPresetPickerPopover({
  disabled = false,
  thumbnails,
  onEnsureThumbnails,
  onSelectPreset,
}: PbrPresetPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<GroupFilter>('all');
  const presetRevision = usePresetRevision();

  const groups = useMemo(() => {
    const seen = new Set<PbrPresetDefinition['group']>();
    const list: PbrPresetDefinition['group'][] = [];
    for (let i = 0; i < PBR_PRESETS.length; i += 1) {
      const g = PBR_PRESETS[i].group;
      if (!seen.has(g)) {
        seen.add(g);
        list.push(g);
      }
    }
    return list;
  }, [presetRevision]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPresets = useMemo(() => {
    return PBR_PRESETS.filter((preset) => {
      if (activeGroup !== 'all' && preset.group !== activeGroup) return false;
      if (!normalizedQuery) return true;
      return (
        preset.label.toLowerCase().includes(normalizedQuery) ||
        preset.group.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeGroup, normalizedQuery, presetRevision]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled && nextOpen) return;
    setOpen(nextOpen);
    if (nextOpen) {
      onEnsureThumbnails();
    } else {
      setSearchQuery('');
      setActiveGroup('all');
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={open ? `${styles.trigger} ${styles.triggerOpen}` : styles.trigger}
          disabled={disabled}
          data-testid="pbr-preset-select"
          aria-label="Material PBR Preset"
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <span className={styles.triggerLabel}>Apply Preset...</span>
          <ChevronDown
            size={12}
            className={open ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron}
          />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          className={styles.popover}
          side="bottom"
          align="end"
          sideOffset={6}
          collisionPadding={10}
        >
          <div className={styles.searchBar}>
            <Search size={13} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search presets..."
              aria-label="Search PBR presets"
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
            <span className={styles.countBadge}>{filteredPresets.length}</span>
          </div>

          <div className={styles.tabs} role="tablist" aria-label="PBR Preset Categories">
            <button
              type="button"
              role="tab"
              aria-selected={activeGroup === 'all'}
              className={activeGroup === 'all' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
              onClick={() => setActiveGroup('all')}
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

          {filteredPresets.length === 0 ? (
            <div className={styles.emptyState}>No matching presets</div>
          ) : (
            <div className={styles.grid} role="listbox" aria-label="PBR Material Presets">
              {filteredPresets.map((preset) => {
                const thumbUrl = thumbnails[preset.id];
                const thumbClass =
                  preset.previewBackdrop === PREVIEW_BACKDROP.WHITE
                    ? `${styles.cardThumb} ${styles.cardThumbWhite}`
                    : preset.previewBackdrop === PREVIEW_BACKDROP.CHECKER
                      ? `${styles.cardThumb} ${styles.cardThumbChecker}`
                      : styles.cardThumb;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className={styles.card}
                    onClick={() => {
                      onSelectPreset(preset.id);
                      setOpen(false);
                      setSearchQuery('');
                    }}
                  >
                    <span className={thumbClass}>
                      {thumbUrl ? (
                        <img src={thumbUrl} alt="" className={styles.cardThumbImg} />
                      ) : (
                        <span className={styles.cardPlaceholder} aria-hidden="true" />
                      )}
                      {activeGroup === 'all' ? (
                        <span className={styles.groupBadge}>{preset.group}</span>
                      ) : null}
                    </span>
                    <span className={styles.cardLabel}>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
});
