import { Image as ImageIcon, Plus, RotateCcw, Sun } from 'lucide-react';
import { memo, useState } from 'react';
import { ASSET_KIND, type AssetEntry, type AssetKind } from '../../../editor/core/AssetRegistry';
import {
  SKY_MODE,
  createDefaultEnvironmentSnapshot,
  createDefaultLightSnapshot,
  type EnvironmentSnapshot,
  type LightSnapshot,
} from '../../../editor/core/LookDevTypes';
import { ASSET_DRAG_MIME, AssetSlot, getAssetKindDragMime } from '../../components/AssetSlot';
import { ColorInput } from '../../components/ColorInput';
import { CompassDial } from '../../components/CompassDial';
import { PropertyRow } from '../../components/PropertyRow';
import { isHexColorModified, isNumberModified } from '../../components/propertyResetUtils';
import { SliderInput } from '../../components/SliderInput';
import { ToggleInput } from '../../components/ToggleInput';
import styles from './EnvironmentPanel.module.css';

const DEFAULT_ENV = Object.freeze(createDefaultEnvironmentSnapshot());
const DEFAULT_SUN = Object.freeze(createDefaultLightSnapshot('directionalLight'));

export interface EnvironmentSkySectionProps {
  envState: EnvironmentSnapshot;
  environmentAssetId: string | null;
  hdrAssets: AssetEntry[];
  sunLight: LightSnapshot | null;
  sunLightName: string | null;
  onApplyEnvironmentAsset: (assetId: string | null) => void;
  onUpdateEnvironment: (patch: Partial<EnvironmentSnapshot>, mergeKey?: string) => void;
  onUpdateSunLight: (patch: Partial<LightSnapshot>, mergeKey?: string) => void;
  onSelectSunLight: () => void;
  onAddDirectionalLight: () => void;
}

