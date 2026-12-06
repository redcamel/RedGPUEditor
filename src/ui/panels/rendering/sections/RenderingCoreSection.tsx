import { RotateCcw } from 'lucide-react';
import { memo } from 'react';
import {
  TONE_MAPPING_MODES,
  createDefaultEnvironmentSnapshot,
  type EnvironmentSnapshot,
  type ToneMappingModeValue,
} from '../../../../editor/core/LookDevTypes';
import {
  AA_MODE,
  AUTO_EXPOSURE_METERING_MODE,
  createDefaultPostEffectSnapshot,
  type AAMode,
  type AutoExposureMeteringMode,
  type PostEffectSnapshot,
} from '../../../../editor/core/RenderDiagnosticsTypes';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from '../RenderingPanel.module.css';

const DEFAULT_ENV = Object.freeze(createDefaultEnvironmentSnapshot());
const DEFAULT_POST = Object.freeze(createDefaultPostEffectSnapshot());

const AA_OPTIONS: Array<{ value: AAMode; label: string }> = [
  { value: AA_MODE.NONE, label: 'None' },
  { value: AA_MODE.MSAA, label: 'MSAA' },
  { value: AA_MODE.FXAA, label: 'FXAA' },
  { value: AA_MODE.TAA, label: 'TAA' },
];

const METERING_OPTIONS: Array<{ value: AutoExposureMeteringMode; label: string }> = [
  { value: AUTO_EXPOSURE_METERING_MODE.AVERAGE, label: 'Avg' },
  { value: AUTO_EXPOSURE_METERING_MODE.CENTER_WEIGHTED, label: 'Center' },
  { value: AUTO_EXPOSURE_METERING_MODE.SPOT, label: 'Spot' },
];

const TONE_MAPPING_OPTIONS: SelectOption<ToneMappingModeValue>[] = [
  { value: TONE_MAPPING_MODES.ACES_FILMIC_HILL, label: 'ACES Filmic (Hill)' },
  { value: TONE_MAPPING_MODES.ACES_FILMIC_NARKOWICZ, label: 'ACES Filmic (Narkowicz)' },
  { value: TONE_MAPPING_MODES.KHRONOS_PBR_NEUTRAL, label: 'Khronos PBR Neutral' },
  { value: TONE_MAPPING_MODES.LINEAR, label: 'Linear' },
];

