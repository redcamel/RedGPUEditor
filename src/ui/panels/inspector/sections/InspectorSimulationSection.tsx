import type {
  LakeSnapshot,
  ParticleEmitterSnapshot,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { SliderInput } from '../../../components/SliderInput';
import { ToggleInput } from '../../../components/ToggleInput';

interface InspectorParticleSectionProps {
  targetId: string;
  particleState: ParticleEmitterSnapshot;
  isLocked: boolean;
  onUpdateParticle: (patch: Partial<ParticleEmitterSnapshot>, mergeKey?: string) => void;
}

export function InspectorParticleSection({
  targetId,
  particleState,
  isLocked,
  onUpdateParticle,
}: InspectorParticleSectionProps) {
  return (
    <CollapsibleSection title="Particle Emitter" defaultOpen={true}>
      <PropertyRow label="Count">
        <SliderInput
          value={particleState.particleNum}
          min={10}
          max={10000}
          step={50}
          precision={0}
          disabled={isLocked}
          mergeKeyPrefix={`part-num-${targetId}`}
          ariaLabel="Particle Count"
          onChange={(val, mk) => onUpdateParticle({ particleNum: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Min Life">
        <SliderInput
          value={particleState.minLife}
          min={0.1}
          max={10}
          step={0.1}
          unit="s"
          disabled={isLocked}
          mergeKeyPrefix={`part-minl-${targetId}`}
          ariaLabel="Particle Min Life"
          onChange={(val, mk) =>
            onUpdateParticle(
              { minLife: val, maxLife: Math.max(val, particleState.maxLife) },
              mk
            )
          }
        />
      </PropertyRow>
      <PropertyRow label="Max Life">
        <SliderInput
          value={particleState.maxLife}
          min={0.1}
          max={10}
          step={0.1}
          unit="s"
          disabled={isLocked}
          mergeKeyPrefix={`part-maxl-${targetId}`}
          ariaLabel="Particle Max Life"
          onChange={(val, mk) =>
            onUpdateParticle({ maxLife: Math.max(particleState.minLife, val) }, mk)
          }
        />
      </PropertyRow>
      <PropertyRow label="Rise Height">
        <SliderInput
          value={particleState.maxEndY}
          min={0}
          max={20}
          step={0.25}
          disabled={isLocked}
          mergeKeyPrefix={`part-ey-${targetId}`}
          ariaLabel="Particle Rise Height"
          onChange={(val, mk) =>
            onUpdateParticle(
              { minEndY: Math.min(particleState.minEndY, val), maxEndY: val },
              mk
            )
          }
        />
      </PropertyRow>
      <PropertyRow label="Billboard">
        <ToggleInput
          checked={particleState.useBillboard}
          disabled={isLocked}
          label={particleState.useBillboard ? 'Camera Facing' : 'World Aligned'}
          ariaLabel="Particle Billboard"
          onChange={(checked) => onUpdateParticle({ useBillboard: checked })}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}

interface InspectorLakeSectionProps {
  targetId: string;
  lakeState: LakeSnapshot;
  isLocked: boolean;
  onUpdateLake: (patch: Partial<LakeSnapshot>, mergeKey?: string) => void;
}

export function InspectorLakeSection({
  targetId,
  lakeState,
  isLocked,
  onUpdateLake,
}: InspectorLakeSectionProps) {
  return (
    <CollapsibleSection title="Water (Lake)" defaultOpen={true}>
      <PropertyRow label="Shallow Color">
        <ColorInput
          value={lakeState.baseColorHex}
          disabled={isLocked}
          mergeKeyPrefix={`lake-base-${targetId}`}
          ariaLabel="Lake Shallow Color"
          onChange={(hex, mk) => onUpdateLake({ baseColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Deep Color">
        <ColorInput
          value={lakeState.deepColorHex}
          disabled={isLocked}
          mergeKeyPrefix={`lake-deep-${targetId}`}
          ariaLabel="Lake Deep Color"
          onChange={(hex, mk) => onUpdateLake({ deepColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Wave Amp">
        <SliderInput
          value={lakeState.waveAmplitude}
          min={0}
          max={1}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`lake-amp-${targetId}`}
          ariaLabel="Lake Wave Amplitude"
          onChange={(val, mk) => onUpdateLake({ waveAmplitude: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Wavelength">
        <SliderInput
          value={lakeState.waveWavelength}
          min={0.5}
          max={30}
          step={0.5}
          disabled={isLocked}
          mergeKeyPrefix={`lake-len-${targetId}`}
          ariaLabel="Lake Wavelength"
          onChange={(val, mk) => onUpdateLake({ waveWavelength: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Opacity">
        <SliderInput
          value={lakeState.opacity}
          min={0.1}
          max={1}
          step={0.02}
          disabled={isLocked}
          mergeKeyPrefix={`lake-opac-${targetId}`}
          ariaLabel="Lake Opacity"
          onChange={(val, mk) => onUpdateLake({ opacity: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow label="Flow Rate">
        <SliderInput
          value={lakeState.flowRateScale}
          min={0}
          max={0.2}
          step={0.005}
          precision={3}
          disabled={isLocked}
          mergeKeyPrefix={`lake-flow-${targetId}`}
          ariaLabel="Lake Flow Rate"
          onChange={(val, mk) => onUpdateLake({ flowRateScale: val }, mk)}
        />
      </PropertyRow>
    </CollapsibleSection>
  );
}
