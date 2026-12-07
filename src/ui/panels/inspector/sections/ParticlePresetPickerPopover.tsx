import { ChevronDown, Search, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { memo, useMemo, useState } from 'react';
import {
  PARTICLE_PRESETS,
  type ParticlePresetDefinition,
} from '../../../../editor/core/ParticlePresets';
import type { ParticleColorStopSnapshot } from '../../../../editor/core/ParticleTypes';
import { ParticleIcon } from '../../../components/ParticleIcon';
import { usePresetRevision } from '../../../hooks/usePresetRevision';
import styles from './ParticlePresetPickerPopover.module.css';

export interface ParticlePresetPickerPopoverProps {
  disabled?: boolean;
  onSelectPreset: (presetId: string) => void;
}

const ALL_GROUP = 'all';

function resolveThumbnailUrl(thumbnail: string | undefined): string | null {
  if (!thumbnail) return null;
  const trimmed = thumbnail.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${trimmed.replace(/^\/+/, '')}`;
}

function clampChannel255(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value * 255)));
}

function formatRgba(color: [number, number, number, number], alphaScale: number): string {
  const r = clampChannel255(color[0]);
  const g = clampChannel255(color[1]);
  const b = clampChannel255(color[2]);
  const a = Math.max(0, Math.min(1, color[3] * alphaScale));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

function buildFallbackVisual(preset: ParticlePresetDefinition): {
  background: string;
  iconColor: string;
} {
  const stops: ParticleColorStopSnapshot[] | undefined = preset.patch.colorStops;
  if (!stops || stops.length === 0) {
    return {
      background:
        'radial-gradient(circle at 50% 62%, rgba(251, 113, 133, 0.55) 0%, rgba(11, 13, 18, 0.96) 72%)',
      iconColor: '#fb7185',
    };
  }

  // Pick the most opaque stop as the primary glow hue, and the next stop for the outer halo.
  let coreStop = stops[0];
  for (let i = 1; i < stops.length; i += 1) {
    if (stops[i].color[3] > coreStop.color[3]) {
      coreStop = stops[i];
    }
  }
  const midStop = stops[Math.min(1, stops.length - 1)];
  const tailStop = stops[Math.max(0, stops.length - 2)];

  const coreCss = formatRgba(coreStop.color, 0.85);
  const midCss = formatRgba(midStop.color, 0.42);
  const tailCss = formatRgba(tailStop.color, 0.16);
  const iconColor = `rgb(${clampChannel255(coreStop.color[0])}, ${clampChannel255(coreStop.color[1])}, ${clampChannel255(coreStop.color[2])})`;

  return {
    background: `radial-gradient(circle at 50% 62%, ${coreCss} 0%, ${midCss} 38%, ${tailCss} 68%, #0b0d12 96%)`,
    iconColor,
  };
}

export const ParticlePresetPickerPopover = memo(function ParticlePresetPickerPopover({
  disabled = false,
  onSelectPreset,
}: ParticlePresetPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>(ALL_GROUP);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});
  const presetRevision = usePresetRevision();

  const groups = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (let i = 0; i < PARTICLE_PRESETS.length; i += 1) {
      const g = PARTICLE_PRESETS[i].group;
      if (g && !seen.has(g)) {
        seen.add(g);
        list.push(g);
      }
    }
    return list;
  }, [presetRevision]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPresets = useMemo(() => {
    return PARTICLE_PRESETS.filter((preset) => {
      if (activeGroup !== ALL_GROUP && preset.group !== activeGroup) return false;
      if (!normalizedQuery) return true;
      return (
        preset.label.toLowerCase().includes(normalizedQuery) ||
        preset.group.toLowerCase().includes(normalizedQuery) ||
        preset.description.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeGroup, normalizedQuery, presetRevision]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled && nextOpen) return;
    setOpen(nextOpen);
    if (!nextOpen) {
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
          data-testid="particle-preset-select"
          aria-label="Apply particle VFX preset"
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <span className={styles.triggerLabel}>Apply VFX Preset...</span>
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
              placeholder="Search VFX presets..."
              aria-label="Search particle VFX presets"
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

          <div className={styles.tabs} role="tablist" aria-label="Particle Preset Categories">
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

          {filteredPresets.length === 0 ? (
            <div className={styles.emptyState}>No matching presets</div>
          ) : (
            <div className={styles.grid} role="listbox" aria-label="Particle VFX Presets">
              {filteredPresets.map((preset) => {
                const thumbUrl = failedThumbs[preset.id]
                  ? null
                  : resolveThumbnailUrl(preset.thumbnail);
                const fallback = thumbUrl ? null : buildFallbackVisual(preset);

                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className={styles.card}
                    title={preset.description}
                    data-testid={`particle-preset-${preset.id}`}
                    onClick={() => {
                      onSelectPreset(preset.id);
                      setOpen(false);
                      setSearchQuery('');
                    }}
                  >
                    <span className={styles.cardThumb}>
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt=""
                          className={styles.cardThumbImg}
                          onError={() =>
                            setFailedThumbs((prev) =>
                              prev[preset.id] ? prev : { ...prev, [preset.id]: true }
                            )
                          }
                        />
                      ) : (
                        <span
                          className={styles.fallbackPreview}
                          style={{ background: fallback?.background }}
                          aria-hidden="true"
                        >
                          <span
                            className={styles.fallbackIcon}
                            style={{ color: fallback?.iconColor }}
                          >
                            <ParticleIcon size={26} />
                          </span>
                        </span>
                      )}
                      {activeGroup === ALL_GROUP && preset.group ? (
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
