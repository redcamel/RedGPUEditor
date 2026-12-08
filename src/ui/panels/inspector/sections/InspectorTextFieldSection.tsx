import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  MoveHorizontal,
  MoveVertical,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { textFieldPresetsStore } from '../../../../editor/core/PresetStore';
import {
  createDefaultTextField3DSnapshot,
  getTextFieldBorderRadiusCorners,
  isSameTextFieldBorderRadius,
  type TextField3DSnapshot,
  type TextFieldTextAlign,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { EditorTooltip } from '../../../components/EditorTooltip';
import { NumberScrubber } from '../../../components/NumberScrubber';
import { PropertyDivider } from '../../../components/PropertyDivider';
import { PropertyRow } from '../../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../../components/SegmentedControl';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from './InspectorTextFieldSection.module.css';
import {
  TextFieldPresetPickerPopover,
  detectMatchingTextFieldPresetId,
  resolveTextFieldPresetPatch,
} from './TextFieldPresetPickerPopover';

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

function renderCornerIcon(rotateDeg: number) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      style={rotateDeg !== 0 ? { transform: `rotate(${rotateDeg}deg)` } : undefined}
      aria-hidden="true"
    >
      <path
        d="M2.5 9.5V6.5C2.5 4.29 4.29 2.5 6.5 2.5H9.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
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
  const textSessionRef = useRef(0);
  const lastOpaqueBgRef = useRef(0.88);
  if (textFieldState.backgroundOpacity > 0.001) {
    lastOpaqueBgRef.current = textFieldState.backgroundOpacity;
  }
  const lastBorderWidthRef = useRef(2);
  if (textFieldState.borderWidth > 0) {
    lastBorderWidthRef.current = textFieldState.borderWidth;
  }
  const isBgTransparent = textFieldState.backgroundOpacity <= 0.001;
  const hasBorder = textFieldState.borderWidth > 0;
  const hasBox = !isBgTransparent || hasBorder;
  const radiusCorners = getTextFieldBorderRadiusCorners(textFieldState.borderRadius);
  const isRadiusMixed = !(
    radiusCorners[0] === radiusCorners[1] &&
    radiusCorners[1] === radiusCorners[2] &&
    radiusCorners[2] === radiusCorners[3]
  );
  const [independentCorners, setIndependentCorners] = useState(false);
  const showIndependentCorners = independentCorners || isRadiusMixed;
  const sizeMode: TextFieldSizeMode = textFieldState.usePixelSize ? 'pixel' : 'world';
  const matchedPresetId = detectMatchingTextFieldPresetId(textFieldState);
  const fontOptions = FONT_FAMILY_OPTIONS.some((opt) => opt.value === textFieldState.fontFamily)
    ? FONT_FAMILY_OPTIONS
    : [{ value: textFieldState.fontFamily, label: textFieldState.fontFamily }, ...FONT_FAMILY_OPTIONS];

  const handleSelectPreset = (presetId: string) => {
    const found = textFieldPresetsStore.find((p) => p.id === presetId);
    if (found) onUpdateTextField(resolveTextFieldPresetPatch(found, textFieldState.fontSize));
  };

  return (
    <CollapsibleSection title="Text Field 3D" defaultOpen={true}>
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
          <div className={styles.formatGroup} role="group" aria-label="Text Field 3D Style">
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
                <Bold size={13} strokeWidth={2.75} />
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
                <Italic size={13} />
              </button>
            </EditorTooltip>
          </div>
          <div className={styles.formatGroup} role="radiogroup" aria-label="Text Field 3D Text Align">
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
                    <Icon size={13} />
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
          ariaLabel="Text Field 3D Color"
          onChange={(color, mk) => onUpdateTextField({ color }, mk)}
        />
      </PropertyRow>

      <PropertyDivider />

      <PropertyRow
        label="Background"
        isModified={
          !isBgTransparent ||
          isHexColorModified(textFieldState.background, DEFAULT_TEXT_FIELD.background)
        }
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateTextField({
            background: DEFAULT_TEXT_FIELD.background,
            backgroundOpacity: DEFAULT_TEXT_FIELD.backgroundOpacity,
          })
        }
      >
        <div className={styles.bgColorRow}>
          <EditorTooltip
            content={isBgTransparent ? 'Enable Background' : 'Disable Background (Transparent)'}
          >
            <div>
              <ToggleInput
                checked={!isBgTransparent}
                disabled={isLocked}
                label={isBgTransparent ? 'Transparent' : undefined}
                ariaLabel="Enable Text Field 3D Background"
                onChange={(checked) =>
                  onUpdateTextField({
                    backgroundOpacity: checked ? lastOpaqueBgRef.current : 0,
                  })
                }
              />
            </div>
          </EditorTooltip>
          {!isBgTransparent ? (
            <div className={styles.bgColorInputWrap}>
              <ColorInput
                value={textFieldState.background}
                disabled={isLocked}
                mergeKeyPrefix={`tf-bg-${targetId}`}
                ariaLabel="Text Field 3D Background Color"
                onChange={(background, mk) => onUpdateTextField({ background }, mk)}
              />
            </div>
          ) : null}
        </div>
      </PropertyRow>

      {!isBgTransparent ? (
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
      ) : null}

      <PropertyRow
        label="Border"
        isModified={
          hasBorder ||
          isHexColorModified(textFieldState.borderColor, DEFAULT_TEXT_FIELD.borderColor)
        }
        resetDisabled={isLocked}
        onReset={() =>
          onUpdateTextField({
            borderWidth: DEFAULT_TEXT_FIELD.borderWidth,
            borderColor: DEFAULT_TEXT_FIELD.borderColor,
          })
        }
      >
        <div className={styles.bgColorRow}>
          <EditorTooltip content={hasBorder ? 'Disable Border' : 'Enable Border'}>
            <div>
              <ToggleInput
                checked={hasBorder}
                disabled={isLocked}
                label={!hasBorder ? 'None' : undefined}
                ariaLabel="Enable Text Field 3D Border"
                onChange={(checked) =>
                  onUpdateTextField({
                    borderWidth: checked ? lastBorderWidthRef.current : 0,
                  })
                }
              />
            </div>
          </EditorTooltip>
          {hasBorder ? (
            <div className={styles.bgColorInputWrap}>
              <ColorInput
                value={textFieldState.borderColor}
                disabled={isLocked}
                mergeKeyPrefix={`tf-bc-${targetId}`}
                ariaLabel="Text Field 3D Border Color"
                onChange={(borderColor, mk) => onUpdateTextField({ borderColor }, mk)}
              />
            </div>
          ) : null}
        </div>
      </PropertyRow>

      {hasBorder ? (
        <PropertyRow
          label="Border Width"
          isModified={isNumberModified(textFieldState.borderWidth, DEFAULT_TEXT_FIELD.borderWidth)}
          resetDisabled={isLocked}
          onReset={() => onUpdateTextField({ borderWidth: DEFAULT_TEXT_FIELD.borderWidth })}
        >
          <SliderInput
            value={textFieldState.borderWidth}
            min={1}
            max={12}
            hardMin={0}
            hardMax={16}
            step={1}
            precision={0}
            unit="px"
            disabled={isLocked}
            mergeKeyPrefix={`tf-bw-${targetId}`}
            ariaLabel="Text Field 3D Border Width"
            onChange={(val, mk) => onUpdateTextField({ borderWidth: Math.round(val) }, mk)}
          />
        </PropertyRow>
      ) : null}

      {hasBox ? (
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
      ) : null}

      {hasBox ? (
        <PropertyRow
          label="Radius"
          isModified={
            !isSameTextFieldBorderRadius(textFieldState.borderRadius, DEFAULT_TEXT_FIELD.borderRadius)
          }
          resetDisabled={isLocked}
          onReset={() => {
            setIndependentCorners(false);
            onUpdateTextField({ borderRadius: DEFAULT_TEXT_FIELD.borderRadius });
          }}
        >
          <div className={styles.radiusStack}>
            <div className={styles.radiusRow}>
              <div className={styles.radiusScrubberWrap}>
                <NumberScrubber
                  label="Corner Radius"
                  icon={renderCornerIcon(0)}
                  unit="px"
                  value={radiusCorners[0]}
                  mixed={isRadiusMixed}
                  step={1}
                  min={0}
                  max={64}
                  integer
                  disabled={isLocked}
                  onChange={(val, mk) =>
                    onUpdateTextField(
                      { borderRadius: Math.max(0, Math.min(64, Math.round(val))) },
                      mk
                    )
                  }
                />
              </div>
              <EditorTooltip
                content={
                  showIndependentCorners ? 'Uniform Corner Radius' : 'Independent Corners'
                }
              >
                <button
                  type="button"
                  className={
                    showIndependentCorners
                      ? `${styles.radiusCornersBtn} ${styles.radiusCornersBtnActive}`
                      : styles.radiusCornersBtn
                  }
                  aria-label="Toggle Independent Corners"
                  aria-pressed={showIndependentCorners}
                  disabled={isLocked}
                  onClick={() => {
                    if (showIndependentCorners) {
                      setIndependentCorners(false);
                      if (isRadiusMixed) {
                        onUpdateTextField({ borderRadius: radiusCorners[0] });
                      }
                    } else {
                      setIndependentCorners(true);
                    }
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                    <path
                      d="M2 5.5V4C2 2.9 2.9 2 4 2H5.5M8.5 2H10C11.1 2 12 2.9 12 4V5.5M12 8.5V10C12 11.1 11.1 12 10 12H8.5M5.5 12H4C2.9 12 2 11.1 2 10V8.5"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </EditorTooltip>
            </div>
            {showIndependentCorners ? (
              <div className={styles.radiusCornersGrid}>
                <NumberScrubber
                  label="Top Left"
                  icon={renderCornerIcon(0)}
                  unit="px"
                  value={radiusCorners[0]}
                  step={1}
                  min={0}
                  max={64}
                  integer
                  disabled={isLocked}
                  onChange={(val, mk) => {
                    const next = Math.max(0, Math.min(64, Math.round(val)));
                    onUpdateTextField(
                      { borderRadius: [next, radiusCorners[1], radiusCorners[2], radiusCorners[3]] },
                      mk
                    );
                  }}
                />
                <NumberScrubber
                  label="Top Right"
                  icon={renderCornerIcon(90)}
                  unit="px"
                  value={radiusCorners[1]}
                  step={1}
                  min={0}
                  max={64}
                  integer
                  disabled={isLocked}
                  onChange={(val, mk) => {
                    const next = Math.max(0, Math.min(64, Math.round(val)));
                    onUpdateTextField(
                      { borderRadius: [radiusCorners[0], next, radiusCorners[2], radiusCorners[3]] },
                      mk
                    );
                  }}
                />
                <NumberScrubber
                  label="Bottom Left"
                  icon={renderCornerIcon(270)}
                  unit="px"
                  value={radiusCorners[3]}
                  step={1}
                  min={0}
                  max={64}
                  integer
                  disabled={isLocked}
                  onChange={(val, mk) => {
                    const next = Math.max(0, Math.min(64, Math.round(val)));
                    onUpdateTextField(
                      { borderRadius: [radiusCorners[0], radiusCorners[1], radiusCorners[2], next] },
                      mk
                    );
                  }}
                />
                <NumberScrubber
                  label="Bottom Right"
                  icon={renderCornerIcon(180)}
                  unit="px"
                  value={radiusCorners[2]}
                  step={1}
                  min={0}
                  max={64}
                  integer
                  disabled={isLocked}
                  onChange={(val, mk) => {
                    const next = Math.max(0, Math.min(64, Math.round(val)));
                    onUpdateTextField(
                      { borderRadius: [radiusCorners[0], radiusCorners[1], next, radiusCorners[3]] },
                      mk
                    );
                  }}
                />
              </div>
            ) : null}
          </div>
        </PropertyRow>
      ) : null}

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
    </CollapsibleSection>
  );
}
