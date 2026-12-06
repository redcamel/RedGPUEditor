import { memo } from 'react';
import {
  FOG_TYPE,
  createDefaultPostEffectSnapshot,
  type FogTypeValue,
  type PostEffectSnapshot,
} from '../../../../editor/core/RenderDiagnosticsTypes';
import {
  BLOOM_MODE_PRESETS,
  DOF_MODE_PRESETS,
  countActiveBuiltInPostEffects,
  detectBuiltInEffectModePreset,
} from '../../../../editor/core/RenderingPresets';
import { ColorInput } from '../../../components/ColorInput';
import { PanelCard } from '../../../components/PanelCard';
import { PropertyRow } from '../../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from '../RenderingPanel.module.css';
import { RenderingBuiltInLensSection } from './RenderingBuiltInLensSection';

const DEFAULT_POST = Object.freeze(createDefaultPostEffectSnapshot());

const FOG_TYPE_OPTIONS: Array<{ value: FogTypeValue; label: string }> = [
  { value: FOG_TYPE.EXPONENTIAL, label: 'Exp' },
  { value: FOG_TYPE.EXPONENTIAL_SQUARED, label: 'Exp²' },
];

const BLOOM_PRESET_OPTIONS: SelectOption<string>[] = BLOOM_MODE_PRESETS.map((p) => ({
  value: p.id,
  label: p.label,
}));

const DOF_PRESET_OPTIONS: SelectOption<string>[] = DOF_MODE_PRESETS.map((p) => ({
  value: p.id,
  label: p.label,
}));

