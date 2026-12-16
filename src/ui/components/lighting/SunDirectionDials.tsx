import { ICON_SIZE } from '../../iconSizes';
import { RotateCcw } from 'lucide-react';
import { CompassDial } from './CompassDial';
import { EditorTooltip } from '../overlays/EditorTooltip';
import { ElevationDial } from './ElevationDial';
import { isNumberModified } from '../inputs/propertyResetUtils';
import styles from './SunDirectionDials.module.css';

export interface SunDirectionDialsProps {
  azimuth: number;
  elevation: number;
  defaultAzimuth: number;
  defaultElevation: number;
  disabled?: boolean;
  azimuthMergeKeyPrefix: string;
  elevationMergeKeyPrefix: string;
  onChangeAzimuth: (deg: number, mergeKey?: string) => void;
  onChangeElevation: (deg: number, mergeKey?: string) => void;
  onResetAzimuth: () => void;
  onResetElevation: () => void;
}

export function SunDirectionDials({
  azimuth,
  elevation,
  defaultAzimuth,
  defaultElevation,
  disabled = false,
  azimuthMergeKeyPrefix,
  elevationMergeKeyPrefix,
  onChangeAzimuth,
  onChangeElevation,
  onResetAzimuth,
  onResetElevation,
}: SunDirectionDialsProps) {
  const isAzimuthModified = isNumberModified(azimuth, defaultAzimuth);
  const isElevationModified = isNumberModified(elevation, defaultElevation);

  return (
    <div className={styles.grid}>
      <div className={styles.cell}>
        <div className={styles.header}>
          <span
            className={isAzimuthModified ? `${styles.label} ${styles.labelModified}` : styles.label}
          >
            Azimuth
          </span>
          {isAzimuthModified ? (
            <EditorTooltip content={`Reset Azimuth (${defaultAzimuth}°)`}>
              <button
                type="button"
                className={styles.resetBtn}
                disabled={disabled}
                aria-label="Reset Azimuth"
                onClick={onResetAzimuth}
              >
                <RotateCcw size={ICON_SIZE.XS} />
              </button>
            </EditorTooltip>
          ) : null}
        </div>
        <CompassDial
          angle={azimuth}
          disabled={disabled}
          ariaLabel="Light Azimuth"
          mergeKeyPrefix={azimuthMergeKeyPrefix}
          onChange={onChangeAzimuth}
        />
      </div>
      <div className={styles.cell}>
        <div className={styles.header}>
          <span
            className={
              isElevationModified ? `${styles.label} ${styles.labelModified}` : styles.label
            }
          >
            Elevation
          </span>
          {isElevationModified ? (
            <EditorTooltip content={`Reset Elevation (${defaultElevation}°)`}>
              <button
                type="button"
                className={styles.resetBtn}
                disabled={disabled}
                aria-label="Reset Elevation"
                onClick={onResetElevation}
              >
                <RotateCcw size={ICON_SIZE.XS} />
              </button>
            </EditorTooltip>
          ) : null}
        </div>
        <ElevationDial
          elevation={elevation}
          min={-15}
          max={90}
          disabled={disabled}
          ariaLabel="Light Elevation"
          mergeKeyPrefix={elevationMergeKeyPrefix}
          onChange={onChangeElevation}
        />
      </div>
    </div>
  );
}
