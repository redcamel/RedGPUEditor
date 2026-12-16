import { ICON_SIZE } from '../../../iconSizes';
import { useRef, useState } from 'react';
import {
  createDefaultTextField3DSnapshot,
  getTextFieldBorderRadiusCorners,
  isSameTextFieldBorderRadius,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { ColorInput } from '../../../components/inputs/ColorInput';
import { EditorTooltip } from '../../../components/overlays/EditorTooltip';
import { NumberScrubber } from '../../../components/inputs/NumberScrubber';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SliderInput } from '../../../components/inputs/SliderInput';
import { ToggleInput } from '../../../components/inputs/ToggleInput';
import styles from './InspectorTextFieldSection.module.css';
import type { TextFieldCommonSnapshot } from './popovers/TextFieldPresetPickerPopover';

const DEFAULT_TEXT_FIELD = Object.freeze(createDefaultTextField3DSnapshot());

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

export interface InspectorTextFieldBoxSectionProps {
  targetId: string;
  textFieldState: TextFieldCommonSnapshot;
  isLocked: boolean;
  onUpdateTextField: (patch: Partial<TextFieldCommonSnapshot>, mergeKey?: string) => void;
}

export function InspectorTextFieldBoxSection({
  targetId,
  textFieldState,
  isLocked,
  onUpdateTextField,
}: InspectorTextFieldBoxSectionProps) {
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

  return (
    <>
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
                  <svg width={ICON_SIZE.SM} height={ICON_SIZE.SM} viewBox="0 0 14 14" fill="none" aria-hidden="true">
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
    </>
  );
}
