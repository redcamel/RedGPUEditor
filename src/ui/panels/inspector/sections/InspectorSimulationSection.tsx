import type { LakeSnapshot } from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyRow } from '../../../components/PropertyRow';
import { SliderInput } from '../../../components/SliderInput';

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
