import { ICON_SIZE } from '../../../../iconSizes';
import { memo, useState } from 'react';
import {
  PARTICLE_PRESETS,
  type ParticlePresetDefinition,
} from '../../../../../editor/core/ParticlePresets';
import type { ParticleColorStopSnapshot } from '../../../../../editor/core/ParticleTypes';
import { ParticleIcon } from '../../../../components/previews/ParticleIcon';
import { PresetPickerPopover, presetPickerStyles } from '../../../../components/overlays/PresetPickerPopover';
import { usePresetRevision } from '../../../../hooks/usePresetRevision';

export interface ParticlePresetPickerPopoverProps {
  disabled?: boolean;
  onSelectPreset: (presetId: string) => void;
}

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
        'radial-gradient(circle at 50% 62%, rgba(91, 138, 240, 0.5) 0%, rgba(11, 13, 18, 0.96) 72%)',
      iconColor: '#5b8af0',
    };
  }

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
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});
  const presetRevision = usePresetRevision();

  return (
    <PresetPickerPopover
      items={PARTICLE_PRESETS}
      revision={presetRevision}
      disabled={disabled}
      columns={3}
      triggerLabel="Apply VFX Preset..."
      triggerAriaLabel="Apply particle VFX preset"
      triggerTestId="particle-preset-select"
      searchPlaceholder="Search VFX presets..."
      searchAriaLabel="Search particle VFX presets"
      tabsAriaLabel="Particle Preset Categories"
      listboxAriaLabel="Particle VFX Presets"
      getCardTestId={(preset) => `particle-preset-${preset.id}`}
      onSelectPreset={onSelectPreset}
      renderThumb={(preset) => {
        const thumbUrl = failedThumbs[preset.id]
          ? null
          : resolveThumbnailUrl(preset.thumbnail);
        if (thumbUrl) {
          return (
            <img
              src={thumbUrl}
              alt=""
              className={presetPickerStyles.cardThumbImg}
              onError={() =>
                setFailedThumbs((prev) =>
                  prev[preset.id] ? prev : { ...prev, [preset.id]: true }
                )
              }
            />
          );
        }
        const fallback = buildFallbackVisual(preset);
        return (
          <span
            className={presetPickerStyles.fallbackPreview}
            style={{ background: fallback.background }}
            aria-hidden="true"
          >
            <span
              className={presetPickerStyles.fallbackIcon}
              style={{ color: fallback.iconColor }}
            >
              <ParticleIcon size={ICON_SIZE.LG} />
            </span>
          </span>
        );
      }}
    />
  );
});
