import { memo } from 'react';
import {
  createDefaultWindSnapshot,
  type WindSnapshot,
} from '../../../editor/core/RuntimeSimulationTypes';
import { CompassDial } from '../../components/lighting/CompassDial';
import { PanelCard } from '../../components/inputs/PanelCard';
import { PropertyRow } from '../../components/inputs/PropertyRow';
import { isNumberModified } from '../../components/inputs/propertyResetUtils';
import { SliderInput } from '../../components/inputs/SliderInput';
import styles from './EnvironmentPanel.module.css';

const DEFAULT_WIND = Object.freeze(createDefaultWindSnapshot());

export interface EnvironmentWindSectionProps {
  windState: WindSnapshot;
  onUpdateWind: (patch: Partial<WindSnapshot>, mergeKey?: string) => void;
}

export const EnvironmentWindSection = memo(function EnvironmentWindSection({
  windState,
  onUpdateWind,
}: EnvironmentWindSectionProps) {
  const isWindModified =
    windState.enabled !== DEFAULT_WIND.enabled ||
    isNumberModified(windState.directionAngle, DEFAULT_WIND.directionAngle) ||
    isNumberModified(windState.speed, DEFAULT_WIND.speed) ||
    isNumberModified(windState.strength, DEFAULT_WIND.strength);

  return (
    <PanelCard
      title="Wind"
      storageKey="env:wind"
      toggleChecked={windState.enabled}
      toggleAriaLabel="Toggle Wind"
      onToggle={(checked) => onUpdateWind({ enabled: checked })}
      showReset={isWindModified}
      resetTitle="Reset Wind Settings"
      onReset={() => onUpdateWind({ ...DEFAULT_WIND })}
    >
      <PropertyRow
        label="Direction"
        isModified={isNumberModified(windState.directionAngle, DEFAULT_WIND.directionAngle)}
        onReset={() => onUpdateWind({ directionAngle: DEFAULT_WIND.directionAngle })}
      >
        <div className={styles.compassRow}>
          <CompassDial
            angle={windState.directionAngle}
            ariaLabel="Wind Direction"
            mergeKeyPrefix="env-wind-dir"
            onChange={(deg, mk) => onUpdateWind({ directionAngle: deg }, mk)}
          />
        </div>
      </PropertyRow>
      <PropertyRow
        label="Speed"
        isModified={isNumberModified(windState.speed, DEFAULT_WIND.speed)}
        onReset={() => onUpdateWind({ speed: DEFAULT_WIND.speed })}
      >
        <SliderInput
          value={windState.speed}
          min={0}
          max={10}
          hardMax={50}
          step={0.1}
          mergeKeyPrefix="env-wind-spd"
          ariaLabel="Wind Speed"
          onChange={(val, mk) => onUpdateWind({ speed: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Strength"
        isModified={isNumberModified(windState.strength, DEFAULT_WIND.strength)}
        onReset={() => onUpdateWind({ strength: DEFAULT_WIND.strength })}
      >
        <SliderInput
          value={windState.strength}
          min={0}
          max={10}
          hardMax={50}
          step={0.1}
          mergeKeyPrefix="env-wind-str"
          ariaLabel="Wind Strength"
          onChange={(val, mk) => onUpdateWind({ strength: val }, mk)}
        />
      </PropertyRow>
    </PanelCard>
  );
});
