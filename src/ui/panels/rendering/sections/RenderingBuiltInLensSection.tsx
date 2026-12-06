import { memo } from 'react';
import {
  createDefaultPostEffectSnapshot,
  type PostEffectSnapshot,
} from '../../../../editor/core/RenderDiagnosticsTypes';
import {
  FILM_GRAIN_MODE_PRESETS,
  LENS_FLARE_MODE_PRESETS,
  detectBuiltInEffectModePreset,
} from '../../../../editor/core/RenderingPresets';
import { PanelCard } from '../../../components/PanelCard';
import { PropertyRow } from '../../../components/PropertyRow';
import { isNumberModified } from '../../../components/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/SelectInput';
import { SliderInput } from '../../../components/SliderInput';

const DEFAULT_POST = Object.freeze(createDefaultPostEffectSnapshot());

const LENS_FLARE_PRESET_OPTIONS: SelectOption<string>[] = LENS_FLARE_MODE_PRESETS.map((p) => ({
  value: p.id,
  label: p.label,
}));

const FILM_GRAIN_PRESET_OPTIONS: SelectOption<string>[] = FILM_GRAIN_MODE_PRESETS.map((p) => ({
  value: p.id,
  label: p.label,
}));

export interface RenderingBuiltInLensSectionProps {
  postEffectState: PostEffectSnapshot;
  onUpdatePostEffect: (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => void;
}

export const RenderingBuiltInLensSection = memo(function RenderingBuiltInLensSection({
  postEffectState,
  onUpdatePostEffect,
}: RenderingBuiltInLensSectionProps) {
  return (
    <>
      {/* Lens Flare (14) */}
      <PanelCard
        title="Lens Flare"
        storageKey="rendering:lens-flare"
        toggleChecked={postEffectState.useLensFlare}
        showReset={
          postEffectState.useLensFlare &&
          (isNumberModified(postEffectState.lensFlareIntensity, DEFAULT_POST.lensFlareIntensity) ||
            isNumberModified(postEffectState.lensFlareThreshold, DEFAULT_POST.lensFlareThreshold) ||
            isNumberModified(
              postEffectState.lensFlareGhostCount,
              DEFAULT_POST.lensFlareGhostCount
            ) ||
            isNumberModified(
              postEffectState.lensFlareGhostSpacing,
              DEFAULT_POST.lensFlareGhostSpacing
            ) ||
            isNumberModified(
              postEffectState.lensFlareGhostIntensity,
              DEFAULT_POST.lensFlareGhostIntensity
            ) ||
            isNumberModified(
              postEffectState.lensFlareHaloRadius,
              DEFAULT_POST.lensFlareHaloRadius
            ) ||
            isNumberModified(
              postEffectState.lensFlareHaloThickness,
              DEFAULT_POST.lensFlareHaloThickness
            ) ||
            isNumberModified(
              postEffectState.lensFlareHaloIntensity,
              DEFAULT_POST.lensFlareHaloIntensity
            ) ||
            isNumberModified(
              postEffectState.lensFlareChromaticAberration,
              DEFAULT_POST.lensFlareChromaticAberration
            ) ||
            isNumberModified(
              postEffectState.lensFlareBladeCount,
              DEFAULT_POST.lensFlareBladeCount
            ) ||
            isNumberModified(
              postEffectState.lensFlareStarburstIntensity,
              DEFAULT_POST.lensFlareStarburstIntensity
            ) ||
            isNumberModified(
              postEffectState.lensFlareAnamorphicIntensity,
              DEFAULT_POST.lensFlareAnamorphicIntensity
            ) ||
            isNumberModified(
              postEffectState.lensFlareLensDirtIntensity,
              DEFAULT_POST.lensFlareLensDirtIntensity
            ) ||
            isNumberModified(postEffectState.lensFlareBlurSize, DEFAULT_POST.lensFlareBlurSize))
        }
        onToggle={(checked) => onUpdatePostEffect({ useLensFlare: checked })}
        onReset={() =>
          onUpdatePostEffect({
            lensFlareIntensity: DEFAULT_POST.lensFlareIntensity,
            lensFlareThreshold: DEFAULT_POST.lensFlareThreshold,
            lensFlareGhostCount: DEFAULT_POST.lensFlareGhostCount,
            lensFlareGhostSpacing: DEFAULT_POST.lensFlareGhostSpacing,
            lensFlareGhostIntensity: DEFAULT_POST.lensFlareGhostIntensity,
            lensFlareHaloRadius: DEFAULT_POST.lensFlareHaloRadius,
            lensFlareHaloThickness: DEFAULT_POST.lensFlareHaloThickness,
            lensFlareHaloIntensity: DEFAULT_POST.lensFlareHaloIntensity,
            lensFlareChromaticAberration: DEFAULT_POST.lensFlareChromaticAberration,
            lensFlareBladeCount: DEFAULT_POST.lensFlareBladeCount,
            lensFlareStarburstIntensity: DEFAULT_POST.lensFlareStarburstIntensity,
            lensFlareAnamorphicIntensity: DEFAULT_POST.lensFlareAnamorphicIntensity,
            lensFlareLensDirtIntensity: DEFAULT_POST.lensFlareLensDirtIntensity,
            lensFlareBlurSize: DEFAULT_POST.lensFlareBlurSize,
          })
        }
      >
        <PropertyRow label="Preset">
          <SelectInput
            variant="field"
            value={detectBuiltInEffectModePreset(postEffectState, LENS_FLARE_MODE_PRESETS)}
            placeholder="Custom"
            options={LENS_FLARE_PRESET_OPTIONS}
            ariaLabel="Lens Flare Mode Preset"
            dataTestId="pfx-flare-preset"
            onChange={(id) => {
              const found = LENS_FLARE_MODE_PRESETS.find((p) => p.id === id);
              if (found) onUpdatePostEffect(found.patch);
            }}
          />
        </PropertyRow>
        <PropertyRow
          label="Intensity"
          isModified={isNumberModified(
            postEffectState.lensFlareIntensity,
            DEFAULT_POST.lensFlareIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareIntensity: DEFAULT_POST.lensFlareIntensity })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareIntensity}
            min={0}
            max={5}
            hardMax={10}
            step={0.05}
            mergeKeyPrefix="pfx-flare-int"
            ariaLabel="Lens Flare Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Threshold"
          isModified={isNumberModified(
            postEffectState.lensFlareThreshold,
            DEFAULT_POST.lensFlareThreshold
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareThreshold: DEFAULT_POST.lensFlareThreshold })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareThreshold}
            min={0.1}
            max={10}
            hardMax={20}
            step={0.1}
            mergeKeyPrefix="pfx-flare-thr"
            ariaLabel="Lens Flare Threshold"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareThreshold: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Ghost Count"
          isModified={isNumberModified(
            postEffectState.lensFlareGhostCount,
            DEFAULT_POST.lensFlareGhostCount
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareGhostCount: DEFAULT_POST.lensFlareGhostCount })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareGhostCount}
            min={0}
            max={12}
            step={1}
            precision={0}
            mergeKeyPrefix="pfx-flare-gcnt"
            ariaLabel="Lens Flare Ghost Count"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareGhostCount: Math.round(val) }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Ghost Spacing"
          isModified={isNumberModified(
            postEffectState.lensFlareGhostSpacing,
            DEFAULT_POST.lensFlareGhostSpacing
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareGhostSpacing: DEFAULT_POST.lensFlareGhostSpacing })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareGhostSpacing}
            min={0.05}
            max={1}
            step={0.01}
            mergeKeyPrefix="pfx-flare-gspc"
            ariaLabel="Lens Flare Ghost Spacing"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareGhostSpacing: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Ghost Intensity"
          isModified={isNumberModified(
            postEffectState.lensFlareGhostIntensity,
            DEFAULT_POST.lensFlareGhostIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareGhostIntensity: DEFAULT_POST.lensFlareGhostIntensity })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareGhostIntensity}
            min={0}
            max={3}
            hardMax={5}
            step={0.05}
            mergeKeyPrefix="pfx-flare-gint"
            ariaLabel="Lens Flare Ghost Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareGhostIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Halo Radius"
          isModified={isNumberModified(
            postEffectState.lensFlareHaloRadius,
            DEFAULT_POST.lensFlareHaloRadius
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareHaloRadius: DEFAULT_POST.lensFlareHaloRadius })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareHaloRadius}
            min={0.1}
            max={0.9}
            step={0.01}
            mergeKeyPrefix="pfx-flare-hrad"
            ariaLabel="Lens Flare Halo Radius"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareHaloRadius: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Halo Thickness"
          isModified={isNumberModified(
            postEffectState.lensFlareHaloThickness,
            DEFAULT_POST.lensFlareHaloThickness
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareHaloThickness: DEFAULT_POST.lensFlareHaloThickness })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareHaloThickness}
            min={0.02}
            max={0.5}
            step={0.01}
            mergeKeyPrefix="pfx-flare-hthk"
            ariaLabel="Lens Flare Halo Thickness"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareHaloThickness: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Halo Intensity"
          isModified={isNumberModified(
            postEffectState.lensFlareHaloIntensity,
            DEFAULT_POST.lensFlareHaloIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareHaloIntensity: DEFAULT_POST.lensFlareHaloIntensity })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareHaloIntensity}
            min={0}
            max={3}
            hardMax={5}
            step={0.05}
            mergeKeyPrefix="pfx-flare-hint"
            ariaLabel="Lens Flare Halo Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareHaloIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Chromatic"
          isModified={isNumberModified(
            postEffectState.lensFlareChromaticAberration,
            DEFAULT_POST.lensFlareChromaticAberration
          )}
          onReset={() =>
            onUpdatePostEffect({
              lensFlareChromaticAberration: DEFAULT_POST.lensFlareChromaticAberration,
            })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareChromaticAberration}
            min={0}
            max={0.1}
            step={0.002}
            precision={3}
            mergeKeyPrefix="pfx-flare-chr"
            ariaLabel="Lens Flare Chromatic Aberration"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareChromaticAberration: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Blade Count"
          isModified={isNumberModified(
            postEffectState.lensFlareBladeCount,
            DEFAULT_POST.lensFlareBladeCount
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareBladeCount: DEFAULT_POST.lensFlareBladeCount })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareBladeCount}
            min={4}
            max={12}
            step={1}
            precision={0}
            mergeKeyPrefix="pfx-flare-bld"
            ariaLabel="Lens Flare Blade Count"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareBladeCount: Math.round(val) }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Starburst"
          isModified={isNumberModified(
            postEffectState.lensFlareStarburstIntensity,
            DEFAULT_POST.lensFlareStarburstIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({
              lensFlareStarburstIntensity: DEFAULT_POST.lensFlareStarburstIntensity,
            })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareStarburstIntensity}
            min={0}
            max={3}
            hardMax={5}
            step={0.05}
            mergeKeyPrefix="pfx-flare-star"
            ariaLabel="Lens Flare Starburst Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareStarburstIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Anamorphic"
          isModified={isNumberModified(
            postEffectState.lensFlareAnamorphicIntensity,
            DEFAULT_POST.lensFlareAnamorphicIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({
              lensFlareAnamorphicIntensity: DEFAULT_POST.lensFlareAnamorphicIntensity,
            })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareAnamorphicIntensity}
            min={0}
            max={3}
            hardMax={5}
            step={0.05}
            mergeKeyPrefix="pfx-flare-ana"
            ariaLabel="Lens Flare Anamorphic Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareAnamorphicIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Lens Dirt"
          isModified={isNumberModified(
            postEffectState.lensFlareLensDirtIntensity,
            DEFAULT_POST.lensFlareLensDirtIntensity
          )}
          onReset={() =>
            onUpdatePostEffect({
              lensFlareLensDirtIntensity: DEFAULT_POST.lensFlareLensDirtIntensity,
            })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareLensDirtIntensity}
            min={0}
            max={2}
            step={0.05}
            mergeKeyPrefix="pfx-flare-dirt"
            ariaLabel="Lens Flare Dirt Intensity"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareLensDirtIntensity: val }, mk)}
          />
        </PropertyRow>
        <PropertyRow
          label="Blur Size"
          isModified={isNumberModified(
            postEffectState.lensFlareBlurSize,
            DEFAULT_POST.lensFlareBlurSize
          )}
          onReset={() =>
            onUpdatePostEffect({ lensFlareBlurSize: DEFAULT_POST.lensFlareBlurSize })
          }
        >
          <SliderInput
            value={postEffectState.lensFlareBlurSize}
            min={1}
            max={32}
            hardMax={64}
            step={1}
            precision={0}
            mergeKeyPrefix="pfx-flare-blur"
            ariaLabel="Lens Flare Blur Size"
            onChange={(val, mk) => onUpdatePostEffect({ lensFlareBlurSize: val }, mk)}
          />
        </PropertyRow>
      </PanelCard>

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
            options={FILM_GRAIN_PRESET_OPTIONS}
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
