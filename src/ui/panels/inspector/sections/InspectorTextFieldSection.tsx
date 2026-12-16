import { ICON_SIZE } from '../../../iconSizes';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  MoveHorizontal,
  MoveVertical,
} from 'lucide-react';
import { useRef } from 'react';
import { textFieldPresetsStore } from '../../../../editor/core/PresetStore';
import {
  createDefaultTextField3DSnapshot,
  type TextField3DSnapshot,
  type TextFieldTextAlign,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/inputs/CollapsibleSection';
import { ColorInput } from '../../../components/inputs/ColorInput';
import { EditorTooltip } from '../../../components/overlays/EditorTooltip';
import { NumberScrubber } from '../../../components/inputs/NumberScrubber';
import { PropertyDivider } from '../../../components/inputs/PropertyDivider';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../../components/inputs/SegmentedControl';
import { SelectInput, type SelectOption } from '../../../components/inputs/SelectInput';
import { InspectorTintCard } from './InspectorTintCard';
import { SliderInput } from '../../../components/inputs/SliderInput';
import { ToggleInput } from '../../../components/inputs/ToggleInput';
import { InspectorTextFieldBoxSection } from './InspectorTextFieldBoxSection';
import styles from './InspectorTextFieldSection.module.css';
import {
  TextFieldPresetPickerPopover,
  detectMatchingTextFieldPresetId,
  resolveTextFieldPresetPatch,
  type TextFieldCommonSnapshot,
} from './popovers/TextFieldPresetPickerPopover';

const DEFAULT_TEXT_FIELD = Object.freeze(createDefaultTextField3DSnapshot());

type TextFieldSizeMode = 'world' | 'pixel';

const FONT_FAMILY_OPTIONS: SelectOption<string>[] = [
  { value: 'Arial', label: 'Arial' },
  { value: 'Inter, sans-serif', label: 'Inter' },
  { value: 'system-ui, sans-serif', label: 'System Sans' },
  { value: 'ui-monospace, monospace', label: 'Monospace' },
  { value: 'Georgia, serif', label: 'Serif' },
];

const ALIGN_ITEMS: Array<{ value: TextFieldTextAlign; label: string }> = [
  { value: 'left', label: 'Align Left' },
  { value: 'center', label: 'Align Center' },
  { value: 'right', label: 'Align Right' },
];

const SIZE_MODE_OPTIONS: SegmentedOption<TextFieldSizeMode>[] = [
  { value: 'world', label: 'World', title: 'World-space unit height (scales with distance)' },
  { value: 'pixel', label: 'Pixel', title: 'Screen-fixed pixel height (auto from font & padding)' },
];

export interface InspectorTextFieldCommonBodyProps {
  targetId: string;
  labelPrefix: string;
  placeholder: string;
  textareaTestId: string;
  textFieldState: TextFieldCommonSnapshot;
  isLocked: boolean;
  onUpdateTextField: (patch: Partial<TextFieldCommonSnapshot>, mergeKey?: string) => void;
}

export function InspectorTextFieldCommonBody({
  targetId,
  labelPrefix,
  placeholder,
  textareaTestId,
  textFieldState,
  isLocked,
  onUpdateTextField,
}: InspectorTextFieldCommonBodyProps) {
  const textSessionRef = useRef(0);
  const matchedPresetId = detectMatchingTextFieldPresetId(textFieldState);
  const fontOptions = FONT_FAMILY_OPTIONS.some((opt) => opt.value === textFieldState.fontFamily)
    ? FONT_FAMILY_OPTIONS
    : [{ value: textFieldState.fontFamily, label: textFieldState.fontFamily }, ...FONT_FAMILY_OPTIONS];

  const handleSelectPreset = (presetId: string) => {
    const found = textFieldPresetsStore.find((p) => p.id === presetId);
    if (found) onUpdateTextField(resolveTextFieldPresetPatch(found, textFieldState.fontSize));
  };

  return (
    <>
      <PropertyRow label="Style Preset">
        <TextFieldPresetPickerPopover
          matchedPresetId={matchedPresetId}
          disabled={isLocked}
          onSelectPreset={handleSelectPreset}
        />
      </PropertyRow>

      <div className={styles.textareaWrap}>
        <textarea
          className={styles.textarea}
          value={textFieldState.text}
          disabled={isLocked}
          rows={3}
          placeholder={placeholder}
          aria-label={`${labelPrefix} Content`}
          data-testid={textareaTestId}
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

      <PropertyDivider />

      <PropertyRow
        label="Font Family"
        isModified={textFieldState.fontFamily !== DEFAULT_TEXT_FIELD.fontFamily}
        resetDisabled={isLocked}
        onReset={() => onUpdateTextField({ fontFamily: DEFAULT_TEXT_FIELD.fontFamily })}
      >
        <SelectInput
          value={textFieldState.fontFamily}
          options={fontOptions}
          ariaLabel={`${labelPrefix} Font Family`}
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
          ariaLabel={`${labelPrefix} Font Size`}
          onChange={(val, mk) => onUpdateTextField({ fontSize: Math.round(val) }, mk)}
        />
      </PropertyRow>

      <PropertyRow
        label="Format"
        isModified={
          textFieldState.fontWeight !== DEFAULT_TEXT_FIELD.fontWeight ||
          textFieldState.fontStyle !== DEFAULT_TEXT_FIELD.fontStyle ||
          textFieldState.textAlign !== DEFAULT_TEXT_FIELD.textAlign
        }
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateTextField({
            fontWeight: DEFAULT_TEXT_FIELD.fontWeight,
            fontStyle: DEFAULT_TEXT_FIELD.fontStyle,
            textAlign: DEFAULT_TEXT_FIELD.textAlign,
          })
        }
      >
        <div className={styles.formatRow}>
          <div className={styles.formatGroup} role="group" aria-label={`${labelPrefix} Style`}>
            <EditorTooltip content="Bold">
              <button
                type="button"
                className={
                  textFieldState.fontWeight === 'bold'
                    ? `${styles.formatIconBtn} ${styles.formatIconBtnActive}`
                    : styles.formatIconBtn
                }
                aria-label="Bold"
                aria-pressed={textFieldState.fontWeight === 'bold'}
                disabled={isLocked}
                onClick={() =>
                  onUpdateTextField({
                    fontWeight: textFieldState.fontWeight === 'bold' ? 'normal' : 'bold',
                  })
                }
              >
                <Bold size={ICON_SIZE.SM} strokeWidth={2.75} />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Italic">
              <button
                type="button"
                className={
                  textFieldState.fontStyle === 'italic'
                    ? `${styles.formatIconBtn} ${styles.formatIconBtnActive}`
                    : styles.formatIconBtn
                }
                aria-label="Italic"
                aria-pressed={textFieldState.fontStyle === 'italic'}
                disabled={isLocked}
                onClick={() =>
                  onUpdateTextField({
                    fontStyle: textFieldState.fontStyle === 'italic' ? 'normal' : 'italic',
                  })
                }
              >
                <Italic size={ICON_SIZE.SM} />
              </button>
            </EditorTooltip>
          </div>
          <div className={styles.formatGroup} role="radiogroup" aria-label={`${labelPrefix} Text Align`}>
            {ALIGN_ITEMS.map((item) => {
              const active = textFieldState.textAlign === item.value;
              const Icon =
                item.value === 'left'
                  ? AlignLeft
                  : item.value === 'center'
                    ? AlignCenter
                    : AlignRight;
              return (
                <EditorTooltip key={item.value} content={item.label}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={item.label}
                    disabled={isLocked}
                    className={
                      active
                        ? `${styles.formatIconBtn} ${styles.formatIconBtnActive}`
                        : styles.formatIconBtn
                    }
                    onClick={() => onUpdateTextField({ textAlign: item.value })}
                  >
                    <Icon size={ICON_SIZE.SM} />
                  </button>
                </EditorTooltip>
              );
            })}
          </div>
        </div>
      </PropertyRow>

      <PropertyRow
        label="Spacing"
        isModified={
          isNumberModified(textFieldState.lineHeight, DEFAULT_TEXT_FIELD.lineHeight) ||
          isNumberModified(textFieldState.letterSpacing, DEFAULT_TEXT_FIELD.letterSpacing)
        }
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateTextField({
            lineHeight: DEFAULT_TEXT_FIELD.lineHeight,
            letterSpacing: DEFAULT_TEXT_FIELD.letterSpacing,
          })
        }
      >
        <div className={styles.spacingGrid}>
          <NumberScrubber
            label="Line Height"
            icon={<MoveVertical size={12} />}
            value={textFieldState.lineHeight}
            step={0.05}
            min={0.8}
            max={3.0}
            disabled={isLocked}
            onChange={(val, mk) =>
              onUpdateTextField(
                { lineHeight: Math.max(0.8, Math.min(3.0, Math.round(val * 100) / 100)) },
                mk
              )
            }
          />
          <NumberScrubber
            label="Letter Spacing"
            icon={<MoveHorizontal size={12} />}
            unit="px"
            value={textFieldState.letterSpacing}
            step={0.5}
            min={-4}
            max={24}
            disabled={isLocked}
            onChange={(val, mk) =>
              onUpdateTextField(
                { letterSpacing: Math.max(-4, Math.min(24, Math.round(val * 10) / 10)) },
                mk
              )
            }
          />
        </div>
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
          ariaLabel={`${labelPrefix} Color`}
          onChange={(color, mk) => onUpdateTextField({ color }, mk)}
        />
      </PropertyRow>

      <PropertyDivider />

      <InspectorTextFieldBoxSection
        targetId={targetId}
        textFieldState={textFieldState}
        isLocked={isLocked}
        onUpdateTextField={onUpdateTextField}
      />
    </>
  );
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
  const sizeMode: TextFieldSizeMode = textFieldState.usePixelSize ? 'pixel' : 'world';

  return (
    <CollapsibleSection title="Text Field 3D" defaultOpen={true}>
      <InspectorTextFieldCommonBody
        targetId={targetId}
        labelPrefix="Text Field 3D"
        placeholder="Enter 3D text (Enter for new line)..."
        textareaTestId="textfield3d-textarea"
        textFieldState={textFieldState}
        isLocked={isLocked}
        onUpdateTextField={onUpdateTextField}
      />

      <PropertyDivider />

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

      <InspectorTintCard
        storageKey="inspector-textfield3d:tint"
        state={textFieldState}
        isLocked={isLocked}
        mergePrefix={`tf3d-tint-${targetId}`}
        toggleAriaLabel="Toggle Text Field 3D Tint"
        blendModeAriaLabel="Text Field 3D Tint Blend Mode"
        onChange={onUpdateTextField}
      />
    </CollapsibleSection>
  );
}
