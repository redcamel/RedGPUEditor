import { memo } from 'react';
import {
  SHADOW_QUALITY_PRESET_ID,
  SHADOW_QUALITY_PRESETS,
  detectShadowQualityPreset,
  estimateShadowVramMb,
} from '../../../editor/core/EnvironmentPresets';
import {
  DEFAULT_ENVIRONMENT_SNAPSHOT,
  SHADOW_MAP_SIZES,
  type EnvironmentSnapshot,
  type ShadowMapSize,
} from '../../../editor/core/LookDevTypes';
import { ColorInput } from '../../components/inputs/ColorInput';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { PanelCard } from '../../components/inputs/PanelCard';
import { PropertyRow } from '../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../components/inputs/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../components/inputs/SegmentedControl';
import { SelectInput, type SelectOption } from '../../components/inputs/SelectInput';
import { SliderInput } from '../../components/inputs/SliderInput';
import styles from './EnvironmentPanel.module.css';

const DEFAULT_ENV = DEFAULT_ENVIRONMENT_SNAPSHOT;

const RESOLUTION_OPTIONS: SelectOption<string>[] = SHADOW_MAP_SIZES.map((size) => ({
  value: String(size),
  label: `${size} × ${size}`,
}));

const CASCADE_COUNT_OPTIONS: SegmentedOption<number>[] = [1, 2, 3, 4].map((count) => ({
  value: count,
  label: String(count),
  dataTestId: `env-shadow-cascade-${count}`,
}));

const SHADOW_QUALITY_OPTIONS: SegmentedOption<string>[] = SHADOW_QUALITY_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
  dataTestId: `env-shadow-preset-${preset.id}`,
}));

