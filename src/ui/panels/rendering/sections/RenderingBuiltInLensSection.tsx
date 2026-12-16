import { memo, useMemo } from 'react';
import {
  DEFAULT_POST_EFFECT_SNAPSHOT,
  type PostEffectSnapshot,
} from '../../../../editor/core/RenderDiagnosticsTypes';
import {
  FILM_GRAIN_MODE_PRESETS,
  detectBuiltInEffectModePreset,
} from '../../../../editor/core/RenderingPresets';
import { PanelCard } from '../../../components/inputs/PanelCard';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/inputs/SelectInput';
import { SliderInput } from '../../../components/inputs/SliderInput';
import { usePresetRevision } from '../../../hooks/usePresetRevision';
import { RenderingLensFlareCard } from './RenderingLensFlareCard';

const DEFAULT_POST = DEFAULT_POST_EFFECT_SNAPSHOT;

export interface RenderingBuiltInLensSectionProps {
  postEffectState: PostEffectSnapshot;
  onUpdatePostEffect: (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => void;
}

export const RenderingBuiltInLensSection = memo(function RenderingBuiltInLensSection({
  postEffectState,
  onUpdatePostEffect,
}: RenderingBuiltInLensSectionProps) {
  const presetRevision = usePresetRevision();
  const filmGrainPresetOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    return FILM_GRAIN_MODE_PRESETS.map((p) => ({
      value: p.id,
      label: p.label,
    }));
  }, [presetRevision]);
  return (
    <>
      <RenderingLensFlareCard
        postEffectState={postEffectState}
        onUpdatePostEffect={onUpdatePostEffect}
      />
      {/* Lens Distortion (1) */}
      <PanelCard
        title="Lens Distortion"
        storageKey="rendering:lens-distortion"
        toggleChecked={postEffectState.useLensDistortion}
        showReset={
          postEffectState.useLensDistortion &&
          isNumberModified(
            postEffectState.lensDistortionStrength,
            DEFAULT_POST.lensDistortionStrength
          )
        }
        onToggle={(checked) => onUpdatePostEffect({ useLensDistortion: checked })}
        onReset={() =>
          onUpdatePostEffect({ lensDistortionStrength: DEFAULT_POST.lensDistortionStrength })
        }
      >
        <PropertyRow
          label="Distortion"
          isModified={isNumberModified(
            postEffectState.lensDistortionStrength,
            DEFAULT_POST.lensDistortionStrength
          )}
          onReset={() =>
            onUpdatePostEffect({ lensDistortionStrength: DEFAULT_POST.lensDistortionStrength })
          }
        >
          <SliderInput
            value={postEffectState.lensDistortionStrength}
            min={-1}
            max={1}
            step={0.02}
            mergeKeyPrefix="pfx-ldist-str"
            ariaLabel="Lens Distortion Strength"
            onChange={(val, mk) => onUpdatePostEffect({ lensDistortionStrength: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      {/* Vignetting (1) */}
      <PanelCard
        title="Vignetting"
        storageKey="rendering:vignetting"
        toggleChecked={postEffectState.useVignetting}
        showReset={
          postEffectState.useVignetting &&
          isNumberModified(postEffectState.vignettingIntensity, DEFAULT_POST.vignettingIntensity)
        }
        onToggle={(checked) => onUpdatePostEffect({ useVignetting: checked })}
        onReset={() =>
          onUpdatePostEffect({ vignettingIntensity: DEFAULT_POST.vignettingIntensity })
        }
      >
        <PropertyRow
          label="Intensity"
          isModified={isNumberModified(
            postEffectState.vignettingIntensity,
            DEFAULT_POST.vignettingIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({ vignettingIntensity: DEFAULT_POST.vignettingIntensity })
          }
        >
          <SliderInput
            value={postEffectState.vignettingIntensity}
            min={0}
            max={2}
            hardMax={5}
            step={0.05}
            mergeKeyPrefix="pfx-vig-int"
            ariaLabel="Vignetting Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ vignettingIntensity: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      {/* Chromatic Aberration (2) */}
      <PanelCard
        title="Chromatic Aberration"
        storageKey="rendering:chromatic-aberration"
        toggleChecked={postEffectState.useChromaticAberration}
        showReset={
          postEffectState.useChromaticAberration &&
          (isNumberModified(postEffectState.chromaticIntensity, DEFAULT_POST.chromaticIntensity) ||
            isNumberModified(
              postEffectState.chromaticStartOffset,
              DEFAULT_POST.chromaticStartOffset
            ))
        }
        onToggle={(checked) => onUpdatePostEffect({ useChromaticAberration: checked })}
        onReset={() =>
          onUpdatePostEffect({
            chromaticIntensity: DEFAULT_POST.chromaticIntensity,
            chromaticStartOffset: DEFAULT_POST.chromaticStartOffset,
          })
        }
      >
        <PropertyRow
          label="Intensity"
          isModified={isNumberModified(
            postEffectState.chromaticIntensity,
            DEFAULT_POST.chromaticIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({ chromaticIntensity: DEFAULT_POST.chromaticIntensity })
          }
        >
          <SliderInput
            value={postEffectState.chromaticIntensity}
            min={0}
            max={2}
            hardMax={5}
            step={0.05}
            mergeKeyPrefix="pfx-chrom-int"
            ariaLabel="Chromatic Aberration Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ chromaticIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Start Offset"
          isModified={isNumberModified(
            postEffectState.chromaticStartOffset,
            DEFAULT_POST.chromaticStartOffset
          )}
          onReset={() =>
            onUpdatePostEffect({ chromaticStartOffset: DEFAULT_POST.chromaticStartOffset })
          }
        >
          <SliderInput
            value={postEffectState.chromaticStartOffset}
            min={0}
            max={1}
            step={0.02}
            mergeKeyPrefix="pfx-chrom-off"
            ariaLabel="Chromatic Aberration Start Offset"
            onChange={(val, mk) => onUpdatePostEffect({ chromaticStartOffset: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

      {/* Film Grain (5) */}
      <PanelCard
        title="Film Grain"
        storageKey="rendering:film-grain"
        toggleChecked={postEffectState.useFilmGrain}
        showReset={
          postEffectState.useFilmGrain &&
          (isNumberModified(postEffectState.filmGrainIntensity, DEFAULT_POST.filmGrainIntensity) ||
            isNumberModified(postEffectState.filmGrainResponse, DEFAULT_POST.filmGrainResponse) ||
            isNumberModified(postEffectState.filmGrainScale, DEFAULT_POST.filmGrainScale) ||
            isNumberModified(postEffectState.filmGrainColored, DEFAULT_POST.filmGrainColored) ||
            isNumberModified(postEffectState.filmGrainSaturation, DEFAULT_POST.filmGrainSaturation))
        }
        onToggle={(checked) => onUpdatePostEffect({ useFilmGrain: checked })}
        onReset={() =>
          onUpdatePostEffect({
            filmGrainIntensity: DEFAULT_POST.filmGrainIntensity,
            filmGrainResponse: DEFAULT_POST.filmGrainResponse,
            filmGrainScale: DEFAULT_POST.filmGrainScale,
            filmGrainColored: DEFAULT_POST.filmGrainColored,
            filmGrainSaturation: DEFAULT_POST.filmGrainSaturation,
          })
        }
      >
        <PropertyRow label="Preset">
          <SelectInput
            variant="field"
            value={detectBuiltInEffectModePreset(postEffectState, FILM_GRAIN_MODE_PRESETS)}
            placeholder="Custom"
            options={filmGrainPresetOptions}
            ariaLabel="Film Grain Mode Preset"
            dataTestId="pfx-grain-preset"
            onChange={(id) => {
              const found = FILM_GRAIN_MODE_PRESETS.find((p) => p.id === id);
              if (found) onUpdatePostEffect(found.patch);
            }}
          />
        </PropertyRow>
        <PropertyRow
          label="Intensity"
          isModified={isNumberModified(
            postEffectState.filmGrainIntensity,
            DEFAULT_POST.filmGrainIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({ filmGrainIntensity: DEFAULT_POST.filmGrainIntensity })
          }
        >
          <SliderInput
            value={postEffectState.filmGrainIntensity}
            min={0}
            max={0.5}
            hardMax={2}
            step={0.01}
            mergeKeyPrefix="pfx-grain-int"
            ariaLabel="Film Grain Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ filmGrainIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Response"
          isModified={isNumberModified(
            postEffectState.filmGrainResponse,
            DEFAULT_POST.filmGrainResponse
          )}
          onReset={() =>
            onUpdatePostEffect({ filmGrainResponse: DEFAULT_POST.filmGrainResponse })
          }
        >
          <SliderInput
            value={postEffectState.filmGrainResponse}
            min={0}
            max={3}
            hardMax={10}
            step={0.05}
            mergeKeyPrefix="pfx-grain-res"
            ariaLabel="Film Grain Response"
            onChange={(val, mk) => onUpdatePostEffect({ filmGrainResponse: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Scale"
          isModified={isNumberModified(postEffectState.filmGrainScale, DEFAULT_POST.filmGrainScale)}
          onReset={() => onUpdatePostEffect({ filmGrainScale: DEFAULT_POST.filmGrainScale })}
        >
          <SliderInput
            value={postEffectState.filmGrainScale}
            min={0.1}
            max={4}
            hardMin={0}
            hardMax={10}
            step={0.05}
            mergeKeyPrefix="pfx-grain-scl"
            ariaLabel="Film Grain Scale"
            onChange={(val, mk) => onUpdatePostEffect({ filmGrainScale: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Colored"
          isModified={isNumberModified(
            postEffectState.filmGrainColored,
            DEFAULT_POST.filmGrainColored
          )}
          onReset={() => onUpdatePostEffect({ filmGrainColored: DEFAULT_POST.filmGrainColored })}
        >
          <SliderInput
            value={postEffectState.filmGrainColored}
            min={0}
            max={1}
            step={0.02}
            mergeKeyPrefix="pfx-grain-col"
            ariaLabel="Film Grain Colored Ratio"
            onChange={(val, mk) => onUpdatePostEffect({ filmGrainColored: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Saturation"
          isModified={isNumberModified(
            postEffectState.filmGrainSaturation,
            DEFAULT_POST.filmGrainSaturation
          )}
          onReset={() =>
            onUpdatePostEffect({ filmGrainSaturation: DEFAULT_POST.filmGrainSaturation })
          }
        >
          <SliderInput
            value={postEffectState.filmGrainSaturation}
            min={0}
            max={2}
            hardMax={5}
            step={0.05}
            mergeKeyPrefix="pfx-grain-sat"
            ariaLabel="Film Grain Saturation"
            onChange={(val, mk) => onUpdatePostEffect({ filmGrainSaturation: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>
    </>
  );
});
