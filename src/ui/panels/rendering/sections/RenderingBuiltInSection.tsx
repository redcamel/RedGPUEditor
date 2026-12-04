import { useMemo } from 'react';
import type { PostEffectSnapshot } from '../../../../editor/core/RenderDiagnosticsTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';
import styles from '../RenderingPanel.module.css';

interface RenderingBuiltInSectionProps {
  postEffectState: PostEffectSnapshot;
  onUpdatePostEffect: (patch: Partial<PostEffectSnapshot>, mergeKey?: string) => void;
}

export function RenderingBuiltInSection({
  postEffectState,
  onUpdatePostEffect,
}: RenderingBuiltInSectionProps) {
  const enabledBuiltInCount = useMemo(() => {
    let count = 0;
    if (postEffectState.useBloom) count += 1;
    if (postEffectState.useSSAO) count += 1;
    if (postEffectState.useSSR) count += 1;
    if (postEffectState.useDOF) count += 1;
    if (postEffectState.useFog) count += 1;
    if (postEffectState.useHeightFog) count += 1;
    if (postEffectState.useLensFlare) count += 1;
    if (postEffectState.useLensDistortion) count += 1;
    if (postEffectState.useVignetting) count += 1;
    if (postEffectState.useChromaticAberration) count += 1;
    if (postEffectState.useFilmGrain) count += 1;
    return count;
  }, [postEffectState]);

  return (
    <CollapsibleSection
      title="Built-in Post Effects"
      defaultOpen={true}
      badge={<span className={styles.countBadge}>{enabledBuiltInCount} / 11</span>}
    >
      <PropertyRow label="Bloom">
        <ToggleInput
          checked={postEffectState.useBloom}
          label={postEffectState.useBloom ? 'Enabled' : 'Disabled'}
          ariaLabel="Toggle Bloom"
          onChange={(checked) => onUpdatePostEffect({ useBloom: checked })}
        />
      </PropertyRow>
      {postEffectState.useBloom ? (
        <>
          <PropertyRow label="Intensity">
            <SliderInput
              value={postEffectState.bloomIntensity}
              min={0}
              max={3}
              step={0.05}
              mergeKeyPrefix="pfx-bloom-int"
              ariaLabel="Bloom Intensity"
              onChange={(val, mk) => onUpdatePostEffect({ bloomIntensity: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Threshold">
            <SliderInput
              value={postEffectState.bloomThreshold}
              min={0}
              max={5}
              step={0.05}
              mergeKeyPrefix="pfx-bloom-thr"
              ariaLabel="Bloom Threshold"
              onChange={(val, mk) => onUpdatePostEffect({ bloomThreshold: val }, mk)}
            />
          </PropertyRow>
          <PropertyRow label="Radius">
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
        </>
      ) : null}

      <div className={styles.subGroup}>
        <PropertyRow label="SSAO">
          <ToggleInput
            checked={postEffectState.useSSAO}
            label={postEffectState.useSSAO ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle SSAO"
            onChange={(checked) => onUpdatePostEffect({ useSSAO: checked })}
          />
        </PropertyRow>
        {postEffectState.useSSAO ? (
          <>
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.ssaoIntensity}
                min={0}
                max={5}
                step={0.05}
                mergeKeyPrefix="pfx-ssao-int"
                ariaLabel="SSAO Intensity"
                onChange={(val, mk) => onUpdatePostEffect({ ssaoIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Radius">
              <SliderInput
                value={postEffectState.ssaoRadius}
                min={0.05}
                max={3}
                step={0.05}
                mergeKeyPrefix="pfx-ssao-rad"
                ariaLabel="SSAO Radius"
                onChange={(val, mk) => onUpdatePostEffect({ ssaoRadius: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="SSR">
          <ToggleInput
            checked={postEffectState.useSSR}
            label={postEffectState.useSSR ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle SSR"
            onChange={(checked) => onUpdatePostEffect({ useSSR: checked })}
          />
        </PropertyRow>
        {postEffectState.useSSR ? (
          <>
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.ssrIntensity}
                min={0}
                max={3}
                step={0.05}
                mergeKeyPrefix="pfx-ssr-int"
                ariaLabel="SSR Intensity"
                onChange={(val, mk) => onUpdatePostEffect({ ssrIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Max Dist">
              <SliderInput
                value={postEffectState.ssrMaxDistance}
                min={1}
                max={50}
                step={0.5}
                mergeKeyPrefix="pfx-ssr-dist"
                ariaLabel="SSR Max Distance"
                onChange={(val, mk) => onUpdatePostEffect({ ssrMaxDistance: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Depth of Field">
          <ToggleInput
            checked={postEffectState.useDOF}
            label={postEffectState.useDOF ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle DOF"
            onChange={(checked) => onUpdatePostEffect({ useDOF: checked })}
          />
        </PropertyRow>
        {postEffectState.useDOF ? (
          <>
            <PropertyRow label="Focus Dist">
              <SliderInput
                value={postEffectState.dofFocusDistance}
                min={0.2}
                max={100}
                step={0.2}
                mergeKeyPrefix="pfx-dof-focus"
                ariaLabel="DOF Focus Distance"
                onChange={(val, mk) => onUpdatePostEffect({ dofFocusDistance: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Aperture">
              <SliderInput
                value={postEffectState.dofAperture}
                min={0.5}
                max={16}
                step={0.1}
                mergeKeyPrefix="pfx-dof-aper"
                ariaLabel="DOF Aperture"
                onChange={(val, mk) => onUpdatePostEffect({ dofAperture: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Focal Length">
              <SliderInput
                value={postEffectState.dofFocalLength}
                min={12}
                max={200}
                step={1}
                precision={0}
                unit="mm"
                mergeKeyPrefix="pfx-dof-fl"
                ariaLabel="DOF Focal Length"
                onChange={(val, mk) => onUpdatePostEffect({ dofFocalLength: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Fog">
          <ToggleInput
            checked={postEffectState.useFog}
            label={postEffectState.useFog ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Fog"
            onChange={(checked) => onUpdatePostEffect({ useFog: checked })}
          />
        </PropertyRow>
        {postEffectState.useFog ? (
          <>
            <PropertyRow label="Fog Color">
              <ColorInput
                value={postEffectState.fogColorHex}
                mergeKeyPrefix="pfx-fog-color"
                ariaLabel="Fog Color"
                onChange={(hex, mk) => onUpdatePostEffect({ fogColorHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Density">
              <SliderInput
                value={postEffectState.fogDensity}
                min={0}
                max={0.25}
                step={0.005}
                precision={3}
                mergeKeyPrefix="pfx-fog-den"
                ariaLabel="Fog Density"
                onChange={(val, mk) => onUpdatePostEffect({ fogDensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Near">
              <SliderInput
                value={postEffectState.fogNear}
                min={0}
                max={50}
                step={0.5}
                mergeKeyPrefix="pfx-fog-near"
                ariaLabel="Fog Near Distance"
                onChange={(val, mk) => onUpdatePostEffect({ fogNear: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Far">
              <SliderInput
                value={postEffectState.fogFar}
                min={1}
                max={200}
                step={1}
                precision={0}
                mergeKeyPrefix="pfx-fog-far"
                ariaLabel="Fog Far Distance"
                onChange={(val, mk) => onUpdatePostEffect({ fogFar: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Height Fog">
          <ToggleInput
            checked={postEffectState.useHeightFog}
            label={postEffectState.useHeightFog ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Height Fog"
            onChange={(checked) => onUpdatePostEffect({ useHeightFog: checked })}
          />
        </PropertyRow>
        {postEffectState.useHeightFog ? (
          <>
            <PropertyRow label="Color">
              <ColorInput
                value={postEffectState.heightFogColorHex}
                mergeKeyPrefix="pfx-hfog-color"
                ariaLabel="Height Fog Color"
                onChange={(hex, mk) => onUpdatePostEffect({ heightFogColorHex: hex }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Density">
              <SliderInput
                value={postEffectState.heightFogDensity}
                min={0}
                max={1}
                step={0.005}
                precision={3}
                mergeKeyPrefix="pfx-hfog-den"
                ariaLabel="Height Fog Density"
                onChange={(val, mk) => onUpdatePostEffect({ heightFogDensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Base Y">
              <SliderInput
                value={postEffectState.heightFogBaseHeight}
                min={-50}
                max={50}
                step={0.5}
                mergeKeyPrefix="pfx-hfog-base"
                ariaLabel="Height Fog Base Height"
                onChange={(val, mk) => onUpdatePostEffect({ heightFogBaseHeight: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Thickness">
              <SliderInput
                value={postEffectState.heightFogHeight}
                min={0.5}
                max={100}
                step={0.5}
                mergeKeyPrefix="pfx-hfog-h"
                ariaLabel="Height Fog Thickness"
                onChange={(val, mk) => onUpdatePostEffect({ heightFogHeight: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Far">
              <SliderInput
                value={postEffectState.heightFogFar}
                min={1}
                max={250}
                step={1}
                precision={0}
                mergeKeyPrefix="pfx-hfog-far"
                ariaLabel="Height Fog Far Distance"
                onChange={(val, mk) => onUpdatePostEffect({ heightFogFar: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Lens Flare">
          <ToggleInput
            checked={postEffectState.useLensFlare}
            label={postEffectState.useLensFlare ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Lens Flare"
            onChange={(checked) => onUpdatePostEffect({ useLensFlare: checked })}
          />
        </PropertyRow>
        {postEffectState.useLensFlare ? (
          <>
            <PropertyRow label="Intensity">
              <SliderInput
                value={postEffectState.lensFlareIntensity}
                min={0}
                max={5}
                step={0.05}
                mergeKeyPrefix="pfx-flare-int"
                ariaLabel="Lens Flare Intensity"
                onChange={(val, mk) => onUpdatePostEffect({ lensFlareIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow label="Threshold">
              <SliderInput
                value={postEffectState.lensFlareThreshold}
                min={0.1}
                max={10}
                step={0.1}
                mergeKeyPrefix="pfx-flare-thr"
                ariaLabel="Lens Flare Threshold"
                onChange={(val, mk) => onUpdatePostEffect({ lensFlareThreshold: val }, mk)}
              />
            </PropertyRow>
          </>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Lens Distortion">
          <ToggleInput
            checked={postEffectState.useLensDistortion}
            label={postEffectState.useLensDistortion ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Lens Distortion"
            onChange={(checked) => onUpdatePostEffect({ useLensDistortion: checked })}
          />
        </PropertyRow>
        {postEffectState.useLensDistortion ? (
          <PropertyRow label="Distortion">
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
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Vignetting">
          <ToggleInput
            checked={postEffectState.useVignetting}
            label={postEffectState.useVignetting ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Vignetting"
            onChange={(checked) => onUpdatePostEffect({ useVignetting: checked })}
          />
        </PropertyRow>
        {postEffectState.useVignetting ? (
          <PropertyRow label="Intensity">
            <SliderInput
              value={postEffectState.vignettingIntensity}
              min={0}
              max={2}
              step={0.05}
              mergeKeyPrefix="pfx-vig-int"
              ariaLabel="Vignetting Intensity"
              onChange={(val, mk) => onUpdatePostEffect({ vignettingIntensity: val }, mk)}
            />
          </PropertyRow>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Chromatic Abr">
          <ToggleInput
            checked={postEffectState.useChromaticAberration}
            label={postEffectState.useChromaticAberration ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Chromatic Aberration"
            onChange={(checked) => onUpdatePostEffect({ useChromaticAberration: checked })}
          />
        </PropertyRow>
        {postEffectState.useChromaticAberration ? (
          <PropertyRow label="Intensity">
            <SliderInput
              value={postEffectState.chromaticIntensity}
              min={0}
              max={2}
              step={0.05}
              mergeKeyPrefix="pfx-chrom-int"
              ariaLabel="Chromatic Aberration Intensity"
              onChange={(val, mk) => onUpdatePostEffect({ chromaticIntensity: val }, mk)}
            />
          </PropertyRow>
        ) : null}
      </div>

      <div className={styles.subGroup}>
        <PropertyRow label="Film Grain">
          <ToggleInput
            checked={postEffectState.useFilmGrain}
            label={postEffectState.useFilmGrain ? 'Enabled' : 'Disabled'}
            ariaLabel="Toggle Film Grain"
            onChange={(checked) => onUpdatePostEffect({ useFilmGrain: checked })}
          />
        </PropertyRow>
        {postEffectState.useFilmGrain ? (
          <PropertyRow label="Intensity">
            <SliderInput
              value={postEffectState.filmGrainIntensity}
              min={0}
              max={0.5}
              step={0.01}
              mergeKeyPrefix="pfx-grain-int"
              ariaLabel="Film Grain Intensity"
              onChange={(val, mk) => onUpdatePostEffect({ filmGrainIntensity: val }, mk)}
            />
          </PropertyRow>
        ) : null}
      </div>
    </CollapsibleSection>
  );
}
