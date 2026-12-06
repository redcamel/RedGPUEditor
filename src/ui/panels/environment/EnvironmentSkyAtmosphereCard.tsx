import { Plus, RotateCcw, Sun } from 'lucide-react';
import { memo } from 'react';
import {
  DEFAULT_ENVIRONMENT_SNAPSHOT,
  createDefaultLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
} from '../../../editor/core/LookDevTypes';
import { ColorInput } from '../../components/ColorInput';
import { CompassDial } from '../../components/CompassDial';
import { ElevationDial } from '../../components/ElevationDial';
import { PanelCard } from '../../components/PanelCard';
import { PropertyRow } from '../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../components/propertyResetUtils';
import { SliderInput } from '../../components/SliderInput';
import styles from './EnvironmentPanel.module.css';

const DEFAULT_ENV = DEFAULT_ENVIRONMENT_SNAPSHOT;
const DEFAULT_SUN = Object.freeze(createDefaultLightSnapshot('directionalLight'));

export interface EnvironmentSkyAtmosphereCardProps {
  envState: EnvironmentSnapshot;
  isAtmosphereActive: boolean;
  isAtmosphereModified: boolean;
  sunLight: LightSnapshot | null;
  sunLightName: string | null;
  onToggleAtmosphere: (checked: boolean) => void;
  onUpdateEnvironment: (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => void;
  onUpdateSunLight: (patch: Partial<LightSnapshot>, mergeKey?: string) => void;
  onSelectSunLight: () => void;
  onAddDirectionalLight: () => void;
}

export const EnvironmentSkyAtmosphereCard = memo(function EnvironmentSkyAtmosphereCard({
  envState,
  isAtmosphereActive,
  isAtmosphereModified,
  sunLight,
  sunLightName,
  onToggleAtmosphere,
  onUpdateEnvironment,
  onUpdateSunLight,
  onSelectSunLight,
  onAddDirectionalLight,
}: EnvironmentSkyAtmosphereCardProps) {
  return (
    <PanelCard
      title="SkyAtmosphere"
      storageKey="env:sky-atmosphere"
      toggleChecked={isAtmosphereActive}
      toggleAriaLabel="Toggle SkyAtmosphere"
      onToggle={onToggleAtmosphere}
      showReset={isAtmosphereActive && isAtmosphereModified}
      resetTitle="Reset SkyAtmosphere Settings"
      onReset={() =>
        onUpdateEnvironment({
          cloudCoverage: DEFAULT_ENV.cloudCoverage,
          cloudDensity: DEFAULT_ENV.cloudDensity,
          cloudHeight: DEFAULT_ENV.cloudHeight,
          cloudTimeMultiplier: DEFAULT_ENV.cloudTimeMultiplier,
          sunSize: DEFAULT_ENV.sunSize,
          sunLimbDarkening: DEFAULT_ENV.sunLimbDarkening,
          mieAnisotropy: DEFAULT_ENV.mieAnisotropy,
          multiScatteringFactor: DEFAULT_ENV.multiScatteringFactor,
          aerialPerspectiveDistanceScale: DEFAULT_ENV.aerialPerspectiveDistanceScale,
          aerialPerspectiveStartDepth: DEFAULT_ENV.aerialPerspectiveStartDepth,
        })
      }
    >
      <div className={styles.subSectionHeader}>
        <span className={styles.subSectionHeaderTitle}>Sun Position</span>
        {sunLight && sunLightName ? (
          <button
            type="button"
            className={styles.linkedLightBadge}
            title={`Linked DirectionalLight: ${sunLightName} (Click to select)`}
            aria-label={`Select linked DirectionalLight ${sunLightName}`}
            data-testid="env-sun-linked-light"
            onClick={onSelectSunLight}
          >
            <Sun size={10} />
            <span className={styles.linkedLightName}>{sunLightName}</span>
          </button>
        ) : null}
      </div>
      {sunLight ? (
        <>
          <div className={styles.sunDialGrid}>
            <div className={styles.sunDialCell}>
              <div className={styles.sunDialHeader}>
                <span
                  className={
                    isNumberModified(sunLight.azimuth, DEFAULT_SUN.azimuth)
                      ? `${styles.sunDialLabel} ${styles.sunDialLabelModified}`
                      : styles.sunDialLabel
                  }
                >
                  Azimuth
                </span>
                {isNumberModified(sunLight.azimuth, DEFAULT_SUN.azimuth) ? (
                  <button
                    type="button"
                    className={styles.sunDialResetBtn}
                    title={`Reset Azimuth (${DEFAULT_SUN.azimuth}°)`}
                    aria-label="Reset Azimuth"
                    onClick={() => onUpdateSunLight({ azimuth: DEFAULT_SUN.azimuth })}
                  >
                    <RotateCcw size={11} />
                  </button>
                ) : null}
              </div>
              <CompassDial
                angle={sunLight.azimuth}
                ariaLabel="Sun Azimuth"
                mergeKeyPrefix="env-sun-azimuth"
                onChange={(deg, mk) => onUpdateSunLight({ azimuth: deg }, mk)}
              />
            </div>
            <div className={styles.sunDialCell}>
              <div className={styles.sunDialHeader}>
                <span
                  className={
                    isNumberModified(sunLight.elevation, DEFAULT_SUN.elevation)
                      ? `${styles.sunDialLabel} ${styles.sunDialLabelModified}`
                      : styles.sunDialLabel
                  }
                >
                  Elevation
                </span>
                {isNumberModified(sunLight.elevation, DEFAULT_SUN.elevation) ? (
                  <button
                    type="button"
                    className={styles.sunDialResetBtn}
                    title={`Reset Elevation (${DEFAULT_SUN.elevation}°)`}
                    aria-label="Reset Elevation"
                    onClick={() => onUpdateSunLight({ elevation: DEFAULT_SUN.elevation })}
                  >
                    <RotateCcw size={11} />
                  </button>
                ) : null}
              </div>
              <ElevationDial
                elevation={sunLight.elevation}
                min={-15}
                max={90}
                ariaLabel="Sun Elevation"
                mergeKeyPrefix="env-sun-elevation"
                onChange={(val, mk) => onUpdateSunLight({ elevation: val }, mk)}
              />
            </div>
          </div>
          <PropertyRow
            label="Sun Color"
            isModified={isHexColorModified(sunLight.colorHex, DEFAULT_SUN.colorHex)}
            onReset={() => onUpdateSunLight({ colorHex: DEFAULT_SUN.colorHex })}
          >
            <ColorInput
              value={sunLight.colorHex}
              mergeKeyPrefix="env-sun-color"
              ariaLabel="Sun Color"
              onChange={(hex, mk) => onUpdateSunLight({ colorHex: hex }, mk)}
            />
          </PropertyRow>
          <PropertyRow
            label="Sun Lux"
            isModified={isNumberModified(sunLight.intensity, DEFAULT_SUN.intensity)}
            onReset={() => onUpdateSunLight({ intensity: DEFAULT_SUN.intensity })}
          >
            <SliderInput
              value={sunLight.intensity}
              min={0}
              max={150000}
              hardMax={500000}
              step={500}
              precision={0}
              unit="lx"
              mergeKeyPrefix="env-sun-lux"
              ariaLabel="Sun Intensity (Lux)"
              onChange={(val, mk) => onUpdateSunLight({ intensity: val }, mk)}
            />
          </PropertyRow>
        </>
      ) : (
        <div className={styles.addLightRow}>
          <div className={styles.hintText}>
            No DirectionalLight in scene. Add one to control Sun position.
          </div>
          <button
            type="button"
            className={styles.addLightBtn}
            onClick={onAddDirectionalLight}
          >
            <Plus size={12} />
            <span>Add Directional Light</span>
          </button>
        </div>
      )}

      <div className={styles.subSectionLabel}>Clouds</div>
      <PropertyRow
        label="Coverage"
        isModified={isNumberModified(envState.cloudCoverage, DEFAULT_ENV.cloudCoverage)}
        onReset={() => onUpdateEnvironment({ cloudCoverage: DEFAULT_ENV.cloudCoverage })}
      >
        <SliderInput
          value={envState.cloudCoverage}
          min={0}
          max={1}
          step={0.01}
          mergeKeyPrefix="env-cloud-cov"
          ariaLabel="Cloud Coverage"
          onChange={(val, mk) => onUpdateEnvironment({ cloudCoverage: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Density"
        isModified={isNumberModified(envState.cloudDensity, DEFAULT_ENV.cloudDensity)}
        onReset={() => onUpdateEnvironment({ cloudDensity: DEFAULT_ENV.cloudDensity })}
      >
        <SliderInput
          value={envState.cloudDensity}
          min={0}
          max={1}
          step={0.01}
          mergeKeyPrefix="env-cloud-den"
          ariaLabel="Cloud Density"
          onChange={(val, mk) => onUpdateEnvironment({ cloudDensity: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Height"
        isModified={isNumberModified(envState.cloudHeight, DEFAULT_ENV.cloudHeight)}
        onReset={() => onUpdateEnvironment({ cloudHeight: DEFAULT_ENV.cloudHeight })}
      >
        <SliderInput
          value={envState.cloudHeight}
          min={0.1}
          max={20}
          step={0.1}
          unit="km"
          mergeKeyPrefix="env-cloud-height"
          ariaLabel="Cloud Height"
          onChange={(val, mk) => onUpdateEnvironment({ cloudHeight: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Drift Speed"
        isModified={isNumberModified(
          envState.cloudTimeMultiplier,
          DEFAULT_ENV.cloudTimeMultiplier
        )}
        onReset={() =>
          onUpdateEnvironment({ cloudTimeMultiplier: DEFAULT_ENV.cloudTimeMultiplier })
        }
      >
        <SliderInput
          value={envState.cloudTimeMultiplier}
          min={0}
          max={5}
          hardMin={-20}
          hardMax={20}
          step={0.1}
          mergeKeyPrefix="env-cloud-speed"
          ariaLabel="Cloud Drift Speed"
          onChange={(val, mk) => onUpdateEnvironment({ cloudTimeMultiplier: val }, mk)}
        />
      </PropertyRow>

      <div className={styles.subSectionLabel}>Sun & Scattering</div>
      <PropertyRow
        label="Sun Size"
        isModified={isNumberModified(envState.sunSize, DEFAULT_ENV.sunSize)}
        onReset={() => onUpdateEnvironment({ sunSize: DEFAULT_ENV.sunSize })}
      >
        <SliderInput
          value={envState.sunSize}
          min={0.05}
          max={5}
          hardMin={0.01}
          hardMax={10}
          step={0.05}
          mergeKeyPrefix="env-sun-size"
          ariaLabel="Sun Size"
          onChange={(val, mk) => onUpdateEnvironment({ sunSize: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Limb Darken"
        isModified={isNumberModified(
          envState.sunLimbDarkening,
          DEFAULT_ENV.sunLimbDarkening
        )}
        onReset={() =>
          onUpdateEnvironment({ sunLimbDarkening: DEFAULT_ENV.sunLimbDarkening })
        }
      >
        <SliderInput
          value={envState.sunLimbDarkening}
          min={0}
          max={2}
          hardMax={10}
          step={0.05}
          mergeKeyPrefix="env-sun-limb"
          ariaLabel="Sun Limb Darkening"
          onChange={(val, mk) => onUpdateEnvironment({ sunLimbDarkening: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Mie Aniso"
        isModified={isNumberModified(envState.mieAnisotropy, DEFAULT_ENV.mieAnisotropy)}
        onReset={() => onUpdateEnvironment({ mieAnisotropy: DEFAULT_ENV.mieAnisotropy })}
      >
        <SliderInput
          value={envState.mieAnisotropy}
          min={0}
          max={0.99}
          step={0.01}
          mergeKeyPrefix="env-mie-aniso"
          ariaLabel="Mie Anisotropy"
          onChange={(val, mk) => onUpdateEnvironment({ mieAnisotropy: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Multi-Scatter"
        isModified={isNumberModified(
          envState.multiScatteringFactor,
          DEFAULT_ENV.multiScatteringFactor
        )}
        onReset={() =>
          onUpdateEnvironment({
            multiScatteringFactor: DEFAULT_ENV.multiScatteringFactor,
          })
        }
      >
        <SliderInput
          value={envState.multiScatteringFactor}
          min={0}
          max={2}
          hardMax={10}
          step={0.05}
          mergeKeyPrefix="env-multi-scatter"
          ariaLabel="Multi-Scattering Factor"
          onChange={(val, mk) => onUpdateEnvironment({ multiScatteringFactor: val }, mk)}
        />
      </PropertyRow>
      <PropertyRow
        label="Aerial Dist"
        isModified={isNumberModified(
          envState.aerialPerspectiveDistanceScale,
          DEFAULT_ENV.aerialPerspectiveDistanceScale
        )}
        onReset={() =>
          onUpdateEnvironment({
            aerialPerspectiveDistanceScale: DEFAULT_ENV.aerialPerspectiveDistanceScale,
          })
        }
      >
        <SliderInput
          value={envState.aerialPerspectiveDistanceScale}
          min={1}
          max={500}
          hardMax={1000}
          step={5}
          precision={0}
          mergeKeyPrefix="env-aerial-dist"
          ariaLabel="Aerial Perspective Distance Scale"
          onChange={(val, mk) =>
            onUpdateEnvironment({ aerialPerspectiveDistanceScale: val }, mk)
          }
        />
      </PropertyRow>
      <PropertyRow
        label="Aerial Start"
        isModified={isNumberModified(
          envState.aerialPerspectiveStartDepth,
          DEFAULT_ENV.aerialPerspectiveStartDepth
        )}
        onReset={() =>
          onUpdateEnvironment({
            aerialPerspectiveStartDepth: DEFAULT_ENV.aerialPerspectiveStartDepth,
          })
        }
      >
        <SliderInput
          value={envState.aerialPerspectiveStartDepth}
          min={0}
          max={100}
          step={1}
          precision={0}
          unit="m"
          mergeKeyPrefix="env-aerial-start"
          ariaLabel="Aerial Perspective Start Depth"
          onChange={(val, mk) =>
            onUpdateEnvironment({ aerialPerspectiveStartDepth: val }, mk)
          }
        />
      </PropertyRow>
    </PanelCard>
  );
});
