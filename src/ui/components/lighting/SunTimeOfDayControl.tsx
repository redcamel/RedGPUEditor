import { memo, useRef } from 'react';
import type { LightSnapshot } from '../../../editor/core/LookDevTypes';
import styles from './SunTimeOfDayControl.module.css';
import {
  TIME_OF_DAY_PRESETS,
  computeSunFromTimeOfDay,
  estimateTimeOfDayFromSun,
  formatTimeOfDay,
  type SunTimeOfDayPatch,
} from './sunTimeOfDayMath';

export interface SunTimeOfDayControlProps {
  azimuth: number;
  elevation: number;
  disabled?: boolean;
  mergeKeyPrefix: string;
  testIdPrefix?: string;
  onChangeSun: (patch: SunTimeOfDayPatch, mergeKey?: string) => void;
}

export const SunTimeOfDayControl = memo(function SunTimeOfDayControl({
  azimuth,
  elevation,
  disabled = false,
  mergeKeyPrefix,
  testIdPrefix = 'sun-tod',
  onChangeSun,
}: SunTimeOfDayControlProps) {
  const mergeSessionRef = useRef(0);
  const currentTimeOfDay = estimateTimeOfDayFromSun({ azimuth, elevation } as Pick<
    LightSnapshot,
    'azimuth' | 'elevation'
  >);

  return (
    <div
      className={disabled ? `${styles.block} ${styles.blockDisabled}` : styles.block}
      data-testid={`${testIdPrefix}-block`}
    >
      <div className={styles.header}>
        <span className={styles.titleRow}>
          <span className={styles.label}>Time</span>
          <span className={styles.clock} data-testid={`${testIdPrefix}-clock`}>
            {formatTimeOfDay(currentTimeOfDay)}
          </span>
        </span>
        <div className={styles.presets}>
          {TIME_OF_DAY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={styles.chip}
              disabled={disabled}
              data-testid={`${testIdPrefix}-${preset.id}`}
              onClick={() => onChangeSun(computeSunFromTimeOfDay(preset.hours))}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
      <input
        type="range"
        className={styles.slider}
        data-testid={`${testIdPrefix}-slider`}
        aria-label="Time of Day (Hours)"
        min={0}
        max={23.9}
        step={0.1}
        disabled={disabled}
        value={currentTimeOfDay}
        onPointerDown={() => {
          mergeSessionRef.current += 1;
        }}
        onChange={(event) => {
          const nextHours = Number.parseFloat(event.target.value);
          if (!Number.isFinite(nextHours)) return;
          onChangeSun(
            computeSunFromTimeOfDay(nextHours),
            `${mergeKeyPrefix}:${mergeSessionRef.current}`
          );
        }}
      />
    </div>
  );
});
