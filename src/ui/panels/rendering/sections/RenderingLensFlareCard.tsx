import { memo, useMemo } from 'react';
import {
  DEFAULT_POST_EFFECT_SNAPSHOT,
  type PostEffectSnapshot,
} from '../../../../editor/core/RenderDiagnosticsTypes';
import {
  LENS_FLARE_MODE_PRESETS,
  detectBuiltInEffectModePreset,
} from '../../../../editor/core/RenderingPresets';
import { PanelCard } from '../../../components/inputs/PanelCard';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SelectInput, type SelectOption } from '../../../components/inputs/SelectInput';
import { SliderInput } from '../../../components/inputs/SliderInput';
import { usePresetRevision } from '../../../hooks/usePresetRevision';

const DEFAULT_POST = DEFAULT_POST_EFFECT_SNAPSHOT;

export interface RenderingLensFlareCardProps {
  postEffectState: PostEffectSnapshot;
  onUpdatePostEffect: (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => void;
}

export const RenderingLensFlareCard = memo(function RenderingLensFlareCard({
  postEffectState,
  onUpdatePostEffect,
}: RenderingLensFlareCardProps) {
  const presetRevision = usePresetRevision();
  const lensFlarePresetOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    return LENS_FLARE_MODE_PRESETS.map((p) => ({
      value: p.id,
      label: p.label,
    }));
  }, [presetRevision]);
  return (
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
            options={lensFlarePresetOptions}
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
  );
});
