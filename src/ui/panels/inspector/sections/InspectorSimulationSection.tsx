import {
  createDefaultLakeSnapshot,
  type LakeSnapshot,
} from '../../../../editor/core/RuntimeSimulationTypes';
import { CollapsibleSection } from '../../../components/CollapsibleSection';
import { ColorInput } from '../../../components/ColorInput';
import { PropertyDivider } from '../../../components/PropertyDivider';
import { PropertyRow } from '../../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../../components/propertyResetUtils';
import { SliderInput } from '../../../components/SliderInput';

const DEFAULT_LAKE = Object.freeze(createDefaultLakeSnapshot());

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
      <PropertyRow
        label="Shallow Color"
        isModified={isHexColorModified(lakeState.baseColorHex, DEFAULT_LAKE.baseColorHex)}
        resetDisabled={isLocked}
        onReset={() => onUpdateLake({ baseColorHex: DEFAULT_LAKE.baseColorHex })}
      >
        <ColorInput
          value={lakeState.baseColorHex}
          disabled={isLocked}
          mergeKeyPrefix={`lake-base-${targetId}`}
          ariaLabel="Lake Shallow Color"
          onChange={(hex, mk) => onUpdateLake({ baseColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Deep Color"
        isModified={isHexColorModified(lakeState.deepColorHex, DEFAULT_LAKE.deepColorHex)}
        resetDisabled={isLocked}
        onReset={() => onUpdateLake({ deepColorHex: DEFAULT_LAKE.deepColorHex })}
      >
        <ColorInput
          value={lakeState.deepColorHex}
          disabled={isLocked}
          mergeKeyPrefix={`lake-deep-${targetId}`}
          ariaLabel="Lake Deep Color"
          onChange={(hex, mk) => onUpdateLake({ deepColorHex: hex }, mk)}
        />
      </PropertyRow>
      <PropertyDivider />
      <PropertyRow
        label="Wave Amp"
        isModified={isNumberModified(lakeState.waveAmplitude, DEFAULT_LAKE.waveAmplitude)}
        resetDisabled={isLocked}
        onReset={() => onUpdateLake({ waveAmplitude: DEFAULT_LAKE.waveAmplitude })}
      >
        <SliderInput
          value={lakeState.waveAmplitude}
          min={0}
          max={1}
          hardMax={10}
          step={0.01}
          disabled={isLocked}
          mergeKeyPrefix={`lake-amp-${targetId}`}
          ariaLabel="Lake Wave Amplitude"
          onChange={(val, mk) => onUpdateLake({ waveAmplitude: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Wavelength"
        isModified={isNumberModified(lakeState.waveWavelength, DEFAULT_LAKE.waveWavelength)}
        resetDisabled={isLocked}
        onReset={() => onUpdateLake({ waveWavelength: DEFAULT_LAKE.waveWavelength })}
      >
        <SliderInput
          value={lakeState.waveWavelength}
          min={0.5}
          max={30}
          hardMax={200}
          step={0.5}
          disabled={isLocked}
          mergeKeyPrefix={`lake-len-${targetId}`}
          ariaLabel="Lake Wavelength"
          onChange={(val, mk) => onUpdateLake({ waveWavelength: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Opacity"
        isModified={isNumberModified(lakeState.opacity, DEFAULT_LAKE.opacity)}
        resetDisabled={isLocked}
        onReset={() => onUpdateLake({ opacity: DEFAULT_LAKE.opacity })}
      >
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
      <PropertyRow
        label="Flow Rate"
        isModified={isNumberModified(lakeState.flowRateScale, DEFAULT_LAKE.flowRateScale)}
        resetDisabled={isLocked}
        onReset={() => onUpdateLake({ flowRateScale: DEFAULT_LAKE.flowRateScale })}
      >
        <SliderInput
          value={lakeState.flowRateScale}
          min={0}
          max={0.2}
          hardMax={5}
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