export const EnvironmentSkySection = memo(function EnvironmentSkySection({
  envState,
  environmentAssetId,
  hdrAssets,
  sunLight,
  sunLightName,
  onApplyEnvironmentAsset,
  onUpdateEnvironment,
  onUpdateSunLight,
  onSelectSunLight,
  onAddDirectionalLight,
}: EnvironmentSkySectionProps) {
  const [isHdriDragOver, setIsHdriDragOver] = useState(false);

  const activeHdr = environmentAssetId
    ? hdrAssets.find((entry) => entry.id === environmentAssetId) ?? null
    : null;
  const hdrThumbUrl =
    activeHdr && typeof activeHdr.metadata?.thumbnailDataUrl === 'string'
      ? activeHdr.metadata.thumbnailDataUrl
      : null;
  const hasIbl = Boolean(environmentAssetId);
  const hdrDragMime = getAssetKindDragMime(ASSET_KIND.HDR);

  const isSkyBoxActive = envState.skyMode === SKY_MODE.SKYBOX && envState.showSkybox;
  const isAtmosphereActive = envState.skyMode === SKY_MODE.ATMOSPHERE;
  const bgCoveredReason = isAtmosphereActive
    ? 'Overridden by SkyAtmosphere'
    : isSkyBoxActive && hasIbl && envState.skyboxOpacity >= 0.999
      ? 'Overridden by SkyBox'
      : null;

  const isIblModified =
    isNumberModified(envState.iblLuminance, DEFAULT_ENV.iblLuminance) ||
    isNumberModified(envState.iblIntensity, DEFAULT_ENV.iblIntensity);

  const isSkyBoxModified =
    isNumberModified(envState.skyboxLuminance, DEFAULT_ENV.skyboxLuminance) ||
    isNumberModified(envState.skyboxBlur, DEFAULT_ENV.skyboxBlur) ||
    isNumberModified(envState.skyboxOpacity, DEFAULT_ENV.skyboxOpacity) ||
    isNumberModified(envState.skyboxIntensity, DEFAULT_ENV.skyboxIntensity);

  const isAtmosphereModified =
    isNumberModified(envState.cloudCoverage, DEFAULT_ENV.cloudCoverage) ||
    isNumberModified(envState.cloudDensity, DEFAULT_ENV.cloudDensity) ||
    isNumberModified(envState.cloudHeight, DEFAULT_ENV.cloudHeight) ||
    isNumberModified(envState.cloudTimeMultiplier, DEFAULT_ENV.cloudTimeMultiplier) ||
    isNumberModified(envState.sunSize, DEFAULT_ENV.sunSize) ||
    isNumberModified(envState.sunLimbDarkening, DEFAULT_ENV.sunLimbDarkening) ||
    isNumberModified(envState.mieAnisotropy, DEFAULT_ENV.mieAnisotropy) ||
    isNumberModified(envState.multiScatteringFactor, DEFAULT_ENV.multiScatteringFactor) ||
    isNumberModified(
      envState.aerialPerspectiveDistanceScale,
      DEFAULT_ENV.aerialPerspectiveDistanceScale
    ) ||
    isNumberModified(
      envState.aerialPerspectiveStartDepth,
      DEFAULT_ENV.aerialPerspectiveStartDepth
    );

  const handleToggleSkyBox = (checked: boolean) => {
    if (checked) {
      onUpdateEnvironment({
        skyMode: SKY_MODE.SKYBOX,
        showSkybox: true,
        useSkyAtmosphere: false,
      });
    } else {
      onUpdateEnvironment({
        skyMode: SKY_MODE.SOLID,
        showSkybox: false,
        useSkyAtmosphere: false,
      });
    }
  };

  const handleToggleAtmosphere = (checked: boolean) => {
    if (checked) {
      onUpdateEnvironment({
        skyMode: SKY_MODE.ATMOSPHERE,
        useSkyAtmosphere: true,
      });
    } else {
      onUpdateEnvironment({
        skyMode: envState.showSkybox && hasIbl ? SKY_MODE.SKYBOX : SKY_MODE.SOLID,
        useSkyAtmosphere: false,
      });
    }
  };

  return (
    <>
      {/* IBL (HDRI) Card */}
      <div className={hasIbl ? `${styles.card} ${styles.cardActive}` : styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderLead}>
            <Sun size={13} />
            <span className={styles.cardTitle}>IBL (HDRI Lighting)</span>
          </div>
          {isIblModified ? (
            <button
              type="button"
              className={styles.cardResetBtn}
              title="Reset IBL Settings"
              aria-label="Reset IBL Settings"
              onClick={() =>
                onUpdateEnvironment({
                  iblLuminance: DEFAULT_ENV.iblLuminance,
                  iblIntensity: DEFAULT_ENV.iblIntensity,
                })
              }
            >
              <RotateCcw size={12} />
            </button>
          ) : null}
        </div>
        <div className={styles.cardBody}>
          <div
            className={
              isHdriDragOver
                ? `${styles.hdriPreviewCard} ${styles.hdriPreviewCardDragOver}`
                : styles.hdriPreviewCard
            }
            data-testid="env-hdri-preview-card"
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes(hdrDragMime)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
                if (!isHdriDragOver) setIsHdriDragOver(true);
              }
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              if (isHdriDragOver) setIsHdriDragOver(false);
            }}
            onDrop={(event) => {
              const raw = event.dataTransfer.getData(ASSET_DRAG_MIME);
              if (!raw) return;
              event.preventDefault();
              event.stopPropagation();
              setIsHdriDragOver(false);
              try {
                const parsed = JSON.parse(raw) as { id?: string; kind?: AssetKind };
                if (parsed.id && parsed.kind === ASSET_KIND.HDR) {
                  onApplyEnvironmentAsset(parsed.id);
                }
              } catch {
                // Ignore malformed drag payload.
              }
            }}
          >
            {hdrThumbUrl ? (
              <img
                src={hdrThumbUrl}
                alt={activeHdr?.name ?? 'HDRI Environment'}
                className={styles.hdriPreviewImg}
              />
            ) : (
              <div className={styles.hdriPreviewEmpty}>
                <ImageIcon size={18} />
                <span>{hasIbl ? (activeHdr?.name ?? 'HDRI Loaded') : 'Drop HDR asset here'}</span>
              </div>
            )}
          </div>

          <PropertyRow
            label="HDR Asset"
            isModified={hasIbl}
            onReset={() => onApplyEnvironmentAsset(null)}
          >
            <AssetSlot
              acceptKind={ASSET_KIND.HDR}
              assetId={environmentAssetId}
              assets={hdrAssets}
              placeholder="None (Drop HDR)"
              onChange={onApplyEnvironmentAsset}
            />
          </PropertyRow>

          <PropertyRow
            label="Luminance (cd/m²)"
            isModified={isNumberModified(envState.iblLuminance, DEFAULT_ENV.iblLuminance)}
            disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
            onReset={() => onUpdateEnvironment({ iblLuminance: DEFAULT_ENV.iblLuminance })}
          >
            <SliderInput
              value={envState.iblLuminance}
              min={0}
              max={100000}
              hardMax={500000}
              step={500}
              precision={0}
              disabled={!hasIbl}
              mergeKeyPrefix="env-ibl-luminance"
              ariaLabel="IBL Luminance (cd/m²)"
              onChange={(val, mk) => onUpdateEnvironment({ iblLuminance: val }, mk)}
            />
          </PropertyRow>

          <PropertyRow
            label="Intensity Mult"
            isModified={isNumberModified(envState.iblIntensity, DEFAULT_ENV.iblIntensity)}
            disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
            onReset={() => onUpdateEnvironment({ iblIntensity: DEFAULT_ENV.iblIntensity })}
          >
            <SliderInput
              value={envState.iblIntensity}
              min={0}
              max={5}
              hardMax={20}
              step={0.05}
              unit="×"
              disabled={!hasIbl}
              mergeKeyPrefix="env-ibl-intensity"
              ariaLabel="IBL Intensity Multiplier"
              onChange={(val, mk) => onUpdateEnvironment({ iblIntensity: val }, mk)}
            />
          </PropertyRow>
        </div>
      </div>

      {/* SkyBox Card (Left-aligned Toggle) */}
      <div className={isSkyBoxActive ? `${styles.card} ${styles.cardActive}` : styles.card}>
        <div
          className={
            isSkyBoxActive
              ? styles.cardHeader
              : `${styles.cardHeader} ${styles.cardHeaderCollapsed}`
          }
        >
          <div className={styles.cardHeaderLead}>
            <ToggleInput
              checked={isSkyBoxActive}
              ariaLabel="Toggle SkyBox"
              onChange={handleToggleSkyBox}
            />
            <span className={styles.cardTitle}>SkyBox</span>
          </div>
          {isSkyBoxActive && isSkyBoxModified ? (
            <button
              type="button"
              className={styles.cardResetBtn}
              title="Reset SkyBox Settings"
              aria-label="Reset SkyBox Settings"
              onClick={() =>
                onUpdateEnvironment({
                  skyboxLuminance: DEFAULT_ENV.skyboxLuminance,
                  skyboxBlur: DEFAULT_ENV.skyboxBlur,
                  skyboxOpacity: DEFAULT_ENV.skyboxOpacity,
                  skyboxIntensity: DEFAULT_ENV.skyboxIntensity,
                })
              }
            >
              <RotateCcw size={12} />
            </button>
          ) : null}
        </div>
        {isSkyBoxActive ? (
          <div className={styles.cardBody}>
            {!hasIbl ? (
              <div className={styles.hintText}>
                Drop an HDR asset above to display SkyBox (currently showing background color).
              </div>
            ) : null}
            <PropertyRow
              label="Luminance (cd/m²)"
              isModified={isNumberModified(envState.skyboxLuminance, DEFAULT_ENV.skyboxLuminance)}
              disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
              onReset={() =>
                onUpdateEnvironment({ skyboxLuminance: DEFAULT_ENV.skyboxLuminance })
              }
            >
              <SliderInput
                value={envState.skyboxLuminance}
                min={0}
                max={100000}
                hardMax={500000}
                step={500}
                precision={0}
                disabled={!hasIbl}
                mergeKeyPrefix="env-skybox-luminance"
                ariaLabel="SkyBox Luminance (cd/m²)"
                onChange={(val, mk) => onUpdateEnvironment({ skyboxLuminance: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Intensity Mult"
              isModified={isNumberModified(envState.skyboxIntensity, DEFAULT_ENV.skyboxIntensity)}
              disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
              onReset={() =>
                onUpdateEnvironment({ skyboxIntensity: DEFAULT_ENV.skyboxIntensity })
              }
            >
              <SliderInput
                value={envState.skyboxIntensity}
                min={0}
                max={3}
                hardMax={10}
                step={0.05}
                unit="×"
                disabled={!hasIbl}
                mergeKeyPrefix="env-skybox-intensity"
                ariaLabel="SkyBox Intensity Multiplier"
                onChange={(val, mk) => onUpdateEnvironment({ skyboxIntensity: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Blur"
              isModified={isNumberModified(envState.skyboxBlur, DEFAULT_ENV.skyboxBlur)}
              disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
              onReset={() => onUpdateEnvironment({ skyboxBlur: DEFAULT_ENV.skyboxBlur })}
            >
              <SliderInput
                value={envState.skyboxBlur}
                min={0}
                max={1}
                step={0.01}
                disabled={!hasIbl}
                mergeKeyPrefix="env-skybox-blur"
                ariaLabel="SkyBox Blur"
                onChange={(val, mk) => onUpdateEnvironment({ skyboxBlur: val }, mk)}
              />
            </PropertyRow>
            <PropertyRow
              label="Opacity"
              isModified={isNumberModified(envState.skyboxOpacity, DEFAULT_ENV.skyboxOpacity)}
              disabledReason={!hasIbl ? 'Requires HDR Asset' : null}
              onReset={() => onUpdateEnvironment({ skyboxOpacity: DEFAULT_ENV.skyboxOpacity })}
            >
              <SliderInput
                value={envState.skyboxOpacity}
                min={0}
                max={1}
                step={0.01}
                disabled={!hasIbl}
                mergeKeyPrefix="env-skybox-opacity"
                ariaLabel="SkyBox Opacity"
                onChange={(val, mk) => onUpdateEnvironment({ skyboxOpacity: val }, mk)}
              />
            </PropertyRow>
          </div>
        ) : null}
      </div>

      {/* SkyAtmosphere Card (Left-aligned Toggle) */}
      <div className={isAtmosphereActive ? `${styles.card} ${styles.cardActive}` : styles.card}>
        <div
          className={
            isAtmosphereActive
              ? styles.cardHeader
              : `${styles.cardHeader} ${styles.cardHeaderCollapsed}`
          }
        >
          <div className={styles.cardHeaderLead}>
            <ToggleInput
              checked={isAtmosphereActive}
              ariaLabel="Toggle SkyAtmosphere"
              onChange={handleToggleAtmosphere}
            />
            <span className={styles.cardTitle}>SkyAtmosphere</span>
          </div>
          {isAtmosphereActive && isAtmosphereModified ? (
            <button
              type="button"
              className={styles.cardResetBtn}
              title="Reset SkyAtmosphere Settings"
              aria-label="Reset SkyAtmosphere Settings"
              onClick={() =>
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
              <RotateCcw size={12} />
            </button>
          ) : null}
        </div>
        {isAtmosphereActive ? (
          <div className={styles.cardBody}>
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
                <PropertyRow
                  label="Azimuth"
                  isModified={isNumberModified(sunLight.azimuth, DEFAULT_SUN.azimuth)}
                  onReset={() => onUpdateSunLight({ azimuth: DEFAULT_SUN.azimuth })}
                >
                  <div className={styles.compassRow}>
                    <CompassDial
                      angle={sunLight.azimuth}
                      ariaLabel="Sun Azimuth"
                      mergeKeyPrefix="env-sun-azimuth"
                      onChange={(deg, mk) => onUpdateSunLight({ azimuth: deg }, mk)}
                    />
                  </div>
                </PropertyRow>
                <PropertyRow
                  label="Elevation"
                  isModified={isNumberModified(sunLight.elevation, DEFAULT_SUN.elevation)}
                  onReset={() => onUpdateSunLight({ elevation: DEFAULT_SUN.elevation })}
                >
                  <SliderInput
                    value={sunLight.elevation}
                    min={-15}
                    max={90}
                    step={0.5}
                    precision={1}
                    unit="°"
                    mergeKeyPrefix="env-sun-elevation"
                    ariaLabel="Sun Elevation"
                    onChange={(val, mk) => onUpdateSunLight({ elevation: val }, mk)}
                  />
                </PropertyRow>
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
          </div>
        ) : null}
      </div>

      {/* Custom Background Color Card (Left-aligned Toggle) */}
      <div
        className={
          envState.useCustomBackground && !bgCoveredReason
            ? `${styles.card} ${styles.cardActive}`
            : styles.card
        }
      >
        <div
          className={
            envState.useCustomBackground && !bgCoveredReason
              ? styles.cardHeader
              : `${styles.cardHeader} ${styles.cardHeaderCollapsed}`
          }
        >
          <div className={styles.cardHeaderLead}>
            <ToggleInput
              checked={envState.useCustomBackground}
              disabled={Boolean(bgCoveredReason)}
              ariaLabel="Toggle Custom Background Color"
              onChange={(checked) => onUpdateEnvironment({ useCustomBackground: checked })}
            />
            <span className={styles.cardTitle}>Background Color</span>
          </div>
          <div className={styles.cardHeaderTrail}>
            {bgCoveredReason ? <span className={styles.cardMeta}>{bgCoveredReason}</span> : null}
            {!bgCoveredReason &&
            envState.useCustomBackground &&
            isHexColorModified(envState.backgroundHex, DEFAULT_ENV.backgroundHex) ? (
              <button
                type="button"
                className={styles.cardResetBtn}
                title="Reset Background Color"
                aria-label="Reset Background Color"
                onClick={() =>
                  onUpdateEnvironment({
                    useCustomBackground: DEFAULT_ENV.useCustomBackground,
                    backgroundHex: DEFAULT_ENV.backgroundHex,
                  })
                }
              >
                <RotateCcw size={12} />
              </button>
            ) : null}
          </div>
        </div>
        {envState.useCustomBackground && !bgCoveredReason ? (
          <div className={styles.cardBody}>
            <PropertyRow
              label="Color"
              isModified={isHexColorModified(envState.backgroundHex, DEFAULT_ENV.backgroundHex)}
              onReset={() => onUpdateEnvironment({ backgroundHex: DEFAULT_ENV.backgroundHex })}
            >
              <ColorInput
                value={envState.backgroundHex}
                mergeKeyPrefix="env-bg-color"
                ariaLabel="Background Color"
                onChange={(hex, mk) => onUpdateEnvironment({ backgroundHex: hex }, mk)}
              />
            </PropertyRow>
          </div>
        ) : null}
      </div>
    </>
  );
});
