import { useRef } from 'react';
import {
  createDefaultTextField3DSnapshot,
  type TextField3DSnapshot,
  type TextFieldFontStyle,
  type TextFieldFontWeight,
  type TextFieldTextAlign,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../../components/SegmentedControl';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from './InspectorTextFieldSection.module.css';

const DEFAULT_TEXT_FIELD = Object.freeze(createDefaultTextField3DSnapshot());

type TextFieldSizeMode = 'world' | 'pixel';
type TextFieldPresetId = 'custom' | 'cleanLabel' | 'darkBadge' | 'glassPill' | 'warningTag';

const TEXT_FIELD_STYLE_PRESETS: Record<
  Exclude<TextFieldPresetId, 'custom'>,
  Partial<TextField3DSnapshot>
> = Object.freeze({
  cleanLabel: {
    fontWeight: 'normal',
    fontStyle: 'normal',
    color: '#ffffff',
    background: '#111827',
    backgroundOpacity: 0,
    padding: 0,
    borderRadius: 0,
  },
  darkBadge: {
    fontWeight: 'bold',
    fontStyle: 'normal',
    color: '#f8fafc',
    background: '#0f172a',
    backgroundOpacity: 0.85,
    padding: 14,
    borderRadius: 10,
  },
  glassPill: {
    fontWeight: 'bold',
    fontStyle: 'normal',
    color: '#0f172a',
    background: '#f8fafc',
    backgroundOpacity: 0.9,
    padding: 12,
    borderRadius: 24,
  },
  warningTag: {
    fontWeight: 'bold',
    fontStyle: 'normal',
    color: '#111827',
    background: '#f59e0b',
    backgroundOpacity: 0.95,
    padding: 12,
    borderRadius: 8,
  },
});

const PRESET_OPTIONS: SelectOption<TextFieldPresetId>[] = [
  { value: 'custom', label: 'Custom', disabled: true },
  { value: 'cleanLabel', label: 'Clean Label' },
  { value: 'darkBadge', label: 'Dark Badge' },
  { value: 'glassPill', label: 'Glass Pill' },
  { value: 'warningTag', label: 'Warning Tag' },
];

const FONT_FAMILY_OPTIONS: SelectOption<string>[] = [
  { value: 'Arial', label: 'Arial' },
  { value: 'Inter, sans-serif', label: 'Inter' },
  { value: 'system-ui, sans-serif', label: 'System Sans' },
  { value: 'ui-monospace, monospace', label: 'Monospace' },
  { value: 'Georgia, serif', label: 'Serif' },
];

const WEIGHT_OPTIONS: SegmentedOption<TextFieldFontWeight>[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'bold', label: 'Bold' },
];

const STYLE_OPTIONS: SegmentedOption<TextFieldFontStyle>[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'italic', label: 'Italic' },
];

const ALIGN_OPTIONS: SegmentedOption<TextFieldTextAlign>[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];

const SIZE_MODE_OPTIONS: SegmentedOption<TextFieldSizeMode>[] = [
  { value: 'world', label: 'World', title: 'World-space unit height (scales with distance)' },
  { value: 'pixel', label: 'Pixel', title: 'Screen-fixed pixel height (auto from font & padding)' },
];

function detectActivePreset(state: TextField3DSnapshot): TextFieldPresetId {
  const keys: Array<Exclude<TextFieldPresetId, 'custom'>> = [
    'cleanLabel',
    'darkBadge',
    'glassPill',
    'warningTag',
  ];
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const preset = TEXT_FIELD_STYLE_PRESETS[key];
    const matches =
      state.fontWeight === preset.fontWeight &&
      state.fontStyle === preset.fontStyle &&
      state.color.toLowerCase() === (preset.color ?? '').toLowerCase() &&
      state.background.toLowerCase() === (preset.background ?? '').toLowerCase() &&
      Math.abs(state.backgroundOpacity - (preset.backgroundOpacity ?? 0)) < 0.02 &&
      state.padding === preset.padding &&
      state.borderRadius === preset.borderRadius;
    if (matches) return key;
  }
  return 'custom';
}