export interface RenderingCoreSectionProps {
  envState: EnvironmentSnapshot;
  postEffectState: PostEffectSnapshot;
  onUpdateEnvironment: (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => void;
  onUpdatePostEffect: (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => void;
}

export const RenderingCoreSection = memo(function RenderingCoreSection({
  envState,
  postEffectState,
  onUpdateEnvironment,
  onUpdatePostEffect,
}: RenderingCoreSectionProps) {
  const isAaModified = postEffectState.aaMode !== DEFAULT_POST.aaMode;

  const isToneModified =
    envState.toneMappingMode !== DEFAULT_ENV.toneMappingMode ||
    isNumberModified(envState.toneMappingContrast, DEFAULT_ENV.toneMappingContrast) ||
    isNumberModified(envState.toneMappingBrightness, DEFAULT_ENV.toneMappingBrightness);

  const isAutoExposureModified =
    isNumberModified(
      postEffectState.autoExposureCompensation,
      DEFAULT_POST.autoExposureCompensation
    ) ||
    postEffectState.autoExposureMeteringMode !== DEFAULT_POST.autoExposureMeteringMode ||
    isNumberModified(postEffectState.autoExposureMinEV100, DEFAULT_POST.autoExposureMinEV100) ||
    isNumberModified(postEffectState.autoExposureMaxEV100, DEFAULT_POST.autoExposureMaxEV100) ||
    isNumberModified(postEffectState.autoExposureSpeedUp, DEFAULT_POST.autoExposureSpeedUp) ||
    isNumberModified(postEffectState.autoExposureSpeedDown, DEFAULT_POST.autoExposureSpeedDown) ||
    postEffectState.autoExposureDebugOverlay !== DEFAULT_POST.autoExposureDebugOverlay;

  return (
    <>
      {/* Anti-Aliasing Card */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderLead}>
            <span className={styles.cardTitle}>Anti-Aliasing</span>
          </div>
          {isAaModified ? (
            <button
              type="button"
              className={styles.cardResetBtn}
              title="Reset Anti-Aliasing"
              aria-label="Reset Anti-Aliasing"
              onClick={() => onUpdatePostEffect({ aaMode: DEFAULT_POST.aaMode })}
            >
              <RotateCcw size={12} />
            </button>
          ) : null}
        </div>
        <div className={styles.cardBody}>
          <PropertyRow
            label="Mode"
            isModified={isAaModified}
            onReset={() => onUpdatePostEffect({ aaMode: DEFAULT_POST.aaMode })}
          >
            <div className={styles.segmented4} role="radiogroup" aria-label="Anti-Aliasing Mode">
              {AA_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={postEffectState.aaMode === opt.value}
                  data-testid={`rendering-aa-${opt.value}`}
                  className={
                    postEffectState.aaMode === opt.value
                      ? `${styles.segmentedBtn} ${styles.segmentedBtnActive}`
                      : styles.segmentedBtn
                  }
                  onClick={() => onUpdatePostEffect({ aaMode: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </PropertyRow>
        </div>
      </div>

      {/* Tone Mapping Card */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderLead}>
            <span className={styles.cardTitle}>Tone Mapping</span>
          </div>
          {isToneModified ? (
            <button
              type="button"
              className={styles.cardResetBtn}
              title="Reset Tone Mapping"
              aria-label="Reset Tone Mapping"
              onClick={() =>
                onUpdateEnvironment({
                  toneMappingMode: DEFAULT_ENV.toneMappingMode,
                  toneMappingContrast: DEFAULT_ENV.toneMappingContrast,
                  toneMappingBrightness: DEFAULT_ENV.toneMappingBrightness,
                })
              }
            >
              <RotateCcw size={12} />
            </button>
          ) : null}
        </div>
        <div className={styles.cardBody}>
          <PropertyRow
            label="Tone Mode"
            isModified={envState.toneMappingMode !== DEFAULT_ENV.toneMappingMode}
            onReset={() => onUpdateEnvironment({ toneMappingMode: DEFAULT_ENV.toneMappingMode })}
          >
            <SelectInput
              variant="field"
              value={envState.toneMappingMode}
              options={TONE_MAPPING_OPTIONS}
              ariaLabel="Tone Mapping Mode"
              dataTestId="rendering-tone-mode"
              onChange={(nextMode) => onUpdateEnvironment({ toneMappingMode: nextMode })}
            />
          </PropertyRow>
          <PropertyRow
            label="Contrast"
            isModified={isNumberModified(
              envState.toneMappingContrast,
              DEFAULT_ENV.toneMappingContrast
            )}
            onReset={() =>
              onUpdateEnvironment({ toneMappingContrast: DEFAULT_ENV.toneMappingContrast })
            }
          >
            <SliderInput
              value={envState.toneMappingContrast}
              min={0}
              max={2}
              step={0.02}
              mergeKeyPrefix="env-tm-contrast"
              ariaLabel="Tone Mapping Contrast"
              onChange={(val, mk) => onUpdateEnvironment({ toneMappingContrast: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Brightness"
            isModified={isNumberModified(
              envState.toneMappingBrightness,
              DEFAULT_ENV.toneMappingBrightness
            )}
            onReset={() =>
              onUpdateEnvironment({ toneMappingBrightness: DEFAULT_ENV.toneMappingBrightness })
            }
          >
            <SliderInput
              value={envState.toneMappingBrightness}
              min={-1}
              max={1}
              step={0.02}
              mergeKeyPrefix="env-tm-brightness"
              ariaLabel="Tone Mapping Brightness"
              onChange={(val, mk) => onUpdateEnvironment({ toneMappingBrightness: val }, mk)}
            />
          </PropertyRow>
        </div>
      </div>

      {/* Auto Exposure Card (Always Enabled) */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderLead}>
            <span className={styles.cardTitle}>Auto Exposure</span>
          </div>
          {isAutoExposureModified ? (
            <button
              type="button"
              className={styles.cardResetBtn}
              title="Reset Auto Exposure"
              aria-label="Reset Auto Exposure"
              onClick={() =>
                onUpdatePostEffect({
                  autoExposureCompensation: DEFAULT_POST.autoExposureCompensation,
                  autoExposureMeteringMode: DEFAULT_POST.autoExposureMeteringMode,
                  autoExposureMinEV100: DEFAULT_POST.autoExposureMinEV100,
                  autoExposureMaxEV100: DEFAULT_POST.autoExposureMaxEV100,
                  autoExposureSpeedUp: DEFAULT_POST.autoExposureSpeedUp,
                  autoExposureSpeedDown: DEFAULT_POST.autoExposureSpeedDown,
                  autoExposureDebugOverlay: DEFAULT_POST.autoExposureDebugOverlay,
                })
              }
            >
              <RotateCcw size={12} />
            </button>
          ) : null}
        </div>
        <div className={styles.cardBody}>
            <PropertyRow
              label="Exposure Comp"
              isModified={isNumberModified(
                postEffectState.autoExposureCompensation,
                DEFAULT_POST.autoExposureCompensation
              )}
              onReset={() =>
                onUpdatePostEffect({
                  autoExposureCompensation: DEFAULT_POST.autoExposureCompensation,
                })
              }
            >
              <SliderInput
                value={postEffectState.autoExposureCompensation}
                min={-5}
                max={5}
                hardMin={-10}
                hardMax={10}
                step={0.1}
                unit="EV"
                mergeKeyPrefix="pfx-ae-comp"
                ariaLabel="Exposure Compensation (EV)"
                onChange={(val, mk) =>
                  onUpdatePostEffect({ autoExposureCompensation: val }, mk)
                }
              />
            </PropertyRow>
            <PropertyRow
              label="Metering"
              isModified={
                postEffectState.autoExposureMeteringMode !== DEFAULT_POST.autoExposureMeteringMode
              }
              onReset={() =>
                onUpdatePostEffect({
                  autoExposureMeteringMode: DEFAULT_POST.autoExposureMeteringMode,
                })
              }
            >
              <div className={styles.segmented3} role="radiogroup" aria-label="Metering Mode">
                {METERING_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={postEffectState.autoExposureMeteringMode === opt.value}
                    className={
                      postEffectState.autoExposureMeteringMode === opt.value
                        ? `${styles.segmentedBtn} ${styles.segmentedBtnActive}`
                        : styles.segmentedBtn
                    }
                    onClick={() => onUpdatePostEffect({ autoExposureMeteringMode: opt.value })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </PropertyRow>
            <PropertyRow
              label="Min EV100"
              isModified={isNumberModified(
                postEffectState.autoExposureMinEV100,
                DEFAULT_POST.autoExposureMinEV100
              )}
              onReset={() =>
                onUpdatePostEffect({ autoExposureMinEV100: DEFAULT_POST.autoExposureMinEV100 })
              }
            >
              <SliderInput
                value={postEffectState.autoExposureMinEV100}
                min={-6}
                max={16}
                hardMin={-10}
                hardMax={20}
                step={0.25}
                mergeKeyPrefix="pfx-ae-min"
                ariaLabel="Auto Exposure Min EV100"
                onChange={(val, mk) => onUpdatePostEffect({ autoExposureMinEV100: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Max EV100"
              isModified={isNumberModified(
                postEffectState.autoExposureMaxEV100,
                DEFAULT_POST.autoExposureMaxEV100
              )}
              onReset={() =>
                onUpdatePostEffect({ autoExposureMaxEV100: DEFAULT_POST.autoExposureMaxEV100 })
              }
            >
              <SliderInput
                value={postEffectState.autoExposureMaxEV100}
                min={-6}
                max={20}
                hardMin={-10}
                hardMax={24}
                step={0.25}
                mergeKeyPrefix="pfx-ae-max"
                ariaLabel="Auto Exposure Max EV100"
                onChange={(val, mk) => onUpdatePostEffect({ autoExposureMaxEV100: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Adapt Up"
              isModified={isNumberModified(
                postEffectState.autoExposureSpeedUp,
                DEFAULT_POST.autoExposureSpeedUp
              )}
              onReset={() =>
                onUpdatePostEffect({ autoExposureSpeedUp: DEFAULT_POST.autoExposureSpeedUp })
              }
            >
              <SliderInput
                value={postEffectState.autoExposureSpeedUp}
                min={0.1}
                max={10}
                hardMin={0}
                hardMax={30}
                step={0.1}
                mergeKeyPrefix="pfx-ae-up"
                ariaLabel="Adaptation Speed Up"
                onChange={(val, mk) => onUpdatePostEffect({ autoExposureSpeedUp: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Adapt Down"
              isModified={isNumberModified(
                postEffectState.autoExposureSpeedDown,
                DEFAULT_POST.autoExposureSpeedDown
              )}
              onReset={() =>
                onUpdatePostEffect({ autoExposureSpeedDown: DEFAULT_POST.autoExposureSpeedDown })
              }
            >
              <SliderInput
                value={postEffectState.autoExposureSpeedDown}
                min={0.1}
                max={10}
                hardMin={0}
                hardMax={30}
                step={0.1}
                mergeKeyPrefix="pfx-ae-down"
                ariaLabel="Adaptation Speed Down"
                onChange={(val, mk) => onUpdatePostEffect({ autoExposureSpeedDown: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Histogram HUD"
              isModified={
                postEffectState.autoExposureDebugOverlay !== DEFAULT_POST.autoExposureDebugOverlay
              }
              onReset={() =>
                onUpdatePostEffect({
                  autoExposureDebugOverlay: DEFAULT_POST.autoExposureDebugOverlay,
                })
              }
            >
              <ToggleInput
                checked={postEffectState.autoExposureDebugOverlay}
                label={postEffectState.autoExposureDebugOverlay ? 'Visible' : 'Hidden'}
                ariaLabel="Toggle Auto Exposure Histogram HUD"
                onChange={(checked) => onUpdatePostEffect({ autoExposureDebugOverlay: checked })}
              />
            </PropertyRow>
        </div>
      </div>
    </>
  );
});
