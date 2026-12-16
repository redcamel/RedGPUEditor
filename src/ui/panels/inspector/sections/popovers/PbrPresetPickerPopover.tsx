import { memo } from 'react';
import { PBR_PRESETS, type PbrPresetDefinition } from '../../../../../editor/core/PbrPresets';
import { PREVIEW_BACKDROP } from '../../../../../editor/viewport/material/OffscreenPreviewRenderer';
import {
  PresetPickerPopover,
  presetPickerStyles,
  type PresetThumbBackdrop,
} from '../../../../components/overlays/PresetPickerPopover';
import { usePresetRevision } from '../../../../hooks/usePresetRevision';

export interface PbrPresetPickerPopoverProps {
  disabled?: boolean;
  thumbnails: Record<string, string>;
  onEnsureThumbnails: () => void;
  onSelectPreset: (presetId: string) => void;
}

function resolvePbrBackdrop(preset: PbrPresetDefinition): PresetThumbBackdrop {
  if (preset.previewBackdrop === PREVIEW_BACKDROP.WHITE) return 'white';
  if (preset.previewBackdrop === PREVIEW_BACKDROP.CHECKER) return 'checker';
  return 'dark';
}

export const PbrPresetPickerPopover = memo(function PbrPresetPickerPopover({
  disabled = false,
  thumbnails,
  onEnsureThumbnails,
  onSelectPreset,
}: PbrPresetPickerPopoverProps) {
  const presetRevision = usePresetRevision();

  return (
    <PresetPickerPopover
      items={PBR_PRESETS}
      revision={presetRevision}
      disabled={disabled}
      columns={4}
      triggerLabel="Apply Preset..."
      triggerAriaLabel="Material PBR Preset"
      triggerTestId="pbr-preset-select"
      searchPlaceholder="Search presets..."
      searchAriaLabel="Search PBR presets"
      tabsAriaLabel="PBR Preset Categories"
      listboxAriaLabel="PBR Material Presets"
      getThumbBackdrop={resolvePbrBackdrop}
      onOpen={onEnsureThumbnails}
      onSelectPreset={onSelectPreset}
      renderThumb={(preset) => {
        const thumbUrl = thumbnails[preset.id];
        return thumbUrl ? (
          <img src={thumbUrl} alt="" className={presetPickerStyles.cardThumbImg} />
        ) : (
          <span className={presetPickerStyles.cardPlaceholder} aria-hidden="true" />
        );
      }}
    />
  );
});
