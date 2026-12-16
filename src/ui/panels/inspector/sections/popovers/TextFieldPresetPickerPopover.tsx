import { memo, useMemo } from 'react';
import { textFieldPresetsStore } from '../../../../../editor/core/PresetStore';
import type { TextFieldPresetDefinition } from '../../../../../editor/core/PresetTypes';
import {
  getTextFieldBorderRadiusCorners,
  isSameTextFieldBorderRadius,
  type TextField3DSnapshot,
  type TextFieldBorderRadius,
} from '../../../../../editor/core/RuntimeSimulationTypes';
import { PresetPickerPopover } from '../../../../components/overlays/PresetPickerPopover';
import { usePresetRevision } from '../../../../hooks/usePresetRevision';

const PRESET_REFERENCE_FONT_SIZE = 72;

export type TextFieldCommonSnapshot = Omit<
  TextField3DSnapshot,
  'useBillboard' | 'usePixelSize' | 'worldSize'
>;

export interface TextFieldPresetPickerPopoverProps {
  matchedPresetId: string;
  disabled?: boolean;
  onSelectPreset: (presetId: string) => void;
}

function scaleRadiusValue(value: TextFieldBorderRadius, scale: number): TextFieldBorderRadius {
  const clampR = (n: number) => Math.max(0, Math.min(64, Math.round(n * scale)));
  if (Array.isArray(value)) {
    const tl = clampR(value[0]);
    const tr = clampR(value[1]);
    const br = clampR(value[2]);
    const bl = clampR(value[3]);
    return tl === tr && tr === br && br === bl ? tl : [tl, tr, br, bl];
  }
  return clampR(value);
}

export function resolveTextFieldPresetPatch(
  preset: TextFieldPresetDefinition,
  fontSize: number
): Partial<TextFieldCommonSnapshot> {
  const p = preset.patch;
  const safeFont = Number.isFinite(fontSize) && fontSize > 0 ? fontSize : PRESET_REFERENCE_FONT_SIZE;
  const scale = safeFont / PRESET_REFERENCE_FONT_SIZE;

  const next: Partial<TextFieldCommonSnapshot> = { ...p };
  if (p.padding !== undefined) {
    next.padding = Math.max(0, Math.min(128, Math.round(p.padding * scale)));
  }
  if (p.borderRadius !== undefined) {
    next.borderRadius = scaleRadiusValue(p.borderRadius, scale);
  }
  if (p.borderWidth !== undefined) {
    next.borderWidth =
      p.borderWidth <= 0 ? 0 : Math.max(1, Math.min(16, Math.round(p.borderWidth * scale)));
  }
  return next;
}

export function detectMatchingTextFieldPresetId(state: TextFieldCommonSnapshot): string {
  for (let i = 0; i < textFieldPresetsStore.length; i += 1) {
    const preset = textFieldPresetsStore[i];
    const p = resolveTextFieldPresetPatch(preset, state.fontSize);
    const matches =
      (p.fontWeight === undefined || state.fontWeight === p.fontWeight) &&
      (p.fontStyle === undefined || state.fontStyle === p.fontStyle) &&
      (p.color === undefined || state.color.toLowerCase() === p.color.toLowerCase()) &&
      (p.background === undefined ||
        state.background.toLowerCase() === p.background.toLowerCase()) &&
      (p.backgroundOpacity === undefined ||
        Math.abs(state.backgroundOpacity - p.backgroundOpacity) < 0.02) &&
      (p.borderWidth === undefined || state.borderWidth === p.borderWidth) &&
      (p.borderColor === undefined ||
        (state.borderWidth === 0 && p.borderWidth === 0) ||
        state.borderColor.toLowerCase() === p.borderColor.toLowerCase()) &&
      (p.padding === undefined || state.padding === p.padding) &&
      (p.borderRadius === undefined ||
        isSameTextFieldBorderRadius(state.borderRadius, p.borderRadius));
    if (matches) return preset.id;
  }
  return '';
}

function hexToRgbaCss(hex: string, opacity: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(15, 23, 42, ${opacity.toFixed(2)})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, opacity)).toFixed(2)})`;
}

function renderTextFieldThumb(preset: TextFieldPresetDefinition) {
  const p = preset.patch;
  const color = p.color ?? '#ffffff';
  const bgHex = p.background ?? '#0f172a';
  const bgOpacity = p.backgroundOpacity ?? 0;
  const [tl, tr, br, bl] = getTextFieldBorderRadiusCorners(p.borderRadius ?? 0);
  const scaleCorner = (v: number) => `${Math.min(14, Math.round(v * 0.35))}px`;
  const radiusCss =
    tl === tr && tr === br && br === bl
      ? scaleCorner(tl)
      : `${scaleCorner(tl)} ${scaleCorner(tr)} ${scaleCorner(br)} ${scaleCorner(bl)}`;
  const hasBg = bgOpacity > 0.02;
  const borderW = p.borderWidth ?? 0;
  const borderColor = p.borderColor ?? '#ffffff';
  const hasBox = hasBg || borderW > 0;
  const padX = hasBox ? Math.max(8, Math.min(14, Math.round((p.padding ?? 20) * 0.42))) : 4;
  const padY = hasBox ? Math.max(3, Math.min(6, Math.round((p.padding ?? 20) * 0.18))) : 2;
  const borderCss =
    borderW > 0
      ? `${Math.max(1, Math.min(2, Math.round(borderW * 0.5)))}px solid ${borderColor}`
      : hasBg
        ? '1px solid rgba(255,255,255,0.12)'
        : '1px dashed rgba(255,255,255,0.16)';

  return (
    <span
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        background:
          'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.05) 0%, rgba(11,13,18,0.96) 85%)',
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: `${padY}px ${padX}px`,
          borderRadius: radiusCss,
          backgroundColor: hasBg ? hexToRgbaCss(bgHex, bgOpacity) : 'transparent',
          border: borderCss,
          color,
          fontWeight: p.fontWeight ?? 'normal',
          fontStyle: p.fontStyle ?? 'normal',
          fontSize: '13px',
          lineHeight: 1.1,
          letterSpacing: '0.01em',
          userSelect: 'none',
        }}
      >
        Aa
      </span>
    </span>
  );
}

export const TextFieldPresetPickerPopover = memo(function TextFieldPresetPickerPopover({
  matchedPresetId,
  disabled = false,
  onSelectPreset,
}: TextFieldPresetPickerPopoverProps) {
  const presetRevision = usePresetRevision();

  const triggerLabel = useMemo(() => {
    void presetRevision;
    if (matchedPresetId) {
      const found = textFieldPresetsStore.find((item) => item.id === matchedPresetId);
      if (found) return found.label;
    }
    return 'Text Style Preset...';
  }, [matchedPresetId, presetRevision]);

  return (
    <PresetPickerPopover
      items={textFieldPresetsStore}
      revision={presetRevision}
      disabled={disabled}
      columns={3}
      triggerLabel={triggerLabel}
      triggerAriaLabel="Select 3D text style preset"
      triggerTestId="textfield3d-preset-select"
      searchPlaceholder="Search text styles..."
      searchAriaLabel="Search 3D text style presets"
      tabsAriaLabel="Text Style Preset Categories"
      listboxAriaLabel="3D Text Style Presets"
      getCardTestId={(preset) => `textfield-preset-${preset.id}`}
      onSelectPreset={onSelectPreset}
      renderThumb={renderTextFieldThumb}
    />
  );
});
