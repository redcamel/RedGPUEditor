import { memo, useMemo } from 'react';
import {
  DEFAULT_POST_EFFECT_SNAPSHOT,
  FOG_TYPE,
  type FogTypeValue,
  type PostEffectSnapshot,
} from '../../../../editor/core/RenderDiagnosticsTypes';
import {
  DOF_MODE_PRESETS,
  countActiveBuiltInPostEffects,
  detectBuiltInEffectModePreset,
} from '../../../../editor/core/RenderingPresets';
import { ColorInput } from '../../../components/inputs/ColorInput';
import { PanelCard } from '../../../components/inputs/PanelCard';
import { PropertyRow } from '../../../components/inputs/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/inputs/propertyResetUtils';
import { SegmentedControl, type SegmentedOption } from '../../../components/inputs/SegmentedControl';
import { SelectInput, type SelectOption } from '../../../components/inputs/SelectInput';
import { SliderInput } from '../../../components/inputs/SliderInput';
import { ToggleInput } from '../../../components/inputs/ToggleInput';
import { usePresetRevision } from '../../../hooks/usePresetRevision';
import styles from '../RenderingPanel.module.css';
import { RenderingBuiltInLensSection } from './RenderingBuiltInLensSection';
import { RenderingLightingEffectsSection } from './RenderingLightingEffectsSection';

const DEFAULT_POST = DEFAULT_POST_EFFECT_SNAPSHOT;

const FOG_TYPE_OPTIONS: SegmentedOption<FogTypeValue>[] = [
  { value: FOG_TYPE.EXPONENTIAL, label: 'Exp' },
  { value: FOG_TYPE.EXPONENTIAL_SQUARED, label: 'Exp²' },
];

export interface RenderingBuiltInSectionProps {
  postEffectState: PostEffectSnapshot;
  onUpdatePostEffect: (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => void;
}

export const RenderingBuiltInSection = memo(function RenderingBuiltInSection({
  postEffectState,
  onUpdatePostEffect,
}: RenderingBuiltInSectionProps) {
  const presetRevision = usePresetRevision();
  const dofPresetOptions = useMemo<SelectOption<string>[]>(() => {
    void presetRevision;
    return DOF_MODE_PRESETS.map((p) => ({
      value: p.id,
      label: p.label,
    }));
  }, [presetRevision]);
  const activeCount = countActiveBuiltInPostEffects(postEffectState);

  return (
    <>
      <div className={styles.groupHeader}>
        <span className={styles.groupTitle}>Built-in Post Effects</span>
        <span className={styles.countBadge}>{activeCount} / 11</span>
      </div>

      <RenderingLightingEffectsSection
        postEffectState={postEffectState}
        onUpdatePostEffect={onUpdatePostEffect}
      />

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
            options={dofPresetOptions}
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
          <SegmentedControl
            value={postEffectState.fogType}
            options={FOG_TYPE_OPTIONS}
            ariaLabel="Fog Type"
            onChange={(fogType) => onUpdatePostEffect({ fogType })}
          />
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
          <SegmentedControl
            value={postEffectState.heightFogType}
            options={FOG_TYPE_OPTIONS}
            ariaLabel="Height Fog Type"
            onChange={(heightFogType) => onUpdatePostEffect({ heightFogType })}
          />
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
