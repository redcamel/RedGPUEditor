import { useRef } from 'react';
import { usePresetRevision } from '../../hooks/usePresetRevision';
import styles from './LightDiagram.module.css';
import {
  KELVIN_MAX,
  KELVIN_MIN,
  LIGHT_KELVIN_PRESETS,
  estimateKelvinFromHex,
  findMatchingKelvinPresetId,
  kelvinToHex,
} from './lightDiagramMath';

export interface LightKelvinPresetsProps {
  colorHex: string;
  disabled?: boolean;
  mergeKeyPrefix: string;
  onSelectColor: (hex: string, mergeKey?: string) => void;
}

export function LightKelvinPresets({
  colorHex,
  disabled = false,
  mergeKeyPrefix,
  onSelectColor,
}: LightKelvinPresetsProps) {
  usePresetRevision();
  const dragSeqRef = useRef(0);
  const activeMergeKeyRef = useRef<string | null>(null);
  const activeId = findMatchingKelvinPresetId(colorHex);
  const matchedPreset = activeId
    ? LIGHT_KELVIN_PRESETS.find((p) => p.id === activeId)
    : undefined;
  const currentKelvin = matchedPreset ? matchedPreset.kelvin : estimateKelvinFromHex(colorHex);

  const handleSliderInput = (nextKelvin: number) => {
    if (disabled) return;
    if (!activeMergeKeyRef.current) {
      dragSeqRef.current += 1;
      activeMergeKeyRef.current = `${mergeKeyPrefix}-${dragSeqRef.current}`;
    }
    onSelectColor(kelvinToHex(nextKelvin), activeMergeKeyRef.current);
  };

  const clearMergeKey = () => {
    activeMergeKeyRef.current = null;
  };

  return (
    <div
      className={
        disabled
          ? `${styles.kelvinBlock} ${styles.kelvinBlockDisabled}`
          : styles.kelvinBlock
      }
      data-testid="light-kelvin-presets"
    >
      <div className={styles.kelvinHeader}>
        <div className={styles.kelvinTitleRow}>
          <span className={styles.kelvinLabel}>Temp</span>
          <span className={styles.kelvinBadge} data-testid="light-kelvin-value">
            {currentKelvin}K
          </span>
        </div>
        <div className={styles.kelvinPresets}>
          {LIGHT_KELVIN_PRESETS.map((preset) => {
            const active = activeId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                data-testid={`light-kelvin-${preset.id}`}
                aria-pressed={active}
                className={
                  active ? `${styles.kelvinChip} ${styles.kelvinChipActive}` : styles.kelvinChip
                }
                onClick={() => onSelectColor(preset.hex)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <input
        type="range"
        className={styles.kelvinSlider}
        min={KELVIN_MIN}
        max={KELVIN_MAX}
        step={100}
        value={currentKelvin}
        disabled={disabled}
        aria-label="Color Temperature (Kelvin)"
        data-testid="light-kelvin-slider"
        onChange={(event) => handleSliderInput(Number(event.target.value))}
        onPointerUp={clearMergeKey}
        onPointerCancel={clearMergeKey}
        onBlur={clearMergeKey}
      />
    </div>
  );
}