export interface EnvironmentLightingSectionProps {
  envState: EnvironmentSnapshot;
  onUpdateEnvironment: (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => void;
}

export const EnvironmentLightingSection = memo(function EnvironmentLightingSection({
  envState,
  onUpdateEnvironment,
}: EnvironmentLightingSectionProps) {
  const isAmbientModified =
    envState.useAmbientLight !== DEFAULT_ENV.useAmbientLight ||
    isHexColorModified(envState.ambientColorHex, DEFAULT_ENV.ambientColorHex) ||
    isNumberModified(envState.ambientLux, DEFAULT_ENV.ambientLux);

  const isShadowModified =
    isNumberModified(envState.shadowBias, DEFAULT_ENV.shadowBias) ||
    isNumberModified(envState.shadowStrength, DEFAULT_ENV.shadowStrength) ||
    envState.shadowMapSize !== DEFAULT_ENV.shadowMapSize ||
    envState.shadowCascadeCount !== DEFAULT_ENV.shadowCascadeCount ||
    isNumberModified(envState.shadowMaxDistance, DEFAULT_ENV.shadowMaxDistance);

  const activeShadowPreset = detectShadowQualityPreset(envState);
  const shadowVramMb = estimateShadowVramMb(envState.shadowMapSize);

  return (
    <>
      {/* Ambient Light Card */}
      <PanelCard
        title="Ambient Light"
        storageKey="env:ambient-light"
        toggleChecked={envState.useAmbientLight}
        toggleAriaLabel="Toggle Ambient Light"
        onToggle={(checked) => onUpdateEnvironment({ useAmbientLight: checked })}
        showReset={isAmbientModified}
        resetTitle="Reset Ambient Light"
        onReset={() =>
          onUpdateEnvironment({
            useAmbientLight: DEFAULT_ENV.useAmbientLight,
            ambientColorHex: DEFAULT_ENV.ambientColorHex,
            ambientLux: DEFAULT_ENV.ambientLux,
          })
        }
      >
        <PropertyRow
          label="Color"
          isModified={isHexColorModified(envState.ambientColorHex, DEFAULT_ENV.ambientColorHex)}
          onReset={() =>
            onUpdateEnvironment({ ambientColorHex: DEFAULT_ENV.ambientColorHex })
          }
        >
          <ColorInput
            value={envState.ambientColorHex}
            mergeKeyPrefix="env-ambient-color"
            ariaLabel="Ambient Light Color"
            onChange={(hex, mk) => onUpdateEnvironment({ ambientColorHex: hex }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Lux"
          isModified={isNumberModified(envState.ambientLux, DEFAULT_ENV.ambientLux)}
          onReset={() => onUpdateEnvironment({ ambientLux: DEFAULT_ENV.ambientLux })}
        >
          <SliderInput
            value={envState.ambientLux}
            min={0}
            max={500}
            hardMax={10000}
            step={1}
            precision={0}
            unit="lx"
            mergeKeyPrefix="env-ambient-lux"
            ariaLabel="Ambient Light Lux"
            onChange={(val, mk) => onUpdateEnvironment({ ambientLux: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      {/* Directional Shadows CSM Card */}
      <PanelCard
        title="Directional Shadows (CSM)"
        storageKey="env:directional-shadows"
        meta={
          <EditorTooltip content="RedGPU 4-Layer depth32float CSM Shadow Map VRAM">
            <span className={styles.vramBadge} data-testid="env-shadow-vram">
              {shadowVramMb} MB
            </span>
          </EditorTooltip>
        }
        showReset={isShadowModified}
        resetTitle="Reset Directional Shadows"
        onReset={() =>
          onUpdateEnvironment({
            shadowBias: DEFAULT_ENV.shadowBias,
            shadowStrength: DEFAULT_ENV.shadowStrength,
            shadowMapSize: DEFAULT_ENV.shadowMapSize,
            shadowCascadeCount: DEFAULT_ENV.shadowCascadeCount,
            shadowMaxDistance: DEFAULT_ENV.shadowMaxDistance,
          })
        }
      >
          <PropertyRow
            label={activeShadowPreset === SHADOW_QUALITY_PRESET_ID.CUSTOM ? 'Quality (Custom)' : 'Quality'}
            isModified={
              envState.shadowMapSize !== DEFAULT_ENV.shadowMapSize ||
              envState.shadowCascadeCount !== DEFAULT_ENV.shadowCascadeCount ||
              isNumberModified(envState.shadowMaxDistance, DEFAULT_ENV.shadowMaxDistance)
            }
            onReset={() =>
              onUpdateEnvironment({
                shadowMapSize: DEFAULT_ENV.shadowMapSize,
                shadowCascadeCount: DEFAULT_ENV.shadowCascadeCount,
                shadowMaxDistance: DEFAULT_ENV.shadowMaxDistance,
              })
            }
          >
            <SegmentedControl
              value={activeShadowPreset}
              options={SHADOW_QUALITY_OPTIONS}
              ariaLabel="Shadow Quality Preset"
              onChange={(presetId) => {
                const preset = SHADOW_QUALITY_PRESETS.find((p) => p.id === presetId);
                if (!preset) return;
                onUpdateEnvironment({
                  shadowMapSize: preset.shadowMapSize,
                  shadowCascadeCount: preset.shadowCascadeCount,
                  shadowMaxDistance: preset.shadowMaxDistance,
                });
              }}
            />
          </PropertyRow>

          <PropertyRow
            label="Resolution"
            isModified={envState.shadowMapSize !== DEFAULT_ENV.shadowMapSize}
            onReset={() => onUpdateEnvironment({ shadowMapSize: DEFAULT_ENV.shadowMapSize })}
          >
            <SelectInput
              value={String(envState.shadowMapSize)}
              options={RESOLUTION_OPTIONS}
              ariaLabel="Shadow Map Resolution"
              dataTestId="env-shadow-resolution"
              onChange={(raw) => {
                const parsed = Number.parseInt(raw, 10) as ShadowMapSize;
                if (SHADOW_MAP_SIZES.includes(parsed)) {
                  onUpdateEnvironment({ shadowMapSize: parsed });
                }
              }}
            />
          </PropertyRow>

          <PropertyRow
            label="Cascades"
            isModified={envState.shadowCascadeCount !== DEFAULT_ENV.shadowCascadeCount}
            onReset={() =>
              onUpdateEnvironment({ shadowCascadeCount: DEFAULT_ENV.shadowCascadeCount })
            }
          >
            <SegmentedControl
              value={envState.shadowCascadeCount}
              options={CASCADE_COUNT_OPTIONS}
              ariaLabel="CSM Cascade Count"
              onChange={(count) => onUpdateEnvironment({ shadowCascadeCount: count })}
            />
          </PropertyRow>

          <PropertyRow
            label="Max Distance"
            isModified={isNumberModified(envState.shadowMaxDistance, DEFAULT_ENV.shadowMaxDistance)}
            onReset={() =>
              onUpdateEnvironment({ shadowMaxDistance: DEFAULT_ENV.shadowMaxDistance })
            }
          >
            <SliderInput
              value={envState.shadowMaxDistance}
              min={10}
              max={500}
              hardMin={1}
              hardMax={1000}
              step={5}
              precision={0}
              unit="m"
              mergeKeyPrefix="env-shadow-dist"
              ariaLabel="Max Shadow Distance"
              onChange={(val, mk) => onUpdateEnvironment({ shadowMaxDistance: val }, mk)}
            />
          </PropertyRow>

          <PropertyRow
            label="Bias"
            isModified={isNumberModified(envState.shadowBias, DEFAULT_ENV.shadowBias)}
            onReset={() => onUpdateEnvironment({ shadowBias: DEFAULT_ENV.shadowBias })}
          >
            <SliderInput
              value={envState.shadowBias}
              min={0}
              max={0.01}
              hardMax={0.2}
              step={0.00005}
              precision={5}
              mergeKeyPrefix="env-shadow-bias"
              ariaLabel="Shadow Bias"
              onChange={(val, mk) => onUpdateEnvironment({ shadowBias: val }, mk)}
            />
          </PropertyRow>

          <PropertyRow
            label="Strength"
            isModified={isNumberModified(envState.shadowStrength, DEFAULT_ENV.shadowStrength)}
            onReset={() => onUpdateEnvironment({ shadowStrength: DEFAULT_ENV.shadowStrength })}
          >
            <SliderInput
              value={envState.shadowStrength}
              min={0}
              max={1}
              step={0.02}
              mergeKeyPrefix="env-shadow-strength"
              ariaLabel="Shadow Strength"
              onChange={(val, mk) => onUpdateEnvironment({ shadowStrength: val }, mk)}
            />
          </PropertyRow>
      </PanelCard>
    </>
  );
});