export interface InspectorTextFieldSectionProps {
  targetId: string;
  textFieldState: TextField3DSnapshot;
  runtimePixelSize: number | null;
  isLocked: boolean;
  onUpdateTextField: (patch: Partial<TextField3DSnapshot>, mergeKey?: string) => void;
}

export function InspectorTextFieldSection({
  targetId,
  textFieldState,
  runtimePixelSize,
  isLocked,
  onUpdateTextField,
}: InspectorTextFieldSectionProps) {
  const textSessionRef = useRef(0);
  const sizeMode: TextFieldSizeMode = textFieldState.usePixelSize ? 'pixel' : 'world';
  const activePreset = detectActivePreset(textFieldState);
  const fontOptions = FONT_FAMILY_OPTIONS.some((opt) => opt.value === textFieldState.fontFamily)
    ? FONT_FAMILY_OPTIONS
    : [{ value: textFieldState.fontFamily, label: textFieldState.fontFamily }, ...FONT_FAMILY_OPTIONS];

  return (
    <CollapsibleSection title="Text Field 3D" defaultOpen={true}>
      <PropertyRow label="Style Preset">
        <SelectInput
          value={activePreset}
          options={PRESET_OPTIONS}
          ariaLabel="Text Field 3D Style Preset"
          disabled={isLocked}
          dataTestId="textfield3d-preset-select"
          onChange={(presetId) => {
            if (presetId === 'custom') return;
            onUpdateTextField(TEXT_FIELD_STYLE_PRESETS[presetId]);
          }}
        />
      </PropertyRow>

      <div className={styles.textareaWrap}>
        <textarea
          className={styles.textarea}
          value={textFieldState.text}
          disabled={isLocked}
          rows={3}
          placeholder="Enter 3D text (Enter for new line)..."
          aria-label="Text Field 3D Content"
          data-testid="textfield3d-textarea"
          onFocus={() => {
            textSessionRef.current += 1;
          }}
          onChange={(event) => {
            onUpdateTextField(
              { text: event.target.value },
              `textfield-text-${targetId}-${textSessionRef.current}`
            );
          }}
        />
      </div>

      <PropertyRow
        label="Font Family"
        isModified={textFieldState.fontFamily !== DEFAULT_TEXT_FIELD.fontFamily}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ fontFamily: DEFAULT_TEXT_FIELD.fontFamily })}
      >
        <SelectInput
          value={textFieldState.fontFamily}
          options={fontOptions}
          ariaLabel="Text Field 3D Font Family"
          disabled={isLocked}
          onChange={(fontFamily) => onUpdateTextField({ fontFamily })}
        />
      </PropertyRow>

      <PropertyRow
        label="Font Size"
        isModified={isNumberModified(textFieldState.fontSize, DEFAULT_TEXT_FIELD.fontSize)}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ fontSize: DEFAULT_TEXT_FIELD.fontSize })}
      >
        <SliderInput
          value={textFieldState.fontSize}
          min={8}
          max={128}
          hardMin={8}
          hardMax={256}
          step={1}
          precision={0}
          unit="px"
          disabled={isLocked}
          mergeKeyPrefix={`tf-size-${targetId}`}
          ariaLabel="Text Field 3D Font Size"
          onChange={(val, mk) => onUpdateTextField({ fontSize: Math.round(val) }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Weight"
        isModified={textFieldState.fontWeight !== DEFAULT_TEXT_FIELD.fontWeight}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ fontWeight: DEFAULT_TEXT_FIELD.fontWeight })}
      >
        <SegmentedControl
          value={textFieldState.fontWeight}
          options={WEIGHT_OPTIONS}
          ariaLabel="Text Field 3D Font Weight"
          disabled={isLocked}
          onChange={(fontWeight) => onUpdateTextField({ fontWeight })}
        />
      </PropertyRow>

      <PropertyRow
        label="Style"
        isModified={textFieldState.fontStyle !== DEFAULT_TEXT_FIELD.fontStyle}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ fontStyle: DEFAULT_TEXT_FIELD.fontStyle })}
      >
        <SegmentedControl
          value={textFieldState.fontStyle}
          options={STYLE_OPTIONS}
          ariaLabel="Text Field 3D Font Style"
          disabled={isLocked}
          onChange={(fontStyle) => onUpdateTextField({ fontStyle })}
        />
      </PropertyRow>

      <PropertyRow
        label="Align"
        isModified={textFieldState.textAlign !== DEFAULT_TEXT_FIELD.textAlign}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ textAlign: DEFAULT_TEXT_FIELD.textAlign })}
      >
        <SegmentedControl
          value={textFieldState.textAlign}
          options={ALIGN_OPTIONS}
          ariaLabel="Text Field 3D Text Align"
          disabled={isLocked}
          onChange={(textAlign) => onUpdateTextField({ textAlign })}
        />
      </PropertyRow>

      <PropertyRow
        label="Line Height"
        isModified={isNumberModified(textFieldState.lineHeight, DEFAULT_TEXT_FIELD.lineHeight)}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ lineHeight: DEFAULT_TEXT_FIELD.lineHeight })}
      >
        <SliderInput
          value={textFieldState.lineHeight}
          min={0.8}
          max={2.4}
          hardMin={0.8}
          hardMax={3.0}
          step={0.05}
          precision={2}
          disabled={isLocked}
          mergeKeyPrefix={`tf-lh-${targetId}`}
          ariaLabel="Text Field 3D Line Height"
          onChange={(val, mk) => onUpdateTextField({ lineHeight: val }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Letter Spacing"
        isModified={isNumberModified(textFieldState.letterSpacing, DEFAULT_TEXT_FIELD.letterSpacing)}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ letterSpacing: DEFAULT_TEXT_FIELD.letterSpacing })}
      >
        <SliderInput
          value={textFieldState.letterSpacing}
          min={-4}
          max={16}
          hardMin={-4}
          hardMax={24}
          step={0.5}
          precision={1}
          unit="px"
          disabled={isLocked}
          mergeKeyPrefix={`tf-ls-${targetId}`}
          ariaLabel="Text Field 3D Letter Spacing"
          onChange={(val, mk) => onUpdateTextField({ letterSpacing: val }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Text Color"
        isModified={isHexColorModified(textFieldState.color, DEFAULT_TEXT_FIELD.color)}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ color: DEFAULT_TEXT_FIELD.color })}
      >
        <ColorInput
          value={textFieldState.color}
          disabled={isLocked}
          mergeKeyPrefix={`tf-color-${targetId}`}
          ariaLabel="Text Field 3D Color"
          onChange={(color, mk) => onUpdateTextField({ color }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Background"
        isModified={isHexColorModified(textFieldState.background, DEFAULT_TEXT_FIELD.background)}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ background: DEFAULT_TEXT_FIELD.background })}
      >
        <ColorInput
          value={textFieldState.background}
          disabled={isLocked}
          mergeKeyPrefix={`tf-bg-${targetId}`}
          ariaLabel="Text Field 3D Background Color"
          onChange={(background, mk) => onUpdateTextField({ background }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Bg Opacity"
        isModified={isNumberModified(
          textFieldState.backgroundOpacity,
          DEFAULT_TEXT_FIELD.backgroundOpacity
        )}
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateTextField({ backgroundOpacity: DEFAULT_TEXT_FIELD.backgroundOpacity })
        }
      >
        <SliderInput
          value={Math.round(textFieldState.backgroundOpacity * 100)}
          min={0}
          max={100}
          hardMin={0}
          hardMax={100}
          step={1}
          precision={0}
          unit="%"
          disabled={isLocked}
          mergeKeyPrefix={`tf-bga-${targetId}`}
          ariaLabel="Text Field 3D Background Opacity"
          onChange={(val, mk) =>
            onUpdateTextField({ backgroundOpacity: Math.max(0, Math.min(1, val / 100)) }, mk)
          }
        />
      </PropertyRow>

      <PropertyRow
        label="Padding"
        isModified={isNumberModified(textFieldState.padding, DEFAULT_TEXT_FIELD.padding)}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ padding: DEFAULT_TEXT_FIELD.padding })}
      >
        <SliderInput
          value={textFieldState.padding}
          min={0}
          max={64}
          hardMin={0}
          hardMax={128}
          step={1}
          precision={0}
          unit="px"
          disabled={isLocked}
          mergeKeyPrefix={`tf-pad-${targetId}`}
          ariaLabel="Text Field 3D Padding"
          onChange={(val, mk) => onUpdateTextField({ padding: Math.round(val) }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Radius"
        isModified={isNumberModified(textFieldState.borderRadius, DEFAULT_TEXT_FIELD.borderRadius)}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ borderRadius: DEFAULT_TEXT_FIELD.borderRadius })}
      >
        <SliderInput
          value={textFieldState.borderRadius}
          min={0}
          max={48}
          hardMin={0}
          hardMax={64}
          step={1}
          precision={0}
          unit="px"
          disabled={isLocked}
          mergeKeyPrefix={`tf-rad-${targetId}`}
          ariaLabel="Text Field 3D Border Radius"
          onChange={(val, mk) => onUpdateTextField({ borderRadius: Math.round(val) }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Billboard"
        isModified={textFieldState.useBillboard !== DEFAULT_TEXT_FIELD.useBillboard}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ useBillboard: DEFAULT_TEXT_FIELD.useBillboard })}
      >
        <ToggleInput
          checked={textFieldState.useBillboard}
          disabled={isLocked}
          ariaLabel="Text Field 3D Billboard"
          onChange={(checked) => onUpdateTextField({ useBillboard: checked })}
        />
      </PropertyRow>

      <PropertyRow
        label="Size Mode"
        isModified={textFieldState.usePixelSize !== DEFAULT_TEXT_FIELD.usePixelSize}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ usePixelSize: DEFAULT_TEXT_FIELD.usePixelSize })}
      >
        <SegmentedControl
          value={sizeMode}
          options={SIZE_MODE_OPTIONS}
          ariaLabel="Text Field 3D Size Mode"
          disabled={isLocked}
          dataTestId="textfield3d-size-mode"
          onChange={(mode) => onUpdateTextField({ usePixelSize: mode === 'pixel' })}
        />
      </PropertyRow>

      {textFieldState.usePixelSize ? (
        <PropertyRow label="Pixel Height">
          <div className={styles.readOnlyValue} data-testid="textfield3d-pixel-size-readonly">
            <span>{runtimePixelSize !== null ? `${runtimePixelSize} px` : 'Auto'}</span>
            <span className={styles.readOnlyHint}>Read-only (auto)</span>
          </div>
        </PropertyRow>
      ) : (
        <PropertyRow
          label="World Size"
          isModified={isNumberModified(textFieldState.worldSize, DEFAULT_TEXT_FIELD.worldSize)}
          resetDisabled={isLocked}
          onReset={() => onUpdateTextField({ worldSize: DEFAULT_TEXT_FIELD.worldSize })}
        >
          <SliderInput
            value={textFieldState.worldSize}
            min={0.05}
            max={50}
            hardMin={0.01}
            hardMax={500}
            step={0.05}
            precision={2}
            unit="m"
            disabled={isLocked}
            mergeKeyPrefix={`tf-world-${targetId}`}
            ariaLabel="Text Field 3D World Size"
            onChange={(val, mk) => onUpdateTextField({ worldSize: Math.max(0.01, val) }, mk)}
          />
        </PropertyRow>
      )}
    </CollapsibleSection>
  );
}
