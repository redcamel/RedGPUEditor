import { RotateCcw } from 'lucide-react';
import { memo } from 'react';
import {
  createDefaultWindSnapshot,
  type WindSnapshot,
} from '../../../editor/core/RuntimeSimulationTypes';
import { CompassDial } from '../../components/CompassDial';
import { PropertyRow } from '../../components/PropertyRow';
import { isNumberModified } from '../../components/propertyResetUtils';
import { SliderInput } from '../../components/SliderInput';
import { ToggleInput } from '../../components/ToggleInput';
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
    <div className={windState.enabled ? `${styles.card} ${styles.cardActive}` : styles.card}>
      <div
        className={
          windState.enabled
            ? styles.cardHeader
            : `${styles.cardHeader} ${styles.cardHeaderCollapsed}`
        }
      >
        <div className={styles.cardHeaderLead}>
          <ToggleInput
            checked={windState.enabled}
            ariaLabel="Toggle Wind"
            onChange={(checked) => onUpdateWind({ enabled: checked })}
          />
          <span className={styles.cardTitle}>Wind</span>
        </div>
        {isWindModified ? (
          <button
            type="button"
            className={styles.cardResetBtn}
            title="Reset Wind Settings"
            aria-label="Reset Wind Settings"
            onClick={() => onUpdateWind({ ...DEFAULT_WIND })}
          >
            <RotateCcw size={12} />
          </button>
        ) : null}
      </div>
      {windState.enabled ? (
        <div className={styles.cardBody}>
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
        </div>
      ) : null}
    </div>
  );
});
