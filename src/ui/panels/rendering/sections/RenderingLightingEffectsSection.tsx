import { memo, useMemo } from 'react';
import {
  DEFAULT_POST_EFFECT_SNAPSHOT,
  type PostEffectSnapshot,
} from '../../../../editor/core/RenderDiagnosticsTypes';
import {
  BLOOM_MODE_PRESETS,
  detectBuiltInEffectModePreset,
} from '../../../../editor/core/RenderingPresets';
import { ColorInput } from '../../../components/inputs/ColorInput';
import { PanelCard } from '../../../components/inputs/PanelCard';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/inputs/SelectInput';
import { SliderInput } from '../../../components/inputs/SliderInput';
import { ToggleInput } from '../../../components/inputs/ToggleInput';
import { usePresetRevision } from '../../../hooks/usePresetRevision';

const DEFAULT_POST = DEFAULT_POST_EFFECT_SNAPSHOT;

export interface RenderingLightingEffectsSectionProps {
  postEffectState: PostEffectSnapshot;
  onUpdatePostEffect: (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => void;
}

export const RenderingLightingEffectsSection = memo(function RenderingLightingEffectsSection({
  postEffectState,
  onUpdatePostEffect,
}: RenderingLightingEffectsSectionProps) {
  const presetRevision = usePresetRevision();
  const bloomPresetOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    return BLOOM_MODE_PRESETS.map((p) => ({
      value: p.id,
      label: p.label,
    }));
  }, [presetRevision]);
  return (
    <>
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
            options={bloomPresetOptions}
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
    </>
  );
});