export interface RenderingBuiltInSectionProps {
  postEffectState: PostEffectSnapshot;
  onUpdatePostEffect: (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => void;
}

export const RenderingBuiltInSection = memo(function RenderingBuiltInSection({
  postEffectState,
  onUpdatePostEffect,
}: RenderingBuiltInSectionProps) {
  const activeCount = countActiveBuiltInPostEffects(postEffectState);

  return (
    <>
      <div className={styles.groupHeader}>
        <span className={styles.groupTitle}>Built-in Post Effects</span>
        <span className={styles.countBadge}>{activeCount} / 11</span>
      </div>

      {/* Bloom (6) */}
      <PanelCard
        title="Bloom"
        storageKey="rendering:bloom"
        toggleChecked={postEffectState.useBloom}
        showReset={
          postEffectState.useBloom &&
          (isNumberModified(postEffectState.bloomIntensity, DEFAULT_POST.bloomIntensity) ||
            isNumberModified(postEffectState.bloomThreshold, DEFAULT_POST.bloomThreshold) ||
            isNumberModified(postEffectState.bloomSoftKnee, DEFAULT_POST.bloomSoftKnee) ||
            isNumberModified(postEffectState.bloomRadius, DEFAULT_POST.bloomRadius) ||
            isNumberModified(postEffectState.bloomMaxBrightness, DEFAULT_POST.bloomMaxBrightness) ||
            isHexColorModified(postEffectState.bloomTintHex, DEFAULT_POST.bloomTintHex))
        }
        onToggle={(checked) => onUpdatePostEffect({ useBloom: checked })}
        onReset={() =>
          onUpdatePostEffect({
            bloomIntensity: DEFAULT_POST.bloomIntensity,
            bloomThreshold: DEFAULT_POST.bloomThreshold,
            bloomSoftKnee: DEFAULT_POST.bloomSoftKnee,
            bloomRadius: DEFAULT_POST.bloomRadius,
            bloomMaxBrightness: DEFAULT_POST.bloomMaxBrightness,
            bloomTintHex: DEFAULT_POST.bloomTintHex,
          })
        }
      >
        <PropertyRow label="Preset">
          <SelectInput
            variant="field"
            value={detectBuiltInEffectModePreset(postEffectState, BLOOM_MODE_PRESETS)}
            placeholder="Custom"
            options={BLOOM_PRESET_OPTIONS}
            ariaLabel="Bloom Mode Preset"
            dataTestId="pfx-bloom-preset"
            onChange={(id) => {
              const found = BLOOM_MODE_PRESETS.find((p) => p.id === id);
              if (found) onUpdatePostEffect(found.patch);
            }}
          />
        </PropertyRow>
        <PropertyRow
          label="Intensity"
          isModified={isNumberModified(postEffectState.bloomIntensity, DEFAULT_POST.bloomIntensity)}
          onReset={() => onUpdatePostEffect({ bloomIntensity: DEFAULT_POST.bloomIntensity })}
        >
          <SliderInput
            value={postEffectState.bloomIntensity}
            min={0}
            max={3}
            hardMax={10}
            step={0.05}
            mergeKeyPrefix="pfx-bloom-int"
            ariaLabel="Bloom Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ bloomIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Threshold"
          isModified={isNumberModified(postEffectState.bloomThreshold, DEFAULT_POST.bloomThreshold)}
          onReset={() => onUpdatePostEffect({ bloomThreshold: DEFAULT_POST.bloomThreshold })}
        >
          <SliderInput
            value={postEffectState.bloomThreshold}
            min={0}
            max={5}
            hardMax={20}
            step={0.05}
            mergeKeyPrefix="pfx-bloom-thr"
            ariaLabel="Bloom Threshold"
            onChange={(val, mk) => onUpdatePostEffect({ bloomThreshold: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Soft Knee"
          isModified={isNumberModified(postEffectState.bloomSoftKnee, DEFAULT_POST.bloomSoftKnee)}
          onReset={() => onUpdatePostEffect({ bloomSoftKnee: DEFAULT_POST.bloomSoftKnee })}
        >
          <SliderInput
            value={postEffectState.bloomSoftKnee}
            min={0}
            max={1}
            step={0.02}
            mergeKeyPrefix="pfx-bloom-knee"
            ariaLabel="Bloom Soft Knee"
            onChange={(val, mk) => onUpdatePostEffect({ bloomSoftKnee: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Radius"
          isModified={isNumberModified(postEffectState.bloomRadius, DEFAULT_POST.bloomRadius)}
          onReset={() => onUpdatePostEffect({ bloomRadius: DEFAULT_POST.bloomRadius })}
        >
          <SliderInput
            value={postEffectState.bloomRadius}
            min={0}
            max={1}
            step={0.02}
            mergeKeyPrefix="pfx-bloom-rad"
            ariaLabel="Bloom Radius"
            onChange={(val, mk) => onUpdatePostEffect({ bloomRadius: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Max Bright"
          isModified={isNumberModified(
            postEffectState.bloomMaxBrightness,
            DEFAULT_POST.bloomMaxBrightness
          )}
          onReset={() =>
            onUpdatePostEffect({ bloomMaxBrightness: DEFAULT_POST.bloomMaxBrightness })
          }
        >
          <SliderInput
            value={postEffectState.bloomMaxBrightness}
            min={1}
            max={100}
            hardMax={200}
            step={1}
            precision={0}
            mergeKeyPrefix="pfx-bloom-maxb"
            ariaLabel="Bloom Max Brightness"
            onChange={(val, mk) => onUpdatePostEffect({ bloomMaxBrightness: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Tint"
          isModified={isHexColorModified(postEffectState.bloomTintHex, DEFAULT_POST.bloomTintHex)}
          onReset={() => onUpdatePostEffect({ bloomTintHex: DEFAULT_POST.bloomTintHex })}
        >
          <ColorInput
            value={postEffectState.bloomTintHex}
            mergeKeyPrefix="pfx-bloom-tint"
            ariaLabel="Bloom Tint"
            onChange={(hex, mk) => onUpdatePostEffect({ bloomTintHex: hex }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      {/* SSAO (9) */}
      <PanelCard
        title="SSAO"
        storageKey="rendering:ssao"
        toggleChecked={postEffectState.useSSAO}
        showReset={
          postEffectState.useSSAO &&
          (isNumberModified(postEffectState.ssaoIntensity, DEFAULT_POST.ssaoIntensity) ||
            isNumberModified(postEffectState.ssaoRadius, DEFAULT_POST.ssaoRadius) ||
            isNumberModified(postEffectState.ssaoContrast, DEFAULT_POST.ssaoContrast) ||
            isNumberModified(postEffectState.ssaoBias, DEFAULT_POST.ssaoBias) ||
            isNumberModified(
              postEffectState.ssaoBiasDistanceScale,
              DEFAULT_POST.ssaoBiasDistanceScale
            ) ||
            isNumberModified(
              postEffectState.ssaoFadeDistanceStart,
              DEFAULT_POST.ssaoFadeDistanceStart
            ) ||
            isNumberModified(
              postEffectState.ssaoFadeDistanceRange,
              DEFAULT_POST.ssaoFadeDistanceRange
            ) ||
            postEffectState.ssaoUseBlur !== DEFAULT_POST.ssaoUseBlur ||
            postEffectState.ssaoUseMultiBounce !== DEFAULT_POST.ssaoUseMultiBounce)
        }
        onToggle={(checked) => onUpdatePostEffect({ useSSAO: checked })}
        onReset={() =>
          onUpdatePostEffect({
            ssaoIntensity: DEFAULT_POST.ssaoIntensity,
            ssaoRadius: DEFAULT_POST.ssaoRadius,
            ssaoContrast: DEFAULT_POST.ssaoContrast,
            ssaoBias: DEFAULT_POST.ssaoBias,
            ssaoBiasDistanceScale: DEFAULT_POST.ssaoBiasDistanceScale,
            ssaoFadeDistanceStart: DEFAULT_POST.ssaoFadeDistanceStart,
            ssaoFadeDistanceRange: DEFAULT_POST.ssaoFadeDistanceRange,
            ssaoUseBlur: DEFAULT_POST.ssaoUseBlur,
            ssaoUseMultiBounce: DEFAULT_POST.ssaoUseMultiBounce,
          })
        }
      >
        <PropertyRow
          label="Intensity"
          isModified={isNumberModified(postEffectState.ssaoIntensity, DEFAULT_POST.ssaoIntensity)}
          onReset={() => onUpdatePostEffect({ ssaoIntensity: DEFAULT_POST.ssaoIntensity })}
        >
          <SliderInput
            value={postEffectState.ssaoIntensity}
            min={0}
            max={5}
            hardMax={10}
            step={0.05}
            mergeKeyPrefix="pfx-ssao-int"
            ariaLabel="SSAO Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ ssaoIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Radius"
          isModified={isNumberModified(postEffectState.ssaoRadius, DEFAULT_POST.ssaoRadius)}
          onReset={() => onUpdatePostEffect({ ssaoRadius: DEFAULT_POST.ssaoRadius })}
        >
          <SliderInput
            value={postEffectState.ssaoRadius}
            min={0.01}
            max={3}
            hardMax={5}
            step={0.05}
            mergeKeyPrefix="pfx-ssao-rad"
            ariaLabel="SSAO Radius"
            onChange={(val, mk) => onUpdatePostEffect({ ssaoRadius: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Contrast"
          isModified={isNumberModified(postEffectState.ssaoContrast, DEFAULT_POST.ssaoContrast)}
          onReset={() => onUpdatePostEffect({ ssaoContrast: DEFAULT_POST.ssaoContrast })}
        >
          <SliderInput
            value={postEffectState.ssaoContrast}
            min={0.5}
            max={4}
            step={0.05}
            mergeKeyPrefix="pfx-ssao-con"
            ariaLabel="SSAO Contrast"
            onChange={(val, mk) => onUpdatePostEffect({ ssaoContrast: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Bias"
          isModified={isNumberModified(postEffectState.ssaoBias, DEFAULT_POST.ssaoBias)}
          onReset={() => onUpdatePostEffect({ ssaoBias: DEFAULT_POST.ssaoBias })}
        >
          <SliderInput
            value={postEffectState.ssaoBias}
            min={0}
            max={0.1}
            step={0.002}
            precision={3}
            mergeKeyPrefix="pfx-ssao-bias"
            ariaLabel="SSAO Bias"
            onChange={(val, mk) => onUpdatePostEffect({ ssaoBias: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Bias Scale"
          isModified={isNumberModified(
            postEffectState.ssaoBiasDistanceScale,
            DEFAULT_POST.ssaoBiasDistanceScale
          )}
          onReset={() =>
            onUpdatePostEffect({ ssaoBiasDistanceScale: DEFAULT_POST.ssaoBiasDistanceScale })
          }
        >
          <SliderInput
            value={postEffectState.ssaoBiasDistanceScale}
            min={0}
            max={0.5}
            step={0.005}
            precision={3}
            mergeKeyPrefix="pfx-ssao-bscale"
            ariaLabel="SSAO Bias Distance Scale"
            onChange={(val, mk) => onUpdatePostEffect({ ssaoBiasDistanceScale: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Fade Start"
          isModified={isNumberModified(
            postEffectState.ssaoFadeDistanceStart,
            DEFAULT_POST.ssaoFadeDistanceStart
          )}
          onReset={() =>
            onUpdatePostEffect({ ssaoFadeDistanceStart: DEFAULT_POST.ssaoFadeDistanceStart })
          }
        >
          <SliderInput
            value={postEffectState.ssaoFadeDistanceStart}
            min={1}
            max={200}
            step={1}
            precision={0}
            unit="m"
            mergeKeyPrefix="pfx-ssao-fstart"
            ariaLabel="SSAO Fade Distance Start"
            onChange={(val, mk) => onUpdatePostEffect({ ssaoFadeDistanceStart: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Fade Range"
          isModified={isNumberModified(
            postEffectState.ssaoFadeDistanceRange,
            DEFAULT_POST.ssaoFadeDistanceRange
          )}
          onReset={() =>
            onUpdatePostEffect({ ssaoFadeDistanceRange: DEFAULT_POST.ssaoFadeDistanceRange })
          }
        >
          <SliderInput
            value={postEffectState.ssaoFadeDistanceRange}
            min={1}
            max={100}
            step={1}
            precision={0}
            unit="m"
            mergeKeyPrefix="pfx-ssao-frange"
            ariaLabel="SSAO Fade Distance Range"
            onChange={(val, mk) => onUpdatePostEffect({ ssaoFadeDistanceRange: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Bilateral Blur"
          isModified={postEffectState.ssaoUseBlur !== DEFAULT_POST.ssaoUseBlur}
          onReset={() => onUpdatePostEffect({ ssaoUseBlur: DEFAULT_POST.ssaoUseBlur })}
        >
          <ToggleInput
            checked={postEffectState.ssaoUseBlur}
            label={postEffectState.ssaoUseBlur ? 'On' : 'Off'}
            ariaLabel="SSAO Use Blur"
            onChange={(checked) => onUpdatePostEffect({ ssaoUseBlur: checked })}
          />
        </PropertyRow>
        <PropertyRow
          label="Multi-Bounce"
          isModified={postEffectState.ssaoUseMultiBounce !== DEFAULT_POST.ssaoUseMultiBounce}
          onReset={() =>
            onUpdatePostEffect({ ssaoUseMultiBounce: DEFAULT_POST.ssaoUseMultiBounce })
          }
        >
          <ToggleInput
            checked={postEffectState.ssaoUseMultiBounce}
            label={postEffectState.ssaoUseMultiBounce ? 'On' : 'Off'}
            ariaLabel="SSAO Multi-Bounce"
            onChange={(checked) => onUpdatePostEffect({ ssaoUseMultiBounce: checked })}
          />
        </PropertyRow>
      </PanelCard>

      {/* SSR (6) */}
      <PanelCard
        title="SSR"
        storageKey="rendering:ssr"
        toggleChecked={postEffectState.useSSR}
        showReset={
          postEffectState.useSSR &&
          (isNumberModified(postEffectState.ssrIntensity, DEFAULT_POST.ssrIntensity) ||
            isNumberModified(postEffectState.ssrMaxDistance, DEFAULT_POST.ssrMaxDistance) ||
            isNumberModified(postEffectState.ssrMaxSteps, DEFAULT_POST.ssrMaxSteps) ||
            isNumberModified(postEffectState.ssrStepSize, DEFAULT_POST.ssrStepSize) ||
            isNumberModified(postEffectState.ssrFadeDistance, DEFAULT_POST.ssrFadeDistance) ||
            isNumberModified(postEffectState.ssrEdgeFade, DEFAULT_POST.ssrEdgeFade))
        }
        onToggle={(checked) => onUpdatePostEffect({ useSSR: checked })}
        onReset={() =>
          onUpdatePostEffect({
            ssrIntensity: DEFAULT_POST.ssrIntensity,
            ssrMaxDistance: DEFAULT_POST.ssrMaxDistance,
            ssrMaxSteps: DEFAULT_POST.ssrMaxSteps,
            ssrStepSize: DEFAULT_POST.ssrStepSize,
            ssrFadeDistance: DEFAULT_POST.ssrFadeDistance,
            ssrEdgeFade: DEFAULT_POST.ssrEdgeFade,
          })
        }
      >
        <PropertyRow
          label="Intensity"
          isModified={isNumberModified(postEffectState.ssrIntensity, DEFAULT_POST.ssrIntensity)}
          onReset={() => onUpdatePostEffect({ ssrIntensity: DEFAULT_POST.ssrIntensity })}
        >
          <SliderInput
            value={postEffectState.ssrIntensity}
            min={0}
            max={3}
            hardMax={10}
            step={0.05}
            mergeKeyPrefix="pfx-ssr-int"
            ariaLabel="SSR Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ ssrIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Max Dist"
          isModified={isNumberModified(postEffectState.ssrMaxDistance, DEFAULT_POST.ssrMaxDistance)}
          onReset={() => onUpdatePostEffect({ ssrMaxDistance: DEFAULT_POST.ssrMaxDistance })}
        >
          <SliderInput
            value={postEffectState.ssrMaxDistance}
            min={1}
            max={50}
            hardMax={200}
            step={0.5}
            unit="m"
            mergeKeyPrefix="pfx-ssr-dist"
            ariaLabel="SSR Max Distance"
            onChange={(val, mk) => onUpdatePostEffect({ ssrMaxDistance: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Max Steps"
          isModified={isNumberModified(postEffectState.ssrMaxSteps, DEFAULT_POST.ssrMaxSteps)}
          onReset={() => onUpdatePostEffect({ ssrMaxSteps: DEFAULT_POST.ssrMaxSteps })}
        >
          <SliderInput
            value={postEffectState.ssrMaxSteps}
            min={8}
            max={128}
            hardMin={1}
            hardMax={512}
            step={1}
            precision={0}
            mergeKeyPrefix="pfx-ssr-steps"
            ariaLabel="SSR Max Steps"
            onChange={(val, mk) => onUpdatePostEffect({ ssrMaxSteps: Math.round(val) }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Step Size"
          isModified={isNumberModified(postEffectState.ssrStepSize, DEFAULT_POST.ssrStepSize)}
          onReset={() => onUpdatePostEffect({ ssrStepSize: DEFAULT_POST.ssrStepSize })}
        >
          <SliderInput
            value={postEffectState.ssrStepSize}
            min={0.005}
            max={0.5}
            hardMin={0.001}
            hardMax={5}
            step={0.005}
            precision={3}
            mergeKeyPrefix="pfx-ssr-step"
            ariaLabel="SSR Step Size"
            onChange={(val, mk) => onUpdatePostEffect({ ssrStepSize: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Fade Dist"
          isModified={isNumberModified(
            postEffectState.ssrFadeDistance,
            DEFAULT_POST.ssrFadeDistance
          )}
          onReset={() => onUpdatePostEffect({ ssrFadeDistance: DEFAULT_POST.ssrFadeDistance })}
        >
          <SliderInput
            value={postEffectState.ssrFadeDistance}
            min={1}
            max={50}
            hardMax={100}
            step={0.5}
            unit="m"
            mergeKeyPrefix="pfx-ssr-fade"
            ariaLabel="SSR Fade Distance"
            onChange={(val, mk) => onUpdatePostEffect({ ssrFadeDistance: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Edge Fade"
          isModified={isNumberModified(postEffectState.ssrEdgeFade, DEFAULT_POST.ssrEdgeFade)}
          onReset={() => onUpdatePostEffect({ ssrEdgeFade: DEFAULT_POST.ssrEdgeFade })}
        >
          <SliderInput
            value={postEffectState.ssrEdgeFade}
            min={0}
            max={0.5}
            step={0.01}
            mergeKeyPrefix="pfx-ssr-edge"
            ariaLabel="SSR Edge Fade"
            onChange={(val, mk) => onUpdatePostEffect({ ssrEdgeFade: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      {/* Depth of Field (6) */}
      <PanelCard
        title="Depth of Field"
        storageKey="rendering:dof"
        toggleChecked={postEffectState.useDOF}
        showReset={
          postEffectState.useDOF &&
          (postEffectState.dofUseAutoFocus !== DEFAULT_POST.dofUseAutoFocus ||
            isNumberModified(postEffectState.dofFocusDistance, DEFAULT_POST.dofFocusDistance) ||
            isNumberModified(postEffectState.dofAperture, DEFAULT_POST.dofAperture) ||
            isNumberModified(postEffectState.dofFocalLength, DEFAULT_POST.dofFocalLength) ||
            isNumberModified(postEffectState.dofBladeCount, DEFAULT_POST.dofBladeCount) ||
            isNumberModified(postEffectState.dofBokehBrightness, DEFAULT_POST.dofBokehBrightness))
        }
        onToggle={(checked) => onUpdatePostEffect({ useDOF: checked })}
        onReset={() =>
          onUpdatePostEffect({
            dofUseAutoFocus: DEFAULT_POST.dofUseAutoFocus,
            dofFocusDistance: DEFAULT_POST.dofFocusDistance,
            dofAperture: DEFAULT_POST.dofAperture,
            dofFocalLength: DEFAULT_POST.dofFocalLength,
            dofBladeCount: DEFAULT_POST.dofBladeCount,
            dofBokehBrightness: DEFAULT_POST.dofBokehBrightness,
          })
        }
      >
        <PropertyRow label="Preset">
          <SelectInput
            variant="field"
            value={detectBuiltInEffectModePreset(postEffectState, DOF_MODE_PRESETS)}
            placeholder="Custom"
            options={DOF_PRESET_OPTIONS}
            ariaLabel="DOF Mode Preset"
            dataTestId="pfx-dof-preset"
            onChange={(id) => {
              const found = DOF_MODE_PRESETS.find((p) => p.id === id);
              if (found) onUpdatePostEffect(found.patch);
            }}
          />
        </PropertyRow>
        <PropertyRow
          label="Auto Focus"
          isModified={postEffectState.dofUseAutoFocus !== DEFAULT_POST.dofUseAutoFocus}
          onReset={() => onUpdatePostEffect({ dofUseAutoFocus: DEFAULT_POST.dofUseAutoFocus })}
        >
          <ToggleInput
            checked={postEffectState.dofUseAutoFocus}
            label={postEffectState.dofUseAutoFocus ? 'AF-C On' : 'Manual'}
            ariaLabel="DOF Auto Focus"
            onChange={(checked) => onUpdatePostEffect({ dofUseAutoFocus: checked })}
          />
        </PropertyRow>
        <PropertyRow
          label="Focus Dist"
          isModified={isNumberModified(
            postEffectState.dofFocusDistance,
            DEFAULT_POST.dofFocusDistance
          )}
          disabledReason={postEffectState.dofUseAutoFocus ? 'Controlled by Auto Focus' : null}
          onReset={() => onUpdatePostEffect({ dofFocusDistance: DEFAULT_POST.dofFocusDistance })}
        >
          <SliderInput
            value={postEffectState.dofFocusDistance}
            min={0.1}
            max={100}
            hardMax={1000}
            step={0.2}
            unit="m"
            disabled={postEffectState.dofUseAutoFocus}
            mergeKeyPrefix="pfx-dof-focus"
            ariaLabel="DOF Focus Distance"
            onChange={(val, mk) => onUpdatePostEffect({ dofFocusDistance: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Aperture"
          isModified={isNumberModified(postEffectState.dofAperture, DEFAULT_POST.dofAperture)}
          onReset={() => onUpdatePostEffect({ dofAperture: DEFAULT_POST.dofAperture })}
        >
          <SliderInput
            value={postEffectState.dofAperture}
            min={0.5}
            max={16}
            hardMax={32}
            step={0.1}
            mergeKeyPrefix="pfx-dof-aper"
            ariaLabel="DOF Aperture"
            onChange={(val, mk) => onUpdatePostEffect({ dofAperture: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Focal Length"
          isModified={isNumberModified(postEffectState.dofFocalLength, DEFAULT_POST.dofFocalLength)}
          onReset={() => onUpdatePostEffect({ dofFocalLength: DEFAULT_POST.dofFocalLength })}
        >
          <SliderInput
            value={postEffectState.dofFocalLength}
            min={12}
            max={200}
            hardMax={300}
            step={1}
            precision={0}
            unit="mm"
            mergeKeyPrefix="pfx-dof-fl"
            ariaLabel="DOF Focal Length"
            onChange={(val, mk) => onUpdatePostEffect({ dofFocalLength: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Blades"
          isModified={isNumberModified(postEffectState.dofBladeCount, DEFAULT_POST.dofBladeCount)}
          onReset={() => onUpdatePostEffect({ dofBladeCount: DEFAULT_POST.dofBladeCount })}
        >
          <SliderInput
            value={postEffectState.dofBladeCount}
            min={0}
            max={9}
            step={1}
            precision={0}
            mergeKeyPrefix="pfx-dof-bld"
            ariaLabel="DOF Aperture Blade Count"
            onChange={(val, mk) => onUpdatePostEffect({ dofBladeCount: Math.round(val) }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Bokeh Boost"
          isModified={isNumberModified(
            postEffectState.dofBokehBrightness,
            DEFAULT_POST.dofBokehBrightness
          )}
          onReset={() =>
            onUpdatePostEffect({ dofBokehBrightness: DEFAULT_POST.dofBokehBrightness })
          }
        >
          <SliderInput
            value={postEffectState.dofBokehBrightness}
            min={0}
            max={5}
            step={0.05}
            mergeKeyPrefix="pfx-dof-bokeh"
            ariaLabel="DOF Bokeh Brightness"
            onChange={(val, mk) => onUpdatePostEffect({ dofBokehBrightness: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      {/* Fog (6) */}
      <PanelCard
        title="Fog"
        storageKey="rendering:fog"
        toggleChecked={postEffectState.useFog}
        showReset={
          postEffectState.useFog &&
          (postEffectState.fogType !== DEFAULT_POST.fogType ||
            isHexColorModified(postEffectState.fogColorHex, DEFAULT_POST.fogColorHex) ||
            isNumberModified(postEffectState.fogDensity, DEFAULT_POST.fogDensity) ||
            isNumberModified(postEffectState.fogNear, DEFAULT_POST.fogNear) ||
            isNumberModified(postEffectState.fogFar, DEFAULT_POST.fogFar) ||
            isNumberModified(postEffectState.fogMaxOpacity, DEFAULT_POST.fogMaxOpacity))
        }
        onToggle={(checked) => onUpdatePostEffect({ useFog: checked })}
        onReset={() =>
          onUpdatePostEffect({
            fogType: DEFAULT_POST.fogType,
            fogColorHex: DEFAULT_POST.fogColorHex,
            fogDensity: DEFAULT_POST.fogDensity,
            fogNear: DEFAULT_POST.fogNear,
            fogFar: DEFAULT_POST.fogFar,
            fogMaxOpacity: DEFAULT_POST.fogMaxOpacity,
          })
        }
      >
        <PropertyRow
          label="Type"
          isModified={postEffectState.fogType !== DEFAULT_POST.fogType}
          onReset={() => onUpdatePostEffect({ fogType: DEFAULT_POST.fogType })}
        >
          <div className={styles.segmented2} role="radiogroup" aria-label="Fog Type">
            {FOG_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={postEffectState.fogType === opt.value}
                className={
                  postEffectState.fogType === opt.value
                    ? `${styles.segmentedBtn} ${styles.segmentedBtnActive}`
                    : styles.segmentedBtn
                }
                onClick={() => onUpdatePostEffect({ fogType: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </PropertyRow>
        <PropertyRow
          label="Color"
          isModified={isHexColorModified(postEffectState.fogColorHex, DEFAULT_POST.fogColorHex)}
          onReset={() => onUpdatePostEffect({ fogColorHex: DEFAULT_POST.fogColorHex })}
        >
          <ColorInput
            value={postEffectState.fogColorHex}
            mergeKeyPrefix="pfx-fog-color"
            ariaLabel="Fog Color"
            onChange={(hex, mk) => onUpdatePostEffect({ fogColorHex: hex }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Density"
          isModified={isNumberModified(postEffectState.fogDensity, DEFAULT_POST.fogDensity)}
          onReset={() => onUpdatePostEffect({ fogDensity: DEFAULT_POST.fogDensity })}
        >
          <SliderInput
            value={postEffectState.fogDensity}
            min={0}
            max={0.25}
            hardMax={1}
            step={0.005}
            precision={3}
            mergeKeyPrefix="pfx-fog-den"
            ariaLabel="Fog Density"
            onChange={(val, mk) => onUpdatePostEffect({ fogDensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Near"
          isModified={isNumberModified(postEffectState.fogNear, DEFAULT_POST.fogNear)}
          onReset={() => onUpdatePostEffect({ fogNear: DEFAULT_POST.fogNear })}
        >
          <SliderInput
            value={postEffectState.fogNear}
            min={0}
            max={50}
            hardMax={500}
            step={0.5}
            unit="m"
            mergeKeyPrefix="pfx-fog-near"
            ariaLabel="Fog Near Distance"
            onChange={(val, mk) => onUpdatePostEffect({ fogNear: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Far"
          isModified={isNumberModified(postEffectState.fogFar, DEFAULT_POST.fogFar)}
          onReset={() => onUpdatePostEffect({ fogFar: DEFAULT_POST.fogFar })}
        >
          <SliderInput
            value={postEffectState.fogFar}
            min={1}
            max={200}
            hardMax={2000}
            step={1}
            precision={0}
            unit="m"
            mergeKeyPrefix="pfx-fog-far"
            ariaLabel="Fog Far Distance"
            onChange={(val, mk) => onUpdatePostEffect({ fogFar: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Max Opacity"
          isModified={isNumberModified(postEffectState.fogMaxOpacity, DEFAULT_POST.fogMaxOpacity)}
          onReset={() => onUpdatePostEffect({ fogMaxOpacity: DEFAULT_POST.fogMaxOpacity })}
        >
          <SliderInput
            value={postEffectState.fogMaxOpacity}
            min={0}
            max={1}
            step={0.02}
            mergeKeyPrefix="pfx-fog-opac"
            ariaLabel="Fog Max Opacity"
            onChange={(val, mk) => onUpdatePostEffect({ fogMaxOpacity: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      {/* Height Fog (8) */}
      <PanelCard
        title="Height Fog"
        storageKey="rendering:height-fog"
        toggleChecked={postEffectState.useHeightFog}
        showReset={
          postEffectState.useHeightFog &&
          (postEffectState.heightFogType !== DEFAULT_POST.heightFogType ||
            isHexColorModified(postEffectState.heightFogColorHex, DEFAULT_POST.heightFogColorHex) ||
            isNumberModified(postEffectState.heightFogDensity, DEFAULT_POST.heightFogDensity) ||
            isNumberModified(
              postEffectState.heightFogBaseHeight,
              DEFAULT_POST.heightFogBaseHeight
            ) ||
            isNumberModified(postEffectState.heightFogHeight, DEFAULT_POST.heightFogHeight) ||
            isNumberModified(postEffectState.heightFogNear, DEFAULT_POST.heightFogNear) ||
            isNumberModified(postEffectState.heightFogFar, DEFAULT_POST.heightFogFar) ||
            isNumberModified(postEffectState.heightFogMaxOpacity, DEFAULT_POST.heightFogMaxOpacity))
        }
        onToggle={(checked) => onUpdatePostEffect({ useHeightFog: checked })}
        onReset={() =>
          onUpdatePostEffect({
            heightFogType: DEFAULT_POST.heightFogType,
            heightFogColorHex: DEFAULT_POST.heightFogColorHex,
            heightFogDensity: DEFAULT_POST.heightFogDensity,
            heightFogBaseHeight: DEFAULT_POST.heightFogBaseHeight,
            heightFogHeight: DEFAULT_POST.heightFogHeight,
            heightFogNear: DEFAULT_POST.heightFogNear,
            heightFogFar: DEFAULT_POST.heightFogFar,
            heightFogMaxOpacity: DEFAULT_POST.heightFogMaxOpacity,
          })
        }
      >
        <PropertyRow
          label="Type"
          isModified={postEffectState.heightFogType !== DEFAULT_POST.heightFogType}
          onReset={() => onUpdatePostEffect({ heightFogType: DEFAULT_POST.heightFogType })}
        >
          <div className={styles.segmented2} role="radiogroup" aria-label="Height Fog Type">
            {FOG_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={postEffectState.heightFogType === opt.value}
                className={
                  postEffectState.heightFogType === opt.value
                    ? `${styles.segmentedBtn} ${styles.segmentedBtnActive}`
                    : styles.segmentedBtn
                }
                onClick={() => onUpdatePostEffect({ heightFogType: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </PropertyRow>
        <PropertyRow
          label="Color"
          isModified={isHexColorModified(
            postEffectState.heightFogColorHex,
            DEFAULT_POST.heightFogColorHex
          )}
          onReset={() => onUpdatePostEffect({ heightFogColorHex: DEFAULT_POST.heightFogColorHex })}
        >
          <ColorInput
            value={postEffectState.heightFogColorHex}
            mergeKeyPrefix="pfx-hfog-color"
            ariaLabel="Height Fog Color"
            onChange={(hex, mk) => onUpdatePostEffect({ heightFogColorHex: hex }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Density"
          isModified={isNumberModified(
            postEffectState.heightFogDensity,
            DEFAULT_POST.heightFogDensity
          )}
          onReset={() => onUpdatePostEffect({ heightFogDensity: DEFAULT_POST.heightFogDensity })}
        >
          <SliderInput
            value={postEffectState.heightFogDensity}
            min={0}
            max={1}
            hardMax={5}
            step={0.005}
            precision={3}
            mergeKeyPrefix="pfx-hfog-den"
            ariaLabel="Height Fog Density"
            onChange={(val, mk) => onUpdatePostEffect({ heightFogDensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Base Y"
          isModified={isNumberModified(
            postEffectState.heightFogBaseHeight,
            DEFAULT_POST.heightFogBaseHeight
          )}
          onReset={() =>
            onUpdatePostEffect({ heightFogBaseHeight: DEFAULT_POST.heightFogBaseHeight })
          }
        >
          <SliderInput
            value={postEffectState.heightFogBaseHeight}
            min={-50}
            max={50}
            hardMin={-500}
            hardMax={500}
            step={0.5}
            unit="m"
            mergeKeyPrefix="pfx-hfog-base"
            ariaLabel="Height Fog Base Height"
            onChange={(val, mk) => onUpdatePostEffect({ heightFogBaseHeight: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Thickness"
          isModified={isNumberModified(
            postEffectState.heightFogHeight,
            DEFAULT_POST.heightFogHeight
          )}
          onReset={() => onUpdatePostEffect({ heightFogHeight: DEFAULT_POST.heightFogHeight })}
        >
          <SliderInput
            value={postEffectState.heightFogHeight}
            min={0.5}
            max={100}
            hardMin={0.1}
            hardMax={500}
            step={0.5}
            unit="m"
            mergeKeyPrefix="pfx-hfog-h"
            ariaLabel="Height Fog Thickness"
            onChange={(val, mk) => onUpdatePostEffect({ heightFogHeight: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Near"
          isModified={isNumberModified(postEffectState.heightFogNear, DEFAULT_POST.heightFogNear)}
          onReset={() => onUpdatePostEffect({ heightFogNear: DEFAULT_POST.heightFogNear })}
        >
          <SliderInput
            value={postEffectState.heightFogNear}
            min={0}
            max={50}
            hardMax={500}
            step={0.5}
            unit="m"
            mergeKeyPrefix="pfx-hfog-near"
            ariaLabel="Height Fog Near Distance"
            onChange={(val, mk) => onUpdatePostEffect({ heightFogNear: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Far"
          isModified={isNumberModified(postEffectState.heightFogFar, DEFAULT_POST.heightFogFar)}
          onReset={() => onUpdatePostEffect({ heightFogFar: DEFAULT_POST.heightFogFar })}
        >
          <SliderInput
            value={postEffectState.heightFogFar}
            min={1}
            max={250}
            hardMax={2000}
            step={1}
            precision={0}
            unit="m"
            mergeKeyPrefix="pfx-hfog-far"
            ariaLabel="Height Fog Far Distance"
            onChange={(val, mk) => onUpdatePostEffect({ heightFogFar: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Max Opacity"
          isModified={isNumberModified(
            postEffectState.heightFogMaxOpacity,
            DEFAULT_POST.heightFogMaxOpacity
          )}
          onReset={() =>
            onUpdatePostEffect({ heightFogMaxOpacity: DEFAULT_POST.heightFogMaxOpacity })
          }
        >
          <SliderInput
            value={postEffectState.heightFogMaxOpacity}
            min={0}
            max={1}
            step={0.02}
            mergeKeyPrefix="pfx-hfog-opac"
            ariaLabel="Height Fog Max Opacity"
            onChange={(val, mk) => onUpdatePostEffect({ heightFogMaxOpacity: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      <RenderingBuiltInLensSection
        postEffectState={postEffectState}
        onUpdatePostEffect={onUpdatePostEffect}
      />
    </>
  );
});
